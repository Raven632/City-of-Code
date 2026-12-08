from flask import Blueprint, jsonify
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity

from models import db, User, Level, LevelProgress, utcnow

bp = Blueprint("student", __name__)


def completed_levels(user_id):
    return LevelProgress.query.filter(
        LevelProgress.user_id == user_id,
        LevelProgress.completed_at.isnot(None),
    ).count()


def current_student():
    if get_jwt()["role"] != "student":
        return None, (jsonify({"error": "Nur für Schüler*innen"}), 403)
    user = db.session.get(User, int(get_jwt_identity()))
    if not user:
        return None, (jsonify({"error": "Benutzer nicht gefunden"}), 404)
    return user, None


@bp.get("/city")
@jwt_required()
def city():
    user, error = current_student()
    if error:
        return error

    completed = completed_levels(user.id)
    total = Level.query.count()

    return jsonify({
        "name": user.city_name or "City of Code",
        "level": min(completed + 1, total),
        "progress": round(completed / total * 100) if total else 0,
        # shortcut: Bewohner gibt es erst mit Gebäuden, bis dahin 0
        "residents": 0,
        "coins": user.coin_balance,
        "completedMissions": completed,
        "totalMissions": total,
    }), 200


# shortcut: der Server prüft den Python-Code noch nicht (validator_key), für den Prototyp genügt der Aufruf
@bp.post("/levels/<int:number>/complete")
@jwt_required()
def complete_level(number):
    user, error = current_student()
    if error:
        return error

    level = Level.query.filter_by(number=number).first()
    if not level:
        return jsonify({"error": "Level nicht gefunden"}), 404

    # Level dürfen nicht übersprungen werden
    if number > completed_levels(user.id) + 1:
        return jsonify({"error": "Vorheriges Level zuerst abschließen"}), 409

    progress = LevelProgress.query.filter_by(user_id=user.id, level_id=level.id).first()
    if not progress:
        progress = LevelProgress(user_id=user.id, level_id=level.id, attempts=0)
        db.session.add(progress)

    # erneutes Abschließen gibt keine Münzen ein zweites Mal
    if not progress.completed_at:
        now = utcnow()
        progress.attempts += 1
        progress.code_passed_at = progress.code_passed_at or now
        progress.completed_at = now
        progress.reward_claimed = True
        user.coin_balance += level.coin_reward
        db.session.commit()

    return jsonify({"level": number, "coins": user.coin_balance}), 200
