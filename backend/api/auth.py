import hmac

from flask import Blueprint, current_app, jsonify, request
from sqlalchemy.exc import IntegrityError
from werkzeug.security import generate_password_hash, check_password_hash
from flask_jwt_extended import create_access_token, jwt_required, get_jwt_identity
from models import db, User, SchoolClass, DemoAccount, utcnow
from accounts import (end_all_sessions, find_login_account, is_demo_name, name_problem, name_taken,
                      normalize_name, password_problem)

bp = Blueprint("auth", __name__)

@bp.get("/auth/me")
@jwt_required()
def me():
    user_id = get_jwt_identity()          # Text, z. B. "3"
    # Konto zum Token laden

    user = db.session.get(User, int(user_id))
    
    
    # Konto inzwischen gelöscht -> 404

    if not user :
        return jsonify ({"error": "Benutzer nicht gefunden"}), 404

    # letzte Aktivität für das Lehrer-Dashboard
    user.last_active_at = utcnow()
    db.session.commit()

    # Profil als JSON: id, Name, Rolle, Klasse, Stadtname, Münzen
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


def client_ip():
    """IP der Besucherin für das Log: nginx setzt X-Real-IP, ohne nginx (lokal) die direkte Adresse."""
    ip = (request.headers.get("X-Real-IP") or request.remote_addr or "-").strip()
    return ip[:45]  # längste IPv6-Schreibweise; mehr ist kein gültiger Wert


def log_event(event, **fields):
    """Ein Anmelde-Ereignis ins Log (docker compose logs backend), z. B.
    auth.login_ok user=3 role=student ip=203.0.113.7. Nie Passwörter, Tokens, Codes oder Hashes."""
    fields["ip"] = client_ip()
    # %r: Zeilenumbrüche in Namen erscheinen als \n und können keine falschen Logzeilen erzeugen
    text = " ".join(f"{key}={value!r}" if isinstance(value, str) else f"{key}={value}"
                    for key, value in fields.items())
    current_app.logger.info("%s %s", event, text)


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
        log_event("auth.teacher_code_wrong")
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


def student_registration_mode():
    """"open", "class_code" oder "closed" (STUDENT_REGISTRATION, app.py)."""
    if current_app.config.get("STUDENT_REGISTRATION_CLOSED"):
        return "closed"
    return current_app.config.get("STUDENT_REGISTRATION") or "open"


@bp.get("/auth/config")
def config():
    """Was die Anmeldeseite vorab wissen muss: ob Schüler einen Klassencode brauchen."""
    return jsonify({"student_registration": student_registration_mode()})


@bp.post("/auth/register")
def register():
    data = request_data()

    # Rolle muss genau "student" oder "teacher" sein, sonst 400.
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
    elif student_registration_mode() == "closed" and not current_app.config.get("DEMO_SETUP"):
        return error_response("Die Registrierung für Schüler ist zurzeit geschlossen. "
                              "Vorhandene Konten können sich weiter anmelden.",
                              "student_registration_closed", 403)

    name = clean_text(data.get("name"))
    password = data.get("password") if isinstance(data.get("password"), str) else ""

    if name is None or clean_text(password) is None:
        return error_response("Ungültige Zeichen im Benutzernamen oder Passwort.", "invalid_chars", 400)

    # Name und Passwort dürfen nicht leer sein

    if not name or not password:
        return error_response("Bitte Benutzername und Passwort eingeben.", "fields_missing", 400)

    # neue Namen einheitlich speichern: ä als ein Zeichen, Leerzeichen innen einzeln (accounts.py)
    name = normalize_name(name)

    # öffentlicher Server: Regeln für neue Namen (3-32 sichtbare Zeichen, keine reservierten Namen)
    # und neue Passwörter (8-128 Zeichen, nicht zu verbreitet, ohne den Namen); accounts.py.
    # Vorhandene Konten sind davon nicht betroffen.
    problem = name_problem(name) or password_problem(password, name)
    if problem:
        return error_response(problem[1], problem[0], 400)

    # Schüler: Klassencode ist freiwillig. Ohne Code ein Konto ohne Klasse (class_id NULL),
    # ein falscher Code ist ein Fehler (kein Tippfehler wird stillschweigend übergangen).
    # Mit STUDENT_REGISTRATION=class_code ist der Klassencode Pflicht.
    school_class = None
    if role == "student":
        # Klassencode prüfen (Kleinschreibung und Leerzeichen am Rand zählen nicht)
        school_class, error = find_class(data.get("class_code"))
        if error:
            return error
        if not school_class and student_registration_mode() == "class_code":
            return error_response("Bitte gib den Klassencode ein, den du von deiner Lehrkraft bekommen hast.",
                                  "class_code_required", 400)

    # Namen auf ".demo" gehören den Demo-Konten (demo.py). Sonst könnte jemand ohne Code
    # "lehrkraft.demo" als Schüler belegen, und demo.py bräche ab. Vergleich wie bei reservierten
    # Namen (accounts.name_key): auch "Lehrkraft.DEMO" oder ".ｄｅｍｏ" in Vollbreite zählen.
    if is_demo_name(name) and not current_app.config.get("DEMO_SETUP"):
        return error_response("Benutzernamen mit .demo am Ende sind für die Demo reserviert.",
                              "name_reserved", 400)

    # Name schon vergeben (auch "lena" neben "Lena") -> 409

    if name_taken(name):
        return error_response("Benutzername bereits vergeben", "name_taken", 409)

    user = User(username=name, password_hash=generate_password_hash(password), role=role)

    if school_class:
        # Schüler gleich in die Klasse eintragen
        user.class_id = school_class.id

    user.last_active_at = utcnow()
    db.session.add(user)
    try:
        db.session.commit()
    except IntegrityError:
        # Zwei Registrierungen mit demselben Namen gleichzeitig: beide haben die Prüfung oben
        # bestanden, die Datenbank (UNIQUE) lässt nur eine durch. Die andere bekommt 409 statt 500.
        db.session.rollback()
        return error_response("Benutzername bereits vergeben", "name_taken", 409)

    log_event("auth.register", user=user.id, role=user.role, joined_class=bool(user.class_id))

    token = create_access_token(identity=str(user.id), additional_claims={"role": user.role, "name": user.username})

    return jsonify({"id": user.id, "username": user.username, "role": user.role, "class_id": user.class_id,
                    "access_token": token}), 201

@bp.post("/auth/login")
def login():
    data = request_data()

    # 1. Name und Passwort aus der Anfrage lesen
    name = clean_text(data.get("name"))
    password = data.get("password") if isinstance(data.get("password"), str) else ""
    if clean_text(password) is None:
        password = None

    if not name or not password:
        return error_response("Bitte Benutzername und Passwort eingeben.", "fields_missing", 400)

    # 2. Konto suchen: genauer Name, sonst ohne Groß- und Kleinschreibung, wenn eindeutig (accounts.py)
    user = find_login_account(name)

    # 3. Kein Konto oder falsches Passwort -> 401
    # (ohne Konto trotzdem einen Hash prüfen, damit beide Fälle gleich lange dauern)
    password_ok = check_password_hash(user.password_hash if user else DUMMY_PASSWORD_HASH, password)
    if not user or not password_ok:
        # Den eingegebenen Namen nur protokollieren, wenn er zu einem Konto gehört: Manche tippen das
        # Passwort ins Namensfeld, und das soll nicht im Log stehen. Bei einem Konto steht dessen Nummer
        # und gespeicherter Name im Log ("jemand hat es bei Lena versucht"), sonst nur <unbekannt>.
        if user:
            log_event("auth.login_failed", user=user.id, name=user.username[:40])
        else:
            log_event("auth.login_failed", name="<unbekannt>")
        return error_response("Benutzername oder Passwort stimmt nicht.", "credentials_wrong", 401)

    user.last_active_at = utcnow()
    db.session.commit()
    log_event("auth.login_ok", user=user.id, role=user.role)

    # 4. Token mit Rolle und Namen (account_still_matches in app.py prüft beides)
    token = create_access_token(identity=str(user.id), additional_claims={"role": user.role, "name": user.username})

    # 5. Antwort: Token und Rolle
    return {"access_token": token, "role": user.role}, 200


@bp.post("/auth/logout")
@jwt_required()
def logout():
    """Abmelden auf allen Geräten: alle bisher ausgestellten Tokens dieses Kontos gelten nicht mehr
    (session_cutoff). Das Frontend löscht danach sein eigenes Token.

    Ausnahme: die Demo-Konten von demo.py (Tabelle demo_accounts). Sie teilen sich alle, die die
    Einladung bekommen haben; ein Abmelden würde alle anderen gerade angemeldeten Personen mit
    abmelden. Dort vergisst nur dieser Browser sein Token."""
    user_id = int(get_jwt_identity())
    if db.session.get(DemoAccount, user_id):
        log_event("auth.logout", user=user_id, shared_demo=True)
        return jsonify({"ok": True}), 200
    end_all_sessions(user_id)
    try:
        db.session.commit()
    except IntegrityError:
        # zweites Abmelden genau gleichzeitig hat die Zeile schon angelegt: noch einmal als Änderung
        db.session.rollback()
        end_all_sessions(user_id)
        db.session.commit()
    log_event("auth.logout", user=user_id)
    return jsonify({"ok": True}), 200
