import os
import re
import secrets
import sqlite3
from datetime import timedelta

from flask import Flask, jsonify
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from sqlalchemy import event
from sqlalchemy.engine import Engine

from models import db, User
from catalog import ensure_catalog
from api.auth import bp as auth_bp
from api.health import bp as health_bp
from api.classes import bp as classes_bp
from api.student import bp as student_bp

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
# Standard: die Karte, die auch das Frontend laedt
DEFAULT_MAP_PATH = os.path.normpath(os.path.join(BACKEND_DIR, "..", "frontend", "public", "maps", "city.tmj"))


@event.listens_for(Engine, "connect")
def sqlite_pragmas(dbapi_connection, connection_record):
    # Pflichtenheft: WAL-Modus; foreign_keys ist bei SQLite sonst standardmaessig aus
    if isinstance(dbapi_connection, sqlite3.Connection):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


def load_jwt_secret(instance_path):
    """JWT-Schlüssel: aus JWT_SECRET_KEY oder einmal zufällig erzeugt und im instance-Ordner gespeichert.

    So ist auch ein Server ohne .env sicher (kein bekannter Standardschlüssel), und Anmeldungen
    bleiben nach einem Neustart gültig, weil der Schlüssel im Volume liegt.
    """
    from_env = os.environ.get("JWT_SECRET_KEY", "").strip()
    if from_env:
        return from_env
    path = os.path.join(instance_path, "jwt_secret")
    if os.path.exists(path):
        with open(path, encoding="utf-8") as file:
            stored = file.read().strip()
        if stored:
            return stored
    key = secrets.token_urlsafe(48)
    # nur für den eigenen Benutzer lesbar
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as file:
        file.write(key)
    return key


# Code für die Registrierung von Lehrkräften (vom City-of-Code-Team; Schüler brauchen keinen):
# mindestens 10 Zeichen, nur Buchstaben, Ziffern und Bindestriche. Ein kurzer Code ließe sich
# trotz Rate-Limit erraten.
ACCESS_CODE_PATTERN = re.compile(r"[A-Za-z0-9-]{10,}")


def load_access_code(app):
    """ACCESS_CODE aus der Umgebung, getrimmt. Ein zu schwacher Code wird nicht benutzt
    (Warnung im Log), dann bleibt die Registrierung für Lehrkräfte geschlossen."""
    name = "ACCESS_CODE"
    code = os.environ.get("ACCESS_CODE", "").strip()
    if not code:
        # älterer Name, steht vielleicht noch in einer vorhandenen .env
        name = "TEACHER_CODE"
        code = os.environ.get("TEACHER_CODE", "").strip()
    if code and not ACCESS_CODE_PATTERN.fullmatch(code):
        app.logger.warning(
            "%s wird ignoriert: mindestens 10 Zeichen, nur Buchstaben, Ziffern und "
            "Bindestriche (z. B. openssl rand -hex 6). Die Registrierung für Lehrkräfte "
            "bleibt geschlossen.", name
        )
        return ""
    return code


def load_student_registration(app):
    """STUDENT_REGISTRATION=closed schließt die Registrierung für Schüler (Notschalter); leer = offen.
    Ein anderer Wert ist vermutlich ein Tippfehler: Warnung im Log, die Registrierung bleibt offen.
    Ist sie geschlossen, steht das einmal im Log (docker compose logs backend)."""
    value = os.environ.get("STUDENT_REGISTRATION", "").strip()
    closed = value.lower() == "closed"
    if closed:
        app.logger.warning("STUDENT_REGISTRATION=closed: Die Registrierung für Schüler ist geschlossen. "
                           "Lehrkräfte mit Code und vorhandene Konten sind nicht betroffen.")
    elif value:
        app.logger.warning("STUDENT_REGISTRATION=%r wird ignoriert: nur \"closed\" oder leer. "
                           "Die Registrierung für Schüler bleibt offen.", value)
    return closed


def create_app():
    app = Flask(__name__)
    # relativer SQLite-Pfad landet im instance-Ordner (Flask-SQLAlchemy)
    app.config["SQLALCHEMY_DATABASE_URI"] = os.environ.get("DATABASE_URL", "sqlite:///codequest.db")
    # Standard wären 15 Minuten; ein Schultag soll ohne erneutes Anmelden gehen
    app.config["JWT_ACCESS_TOKEN_EXPIRES"] = timedelta(hours=8)
    app.config["CITY_MAP_PATH"] = os.environ.get("CITY_MAP_PATH", DEFAULT_MAP_PATH)
    # Lehrkräfte registrieren sich nur mit diesem Code vom Team, Schüler ohne Code;
    # leer = Registrierung für Lehrkräfte geschlossen (für Schüler weiter offen, Anmelden geht immer)
    app.config["ACCESS_CODE"] = load_access_code(app)
    # Notschalter: STUDENT_REGISTRATION=closed schließt auch die Registrierung für Schüler
    # (z. B. bei Spam-Konten); vorhandene Konten melden sich weiter an
    app.config["STUDENT_REGISTRATION_CLOSED"] = load_student_registration(app)
    # keine riesigen Anfragen (Code eines Levels passt locker hinein)
    app.config["MAX_CONTENT_LENGTH"] = 64 * 1024
    # Umlaute (Bürgerbüro) direkt ausgeben statt ü
    app.json.ensure_ascii = False
    os.makedirs(app.instance_path, exist_ok=True)
    app.config["JWT_SECRET_KEY"] = load_jwt_secret(app.instance_path)

    db.init_app(app)
    jwt = JWTManager(app)

    # Token gilt nur, solange es das Konto mit diesem Namen und dieser Rolle noch gibt.
    # Sonst könnte nach einer Wiederherstellung der Datenbank eine alte Anmeldung auf ein
    # neues Konto mit derselben id zeigen.
    @jwt.token_verification_loader
    def account_still_matches(jwt_header, jwt_data):
        user_id = jwt_data.get("sub")
        user = db.session.get(User, int(user_id)) if str(user_id).isdigit() else None
        return bool(user) and user.username == jwt_data.get("name") and user.role == jwt_data.get("role")

    @jwt.token_verification_failed_loader
    def account_changed(jwt_header, jwt_data):
        # 401 wie bei abgelaufenen Tokens: das Frontend schickt dann zur Anmeldung
        return jsonify({"error": "Bitte neu anmelden"}), 401
    CORS(app)
    app.register_blueprint(health_bp, url_prefix="/api")
    app.register_blueprint(auth_bp, url_prefix="/api")
    app.register_blueprint(classes_bp, url_prefix="/api/teacher")
    app.register_blueprint(student_bp, url_prefix="/api/student")

    with app.app_context():
        db.create_all()
        ensure_catalog()
        # offene Verbindungen schliessen, damit gunicorn --preload keine Verbindung an die Worker vererbt
        db.session.remove()
        db.engine.dispose()

    return app


if __name__ == "__main__":
    create_app().run(debug=True)
