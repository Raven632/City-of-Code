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

# Endung der Demo-Konten (lehrkraft.demo, schueler.demo, stadt.demo); nur demo.py darf sie vergeben
DEMO_SUFFIX = ".demo"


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
    """None, wenn der Code für Lehrkräfte stimmt; sonst die Fehlerantwort.

    Nur Lehrkräfte brauchen diesen Code vom City-of-Code-Team (ACCESS_CODE, app.py);
    Schülerinnen und Schüler registrieren sich ohne Code. Ohne Code auf dem Server ist nur die
    Registrierung für Lehrkräfte geschlossen; vorhandene Konten melden sich weiter an.
    Vergleich in konstanter Zeit.
    """
    expected = current_app.config.get("ACCESS_CODE") or ""
    if not expected:
        return error_response("Die Registrierung für Lehrkräfte ist zurzeit geschlossen.",
                              "registration_closed", 403)
    given = ("" if given is None else str(given)).strip()
    if not given:
        return error_response("Bitte den Code für Lehrkräfte eingeben.", "access_code_missing", 400)
    # surrogatepass: auch Eingaben mit einzelnen Surrogaten lassen sich vergleichen (und passen nie)
    if not hmac.compare_digest(given.encode("utf-8", "surrogatepass"), expected.encode("utf-8", "surrogatepass")):
        return error_response("Der Code für Lehrkräfte stimmt nicht. Groß- und Kleinschreibung zählt.",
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

    # TODO 2: если role не "student" и не "teacher" -> 400
    # Die Rolle wird genau einmal gelesen und sofort geprüft. Die Prüfung des Codes für Lehrkräfte
    # hängt an genau diesem Wert: "Teacher" oder " teacher" sind keine Rolle und legen nichts an.
    role = data.get("role")
    if role not in ("student", "teacher"):
        return error_response("role muss student oder teacher sein", "role_invalid", 400)

    # Lehrkräfte: zuerst der Code vom Team, erst danach die Namensprüfung, damit sich ohne Code
    # nicht herausfinden lässt, welche Namen es gibt. Schüler registrieren sich ohne Code;
    # ein mitgeschicktes access_code wird bei ihnen nicht beachtet. Für Notfälle lässt sich
    # die Registrierung für Schüler auf dem Server schließen (STUDENT_REGISTRATION=closed, app.py).
    if role == "teacher":
        error = check_access_code(data.get("access_code"))
        if error:
            return error
    elif current_app.config.get("STUDENT_REGISTRATION_CLOSED") and not current_app.config.get("DEMO_SETUP"):
        return error_response("Die Registrierung für Schüler ist zurzeit geschlossen. "
                              "Vorhandene Konten können sich weiter anmelden.",
                              "student_registration_closed", 403)

    name = clean_text(data.get("name"))
    password = data.get("password") if isinstance(data.get("password"), str) else ""

    if name is None or clean_text(password) is None:
        return error_response("Ungültige Zeichen im Benutzernamen oder Passwort.", "invalid_chars", 400)

    # TODO 1: если name или password пустые -> 400

    if not name or not password:
        return error_response("Bitte Benutzername und Passwort eingeben.", "fields_missing", 400)

    # öffentlicher Server: keine Riesennamen, keine Ein-Zeichen-Passwörter
    if len(name) > 32:
        return error_response("Der Benutzername darf höchstens 32 Zeichen haben.", "name_too_long", 400)
    if len(password) < 6:
        return error_response("Das Passwort braucht mindestens 6 Zeichen.", "password_too_short", 400)

    # Schüler: Klassencode ist freiwillig. Ohne Code ein Konto ohne Klasse (class_id NULL),
    # ein falscher Code ist ein Fehler (kein Tippfehler wird stillschweigend übergangen).
    school_class = None
    if role == "student":
        # TODO 4 (Kleinschreibung und Leerzeichen am Rand zählen nicht)
        school_class, error = find_class(data.get("class_code"))
        if error:
            return error

    # Namen auf ".demo" gehören den Demo-Konten (demo.py). Sonst könnte jemand ohne Code
    # "lehrkraft.demo" als Schüler belegen, und demo.py bräche ab.
    if name.lower().endswith(DEMO_SUFFIX) and not current_app.config.get("DEMO_SETUP"):
        return error_response("Benutzernamen mit .demo am Ende sind für die Demo reserviert.",
                              "name_reserved", 400)

    # TODO 3: если User с таким username уже есть -> 409

    if User.query.filter_by(username=name).first():
        return error_response("Benutzername bereits vergeben", "name_taken", 409)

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
        return error_response("Bitte Benutzername und Passwort eingeben.", "fields_missing", 400)

    # 2. найди User по username
    user = User.query.filter_by(username=name).first()

    # 3. если user нет ИЛИ check_password_hash(user.password_hash, password) == False
    # (ohne Konto trotzdem einen Hash prüfen, damit beide Fälle gleich lange dauern)
    password_ok = check_password_hash(user.password_hash if user else DUMMY_PASSWORD_HASH, password)
    if not user or not password_ok:
        return error_response("Benutzername oder Passwort stimmt nicht.", "credentials_wrong", 401)

    user.last_active_at = utcnow()
    db.session.commit()

    # 4. token = create_access_token(identity=str(user.id), additional_claims={"role": user.role})
    token = create_access_token(identity=str(user.id), additional_claims={"role": user.role, "name": user.username})

    # 5. return {"access_token": token, "role": user.role}, 200
    return {"access_token": token, "role": user.role}, 200
    return {"access_token": token, "role": user.role}, 200