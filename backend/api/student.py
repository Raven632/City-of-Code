from flask import Blueprint, jsonify, request
from flask_jwt_extended import jwt_required, get_current_user
from sqlalchemy.exc import IntegrityError

import audit
from models import db, BuildingInstance, BuildingType, Level, LevelProgress, LevelUnlock, utcnow

bp = Blueprint("student", __name__)

# Größe der Stadtkarte in Feldern (wie im Frontend, game/test-map.js)
MAP_SIZE = 40
CITY_NAME_MAX = 40


def completed_levels(user_id):
    return LevelProgress.query.filter(
        LevelProgress.user_id == user_id,
        LevelProgress.completed_at.isnot(None),
    ).count()


def current_student():
    # Rolle aus der Datenbank (get_current_user), nicht aus dem Token.
    # Gelöschte Benutzer kommen hier nicht an: dann antwortet JWT schon mit 401.
    user = get_current_user()
    if user.role != "student":
        audit.log("access_denied", level="warning", user=user, required=["student"])
        return None, (jsonify({"error": "Nur für Schüler*innen", "code": "forbidden"}), 403)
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


# --- Gebäude und Spielablauf ------------------------------------------------
# Code richtig (solve) -> Gebäude ohne Position -> platzieren (PATCH)
# -> alle Gebäude des Levels stehen -> Level abgeschlossen, nächstes ist offen.

def error(message, code, status):
    return jsonify({"error": message, "code": code}), status


def building_json(building):
    return {
        "id": building.id,
        "building_code": building.building_code,
        "level_id": building.level_id,
        "instance_number": building.instance_number,
        "tile_x": building.tile_x,
        "tile_y": building.tile_y,
    }


def create_missing_buildings(user, level):
    """Legt die Gebäude an, die das Level freischaltet. Schon vorhandene zählen mit."""
    for unlock in LevelUnlock.query.filter_by(level_id=level.id):
        owned = BuildingInstance.query.filter_by(user_id=user.id, building_code=unlock.building_code)
        missing = unlock.count - owned.filter_by(level_id=level.id).count()
        number = owned.count()
        for _ in range(missing):
            number += 1  # "Wohnhaus #2" folgt auf "Wohnhaus #1" aus einem früheren Level
            db.session.add(BuildingInstance(
                user_id=user.id, building_code=unlock.building_code, level_id=level.id, instance_number=number,
            ))


def complete_if_all_placed(user, level_id):
    """Schließt das Level ab, sobald der Code richtig war und alle Gebäude stehen. True, wenn gerade passiert."""
    progress = LevelProgress.query.filter_by(user_id=user.id, level_id=level_id).first()
    if not progress or not progress.code_passed_at or progress.completed_at:
        return False

    unplaced = BuildingInstance.query.filter_by(user_id=user.id, level_id=level_id, tile_x=None).count()
    if unplaced:
        return False

    progress.completed_at = utcnow()
    if not progress.reward_claimed:
        progress.reward_claimed = True
        user.coin_balance += db.session.get(Level, level_id).coin_reward
    return True


@bp.get("/buildings")
@jwt_required()
def buildings():
    user, denied = current_student()
    if denied:
        return denied

    owned = BuildingInstance.query.filter_by(user_id=user.id).order_by(BuildingInstance.id).all()
    columns = BuildingType.__table__.columns.keys()
    return jsonify({
        "buildings": [building_json(building) for building in owned],
        "building_types": [{name: getattr(row, name) for name in columns} for row in BuildingType.query.all()],
    }), 200


# shortcut: Der Server vertraut dem Browser, der den Code prüft (validators.py). Für den Prototyp genügt das.
@bp.post("/levels/<int:number>/solve")
@jwt_required()
def solve_level(number):
    user, denied = current_student()
    if denied:
        return denied

    level = Level.query.filter_by(number=number).first()
    if not level:
        return error("Level nicht gefunden", "level_not_found", 404)
    if number > completed_levels(user.id) + 1:
        return error("Vorheriges Level zuerst abschließen", "level_locked", 409)

    # Level 2: Der Name der Stadt kommt aus dem Code des Schülers.
    body = request.get_json(silent=True)
    city_name = body.get("city_name") if isinstance(body, dict) else None
    if number == 2 and city_name is not None:
        if not isinstance(city_name, str) or not 1 <= len(city_name.strip()) <= CITY_NAME_MAX:
            return error(f"Stadtname: 1-{CITY_NAME_MAX} Zeichen", "invalid_city_name", 400)
        user.city_name = city_name.strip()

    progress = LevelProgress.query.filter_by(user_id=user.id, level_id=level.id).first()
    if not progress:
        progress = LevelProgress(user_id=user.id, level_id=level.id, attempts=0)
        db.session.add(progress)
    if not progress.code_passed_at:
        progress.attempts += 1
        progress.code_passed_at = utcnow()

    try:
        create_missing_buildings(user, level)
        db.session.flush()
        completed = complete_if_all_placed(user, level.id)  # falls ein Level nichts freischaltet
        db.session.commit()
    except IntegrityError:
        # Doppelklick: Die andere Anfrage hat dieselben Zeilen schon angelegt.
        db.session.rollback()
        completed = False

    owned = BuildingInstance.query.filter_by(user_id=user.id, level_id=level.id).order_by(BuildingInstance.id)
    return jsonify({
        "level": number,
        "level_completed": completed,
        "buildings": [building_json(building) for building in owned],
    }), 200


def is_tile(value):
    return isinstance(value, int) and not isinstance(value, bool)


# Platzieren und Versetzen sind dasselbe: Das Gebäude bekommt eine (neue) Position.
# tile_x/tile_y = Ecke mit den kleinsten Koordinaten.
# shortcut: Gesperrte Stadtgebiete und Straßen prüft nur das Frontend, weil die Karte noch vorläufig ist.
@bp.patch("/buildings/<int:building_id>")
@jwt_required()
def place_building(building_id):
    user, denied = current_student()
    if denied:
        return denied

    # user_id im Filter: Fremde Gebäude gibt es für diesen Schüler nicht.
    building = BuildingInstance.query.filter_by(id=building_id, user_id=user.id).first()
    if not building:
        return error("Gebäude nicht gefunden", "building_not_found", 404)

    body = request.get_json(silent=True)
    body = body if isinstance(body, dict) else {}
    x, y = body.get("tile_x"), body.get("tile_y")
    if not is_tile(x) or not is_tile(y):
        return error("tile_x und tile_y müssen ganze Zahlen sein", "invalid_position", 400)

    types = {row.code: row for row in BuildingType.query.all()}
    size = types[building.building_code]
    if x < 0 or y < 0 or x + size.width > MAP_SIZE or y + size.height > MAP_SIZE:
        return error("Außerhalb der Karte", "outside_map", 409)

    others = BuildingInstance.query.filter(
        BuildingInstance.user_id == user.id,
        BuildingInstance.id != building.id,
        BuildingInstance.tile_x.isnot(None),
    )
    for other in others:
        taken = types[other.building_code]
        if (x < other.tile_x + taken.width and other.tile_x < x + size.width
                and y < other.tile_y + taken.height and other.tile_y < y + size.height):
            return error("Hier steht schon ein Gebäude", "tiles_occupied", 409)

    building.tile_x, building.tile_y = x, y
    db.session.flush()
    completed = complete_if_all_placed(user, building.level_id)
    db.session.commit()

    return jsonify({
        "building": building_json(building),
        "level_completed": completed,
        "coins": user.coin_balance,
    }), 200
