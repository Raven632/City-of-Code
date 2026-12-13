import os
from datetime import timedelta

from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from werkzeug.exceptions import HTTPException

import audit
from config import BASE_DIR, load_env_file
from models import db
from api.auth import bp as auth_bp
from api.health import bp as health_bp
from api.classes import bp as classes_bp
from api.student import bp as student_bp
from api.admin import bp as admin_bp
from api.security import init_jwt

DEV_SECRET = "dev-secret"


def create_app(test_config=None):
    load_env_file()

    app = Flask(__name__)
    app.config["SQLALCHEMY_DATABASE_URI"] = "sqlite:///codequest.db"
    app.config["JWT_SECRET_KEY"] = os.environ.get("JWT_SECRET_KEY", DEV_SECRET)
    # ein Schultag; danach neu anmelden
    app.config["JWT_ACCESS_TOKEN_EXPIRES"] = timedelta(hours=8)
    # Anfragen sind kleine JSON-Objekte; schützt vor riesigen Uploads
    app.config["MAX_CONTENT_LENGTH"] = 64 * 1024
    # Schlüssel, den Lehrkräfte bei der Registrierung eingeben (leer = Registrierung gesperrt)
    app.config["TEACHER_REGISTRATION_KEY"] = os.environ.get("TEACHER_REGISTRATION_KEY", "")
    app.config["LOG_DIR"] = os.environ.get("LOG_DIR", str(BASE_DIR / "logs"))
    if test_config:
        app.config.update(test_config)

    if app.config["JWT_SECRET_KEY"] == DEV_SECRET:
        app.logger.warning("JWT_SECRET_KEY ist nicht gesetzt (dev-secret). Vor dem Deployment in .env setzen!")

    db.init_app(app)
    init_jwt(JWTManager(app))
    audit.init_audit(app)
    CORS(app)
    app.register_blueprint(health_bp, url_prefix="/api")
    app.register_blueprint(auth_bp, url_prefix="/api")
    app.register_blueprint(classes_bp, url_prefix="/api/teacher")
    app.register_blueprint(student_bp, url_prefix="/api/student")
    app.register_blueprint(admin_bp, url_prefix="/api/admin")

    # Fehler immer als JSON, damit das Frontend sie anzeigen kann
    @app.errorhandler(HTTPException)
    def http_error(exc):
        codes = {404: "not_found", 405: "method_not_allowed", 413: "too_large"}
        return jsonify({"error": exc.description, "code": codes.get(exc.code, "http_error")}), exc.code

    @app.errorhandler(Exception)
    def server_error(exc):
        db.session.rollback()
        audit.log("server_error", level="error", error=type(exc).__name__, message=str(exc)[:300])
        app.logger.exception("Unbehandelter Fehler bei %s %s", request.method, request.path)
        return jsonify({"error": "Interner Serverfehler.", "code": "server_error"}), 500

    with app.app_context():
        db.create_all()

    return app


if __name__ == "__main__":
    create_app().run(debug=True)
