import logging
import os
import re
import secrets
import sqlite3
from datetime import timedelta

from flask import Flask, jsonify, request
from flask_jwt_extended import JWTManager
from sqlalchemy import event
from sqlalchemy.engine import Engine

from models import db, User
from accounts import token_still_valid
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


# kürzere Schlüssel für HS256 lassen sich aus einem einzigen Token offline erraten (RFC 7518, 3.2)
JWT_SECRET_MIN_LENGTH = 32


def load_jwt_secret(instance_path, logger=None):
    """JWT-Schlüssel: aus JWT_SECRET_KEY oder einmal zufällig erzeugt und im instance-Ordner gespeichert.

    So ist auch ein Server ohne .env sicher (kein bekannter Standardschlüssel), und Anmeldungen
    bleiben nach einem Neustart gültig, weil der Schlüssel im Volume liegt.
    Ein JWT_SECRET_KEY unter 32 Zeichen wird nicht benutzt (Warnung im Log), dann gilt der
    gespeicherte Schlüssel. Der Server startet trotzdem, egal was in der .env steht.
    """
    from_env = os.environ.get("JWT_SECRET_KEY", "").strip()
    if len(from_env) >= JWT_SECRET_MIN_LENGTH:
        return from_env
    if from_env and logger:
        # nur die Länge ins Log, nie den Schlüssel
        logger.warning(
            "JWT_SECRET_KEY wird ignoriert: %d Zeichen, nötig sind mindestens %d "
            "(z. B. openssl rand -base64 48). Der Server benutzt den gespeicherten Schlüssel "
            "im instance-Ordner; wer mit dem alten Schlüssel angemeldet war, meldet sich einmal neu an.",
            len(from_env), JWT_SECRET_MIN_LENGTH)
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


STUDENT_REGISTRATION_MODES = ("open", "class_code", "closed")


def load_student_registration(app):
    """Registrierung für Schüler: "open" (leer, Standard), "class_code" (nur mit gültigem Klassencode)
    oder "closed" (Notschalter, niemand kann sich als Schüler registrieren).
    Ein anderer Wert ist vermutlich ein Tippfehler: Warnung im Log, die Registrierung bleibt offen.
    Ist sie eingeschränkt, steht das einmal im Log (docker compose logs backend)."""
    value = os.environ.get("STUDENT_REGISTRATION", "").strip()
    mode = value.lower() or "open"
    if mode == "closed":
        app.logger.warning("STUDENT_REGISTRATION=closed: Die Registrierung für Schüler ist geschlossen. "
                           "Lehrkräfte mit Code und vorhandene Konten sind nicht betroffen.")
    elif mode == "class_code":
        app.logger.warning("STUDENT_REGISTRATION=class_code: Schüler registrieren sich nur mit einem "
                           "gültigen Klassencode. Lehrkräfte mit Code und vorhandene Konten sind nicht betroffen.")
    elif mode not in STUDENT_REGISTRATION_MODES:
        app.logger.warning("STUDENT_REGISTRATION=%r wird ignoriert: nur \"class_code\", \"closed\" oder leer. "
                           "Die Registrierung für Schüler bleibt offen.", value)
        mode = "open"
    return mode


def create_app():
    app = Flask(__name__)
    # Ereignisse wie auth.login_ok sind INFO; ohne eigene Einstellung zeigt Flask erst ab WARNING
    if app.logger.level == logging.NOTSET:
        app.logger.setLevel(logging.INFO)
    # relativer SQLite-Pfad landet im instance-Ordner (Flask-SQLAlchemy)
    app.config["SQLALCHEMY_DATABASE_URI"] = os.environ.get("DATABASE_URL", "sqlite:///codequest.db")
    # Fehlermeldungen der Datenbank ohne Werte: sonst stünde z. B. bei einem doppelten Namen der
    # Passwort-Hash aus dem INSERT im Log
    engine_options = dict(app.config.get("SQLALCHEMY_ENGINE_OPTIONS") or {})
    engine_options["hide_parameters"] = True
    app.config["SQLALCHEMY_ENGINE_OPTIONS"] = engine_options
    # Standard wären 15 Minuten; ein Schultag soll ohne erneutes Anmelden gehen
    app.config["JWT_ACCESS_TOKEN_EXPIRES"] = timedelta(hours=8)
    app.config["CITY_MAP_PATH"] = os.environ.get("CITY_MAP_PATH", DEFAULT_MAP_PATH)
    # Lehrkräfte registrieren sich nur mit diesem Code vom Team, Schüler ohne Code;
    # leer = Registrierung für Lehrkräfte geschlossen (für Schüler weiter offen, Anmelden geht immer)
    app.config["ACCESS_CODE"] = load_access_code(app)
    # Registrierung für Schüler: offen, nur mit Klassencode (class_code) oder geschlossen (closed,
    # Notschalter z. B. bei Spam-Konten); vorhandene Konten melden sich immer an
    app.config["STUDENT_REGISTRATION"] = load_student_registration(app)
    app.config["STUDENT_REGISTRATION_CLOSED"] = app.config["STUDENT_REGISTRATION"] == "closed"
    # keine riesigen Anfragen (Code eines Levels passt locker hinein)
    app.config["MAX_CONTENT_LENGTH"] = 64 * 1024
    # Umlaute (Bürgerbüro) direkt ausgeben statt ü
    app.json.ensure_ascii = False
    os.makedirs(app.instance_path, exist_ok=True)
    app.config["JWT_SECRET_KEY"] = load_jwt_secret(app.instance_path, app.logger)

    db.init_app(app)
    jwt = JWTManager(app)

    # Token gilt nur, solange es das Konto mit diesem Namen und dieser Rolle noch gibt.
    # Sonst könnte nach einer Wiederherstellung der Datenbank eine alte Anmeldung auf ein
    # neues Konto mit derselben id zeigen. Außerdem nicht mehr nach dem Abmelden
    # (POST /api/auth/logout) oder einem neuen Passwort (reset_password.py): Tokens, die vorher
    # ausgestellt wurden, gelten dann auf keinem Gerät mehr (Tabelle session_cutoff).
    @jwt.token_verification_loader
    def account_still_matches(jwt_header, jwt_data):
        user_id = jwt_data.get("sub")
        user = db.session.get(User, int(user_id)) if str(user_id).isdigit() else None
        if not user or user.username != jwt_data.get("name") or user.role != jwt_data.get("role"):
            return False
        return token_still_valid(user.id, jwt_data.get("iat"))

    @jwt.token_verification_failed_loader
    def account_changed(jwt_header, jwt_data):
        # 401 wie bei abgelaufenen Tokens: das Frontend schickt dann zur Anmeldung
        return jsonify({"error": "Bitte neu anmelden"}), 401

    # Kein CORS: Die Seite und /api kommen von derselben Adresse (nginx, im Dev-Modus der Vite-Proxy).
    # Andere Seiten bekommen keinen Access-Control-Allow-Origin und können die API nicht aus dem
    # Browser ihrer Besucher aufrufen.

    register_error_handlers(app)

    @app.after_request
    def no_store_for_api(response):
        # Antworten der API (Tokens, Spielstände) nicht im Browser- oder Proxy-Cache ablegen
        if request.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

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


def register_error_handlers(app):
    """Fehler der API als JSON mit Kürzel (wie error_response in api/auth.py), nicht als HTML-Seite."""

    def json_error(message, code, status):
        return jsonify({"error": message, "code": code}), status

    @app.errorhandler(404)
    def not_found(error):
        if request.path.startswith("/api/") or request.path == "/api":
            return json_error("Diese Adresse gibt es nicht.", "not_found", 404)
        return error

    @app.errorhandler(405)
    def method_not_allowed(error):
        response, status = json_error("Diese Anfrage ist hier nicht erlaubt.", "method_not_allowed", 405)
        if getattr(error, "valid_methods", None):
            response.headers["Allow"] = ", ".join(error.valid_methods)
        return response, status

    @app.errorhandler(413)
    def too_large(error):
        return json_error("Die Anfrage ist zu groß.", "too_large", 413)

    @app.errorhandler(500)
    def server_error(error):
        # Flask hat den Fehler schon ins Log geschrieben (Werte aus der Datenbank ausgeblendet)
        try:
            db.session.rollback()
        except Exception:  # z. B. Datenbank nicht erreichbar: die Antwort trotzdem als JSON
            pass
        return json_error("Auf dem Server ist ein Fehler aufgetreten. Bitte gleich noch einmal versuchen.",
                          "server_error", 500)


if __name__ == "__main__":
    create_app().run(debug=True)
