import secrets

from flask import Blueprint, jsonify, request
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity

from models import db, SchoolClass

bp = Blueprint("classes", __name__)

ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def generate_class_code():    
    while True:
        code = "".join(secrets.choice(ALPHABET) for _ in range(6))

        if  not SchoolClass.query.filter_by(class_code=code).first():
            return code



@bp.post("/classes")
@jwt_required()
def create_class():
    if get_jwt()["role"] != "teacher":
        return jsonify({"error": "Nur für Lehrkräfte"}), 403

    data = request.get_json(silent=True) or {}
    name = data.get("name")
    if not name:
        return jsonify({"error": "name erforderlich"}), 400
    
    school_class = SchoolClass(name=name, class_code=generate_class_code(), teacher_id=int(get_jwt_identity()))

    db.session.add(school_class)
    db.session.commit()

    return jsonify({"id": school_class.id, "name": school_class.name, "class_code": school_class.class_code}), 201


@bp.get("/classes")
@jwt_required()
def list_classes():
    if get_jwt()["role"] != "teacher":
        return jsonify({"error": "Nur für Lehrkräfte"}), 403

    classes = SchoolClass.query.filter_by(teacher_id=int(get_jwt_identity())).all()

    return jsonify([{"id": c.id, "name": c.name, "class_code": c.class_code} for c in classes]), 200

@bp.get("/classes/<int:class_id>/students")
@jwt_required()
def list_students(class_id):
    if get_jwt()["role"] != "teacher":
        return jsonify({"error": "Nur für Lehrkräfte"}), 403
    