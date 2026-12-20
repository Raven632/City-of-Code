import csv
import io
import secrets
from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from flask import Blueprint, Response, jsonify, request
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity
from sqlalchemy import func

from models import db, SchoolClass, User, Level, BuildingInstance, utcnow
from api.student import progress_overview

bp = Blueprint("classes", __name__)

ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

# öffentlicher Server: kein endloses Anlegen von Klassen mit Riesennamen
CLASS_NAME_MAX = 80
CLASSES_PER_TEACHER = 30

CSV_HEADER = ["Name", "Variablen", "Bedingungen", "Schleifen", "Funktionen", "Level", "Fortschritt (%)", "Zuletzt aktiv"]

try:
    LOCAL_TZ = ZoneInfo("Europe/Berlin")
except ZoneInfoNotFoundError:
    LOCAL_TZ = timezone.utc  # Windows ohne Paket tzdata


def generate_class_code():
    while True:
        code = "".join(secrets.choice(ALPHABET) for _ in range(6))

        if  not SchoolClass.query.filter_by(class_code=code).first():
            return code


def current_teacher():
    if get_jwt().get("role") != "teacher":
        return None, (jsonify({"error": "Kein Zugriff"}), 403)
    teacher = db.session.get(User, int(get_jwt_identity()))
    if not teacher:
        return None, (jsonify({"error": "Benutzer nicht gefunden"}), 404)
    teacher.last_active_at = utcnow()
    db.session.commit()
    return teacher, None


def as_utc(dt):
    # SQLite speichert ohne Zeitzone; alle Zeitstempel sind UTC (datenbank.md 4.8)
    if dt is not None and dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def own_class(teacher, class_id):
    # nur eigene Klassen; 404 statt 403, damit fremde Klassen-IDs nicht erkennbar sind
    return SchoolClass.query.filter_by(id=class_id, teacher_id=teacher.id).first()


def student_rows(school_class):
    """Fortschritt aller Schüler*innen einer Klasse (Dashboard und CSV)."""
    levels = Level.query.order_by(Level.number).all()
    total = len(levels)
    weeks = {level.number: level.python_week for level in levels}
    students = (User.query.filter_by(class_id=school_class.id, role="student")
                .order_by(func.lower(User.username)).all())

    # shortcut: einige Abfragen pro Schüler*in, reicht für Klassengröße ~30
    rows = []
    for s in students:
        info = progress_overview(s.id, levels)
        level = info["current_level"] or total  # alles fertig -> letztes Level
        last_active = as_utc(s.last_active_at)
        rows.append({
            "id": s.id,
            "name": s.username,
            "level": level,
            "completed": info["completed"],
            "progress": round(info["completed"] / total * 100) if total else 0,
            "week": weeks.get(level),
            "last_active_at": last_active.isoformat() if last_active else None,
            "modules": [{"chapter": m["chapter"], "solved": m["solved"], "total": m["total"]}
                        for m in info["modules"]],
            "objects_placed": BuildingInstance.query.filter(
                BuildingInstance.user_id == s.id,
                BuildingInstance.tile_x.isnot(None),
            ).count(),
        })
    return rows


def local_time(iso):
    # "13.12.2026 10:42" in deutscher Ortszeit
    if not iso:
        return "nie"
    return datetime.fromisoformat(iso).astimezone(LOCAL_TZ).strftime("%d.%m.%Y %H:%M")


def csv_text(value):
    # Formel-Einschleusung in Excel verhindern (z. B. Benutzername "=HYPERLINK(...)")
    return "'" + value if value[:1] in ("=", "+", "-", "@") else value


@bp.post("/classes")
@jwt_required()
def create_class():
    teacher, error = current_teacher()
    if error:
        return error

    data = request.get_json(silent=True) or {}
    name = data.get("name")
    if not isinstance(name, str) or not name.strip():
        return jsonify({"error": "name erforderlich"}), 400
    name = name.strip()
    if len(name) > CLASS_NAME_MAX:
        return jsonify({"error": f"Der Klassenname darf höchstens {CLASS_NAME_MAX} Zeichen haben"}), 400
    if SchoolClass.query.filter_by(teacher_id=teacher.id).count() >= CLASSES_PER_TEACHER:
        return jsonify({"error": f"Höchstens {CLASSES_PER_TEACHER} Klassen pro Lehrkraft"}), 400

    school_class = SchoolClass(name=name, class_code=generate_class_code(), teacher_id=teacher.id)

    db.session.add(school_class)
    db.session.commit()

    return jsonify({"id": school_class.id, "name": school_class.name, "class_code": school_class.class_code}), 201


@bp.get("/classes")
@jwt_required()
def list_classes():
    teacher, error = current_teacher()
    if error:
        return error

    classes = SchoolClass.query.filter_by(teacher_id=teacher.id).order_by(SchoolClass.id).all()

    return jsonify([{
        "id": c.id,
        "name": c.name,
        "class_code": c.class_code,
        "student_count": User.query.filter_by(class_id=c.id, role="student").count(),
    } for c in classes]), 200


@bp.get("/classes/<int:class_id>/students")
@jwt_required()
def list_students(class_id):
    teacher, error = current_teacher()
    if error:
        return error

    school_class = own_class(teacher, class_id)
    if not school_class:
        return jsonify({"error": "Klasse nicht gefunden"}), 404

    return jsonify(student_rows(school_class)), 200


@bp.delete("/classes/<int:class_id>")
@jwt_required()
def delete_class(class_id):
    """Klasse löschen. Die Schülerkonten bleiben mit Fortschritt und Stadt bestehen, nur ohne Klasse.

    {"class_code": ...} im Body ist Pflicht: SQLite vergibt die ID einer gelöschten Klasse neu. Ein Tab mit
    veralteter Liste würde sonst die neue Klasse mit derselben ID löschen; so bekommt er 404.
    """
    teacher, error = current_teacher()
    if error:
        return error

    data = request.get_json(silent=True)
    code = str(data.get("class_code") or "").strip().upper() if isinstance(data, dict) else ""
    if not code:
        return jsonify({"error": "Klassencode fehlt"}), 400
    school_class = own_class(teacher, class_id)
    if not school_class or school_class.class_code != code:
        return jsonify({"error": "Klasse nicht gefunden"}), 404

    # eine Transaktion: erst alle Konten lösen (auch fremde Rollen), dann die Klasse löschen
    unlinked = (User.query.filter_by(class_id=school_class.id)
                .update({User.class_id: None}, synchronize_session=False))
    db.session.delete(school_class)
    db.session.commit()

    # Der Code ist danach frei. Wiederverwendet wird er nur, wenn generate_class_code ihn zufällig
    # neu zieht: 32^6 ≈ 1,07 Mrd. Möglichkeiten, also praktisch nie.
    return jsonify({"id": class_id, "unlinked_students": unlinked}), 200


@bp.get("/classes/<int:class_id>/export.csv")
@jwt_required()
def export_csv(class_id):
    teacher, error = current_teacher()
    if error:
        return error

    school_class = own_class(teacher, class_id)
    if not school_class:
        return jsonify({"error": "Klasse nicht gefunden"}), 404

    # Semikolon, weil deutsches Excel das Komma als Dezimalzeichen nutzt
    out = io.StringIO()
    writer = csv.writer(out, delimiter=";")
    writer.writerow(CSV_HEADER)
    for row in student_rows(school_class):
        writer.writerow(
            [csv_text(row["name"])]
            + [f"{m['solved']}/{m['total']}" for m in row["modules"]]
            + [row["level"], row["progress"], local_time(row["last_active_at"])]
        )

    # BOM vorne, damit Excel die Datei als UTF-8 erkennt (Umlaute)
    return Response(
        "﻿" + out.getvalue(),
        content_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="klasse_{school_class.class_code}.csv"'},
    )
