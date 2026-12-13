from flask import Blueprint, jsonify, request
from sqlalchemy import func

import audit
from api.security import roles_required
from models import db, SchoolClass, User

bp = Blueprint("admin", __name__)

LOG_LIMIT_MAX = 1000


@bp.get("/logs")
@roles_required("admin")
def logs():
    try:
        limit = int(request.args.get("limit", 200))
    except ValueError:
        limit = 200
    limit = max(1, min(limit, LOG_LIMIT_MAX))

    entries = audit.read_logs(limit=limit,
                              event=request.args.get("event") or None,
                              level=request.args.get("level") or None)
    return jsonify(entries), 200


@bp.get("/teachers")
@roles_required("admin")
def teachers():
    class_counts = dict(db.session.query(SchoolClass.teacher_id, func.count(SchoolClass.id))
                        .group_by(SchoolClass.teacher_id).all())
    rows = User.query.filter_by(role="teacher").order_by(User.username).all()
    return jsonify([{
        "id": t.id,
        "name": t.username,
        "class_count": class_counts.get(t.id, 0),
        "created_at": t.created_at.isoformat() if t.created_at else None,
        "last_active_at": t.last_active_at.isoformat() if t.last_active_at else None,
    } for t in rows]), 200
