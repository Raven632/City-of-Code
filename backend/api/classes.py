import secrets

from flask import Blueprint, g, jsonify, request
from sqlalchemy import func

import audit
from api.security import error, roles_required
from models import db, BuildingInstance, Level, LevelProgress, SchoolClass, User
from api.student import completed_levels

bp = Blueprint("classes", __name__)

ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
CLASS_NAME_MAX = 80


def generate_class_code():
    while True:
        code = "".join(secrets.choice(ALPHABET) for _ in range(6))

        if not SchoolClass.query.filter_by(class_code=code).first():
            return code


def visible_class(class_id):
    """Lehrkraft: nur eigene Klassen. Admin: alle. Sonst None.

    404 statt 403 bei fremden Klassen, damit fremde Klassen-IDs nicht erkennbar sind.
    """
    query = SchoolClass.query.filter_by(id=class_id)
    if g.user.role == "teacher":
        query = query.filter_by(teacher_id=g.user.id)
    return query.first()


def class_json(school_class, student_count, teacher_name=None):
    data = {"id": school_class.id, "name": school_class.name,
            "class_code": school_class.class_code, "student_count": student_count}
    if teacher_name is not None:
        data["teacher"] = teacher_name
    return data


def delete_students(student_ids):
    """Schüler*innen samt Spielstand löschen (Modelle haben kein Cascade). Ohne commit."""
    if not student_ids:
        return
    BuildingInstance.query.filter(BuildingInstance.user_id.in_(student_ids)).delete(synchronize_session=False)
    LevelProgress.query.filter(LevelProgress.user_id.in_(student_ids)).delete(synchronize_session=False)
    User.query.filter(User.id.in_(student_ids), User.role == "student").delete(synchronize_session=False)


@bp.post("/classes")
@roles_required("teacher")
def create_class():
    data = request.get_json(silent=True)
    name = data.get("name") if isinstance(data, dict) else None
    name = name.strip() if isinstance(name, str) else ""
    if not name or len(name) > CLASS_NAME_MAX:
        return error(f"Klassenname: 1-{CLASS_NAME_MAX} Zeichen.", "invalid_class_name", 400)

    # verhindert doppelte Klassen durch Doppelklick
    duplicate = SchoolClass.query.filter(SchoolClass.teacher_id == g.user.id,
                                         func.lower(SchoolClass.name) == name.lower()).first()
    if duplicate:
        return error("Klasse mit diesem Namen existiert bereits.", "class_exists", 409)

    school_class = SchoolClass(name=name, class_code=generate_class_code(), teacher_id=g.user.id)

    db.session.add(school_class)
    db.session.commit()
    audit.log("class_created", user=g.user, class_id=school_class.id, class_name=name)

    return jsonify(class_json(school_class, 0)), 201


@bp.get("/classes")
@roles_required("teacher", "admin")
def list_classes():
    counts = dict(db.session.query(User.class_id, func.count(User.id))
                  .filter(User.role == "student").group_by(User.class_id).all())

    if g.user.role == "teacher":
        classes = SchoolClass.query.filter_by(teacher_id=g.user.id).order_by(SchoolClass.name).all()
        return jsonify([class_json(c, counts.get(c.id, 0)) for c in classes]), 200

    teachers = dict(db.session.query(User.id, User.username).filter(User.role == "teacher").all())
    classes = SchoolClass.query.order_by(SchoolClass.name).all()
    return jsonify([class_json(c, counts.get(c.id, 0), teachers.get(c.teacher_id, "?")) for c in classes]), 200


@bp.delete("/classes/<int:class_id>")
@roles_required("teacher", "admin")
def delete_class(class_id):
    school_class = visible_class(class_id)
    if not school_class:
        return error("Klasse nicht gefunden.", "not_found", 404)

    student_ids = [s.id for s in User.query.filter_by(class_id=class_id, role="student").all()]
    name = school_class.name
    delete_students(student_ids)
    db.session.delete(school_class)
    db.session.commit()

    audit.log("class_deleted", level="warning", user=g.user, class_id=class_id, class_name=name,
              deleted_students=len(student_ids))
    return jsonify({"deleted": class_id, "deleted_students": len(student_ids)}), 200


@bp.get("/classes/<int:class_id>/students")
@roles_required("teacher", "admin")
def list_students(class_id):
    if not visible_class(class_id):
        return error("Klasse nicht gefunden.", "not_found", 404)

    students = User.query.filter_by(class_id=class_id, role="student").order_by(User.username).all()

    total = Level.query.count()

    # shortcut: eine Zählabfrage pro Schüler*in, reicht für Klassengröße ~30
    return jsonify([{"id": s.id, "name": s.username,
                     "progress": round(completed_levels(s.id) / total * 100) if total else 0,
                     "last_active_at": s.last_active_at.isoformat() if s.last_active_at else None}
                    for s in students]), 200


@bp.delete("/students/<int:student_id>")
@roles_required("teacher", "admin")
def delete_student(student_id):
    student = User.query.filter_by(id=student_id, role="student").first()
    # Lehrkraft: nur Schüler*innen aus eigenen Klassen (sonst 404, s. visible_class)
    if not student or (g.user.role == "teacher" and not (student.class_id and visible_class(student.class_id))):
        return error("Schüler*in nicht gefunden.", "not_found", 404)

    name, class_id = student.username, student.class_id
    delete_students([student.id])
    db.session.commit()

    audit.log("student_deleted", level="warning", user=g.user, student_id=student_id,
              student_name=name, class_id=class_id)
    return jsonify({"deleted": student_id}), 200
