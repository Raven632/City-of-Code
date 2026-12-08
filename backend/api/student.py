from flask import Blueprint, jsonify
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity

from models import db, User, Level, LevelProgress

bp = Blueprint("student", __name__)


@bp.get("/city")
@jwt_required()
def city():
    if get_jwt()["role"] != "student":
        return jsonify({"error": "Nur für Schüler*innen"}), 403

    user = db.session.get(User, int(get_jwt_identity()))
    if not user:
        return jsonify({"error": "Benutzer nicht gefunden"}), 404

    completed = LevelProgress.query.filter(
        LevelProgress.user_id == user.id,
        LevelProgress.completed_at.isnot(None),
    ).count()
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
