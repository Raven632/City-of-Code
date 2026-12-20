import hmac

from flask import Blueprint, current_app, jsonify, request
from werkzeug.security import generate_password_hash, check_password_hash
from flask_jwt_extended import create_access_token, jwt_required, get_jwt_identity
from models import db, User, SchoolClass, utcnow

bp = Blueprint("auth", __name__)

@bp.get("/auth/me")
@jwt_required()
def me():
    user_id = get_jwt_identity()          # строка, например "3"
    # TODO 1: достать User по id

    user = db.session.get(User, int(user_id))
    
    
    #   подсказка: db.session.get(User, int(user_id))
    # TODO 2: если user нет (например, удалён после выдачи токена) -> 404

    if not user :
        return jsonify ({"error": "Benutzer nicht gefunden"}), 404

    # letzte Aktivität für das Lehrer-Dashboard
    user.last_active_at = utcnow()
    db.session.commit()

    # TODO 3: вернуть JSON: id, username, role, class_id, city_name, coin_balance
    return jsonify({"id": user.id, "username": user.username, "role": user.role, "class_id": user.class_id, "city_name": user.city_name, "coin_balance": user.coin_balance})


# Hash für unbekannte Namen: so dauert eine Anmeldung mit falschem Namen genauso lange
# wie eine mit falschem Passwort, und man kann vergebene Namen nicht an der Zeit erkennen.
DUMMY_PASSWORD_HASH = generate_password_hash("city-of-code-dummy")


def request_data():
    """JSON-Body als dict; alles andere (Liste, Text, kaputtes JSON) zählt als leer."""
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def clean_text(value):
    """Text aus der Anfrage, getrimmt. None, wenn er sich nicht als UTF-8 speichern lässt
    (einzelne Surrogate wie \\ud800 sind gültiges JSON, aber kein gültiger Text)."""
    text = value.strip() if isinstance(value, str) else ""
    try:
        text.encode("utf-8")
    except UnicodeEncodeError:
        return None
    return text


def error_response(message, code, status):
    """Fehler mit Text (Deutsch) und festem Kürzel, das das Frontend übersetzen kann."""
    return jsonify({"error": message, "code": code}), status


def check_access_code(given):
    """None, wenn der Zugangscode stimmt; sonst die Fehlerantwort.

    Prototyp: alle (Lehrkräfte und Schüler) registrieren sich mit einem gemeinsamen Code vom
    Team (ACCESS_CODE, app.py). Ohne Code auf dem Server ist die Registrierung für alle
    geschlossen; vorhandene Konten melden sich weiter an. Vergleich in konstanter Zeit.
    """
    expected = current_app.config.get("ACCESS_CODE") or ""
    if not expected:
        return error_response("Die Registrierung ist zurzeit geschlossen. "
                              "Vorhandene Konten können sich weiter anmelden.",
                              "registration_closed", 403)
    given = ("" if given is None else str(given)).strip()
    if not given:
        return error_response("Bitte den Zugangscode eingeben.", "access_code_missing", 400)
    # surrogatepass: auch Eingaben mit einzelnen Surrogaten lassen sich vergleichen (und passen nie)
    if not hmac.compare_digest(given.encode("utf-8", "surrogatepass"), expected.encode("utf-8", "surrogatepass")):
        return error_response("Der Zugangscode stimmt nicht. Groß- und Kleinschreibung zählt.",
                              "access_code_wrong", 403)
    return None


def find_class(value):
    """(Klasse, None) für einen gültigen Klassencode, (None, None) ohne Code,
    sonst (None, Fehlerantwort). Kleinschreibung und Leerzeichen am Rand zählen nicht."""
    if value is None:
        return None, None
    # ein Wert, der kein Text ist, ist ein falscher Code (nicht "kein Code")
    code = clean_text(value) if isinstance(value, str) else None
    if code == "":
        return None, None
    school_class = SchoolClass.query.filter_by(class_code=code.upper()).first() if code else None
    if not school_class:
        return None, error_response("Klassencode ungültig", "class_code_wrong", 404)
    return school_class, None


@bp.post("/auth/register")
def register():
    data = request_data()

    # Zuerst der Zugangscode (für beide Rollen), erst danach Klassencode und Namensprüfung:
    # ohne Code lässt sich nicht herausfinden, welche Namen oder Klassencodes es gibt.
    error = check_access_code(data.get("access_code"))
    if error:
        return error

    name = clean_text(data.get("name"))
    password = data.get("password") if isinstance(data.get("password"), str) else ""
    role = data.get("role")

    if name is None or clean_text(password) is None:
        return jsonify({"error": "Ungültige Zeichen im Benutzernamen oder Passwort"}), 400

    # TODO 1: если name или password пустые -> 400

    if not name or not password:
        return jsonify({"error": "name und password erforderlich"}), 400

    # öffentlicher Server: keine Riesennamen, keine Ein-Zeichen-Passwörter
    if len(name) > 32:
        return jsonify({"error": "Der Benutzername darf höchstens 32 Zeichen haben"}), 400
    if len(password) < 6:
        return jsonify({"error": "Das Passwort braucht mindestens 6 Zeichen"}), 400

    # TODO 2: если role не "student" и не "teacher" -> 400

    if role not in ("student", "teacher"):
        return jsonify({"error": "role muss student oder teacher sein"}), 400

    # Schüler: Klassencode ist freiwillig. Ohne Code ein Konto ohne Klasse (class_id NULL),
    # ein falscher Code ist ein Fehler (kein Tippfehler wird stillschweigend übergangen).
    school_class = None
    if role == "student":
        # TODO 4 (Kleinschreibung und Leerzeichen am Rand zählen nicht)
        school_class, error = find_class(data.get("class_code"))
        if error:
            return error

    # TODO 3: если User с таким username уже есть -> 409

    if User.query.filter_by(username=name).first():
        return jsonify({"error": "Benutzername bereits vergeben"}), 409

    user = User(username=name, password_hash=generate_password_hash(password), role=role)

    if school_class:
        # TODO 5
        user.class_id = school_class.id

    user.last_active_at = utcnow()
    db.session.add(user)
    db.session.commit()

    token = create_access_token(identity=str(user.id), additional_claims={"role": user.role, "name": user.username})

    return jsonify({"id": user.id, "username": user.username, "role": user.role, "class_id": user.class_id,
                    "access_token": token}), 201

@bp.post("/auth/login")
def login():
    data = request_data()

    # 1. достань name и password
    name = clean_text(data.get("name"))
    password = data.get("password") if isinstance(data.get("password"), str) else ""
    if clean_text(password) is None:
        password = None

    if not name or not password:
        return jsonify({"error": "name und password erforderlich"}), 400

    # 2. найди User по username
    user = User.query.filter_by(username=name).first()

    # 3. если user нет ИЛИ check_password_hash(user.password_hash, password) == False
    # (ohne Konto trotzdem einen Hash prüfen, damit beide Fälle gleich lange dauern)
    password_ok = check_password_hash(user.password_hash if user else DUMMY_PASSWORD_HASH, password)
    if not user or not password_ok:
        return jsonify({"error": "Benutzername oder Passwort falsch"}), 401

    user.last_active_at = utcnow()
    db.session.commit()

    # 4. token = create_access_token(identity=str(user.id), additional_claims={"role": user.role})
    token = create_access_token(identity=str(user.id), additional_claims={"role": user.role, "name": user.username})

    # 5. return {"access_token": token, "role": user.role}, 200
    return {"access_token": token, "role": user.role}, 200
    return {"access_token": token, "role": user.role}, 200