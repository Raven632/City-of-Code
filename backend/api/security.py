"""Zugriffsschutz für alle geschützten Endpunkte.

Regeln:
- Der Token (JWT) sagt nur, WER anfragt. Die Rolle wird bei jeder Anfrage aus
  der Datenbank gelesen, nicht aus dem Token und nie aus dem Frontend.
- Gelöschte Benutzer: Token ist sofort ungültig (401).
- Alle Fehler kommen als JSON {"error": "...", "code": "..."}; das Frontend
  übersetzt anhand von "code".
"""
from functools import wraps

from flask import g, jsonify
from flask_jwt_extended import get_current_user, verify_jwt_in_request

import audit
from models import db, User

ROLES = ("student", "teacher", "admin")


def error(message, code, status, **extra):
    return jsonify({"error": message, "code": code, **extra}), status


def init_jwt(jwt):
    @jwt.user_lookup_loader
    def load_user(_header, payload):
        try:
            return db.session.get(User, int(payload["sub"]))
        except (KeyError, TypeError, ValueError):
            return None

    @jwt.user_lookup_error_loader
    def user_missing(_header, payload):
        audit.log("token_user_missing", level="warning", token_user_id=payload.get("sub"))
        return error("Konto existiert nicht mehr. Bitte neu anmelden.", "session_invalid", 401)

    @jwt.expired_token_loader
    def expired(_header, _payload):
        return error("Sitzung abgelaufen. Bitte neu anmelden.", "session_expired", 401)

    @jwt.invalid_token_loader
    def invalid(reason):
        audit.log("token_invalid", level="warning", reason=reason)
        return error("Sitzung ungültig. Bitte neu anmelden.", "session_invalid", 401)

    @jwt.unauthorized_loader
    def missing(_reason):
        return error("Bitte anmelden.", "not_authenticated", 401)


def roles_required(*roles):
    """Endpunkt nur für angemeldete Benutzer mit einer der Rollen.

    Der Benutzer steht danach in g.user.
    """
    def decorator(view):
        @wraps(view)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()
            user = get_current_user()
            if user.role not in roles:
                audit.log("access_denied", level="warning", user=user, required=list(roles))
                return error("Kein Zugriff.", "forbidden", 403)
            g.user = user
            return view(*args, **kwargs)
        return wrapper
    return decorator
