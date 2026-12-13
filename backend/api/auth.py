import hmac
import re

from flask import Blueprint, current_app, g, jsonify, request
from flask_jwt_extended import create_access_token
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from werkzeug.security import check_password_hash, generate_password_hash

import audit
from api.security import ROLES, error, roles_required
from models import db, SchoolClass, User, utcnow
from throttle import login_limiter, teacher_key_limiter

bp = Blueprint("auth", __name__)

# Benutzername: 3-30 Zeichen, Buchstaben (auch Umlaute), Ziffern, _ . -
USERNAME_RE = re.compile(r"^[\w.\-]{3,30}$")
PASSWORD_MIN = 6
PASSWORD_MAX = 128

# Für unbekannte Benutzernamen trotzdem einen Hash prüfen, damit die Antwortzeit
# nicht verrät, ob es den Namen gibt.
_DUMMY_HASH = generate_password_hash("city-of-code-dummy")


def user_json(user):
    data = {"id": user.id, "username": user.username, "role": user.role}
    if user.role == "student":
        school_class = db.session.get(SchoolClass, user.class_id) if user.class_id else None
        data["class"] = {"id": school_class.id, "name": school_class.name} if school_class else None
    return data


def issue_token(user):
    return create_access_token(identity=str(user.id), additional_claims={"role": user.role})


def text_field(data, key):
    value = data.get(key)
    return value if isinstance(value, str) else ""


@bp.get("/auth/me")
@roles_required(*ROLES)
def me():
    user = g.user
    data = {
        **user_json(user),
        "class_id": user.class_id,
        "city_name": user.city_name,
        "coin_balance": user.coin_balance,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "last_active_at": user.last_active_at.isoformat() if user.last_active_at else None,
    }
    if user.role == "teacher":
        class_ids = [c.id for c in SchoolClass.query.filter_by(teacher_id=user.id).all()]
        data["managed_classes"] = len(class_ids)
        data["total_students"] = User.query.filter(User.class_id.in_(class_ids),
                                                   User.role == "student").count() if class_ids else 0
    return jsonify(data)


@bp.post("/auth/register")
def register():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error("Ungültige Anfrage.", "bad_request", 400)

    name = text_field(data, "name").strip()
    password = text_field(data, "password")
    role = data.get("role")

    if role not in ("student", "teacher"):
        audit.log("register_failed", level="warning", reason="invalid_role", role=str(role)[:20])
        return error("Rolle muss student oder teacher sein.", "invalid_role", 400)

    ip = request.remote_addr
    if role == "teacher":
        wait = teacher_key_limiter.blocked_for(ip)
        if wait:
            audit.log("register_blocked", level="warning", username=name[:80], retry_after=wait)
            return error("Zu viele Versuche. Bitte später erneut versuchen.", "too_many_attempts", 429,
                         retry_after=wait)

    if not USERNAME_RE.match(name):
        return error("Benutzername: 3-30 Zeichen, nur Buchstaben, Ziffern, _ . -", "invalid_username", 400)
    if not PASSWORD_MIN <= len(password) <= PASSWORD_MAX:
        return error(f"Passwort: mindestens {PASSWORD_MIN} Zeichen.", "invalid_password", 400)

    if User.query.filter(func.lower(User.username) == name.lower()).first():
        return error("Benutzername bereits vergeben.", "username_taken", 409)

    user = User(username=name, password_hash=generate_password_hash(password), role=role)

    if role == "student":
        class_code = text_field(data, "class_code").strip().upper()
        school_class = SchoolClass.query.filter_by(class_code=class_code).first() if class_code else None
        if not school_class:
            audit.log("register_failed", level="warning", reason="class_code_invalid", username=name)
            return error("Klassencode ungültig.", "class_code_invalid", 404)
        user.class_id = school_class.id

    else:  # teacher
        expected = current_app.config.get("TEACHER_REGISTRATION_KEY") or ""
        given = text_field(data, "access_key").strip()
        if not expected:
            audit.log("register_failed", level="warning", reason="teacher_registration_disabled", username=name)
            return error("Registrierung für Lehrkräfte ist nicht freigeschaltet.",
                         "teacher_registration_disabled", 403)
        if not hmac.compare_digest(given.encode(), expected.encode()):
            now_blocked = teacher_key_limiter.fail(ip)
            audit.log("register_failed", level="warning", reason="teacher_key_invalid",
                      username=name, now_blocked=now_blocked)
            return error("Lehrkraft-Schlüssel ist falsch.", "teacher_key_invalid", 403)

    user.last_active_at = utcnow()
    db.session.add(user)
    try:
        db.session.commit()
    except IntegrityError:
        # z. B. Doppelklick: zwei Anfragen mit demselben Namen gleichzeitig
        db.session.rollback()
        return error("Benutzername bereits vergeben.", "username_taken", 409)

    audit.log("register_success", user=user, class_id=user.class_id)

    token = issue_token(user)
    return jsonify({"id": user.id, "username": user.username, "role": user.role,
                    "access_token": token, "user": user_json(user)}), 201


@bp.post("/auth/login")
def login():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return error("Ungültige Anfrage.", "bad_request", 400)

    name = text_field(data, "name").strip()
    password = text_field(data, "password")

    if not name or not password:
        return error("Benutzername und Passwort erforderlich.", "missing_fields", 400)

    limiter_key = (request.remote_addr, name.lower())
    wait = login_limiter.blocked_for(limiter_key)
    if wait:
        audit.log("login_blocked", level="warning", username=name[:80], retry_after=wait)
        return error("Zu viele Fehlversuche. Bitte später erneut versuchen.", "too_many_attempts", 429,
                     retry_after=wait)

    user = User.query.filter_by(username=name).first() \
        or User.query.filter(func.lower(User.username) == name.lower()).first()

    password_ok = check_password_hash(user.password_hash if user else _DUMMY_HASH, password[:PASSWORD_MAX])
    if not user or not password_ok:
        now_blocked = login_limiter.fail(limiter_key)
        audit.log("login_failed", level="warning", username=name[:80],
                  reason="unknown_user" if not user else "wrong_password", now_blocked=now_blocked)
        return error("Benutzername oder Passwort falsch.", "invalid_credentials", 401)

    login_limiter.reset(limiter_key)
    user.last_active_at = utcnow()
    db.session.commit()
    audit.log("login_success", user=user)

    token = issue_token(user)
    return jsonify({"access_token": token, "role": user.role, "user": user_json(user)}), 200
