from flask import Blueprint, jsonify, request, current_app
from flask_jwt_extended import jwt_required, get_jwt, get_jwt_identity
from sqlalchemy import func

from models import db, User, Level, LevelProgress, LevelUnlock, BuildingType, BuildingInstance, utcnow
from citymap import get_city_map, MapUnavailable
from api.auth import find_class, error_response

bp = Blueprint("student", __name__)

CITY_NAME_MAX = 40


def completed_levels(user_id):
    return LevelProgress.query.filter(
        LevelProgress.user_id == user_id,
        LevelProgress.completed_at.isnot(None),
    ).count()


def current_student():
    if get_jwt().get("role") != "student":
        return None, (jsonify({"error": "Kein Zugriff"}), 403)
    user = db.session.get(User, int(get_jwt_identity()))
    if not user:
        return None, (jsonify({"error": "Benutzer nicht gefunden"}), 404)
    # letzte Aktivität für das Lehrer-Dashboard
    user.last_active_at = utcnow()
    db.session.commit()
    return user, None


def level_status(level, progress, previous_completed):
    # Status wird berechnet, nicht gespeichert (datenbank.md 4.2)
    if progress and progress.completed_at:
        return "completed"
    if progress and progress.code_passed_at:
        return "placement_pending"
    if progress:
        return "in_progress"
    if level.number == 1 or previous_completed:
        return "available"
    return "locked"


def progress_overview(user_id, levels):
    """Alles, was aus level_progress folgt: Status je Level, Module, offene Bezirke, aktuelles Level."""
    progress = {p.level_id: p for p in LevelProgress.query.filter_by(user_id=user_id)}

    statuses = {}
    previous_completed = True
    for level in levels:
        statuses[level.number] = level_status(level, progress.get(level.id), previous_completed)
        previous_completed = statuses[level.number] == "completed"

    # Module = Kapitel; solved = Code richtig, completed = alles platziert
    modules = []
    for chapter in sorted({level.chapter for level in levels}):
        in_chapter = [level for level in levels if level.chapter == chapter]
        modules.append({
            "chapter": chapter,
            "solved": sum(1 for level in in_chapter if level.id in progress and progress[level.id].code_passed_at),
            "completed": sum(1 for level in in_chapter if statuses[level.number] == "completed"),
            "total": len(in_chapter),
        })

    # Bezirk 1 ist immer offen, Bezirk k+1 öffnet sich nach komplettem Kapitel k
    last_chapter = max((m["chapter"] for m in modules), default=1)
    unlocked_zones = [1]
    for m in modules:
        if m["chapter"] < last_chapter and m["completed"] == m["total"]:
            unlocked_zones.append(m["chapter"] + 1)

    current_level = next((level.number for level in levels if statuses[level.number] != "completed"), None)

    return {
        "progress": progress,
        "statuses": statuses,
        "modules": modules,
        "unlocked_zones": unlocked_zones,
        "current_level": current_level,
        "completed": sum(1 for s in statuses.values() if s == "completed"),
    }


def build_state(user):
    """Kompletter Spielstand, Antwort von GET /state, pass und position."""
    levels = Level.query.order_by(Level.number).all()
    info = progress_overview(user.id, levels)
    types = {bt.code: bt for bt in BuildingType.query.all()}
    level_numbers = {level.id: level.number for level in levels}

    unlocks = LevelUnlock.query.order_by(LevelUnlock.building_code).all()
    unlocks_by_level = {}
    for unlock in unlocks:
        unlocks_by_level.setdefault(unlock.level_id, []).append({"code": unlock.building_code, "count": unlock.count})

    instances = BuildingInstance.query.filter_by(user_id=user.id).order_by(BuildingInstance.id).all()
    placed = [b for b in instances if b.tile_x is not None]

    def tiles(code):
        return types[code].width * types[code].height

    return {
        # class_id None: ohne Klasse registriert, das Frontend bietet dann "Klasse beitreten" an
        "user": {"id": user.id, "username": user.username, "city_name": user.city_name, "coins": user.coin_balance,
                 "class_id": user.class_id},
        "levels": [{
            "number": level.number,
            "title": level.title,
            "chapter": level.chapter,
            "week": level.python_week,
            "coin_reward": level.coin_reward,
            "status": info["statuses"][level.number],
            "attempts": info["progress"][level.id].attempts if level.id in info["progress"] else 0,
            "unlocks": unlocks_by_level.get(level.id, []),
        } for level in levels],
        "buildings": [{
            "id": b.id,
            "code": b.building_code,
            "level": level_numbers.get(b.level_id),
            "instance_number": b.instance_number,
            "x": b.tile_x,
            "y": b.tile_y,
        } for b in instances],
        "catalog": {bt.code: {"name": bt.name, "width": bt.width, "height": bt.height,
                              "requires_access": bt.requires_access} for bt in types.values()},
        "modules": info["modules"],
        "unlocked_zones": info["unlocked_zones"],
        "current_level": info["current_level"],
        "totals": {
            "levels_completed": info["completed"],
            "levels_total": len(levels),
            "objects_placed": len(placed),
            "objects_total": sum(u.count for u in unlocks),
            "tiles_placed": sum(tiles(b.building_code) for b in placed),
            "tiles_total": sum(u.count * tiles(u.building_code) for u in unlocks),
        },
    }


def open_level(user, number):
    """Level holen; gesperrte Level dürfen nicht bearbeitet werden (409)."""
    level = Level.query.filter_by(number=number).first()
    if not level:
        return None, (jsonify({"error": "Level nicht gefunden"}), 404)
    levels = Level.query.order_by(Level.number).all()
    if progress_overview(user.id, levels)["statuses"][number] == "locked":
        return None, (jsonify({"error": "Dieses Level ist noch gesperrt"}), 409)
    return level, None


def get_or_create_progress(user, level):
    progress = LevelProgress.query.filter_by(user_id=user.id, level_id=level.id).first()
    if not progress:
        progress = LevelProgress(user_id=user.id, level_id=level.id, attempts=0, hints_used=0, reward_claimed=False)
        db.session.add(progress)
    return progress


def create_instances(user, level):
    # unplatzierte Gebäude laut level_unlocks anlegen
    for unlock in LevelUnlock.query.filter_by(level_id=level.id).order_by(LevelUnlock.building_code).all():
        # instance_number läuft je Typ und Spieler weiter ("Wohnhaus #7")
        highest = db.session.query(func.max(BuildingInstance.instance_number)).filter(
            BuildingInstance.user_id == user.id,
            BuildingInstance.building_code == unlock.building_code,
        ).scalar() or 0
        for i in range(1, unlock.count + 1):
            db.session.add(BuildingInstance(user_id=user.id, building_code=unlock.building_code,
                                            level_id=level.id, instance_number=highest + i))


def update_completion(user_id, level_id):
    # Level ist erst abgeschlossen, wenn der Code stimmt und alle seine Gebäude stehen
    progress = LevelProgress.query.filter_by(user_id=user_id, level_id=level_id).first()
    if not progress or not progress.code_passed_at or progress.completed_at:
        return
    unplaced = BuildingInstance.query.filter_by(user_id=user_id, level_id=level_id, tile_x=None).count()
    if unplaced == 0:
        progress.completed_at = utcnow()


def is_int(value):
    # True/False sind in Python auch int, zählen hier aber nicht als Koordinate
    return isinstance(value, int) and not isinstance(value, bool)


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


@bp.post("/class")
@jwt_required()
def join_class():
    """Nachträglich einer Klasse beitreten, wenn bei der Registrierung kein Klassencode angegeben wurde.

    Wechseln geht nicht (V1): die Liste einer Lehrkraft soll sich nicht ohne ihr Wissen ändern.
    """
    user, error = current_student()
    if error:
        return error

    # zuerst: wer schon in einer Klasse ist, kann hier keine Klassencodes ausprobieren
    if user.class_id is not None:
        return error_response("Du bist schon in einer Klasse", "already_in_class", 409)

    data = request.get_json(silent=True)
    # wie bei der Registrierung: getrimmt, Groß-/Kleinschreibung egal, nur Text
    school_class, error = find_class(data.get("class_code") if isinstance(data, dict) else None)
    if error:
        return error
    if not school_class:
        return error_response("Bitte den Klassencode eingeben", "class_code_missing", 400)

    # nur eintragen, wenn noch keine Klasse gesetzt ist (zwei Anfragen gleichzeitig)
    joined = User.query.filter(User.id == user.id, User.class_id.is_(None)).update(
        {"class_id": school_class.id}, synchronize_session=False)
    db.session.commit()
    if not joined:
        return error_response("Du bist schon in einer Klasse", "already_in_class", 409)

    return jsonify({"class_id": school_class.id, "class_name": school_class.name}), 200


@bp.get("/state")
@jwt_required()
def state():
    user, error = current_student()
    if error:
        return error
    return jsonify(build_state(user)), 200


@bp.post("/levels/<int:number>/attempt")
@jwt_required()
def attempt_level(number):
    user, error = current_student()
    if error:
        return error

    level, error = open_level(user, number)
    if error:
        return error

    progress = get_or_create_progress(user, level)
    progress.attempts += 1
    db.session.commit()

    return jsonify({"attempts": progress.attempts}), 200


# der Python-Code wird im Browser geprüft (Pyodide, validator_key); der Server speichert nur das Ergebnis
@bp.post("/levels/<int:number>/pass")
@jwt_required()
def pass_level(number):
    user, error = current_student()
    if error:
        return error

    level, error = open_level(user, number)
    if error:
        return error

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        data = {}

    # Stadtname gibt es nur in Level 2, darf aber bei erneutem Bestehen geändert werden
    if number == 2 and data.get("city_name") is not None:
        city_name = data.get("city_name")
        if not isinstance(city_name, str) or not 1 <= len(city_name.strip()) <= CITY_NAME_MAX:
            return jsonify({"error": f"Der Stadtname muss 1 bis {CITY_NAME_MAX} Zeichen lang sein"}), 400
        user.city_name = city_name.strip()

    progress = get_or_create_progress(user, level)

    # erneutes Bestehen gibt keine Münzen und keine Gebäude ein zweites Mal
    if not progress.code_passed_at:
        progress.attempts += 1
        progress.code_passed_at = utcnow()
        if not progress.reward_claimed:
            user.coin_balance += level.coin_reward
            progress.reward_claimed = True
        create_instances(user, level)
        db.session.flush()
        update_completion(user.id, level.id)  # nur für Level ohne Gebäude relevant

    db.session.commit()
    return jsonify(build_state(user)), 200


@bp.put("/buildings/<int:building_id>/position")
@jwt_required()
def move_building(building_id):
    user, error = current_student()
    if error:
        return error

    # fremde Gebäude wie nicht vorhandene behandeln
    building = BuildingInstance.query.filter_by(id=building_id, user_id=user.id).first()
    if not building:
        return jsonify({"error": "Gebäude nicht gefunden"}), 404

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        data = {}
    x, y = data.get("x"), data.get("y")
    if not is_int(x) or not is_int(y):
        return jsonify({"error": "x und y müssen ganze Zahlen sein"}), 400

    try:
        city_map = get_city_map(current_app.config["CITY_MAP_PATH"])
    except MapUnavailable as e:
        return jsonify({"error": str(e)}), 503

    types = {bt.code: bt for bt in BuildingType.query.all()}
    levels = Level.query.order_by(Level.number).all()
    unlocked_zones = progress_overview(user.id, levels)["unlocked_zones"]

    # belegte Zellen der anderen eigenen Gebäude (das verschobene zählt nicht)
    occupied = {}
    others = BuildingInstance.query.filter(
        BuildingInstance.user_id == user.id,
        BuildingInstance.id != building.id,
        BuildingInstance.tile_x.isnot(None),
    ).all()
    for other in others:
        other_type = types[other.building_code]
        for dy in range(other_type.height):
            for dx in range(other_type.width):
                occupied[(other.tile_x + dx, other.tile_y + dy)] = other_type.name

    bt = types[building.building_code]
    ok, reason = city_map.check_position(x, y, bt.width, bt.height, bt.requires_access, unlocked_zones, occupied)
    if not ok:
        return jsonify({"error": reason}), 409

    building.tile_x = x
    building.tile_y = y
    db.session.flush()
    update_completion(user.id, building.level_id)
    db.session.commit()

    return jsonify(build_state(user)), 200
