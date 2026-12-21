"""API-Tests mit eigener SQLite-Datei und kleiner Testkarte.

Start im Ordner backend:  venv/Scripts/python.exe -m pytest
"""
import json
import os

import pytest
from werkzeug.security import generate_password_hash

from app import create_app
from citymap import CityMap, MapUnavailable, get_city_map
from models import db, User, SchoolClass, Level, LevelProgress, BuildingInstance, utcnow

# Code vom Team, nur für die Registrierung von Lehrkräften (ACCESS_CODE)
TEST_ACCESS_CODE = "team-code-2027"

# ---------- Testkarte (gleiches Format wie city.tmj, nur klein) ----------
#
#   x:  0..11 Bezirk 1 | 12..17 Bezirk 2 | 18..20 Bezirk 3 | 21..23 Bezirk 4
#   y = 5:  Straße (Access, kein Bauland)
#   y = 11: ausserhalb jedes Bezirks
#   x < 3 und y < 3: Wasser
#   (8, 8): Blocked (obwohl Buildable)

W, H = 24, 12
ROAD_Y = 5
TYPES = ["grass", "water", "road", "buildable", "blocked", "access", "zone_1", "zone_2", "zone_3", "zone_4"]


def is_water(x, y):
    return x < 3 and y < 3


def zone(x, y):
    if y == 11:
        return None
    if x < 12:
        return "zone_1"
    if x < 18:
        return "zone_2"
    if x < 21:
        return "zone_3"
    return "zone_4"


def make_map(firstgid=1):
    gid = {t: firstgid + i for i, t in enumerate(TYPES)}

    def layer(name, cell):
        data = []
        for y in range(H):
            for x in range(W):
                t = cell(x, y)
                data.append(gid[t] if t else 0)
        return {"type": "tilelayer", "name": name, "width": W, "height": H,
                "x": 0, "y": 0, "opacity": 1, "visible": True, "data": data}

    return {
        "type": "map", "orientation": "isometric", "renderorder": "right-down",
        "width": W, "height": H, "tilewidth": 64, "tileheight": 32, "infinite": False,
        "properties": [{"name": "start_x", "type": "int", "value": 4},
                       {"name": "start_y", "type": "int", "value": 4}],
        "tilesets": [{
            "firstgid": firstgid, "name": "tiles", "image": "tiles.png",
            "tilewidth": 64, "tileheight": 32, "tilecount": len(TYPES), "columns": len(TYPES),
            "tiles": [{"id": i, "properties": [{"name": "type", "type": "string", "value": t}]}
                      for i, t in enumerate(TYPES)],
        }],
        "layers": [
            layer("Ground", lambda x, y: "water" if is_water(x, y) else "grass"),
            layer("Water", lambda x, y: None),
            layer("Roads", lambda x, y: "road" if y == ROAD_Y else None),
            layer("Buildable", lambda x, y: None if y == ROAD_Y or is_water(x, y) else "buildable"),
            layer("Blocked", lambda x, y: "blocked" if (x, y) == (8, 8) else None),
            layer("Access", lambda x, y: "access" if y == ROAD_Y else None),
            layer("Zones", zone),
        ],
    }


# ---------- Fixtures ----------

@pytest.fixture
def env(tmp_path, monkeypatch):
    map_path = tmp_path / "city.tmj"
    map_path.write_text(json.dumps(make_map()), encoding="utf-8")
    # muss vor create_app gesetzt sein
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{(tmp_path / 'test.db').as_posix()}")
    monkeypatch.setenv("CITY_MAP_PATH", str(map_path))
    monkeypatch.setenv("JWT_SECRET_KEY", "test-secret-mit-mindestens-32-zeichen")
    monkeypatch.setenv("ACCESS_CODE", TEST_ACCESS_CODE)
    # ein TEACHER_CODE aus der Umgebung des Rechners soll die Tests nicht beeinflussen
    monkeypatch.delenv("TEACHER_CODE", raising=False)
    monkeypatch.delenv("STUDENT_REGISTRATION", raising=False)
    return tmp_path


def close(app):
    with app.app_context():
        db.session.remove()
        db.engine.dispose()


@pytest.fixture
def app(env):
    app = create_app()
    app.config["TESTING"] = True
    yield app
    close(app)


@pytest.fixture
def client(app):
    return app.test_client()


def auth(token):
    return {"Authorization": f"Bearer {token}"}


UNSET = object()


def register(client, name, role="student", class_code=None, password="Bauamt-am-Fluss-7", access_code=UNSET):
    """Ohne access_code: Lehrkräfte schicken den richtigen Code mit, Schüler gar keinen."""
    body = {"name": name, "password": password, "role": role, "class_code": class_code}
    if access_code is UNSET:
        if role == "teacher":
            body["access_code"] = TEST_ACCESS_CODE
    else:
        body["access_code"] = access_code
    return client.post("/api/auth/register", json=body)


def login(client, name, password="Bauamt-am-Fluss-7"):
    return client.post("/api/auth/login", json={"name": name, "password": password})


@pytest.fixture
def teacher(client):
    return register(client, "frau_schmidt", role="teacher").get_json()["access_token"]


@pytest.fixture
def school_class(client, teacher):
    response = client.post("/api/teacher/classes", json={"name": "HBFI 12"}, headers=auth(teacher))
    assert response.status_code == 201
    return response.get_json()


@pytest.fixture
def student(client, school_class):
    return register(client, "Khalil", class_code=school_class["class_code"]).get_json()["access_token"]


# ---------- Hilfen für den Spielablauf ----------

def get_state(client, token):
    response = client.get("/api/student/state", headers=auth(token))
    assert response.status_code == 200
    return response.get_json()


def pass_level(client, token, number, **body):
    return client.post(f"/api/student/levels/{number}/pass", json=body, headers=auth(token))


def place(client, token, building_id, x, y):
    return client.put(f"/api/student/buildings/{building_id}/position", json={"x": x, "y": y}, headers=auth(token))


def unplaced(state, level):
    return [b for b in state["buildings"] if b["level"] == level and b["x"] is None]


def play_level(client, token, number, x, y, **body):
    """Level bestehen und sein (einziges) Gebäude an (x, y) setzen."""
    response = pass_level(client, token, number, **body)
    assert response.status_code == 200, response.get_json()
    building = unplaced(response.get_json(), number)[0]
    response = place(client, token, building["id"], x, y)
    assert response.status_code == 200, response.get_json()
    return response.get_json()


def status(state, number):
    return state["levels"][number - 1]["status"]


# Positionen für Kapitel 1 in Bezirk 1, alle direkt an der Straße (bzw. Ortsschild ohne Zugang)
CHAPTER_1 = [(1, 4, 2), (2, 10, 8), (3, 7, 3), (4, 0, 6)]


# ---------- Anmeldung ----------

def test_register_with_valid_class_code(client, app, school_class):
    response = register(client, "Mia", class_code=school_class["class_code"])
    assert response.status_code == 201
    data = response.get_json()
    assert data["role"] == "student" and data["access_token"]
    with app.app_context():
        assert User.query.filter_by(username="Mia").first().class_id == school_class["id"]


def test_register_invalid_class_code_creates_no_user(client, app, school_class):
    with app.app_context():
        before = User.query.count()
    response = register(client, "Mia", class_code="FALSCH")
    assert response.status_code == 404
    assert response.get_json()["error"] == "Klassencode ungültig"
    with app.app_context():
        assert User.query.count() == before
        assert User.query.filter_by(username="Mia").first() is None
    assert login(client, "Mia").status_code == 401


def test_login(client, student):
    response = login(client, "Khalil")
    assert response.status_code == 200
    assert response.get_json()["role"] == "student"
    assert response.get_json()["access_token"]
    assert login(client, "Khalil", password="falsch").status_code == 401


def test_auth_errors_carry_codes(client, student):
    # jeder Fehler der Anmeldung und Registrierung hat ein Kürzel, damit das Frontend ihn übersetzt
    # (vorher kamen diese Texte nur auf Deutsch und erschienen so auch auf der englischen Seite)
    cases = [
        (login(client, "Khalil", password="falsch"), 401, "credentials_wrong"),
        (login(client, "niemand_xyz", password="falsch"), 401, "credentials_wrong"),
        (login(client, "", password=""), 400, "fields_missing"),
        (login(client, "Khalil", password=""), 400, "fields_missing"),
        (register(client, "", password="Bauamt-am-Fluss-7"), 400, "fields_missing"),
        (register(client, "Mia", password=""), 400, "fields_missing"),
        (register(client, "x" * 33), 400, "name_too_long"),
        (register(client, "Mia", password="abc12"), 400, "password_too_short"),
        (client.post("/api/auth/register", json={"name": "Mia", "password": "Bauamt-am-Fluss-7", "role": "admin"}),
         400, "role_invalid"),
    ]
    for response, status, code in cases:
        assert response.status_code == status, code
        data = response.get_json()
        assert data["code"] == code
        # der deutsche Text bleibt für ältere Clients; ganze Sätze enden mit Punkt
        assert data["error"]
    assert login(client, "Khalil", password="falsch").get_json()["error"] == "Benutzername oder Passwort stimmt nicht."
    assert register(client, "Mia", password="abc12").get_json()["error"] == "Das Passwort braucht mindestens 8 Zeichen."
    body = '{"name":"a\\ud800","password":"Bauamt-am-Fluss-7","role":"student"}'
    assert raw_post(client, "/api/auth/register", body).get_json()["code"] == "invalid_chars"
    # 32 Zeichen (Name) und 8 Zeichen (Passwort) sind noch erlaubt
    assert register(client, "y" * 32, password="Zug-4711").status_code == 201


# ---------- Registrierung: Lehrkräfte mit dem Code vom Team, Schüler ohne Code ----------

def test_student_registers_without_any_code(client, app):
    # weder Code vom Team noch Klassencode: ein Konto ohne Klasse
    response = client.post("/api/auth/register", json={"name": "Mia", "password": "Bauamt-am-Fluss-7", "role": "student"})
    assert response.status_code == 201
    data = response.get_json()
    assert data["role"] == "student" and data["class_id"] is None and data["access_token"]
    assert login(client, "Mia").status_code == 200
    # vergebener Name: 409 wie bisher, mit Kürzel für die Übersetzung im Frontend
    response = register(client, "Mia")
    assert response.status_code == 409
    assert response.get_json() == {"error": "Benutzername bereits vergeben", "code": "name_taken"}


def test_student_access_code_is_ignored(client, school_class):
    # ein mitgeschickter Code (falsch, richtig, leer, kein Text) ändert für Schüler nichts
    for name, code in (("Mia", "falsch"), ("Ben", TEST_ACCESS_CODE), ("Lea", ""), ("Tom", 2027), ("Ida", None)):
        response = register(client, name, class_code=school_class["class_code"], access_code=code)
        assert response.status_code == 201, name
        assert response.get_json()["class_id"] == school_class["id"]


def test_teacher_register_with_access_code(client, app):
    response = register(client, "frau_schmidt", role="teacher")
    assert response.status_code == 201
    assert response.get_json()["role"] == "teacher"
    # Leerzeichen am Rand (beim Kopieren) zählen nicht
    response = register(client, "herr_meier", role="teacher", access_code=f"  {TEST_ACCESS_CODE} ")
    assert response.status_code == 201
    token = login(client, "herr_meier").get_json()["access_token"]
    assert client.get("/api/teacher/classes", headers=auth(token)).status_code == 200


def test_teacher_without_or_with_wrong_access_code(client, app):
    with app.app_context():
        before = User.query.count()
    missing = [{"access_code": code} for code in (None, "", "   ")] + [{}]
    for extra in missing:
        body = {"name": "neu", "password": "Bauamt-am-Fluss-7", "role": "teacher", **extra}
        response = client.post("/api/auth/register", json=body)
        assert response.status_code == 400, extra
        assert response.get_json() == {"error": "Bitte den Code für Lehrkräfte eingeben.",
                                        "code": "access_code_missing"}
    # auch Umlaute, Zahlen und fast richtige Codes (Groß-/Kleinschreibung zählt)
    for code in ("falsch", TEST_ACCESS_CODE.upper(), TEST_ACCESS_CODE + "x", "Zugänge-2027", 2027):
        response = register(client, "neu", role="teacher", access_code=code)
        assert response.status_code == 403, code
        assert response.get_json() == {"error": "Der Code für Lehrkräfte stimmt nicht. "
                                                "Groß- und Kleinschreibung zählt.",
                                       "code": "access_code_wrong"}
    with app.app_context():
        assert User.query.count() == before
    assert login(client, "neu").status_code == 401


ODD_ROLES = ["Teacher", " teacher", "teacher ", "TEACHER", ["teacher"], {"teacher": 1}, None, "", 1, True,
             "teacher\u0000", "t\u0435acher", UNSET]


@pytest.mark.parametrize("role", ODD_ROLES, ids=repr)
@pytest.mark.parametrize("code", [UNSET, TEST_ACCESS_CODE], ids=["ohne_code", "mit_code"])
def test_only_exact_roles_create_accounts(client, app, role, code):
    # Code für Lehrkräfte und Rolle hängen am selben Wert: was nicht genau "student" oder "teacher"
    # ist, legt nie ein Konto an, auch nicht mit dem richtigen Code
    body = {"name": "neu", "password": "Bauamt-am-Fluss-7"}
    if role is not UNSET:
        body["role"] = role
    if code is not UNSET:
        body["access_code"] = code
    with app.app_context():
        before = User.query.count()
    response = client.post("/api/auth/register", json=body)
    assert response.status_code == 400
    assert response.get_json()["error"] == "role muss student oder teacher sein"
    with app.app_context():
        assert User.query.count() == before


def test_demo_names_are_reserved(client, app, school_class):
    # Namen auf ".demo" vergibt nur demo.py; sonst ließe sich demo.py ohne Code blockieren
    for name, role in (("lehrkraft.demo", "student"), ("schueler.demo", "student"), ("Stadt.DEMO", "student"),
                       ("irgendwer.demo", "student"), ("lehrkraft.demo", "teacher"), ("Stadt.DEMÖ", "student")):
        response = register(client, name, role=role, class_code=school_class["class_code"] if role == "student" else None)
        assert response.status_code == 400, name
        assert response.get_json()["code"] == "name_reserved"
    # beim Lehrkraft-Weg zählt zuerst der Code
    assert register(client, "lehrkraft.demo", role="teacher", access_code="falsch").get_json()["code"] == "access_code_wrong"
    with app.app_context():
        assert User.query.filter(User.username.ilike("%.demo")).count() == 0
    # ".demo" mitten im Namen ist erlaubt
    assert register(client, "demo.mia").status_code == 201


@pytest.mark.parametrize("value, closed", [("closed", True), (" Closed ", True), ("", False), ("open", False)])
def test_student_registration_switch(env, monkeypatch, value, closed):
    monkeypatch.setenv("STUDENT_REGISTRATION", value)
    app = create_app()
    try:
        assert app.config["STUDENT_REGISTRATION_CLOSED"] is closed
        client = app.test_client()
        with app.app_context():
            db.create_all()
        response = register(client, "Mia")
        if closed:
            assert response.status_code == 403
            assert response.get_json()["code"] == "student_registration_closed"
            with app.app_context():
                assert User.query.filter_by(username="Mia").first() is None
        else:
            assert response.status_code == 201
        # Lehrkräfte mit Code und vorhandene Konten sind davon nicht betroffen
        assert register(client, "frau_schmidt", role="teacher").status_code == 201
        assert login(client, "frau_schmidt").status_code == 200
    finally:
        close(app)


@pytest.mark.parametrize("value, closed, logged", [
    ("closed", True, "Die Registrierung für Schüler ist geschlossen"),
    ("zu", False, "STUDENT_REGISTRATION='zu' wird ignoriert"),
    ("geschlossen", False, "STUDENT_REGISTRATION='geschlossen' wird ignoriert"),
    ("", False, None),
    ("   ", False, None),
])
def test_student_registration_switch_is_logged(env, monkeypatch, caplog, value, closed, logged):
    # ein Tippfehler im Notschalter fällt im Log auf; ist er zu, steht das genau einmal im Log
    monkeypatch.setenv("STUDENT_REGISTRATION", value)
    with caplog.at_level("WARNING"):
        app = create_app()
    try:
        assert app.config["STUDENT_REGISTRATION_CLOSED"] is closed
        lines = [r.getMessage() for r in caplog.records if "STUDENT_REGISTRATION" in r.getMessage()]
        if logged:
            assert len(lines) == 1 and logged in lines[0]
        else:
            assert lines == []
    finally:
        close(app)


def test_teacher_code_checked_before_name(client, student, teacher):
    # auf dem Weg für Lehrkräfte lässt sich ohne Code nicht herausfinden, ob ein Name vergeben ist
    for name in ("frau_schmidt", "Khalil", "niemand_xyz"):
        response = register(client, name, role="teacher", access_code="falsch")
        assert response.status_code == 403, name
        assert response.get_json()["code"] == "access_code_wrong"
        response = register(client, name, role="teacher", access_code=None)
        assert response.status_code == 400, name
        assert response.get_json()["code"] == "access_code_missing"
    assert register(client, "frau_schmidt", role="teacher").status_code == 409


@pytest.mark.parametrize("value", [None, "", "   "])
def test_teacher_registration_closed_without_server_code(env, monkeypatch, value):
    for name in ("ACCESS_CODE", "TEACHER_CODE"):
        if value is None:
            monkeypatch.delenv(name, raising=False)
        else:
            monkeypatch.setenv(name, value)
    app = create_app()
    try:
        assert app.config["ACCESS_CODE"] == ""
        client = app.test_client()
        with app.app_context():
            lehrer = User(username="herr_mueller", password_hash=generate_password_hash("Bauamt-am-Fluss-7"), role="teacher")
            db.session.add(lehrer)
            db.session.flush()
            school_class = SchoolClass(name="HBFI 12", class_code="AB12CD", teacher_id=lehrer.id)
            db.session.add(school_class)
            db.session.commit()
            class_id = school_class.id
        # Lehrkräfte: geschlossen, egal welcher Code und ob der Name vergeben ist
        for name, code in (("neu", None), ("neu", ""), ("neu", TEST_ACCESS_CODE), ("neu", "irgendwas"),
                           ("herr_mueller", TEST_ACCESS_CODE)):
            response = register(client, name, role="teacher", access_code=code)
            assert response.status_code == 403, code
            assert response.get_json() == {"error": "Die Registrierung für Lehrkräfte ist zurzeit geschlossen.",
                                           "code": "registration_closed"}
        with app.app_context():
            assert User.query.count() == 1
        # Schüler registrieren sich weiter, mit und ohne Klassencode
        response = register(client, "Mia", class_code="ab12cd")
        assert response.status_code == 201
        assert response.get_json()["class_id"] == class_id
        assert register(client, "Ben").status_code == 201
        assert register(client, "Lea", class_code="ZZZZZZ").status_code == 404
        # vorhandene Konten melden sich weiter an
        assert login(client, "herr_mueller").status_code == 200
    finally:
        close(app)


def test_teacher_code_is_read_as_fallback(env, monkeypatch):
    # ältere .env mit TEACHER_CODE: gilt weiter als Code für Lehrkräfte
    monkeypatch.delenv("ACCESS_CODE", raising=False)
    monkeypatch.setenv("TEACHER_CODE", " alter-code-2026 ")
    app = create_app()
    try:
        assert app.config["ACCESS_CODE"] == "alter-code-2026"
        client = app.test_client()
        assert register(client, "frau_schmidt", role="teacher", access_code="alter-code-2026").status_code == 201
        assert register(client, "herr_meier", role="teacher", access_code=TEST_ACCESS_CODE).status_code == 403
        assert register(client, "Mia").status_code == 201
    finally:
        close(app)
    # ist ACCESS_CODE gesetzt, zählt nur er
    monkeypatch.setenv("ACCESS_CODE", TEST_ACCESS_CODE)
    app = create_app()
    try:
        assert app.config["ACCESS_CODE"] == TEST_ACCESS_CODE
        client = app.test_client()
        assert register(client, "Lea", role="teacher", access_code="alter-code-2026").status_code == 403
        assert register(client, "Lea", role="teacher").status_code == 201
    finally:
        close(app)


def raw_post(client, path, body):
    # Body genau so senden, wie er hier steht (z. B. mit \\ud800, das json.dumps nicht erzeugt)
    return client.post(path, data=body, content_type="application/json")


def test_access_code_with_lone_surrogate_is_wrong_not_500(client, app):
    for code in ("\\ud800abc", TEST_ACCESS_CODE + "\\udfff"):
        body = '{"name":"t_sur","password":"Bauamt-am-Fluss-7","role":"teacher","access_code":"%s"}' % code
        response = raw_post(client, "/api/auth/register", body)
        assert response.status_code == 403, code
        assert response.get_json()["code"] == "access_code_wrong"
    with app.app_context():
        assert User.query.filter_by(username="t_sur").first() is None


@pytest.mark.parametrize("variable", ["ACCESS_CODE", "TEACHER_CODE"])
@pytest.mark.parametrize("value", ["1", "kurz-123", "team code 2027", "team_code_2027", "Zugänge-2027"])
def test_weak_access_code_keeps_teacher_registration_closed(env, monkeypatch, value, variable):
    monkeypatch.delenv("ACCESS_CODE", raising=False)
    monkeypatch.setenv(variable, value)
    app = create_app()
    try:
        assert app.config["ACCESS_CODE"] == ""
        client = app.test_client()
        response = register(client, "neu", role="teacher", access_code=value)
        assert response.status_code == 403
        assert response.get_json()["code"] == "registration_closed"
        # Schüler sind davon nicht betroffen
        assert register(client, "Mia").status_code == 201
    finally:
        close(app)


def test_student_without_class_code(client, app, teacher, school_class):
    # Klassencode ist freiwillig: ohne Code ein Konto ohne Klasse, das normal spielen kann
    for name, class_code in (("Mia", None), ("Ben", ""), ("Lea", "   ")):
        response = register(client, name, class_code=class_code)
        assert response.status_code == 201, name
        assert response.get_json()["class_id"] is None
    token = login(client, "Mia").get_json()["access_token"]
    me = client.get("/api/auth/me", headers=auth(token)).get_json()
    assert me["class_id"] is None and me["role"] == "student"
    state = get_state(client, token)
    assert status(state, 1) == "available"
    play_level(client, token, 1, *CHAPTER_1[0][1:])
    assert status(get_state(client, token), 1) == "completed"
    assert client.get("/api/student/city", headers=auth(token)).status_code == 200
    # Lehrkräfte sehen Schüler ohne Klasse nirgends; Tabelle und CSV laufen weiter
    classes = client.get("/api/teacher/classes", headers=auth(teacher)).get_json()
    assert classes[0]["student_count"] == 0
    rows = client.get(f"/api/teacher/classes/{school_class['id']}/students", headers=auth(teacher)).get_json()
    assert rows == []
    response = client.get(f"/api/teacher/classes/{school_class['id']}/export.csv", headers=auth(teacher))
    assert response.status_code == 200
    assert "Mia" not in response.get_data(as_text=True)
    with app.app_context():
        assert User.query.filter_by(username="Mia").one().class_id is None


def join_class(client, token, class_code):
    return client.post("/api/student/class", json={"class_code": class_code}, headers=auth(token))


def test_join_class_later(client, app, teacher, school_class):
    # ohne Klassencode registriert, schon gespielt, dann mit dem Code der Lehrkraft beitreten
    token = register(client, "Mia").get_json()["access_token"]
    play_level(client, token, 1, *CHAPTER_1[0][1:])
    assert get_state(client, token)["user"]["class_id"] is None
    with app.app_context():
        db.session.query(User).filter_by(username="Mia").update({"last_active_at": None})
        db.session.commit()

    # klein geschrieben und mit Leerzeichen wie bei der Registrierung
    response = join_class(client, token, f"  {school_class['class_code'].lower()} ")
    assert response.status_code == 200
    assert response.get_json() == {"class_id": school_class["id"], "class_name": "HBFI 12"}
    assert get_state(client, token)["user"]["class_id"] == school_class["id"]
    assert client.get("/api/auth/me", headers=auth(token)).get_json()["class_id"] == school_class["id"]
    with app.app_context():
        assert User.query.filter_by(username="Mia").one().last_active_at is not None

    # die Lehrkraft sieht Mia mit ihrem bisherigen Fortschritt in Liste und CSV
    classes = client.get("/api/teacher/classes", headers=auth(teacher)).get_json()
    assert classes[0]["student_count"] == 1
    rows = client.get(f"/api/teacher/classes/{school_class['id']}/students", headers=auth(teacher)).get_json()
    assert [(row["name"], row["completed"], row["objects_placed"]) for row in rows] == [("Mia", 1, 1)]
    response = client.get(f"/api/teacher/classes/{school_class['id']}/export.csv", headers=auth(teacher))
    lines = response.get_data().decode("utf-8-sig").splitlines()
    assert len(lines) == 2
    assert lines[1].startswith("Mia;1/4;0/6;0/4;0/6;2;5;")


def test_join_class_wrong_or_missing_code(client, app, school_class):
    token = register(client, "Mia").get_json()["access_token"]
    for code in ("FALSCH", school_class["class_code"] + "X"):
        response = join_class(client, token, code)
        assert response.status_code == 404, code
        assert response.get_json() == {"error": "Klassencode ungültig", "code": "class_code_wrong"}
    # ein Klassencode, der kein Text ist, ist ein falscher Code
    for code in ([school_class["class_code"]], {"a": 1}, 12, True, "\ud800"):
        response = client.post("/api/student/class", data=json.dumps({"class_code": code}),
                               content_type="application/json", headers=auth(token))
        assert response.status_code == 404, code
        assert response.get_json()["code"] == "class_code_wrong"
    # kein Code: eigene Meldung
    for code in (None, "", "   "):
        response = join_class(client, token, code)
        assert response.status_code == 400, code
        assert response.get_json()["code"] == "class_code_missing"
    for body in ("[1,2,3]", '"hello"', "null", "kein json"):
        response = client.post("/api/student/class", data=body, content_type="application/json", headers=auth(token))
        assert response.status_code == 400, body
    with app.app_context():
        assert User.query.filter_by(username="Mia").one().class_id is None


def test_join_class_only_once(client, app, student, school_class):
    # schon in einer Klasse (bei der Registrierung): kein Wechsel, auch nicht mit falschem Code
    other_teacher = register(client, "herr_meier", role="teacher").get_json()["access_token"]
    other = client.post("/api/teacher/classes", json={"name": "BFI 11"}, headers=auth(other_teacher)).get_json()
    for code in (other["class_code"], school_class["class_code"], "FALSCH"):
        response = join_class(client, student, code)
        assert response.status_code == 409, code
        assert response.get_json()["code"] == "already_in_class"
    # nachträglich beigetreten: ebenfalls kein Wechsel
    token = register(client, "Mia").get_json()["access_token"]
    assert join_class(client, token, school_class["class_code"]).status_code == 200
    assert join_class(client, token, other["class_code"]).status_code == 409
    with app.app_context():
        assert User.query.filter_by(username="Khalil").one().class_id == school_class["id"]
        assert User.query.filter_by(username="Mia").one().class_id == school_class["id"]
    assert client.get(f"/api/teacher/classes/{other['id']}/students", headers=auth(other_teacher)).get_json() == []


def test_join_class_is_for_students_only(client, app, teacher, school_class):
    response = join_class(client, teacher, school_class["class_code"])
    assert response.status_code == 403
    assert response.get_json() == {"error": "Kein Zugriff"}
    assert client.post("/api/student/class", json={"class_code": school_class["class_code"]}).status_code == 401
    with app.app_context():
        assert User.query.filter_by(username="frau_schmidt").one().class_id is None


def test_student_with_wrong_class_code_gets_404(client, app, school_class):
    # ein Tippfehler im Klassencode wird gemeldet, nicht stillschweigend übergangen
    for class_code in ("FALSCH", school_class["class_code"] + "X"):
        response = register(client, "Mia", class_code=class_code)
        assert response.status_code == 404
        assert response.get_json() == {"error": "Klassencode ungültig", "code": "class_code_wrong"}
    with app.app_context():
        assert User.query.filter_by(username="Mia").first() is None


def test_student_class_code_checked_before_name(client, student, school_class):
    # ohne gültigen Klassencode verrät die Antwort nicht, ob der Name vergeben ist
    for name in ("Khalil", "niemand_xyz"):
        response = register(client, name, class_code="ZZZZZZ")
        assert response.status_code == 404, name
        assert response.get_json()["error"] == "Klassencode ungültig"
    # mit gültigem Code (auch klein geschrieben, mit Leerzeichen) kommt die Namensprüfung
    code = school_class["class_code"]
    assert register(client, "Khalil", class_code=code).status_code == 409
    assert register(client, "Mia", class_code=f" {code.lower()} ").status_code == 201


def test_auth_rejects_odd_bodies_without_500(client, school_class):
    for path in ("/api/auth/register", "/api/auth/login"):
        for body in ("[1,2,3]", '"hello"', "1", "null", "kein json"):
            response = raw_post(client, path, body)
            assert response.status_code == 400, (path, body)
    # ein Klassencode, der kein Text ist, ist ein falscher Code (nicht "kein Code")
    for code in (["AB12CD"], {"a": 1}, 12, "\ud800"):
        response = client.post("/api/auth/register", data=json.dumps({
            "name": "Mia", "password": "Bauamt-am-Fluss-7", "role": "student",
            "class_code": code}), content_type="application/json")
        assert response.status_code == 404, code
    body = ('{"name":"a\\ud800","password":"Bauamt-am-Fluss-7","role":"student","class_code":"%s"}'
            % school_class["class_code"])
    response = raw_post(client, "/api/auth/register", body)
    assert response.status_code == 400
    assert "Ungültige Zeichen" in response.get_json()["error"]
    body = '{"name":"a\\ud800","password":"Bauamt-am-Fluss-7"}'
    assert raw_post(client, "/api/auth/login", body).status_code in (400, 401)


def test_login_checks_a_hash_for_unknown_names(client, monkeypatch):
    # gleiche Arbeit für unbekannte Namen wie für falsche Passwörter (keine Namenssuche über die Zeit)
    import api.auth as auth_module
    calls = []
    real = auth_module.check_password_hash
    monkeypatch.setattr(auth_module, "check_password_hash", lambda h, p: calls.append(h) or real(h, p))
    assert login(client, "niemand_xyz", password="falsch").status_code == 401
    assert calls == [auth_module.DUMMY_PASSWORD_HASH]


def test_teachers_ignore_class_code(client, app, school_class):
    # Lehrkräfte treten keiner Klasse bei, auch wenn ein Klassencode mitkommt
    for name, code in (("herr_meier", school_class["class_code"]), ("frau_wolf", "FALSCH")):
        response = register(client, name, role="teacher", class_code=code)
        assert response.status_code == 201, name
        assert response.get_json()["class_id"] is None


def test_roles_are_separated(client, teacher, student, school_class):
    for path in ["/api/student/state", "/api/student/city"]:
        response = client.get(path, headers=auth(teacher))
        assert response.status_code == 403
        assert response.get_json() == {"error": "Kein Zugriff"}
    response = pass_level(client, teacher, 1)
    assert response.status_code == 403

    for path in ["/api/teacher/classes", f"/api/teacher/classes/{school_class['id']}/students",
                 f"/api/teacher/classes/{school_class['id']}/export.csv"]:
        response = client.get(path, headers=auth(student))
        assert response.status_code == 403
        assert response.get_json() == {"error": "Kein Zugriff"}


# ---------- Spielstand ----------

def test_fresh_student_state(client, student):
    state = get_state(client, student)
    assert state["user"]["username"] == "Khalil"
    assert state["user"]["coins"] == 0
    assert state["user"]["city_name"] is None
    assert state["unlocked_zones"] == [1]
    assert state["current_level"] == 1
    assert len(state["levels"]) == 20
    assert status(state, 1) == "available"
    assert all(level["status"] == "locked" for level in state["levels"][1:])
    assert state["levels"][0] == {"number": 1, "title": "Systemstart", "chapter": 1, "week": 1, "coin_reward": 25,
                                  "status": "available", "attempts": 0, "unlocks": [{"code": "bauamt", "count": 1}]}
    assert state["levels"][10]["unlocks"] == [{"code": "wohnhaus", "count": 9}, {"code": "wohnkomplex", "count": 1}]
    assert state["buildings"] == []
    assert len(state["catalog"]) == 20
    assert state["catalog"]["bauamt"] == {"name": "Bauamt", "width": 3, "height": 3, "requires_access": True}
    assert state["catalog"]["ortsschild"]["requires_access"] is False
    assert state["catalog"]["stadtpark"]["requires_access"] is False
    assert state["catalog"]["buergerbuero"]["name"] == "Bürgerbüro"
    assert [(m["chapter"], m["solved"], m["total"]) for m in state["modules"]] == [(1, 0, 4), (2, 0, 6), (3, 0, 4), (4, 0, 6)]
    assert state["totals"] == {"levels_completed": 0, "levels_total": 20, "objects_placed": 0, "objects_total": 30,
                               "tiles_placed": 0, "tiles_total": 310}


def test_umlauts_are_not_escaped(client, student):
    body = client.get("/api/student/state", headers=auth(student)).get_data(as_text=True)
    assert "Bürgerbüro" in body


def test_pass_level_1_unlocks_unplaced_building(client, student):
    response = pass_level(client, student, 1)
    assert response.status_code == 200
    state = response.get_json()
    assert status(state, 1) == "placement_pending"
    assert status(state, 2) == "locked"
    assert state["levels"][0]["attempts"] == 1
    assert state["user"]["coins"] == 25
    assert state["current_level"] == 1
    assert len(state["buildings"]) == 1
    building = state["buildings"][0]
    assert building["code"] == "bauamt" and building["level"] == 1 and building["instance_number"] == 1
    assert building["x"] is None and building["y"] is None
    assert state["modules"][0]["solved"] == 1 and state["modules"][0]["completed"] == 0


def test_attempts_are_counted(client, student):
    for expected in (1, 2):
        response = client.post("/api/student/levels/1/attempt", headers=auth(student))
        assert response.status_code == 200
        assert response.get_json() == {"attempts": expected}
    assert status(get_state(client, student), 1) == "in_progress"
    state = pass_level(client, student, 1).get_json()
    assert state["levels"][0]["attempts"] == 3
    assert client.post("/api/student/levels/3/attempt", headers=auth(student)).status_code == 409


def test_locked_level_pass_returns_409(client, student):
    assert pass_level(client, student, 3).status_code == 409
    # Level 1 bestanden, aber noch nicht platziert -> Level 2 bleibt gesperrt
    pass_level(client, student, 1)
    response = pass_level(client, student, 2, city_name="Nova City")
    assert response.status_code == 409
    assert response.get_json()["error"]
    assert pass_level(client, student, 99).status_code == 404


def test_repass_is_idempotent(client, student):
    pass_level(client, student, 1)
    state = pass_level(client, student, 1).get_json()
    assert state["user"]["coins"] == 25
    assert len(state["buildings"]) == 1
    assert state["levels"][0]["attempts"] == 1
    # auch nach dem Platzieren gibt es nichts doppelt
    place(client, student, state["buildings"][0]["id"], 4, 2)
    state = pass_level(client, student, 1).get_json()
    assert state["user"]["coins"] == 25
    assert len(state["buildings"]) == 1
    assert status(state, 1) == "completed"


# ---------- Platzierung ----------

def test_placement_rules(client, student):
    state = pass_level(client, student, 1).get_json()
    bauamt = state["buildings"][0]["id"]

    def reason(x, y, building_id=bauamt):
        response = place(client, student, building_id, x, y)
        assert response.status_code == 409
        return response.get_json()["error"]

    assert reason(22, 0) == "Liegt außerhalb der Karte"        # 22 + 3 > 24
    assert reason(-1, 0) == "Liegt außerhalb der Karte"
    assert reason(0, 0) == "Hier ist Wasser"
    assert reason(4, 4) == "Hier ist kein Bauland"            # reicht auf die Straße
    assert reason(13, 1) == "Dieser Bezirk ist noch gesperrt"  # Bezirk 2
    assert reason(4, 0) == "Braucht Zugang zu einer Straße oder einem Weg"

    response = place(client, student, bauamt, "4", 2)
    assert response.status_code == 400
    response = place(client, student, bauamt, True, 2)
    assert response.status_code == 400

    # gültig: direkt über der Straße
    response = place(client, student, bauamt, 4, 2)
    assert response.status_code == 200
    state = response.get_json()
    assert state["buildings"][0]["x"] == 4 and state["buildings"][0]["y"] == 2
    assert status(state, 1) == "completed"
    assert status(state, 2) == "available"
    assert state["current_level"] == 2
    assert state["totals"]["objects_placed"] == 1
    assert state["totals"]["tiles_placed"] == 9
    assert state["user"]["coins"] == 25

    # Ortsschild (1x1, ohne Zugang)
    state = pass_level(client, student, 2, city_name="Nova City").get_json()
    schild = unplaced(state, 2)[0]["id"]
    assert reason(5, 3, schild) == "Überlappt mit Bauamt"
    assert reason(8, 8, schild) == "Hier ist kein Bauland"        # Blocked hat Vorrang
    assert reason(4, 11, schild) == "Liegt außerhalb der Bezirke"
    assert reason(19, 8, schild) == "Dieser Bezirk ist noch gesperrt"  # Bezirk 3
    assert place(client, student, schild, 10, 8).status_code == 200  # weit weg von der Straße, braucht keinen Zugang

    # Verschieben: das Gebäude selbst zählt nicht als Hindernis
    response = place(client, student, bauamt, 5, 2)
    assert response.status_code == 200
    state = response.get_json()
    assert status(state, 1) == "completed"
    assert status(state, 2) == "completed"


def test_foreign_building_returns_404(client, student, school_class):
    state = pass_level(client, student, 1).get_json()
    other = register(client, "Mia", class_code=school_class["class_code"]).get_json()["access_token"]
    response = place(client, other, state["buildings"][0]["id"], 4, 2)
    assert response.status_code == 404
    assert place(client, student, 9999, 4, 2).status_code == 404


def test_missing_map_returns_503(client, student, env):
    state = pass_level(client, student, 1).get_json()
    (env / "city.tmj").unlink()
    response = place(client, student, state["buildings"][0]["id"], 4, 2)
    assert response.status_code == 503
    assert "Stadtkarte" in response.get_json()["error"]
    # der restliche Spielstand funktioniert weiter
    assert get_state(client, student)["buildings"][0]["x"] is None


def test_city_map_respects_firstgid_and_flip_flags():
    data = make_map(firstgid=7)
    # GID mit gesetztem Spiegel-Bit muss trotzdem erkannt werden
    roads = next(layer for layer in data["layers"] if layer["name"] == "Roads")
    roads["data"][ROAD_Y * W] |= 0x80000000
    city_map = CityMap(data)
    assert (city_map.width, city_map.height) == (W, H)
    assert city_map.type_at("Roads", 0, ROAD_Y) == "road"
    assert city_map.type_at("Ground", 0, 0) == "water"
    assert city_map.zone_at(13, 0) == 2
    assert city_map.check_position(4, 2, 3, 3, True, [1], {}) == (True, "")
    assert city_map.check_position(4, 0, 3, 3, False, [1], {}) == (True, "")


def test_city_map_cache_reloads_changed_file(tmp_path):
    path = tmp_path / "city.tmj"
    path.write_text(json.dumps(make_map()), encoding="utf-8")
    first = get_city_map(str(path))
    assert get_city_map(str(path)) is first  # aus dem Cache

    data = make_map()
    data["width"], data["height"] = 2, 2
    data["layers"] = [{"type": "tilelayer", "name": "Ground", "data": [1, 1, 1, 1]}]
    path.write_text(json.dumps(data), encoding="utf-8")
    stat = path.stat()
    os.utime(path, (stat.st_atime, stat.st_mtime + 10))
    assert get_city_map(str(path)).width == 2

    path.write_text("{kaputt", encoding="utf-8")
    os.utime(path, (stat.st_atime, stat.st_mtime + 20))
    with pytest.raises(MapUnavailable):
        get_city_map(str(path))


# ---------- Stadtname, Level 11, Module, Bezirke ----------

def test_level_2_city_name(client, student):
    play_level(client, student, 1, 4, 2)

    response = pass_level(client, student, 2, city_name="x" * 41)
    assert response.status_code == 400
    assert pass_level(client, student, 2, city_name="   ").status_code == 400

    state = pass_level(client, student, 2, city_name="  Nova City  ").get_json()
    assert state["user"]["city_name"] == "Nova City"
    assert state["user"]["coins"] == 50

    # erneutes Bestehen ändert nur den Namen
    state = pass_level(client, student, 2, city_name="Neo Bärlin").get_json()
    assert state["user"]["city_name"] == "Neo Bärlin"
    assert state["user"]["coins"] == 50
    assert len(unplaced(state, 2)) == 1

    # in anderen Leveln wird city_name ignoriert
    state = pass_level(client, student, 1, city_name="Anders").get_json()
    assert state["user"]["city_name"] == "Neo Bärlin"


def test_level_11_creates_houses_with_continuing_numbers(client, app, student):
    # Level 1-10 direkt in der Datenbank abschliessen; Wohnhaus #1 stammt aus Level 3
    with app.app_context():
        user = User.query.filter_by(username="Khalil").first()
        now = utcnow()
        for level in Level.query.filter(Level.number <= 10):
            db.session.add(LevelProgress(user_id=user.id, level_id=level.id, attempts=1, hints_used=0,
                                         reward_claimed=True, code_passed_at=now, completed_at=now))
        level_3 = Level.query.filter_by(number=3).first()
        db.session.add(BuildingInstance(user_id=user.id, building_code="wohnhaus", level_id=level_3.id,
                                        instance_number=1, tile_x=7, tile_y=3))
        db.session.commit()

    state = get_state(client, student)
    assert state["current_level"] == 11
    assert state["unlocked_zones"] == [1, 2, 3]

    response = pass_level(client, student, 11)
    assert response.status_code == 200
    state = response.get_json()
    new = unplaced(state, 11)
    houses = sorted(b["instance_number"] for b in new if b["code"] == "wohnhaus")
    complexes = [b["instance_number"] for b in new if b["code"] == "wohnkomplex"]
    assert houses == list(range(2, 11))
    assert complexes == [1]
    assert status(state, 11) == "placement_pending"

    # Teilfortschritt: ein Haus platziert, Level bleibt offen
    response = place(client, student, new[0]["id"], 13, 6)
    assert response.status_code == 200
    assert status(response.get_json(), 11) == "placement_pending"


def test_module_counts(client, student):
    play_level(client, student, 1, 4, 2)
    state = pass_level(client, student, 2, city_name="Nova City").get_json()
    assert state["modules"][0] == {"chapter": 1, "solved": 2, "completed": 1, "total": 4}
    assert state["totals"]["levels_completed"] == 1


def test_zone_2_unlocks_after_chapter_1(client, student):
    for number, x, y in CHAPTER_1[:3]:
        state = play_level(client, student, number, x, y)
    assert state["unlocked_zones"] == [1]

    number, x, y = CHAPTER_1[3]
    state = play_level(client, student, number, x, y)
    assert state["unlocked_zones"] == [1, 2]
    assert state["modules"][0] == {"chapter": 1, "solved": 4, "completed": 4, "total": 4}
    assert state["current_level"] == 5
    assert state["user"]["coins"] == 100

    # Stromstation (Level 5) in Bezirk 2
    state = play_level(client, student, 5, 13, 6)
    assert status(state, 5) == "completed"
    assert state["totals"]["objects_placed"] == 5


# ---------- Lehrkraft ----------

def test_teacher_dashboard_and_csv(client, teacher, student, school_class):
    play_level(client, student, 1, 4, 2)
    pass_level(client, student, 2, city_name="Nova City")
    register(client, "=Formel", class_code=school_class["class_code"])

    classes = client.get("/api/teacher/classes", headers=auth(teacher)).get_json()
    assert classes == [{"id": school_class["id"], "name": "HBFI 12",
                        "class_code": school_class["class_code"], "student_count": 2}]

    response = client.get(f"/api/teacher/classes/{school_class['id']}/students", headers=auth(teacher))
    assert response.status_code == 200
    rows = {row["name"]: row for row in response.get_json()}
    khalil = rows["Khalil"]
    assert khalil["level"] == 2
    assert khalil["completed"] == 1
    assert khalil["progress"] == 5
    assert khalil["week"] == 1
    assert khalil["objects_placed"] == 1
    assert khalil["last_active_at"].endswith("+00:00")
    assert khalil["modules"] == [{"chapter": 1, "solved": 2, "total": 4}, {"chapter": 2, "solved": 0, "total": 6},
                                 {"chapter": 3, "solved": 0, "total": 4}, {"chapter": 4, "solved": 0, "total": 6}]

    response = client.get(f"/api/teacher/classes/{school_class['id']}/export.csv", headers=auth(teacher))
    assert response.status_code == 200
    assert response.headers["Content-Type"] == "text/csv; charset=utf-8"
    assert f'filename="klasse_{school_class["class_code"]}.csv"' in response.headers["Content-Disposition"]
    raw = response.get_data()
    assert raw.startswith("﻿".encode("utf-8"))
    lines = raw.decode("utf-8-sig").splitlines()
    assert lines[0] == "Name;Variablen;Bedingungen;Schleifen;Funktionen;Level;Fortschritt (%);Zuletzt aktiv"
    assert len(lines) == 3
    khalil_line = next(line for line in lines if line.startswith("Khalil;"))
    assert khalil_line.startswith("Khalil;2/4;0/6;0/4;0/6;2;5;")
    assert khalil_line.split(";")[-1] != "nie"
    # Formel-Einschleusung wird entschärft
    assert any(line.startswith("'=Formel;0/4;0/6;0/4;0/6;1;0;") for line in lines)


def test_teacher_sees_only_own_classes(client, school_class):
    other = register(client, "herr_meier", role="teacher").get_json()["access_token"]
    assert client.get("/api/teacher/classes", headers=auth(other)).get_json() == []
    for path in ["students", "export.csv"]:
        response = client.get(f"/api/teacher/classes/{school_class['id']}/{path}", headers=auth(other))
        assert response.status_code == 404


def test_teacher_activity_is_tracked(client, app, teacher):
    with app.app_context():
        db.session.query(User).filter_by(username="frau_schmidt").update({"last_active_at": None})
        db.session.commit()
    client.get("/api/teacher/classes", headers=auth(teacher))
    with app.app_context():
        assert User.query.filter_by(username="frau_schmidt").first().last_active_at is not None


# ---------- Klasse löschen ----------

def class_names(client, token):
    return [c["name"] for c in client.get("/api/teacher/classes", headers=auth(token)).get_json()]


def delete_class(client, token, school_class, code=None):
    # wie das Frontend: ID im Pfad, Klassencode im Body
    return client.delete(f"/api/teacher/classes/{school_class['id']}", headers=auth(token),
                         json={"class_code": school_class["class_code"] if code is None else code})


def test_owner_deletes_empty_class(client, teacher, school_class):
    response = delete_class(client, teacher, school_class)
    assert response.status_code == 200
    assert response.get_json() == {"id": school_class["id"], "unlinked_students": 0}
    assert class_names(client, teacher) == []
    # zweites Löschen: die Klasse gibt es nicht mehr
    assert delete_class(client, teacher, school_class).status_code == 404


def test_owner_deletes_class_with_students(client, app, teacher, student, school_class):
    play_level(client, student, 1, 4, 2)
    pass_level(client, student, 2, city_name="Nova City")
    register(client, "Mia", class_code=school_class["class_code"])
    before = get_state(client, student)
    other = client.post("/api/teacher/classes", json={"name": "BFI 11"}, headers=auth(teacher)).get_json()

    response = delete_class(client, teacher, school_class)
    assert response.status_code == 200
    assert response.get_json()["unlinked_students"] == 2

    # Konten, Fortschritt und Stadt bleiben, nur ohne Klasse
    for name in ("Khalil", "Mia"):
        token = login(client, name).get_json()["access_token"]
        me = client.get("/api/auth/me", headers=auth(token)).get_json()
        assert me["class_id"] is None
    token = login(client, "Khalil").get_json()["access_token"]
    # gleicher Stand, nur ohne Klasse (der Spielstand meldet class_id für "Klasse beitreten")
    after = get_state(client, token)
    assert after["user"].pop("class_id") is None and before["user"].pop("class_id") == school_class["id"]
    assert after == before
    with app.app_context():
        khalil = User.query.filter_by(username="Khalil").one()
        assert khalil.city_name == "Nova City"
        assert BuildingInstance.query.filter_by(user_id=khalil.id).count() == len(before["buildings"])
        assert LevelProgress.query.filter_by(user_id=khalil.id).count() > 0
        assert db.session.get(SchoolClass, school_class["id"]) is None
    # weiterspielen geht
    assert pass_level(client, token, 3).status_code in (200, 409)

    # in keiner Liste und keiner CSV mehr
    assert class_names(client, teacher) == ["BFI 11"]
    classes = client.get("/api/teacher/classes", headers=auth(teacher)).get_json()
    assert classes[0]["student_count"] == 0
    assert client.get(f"/api/teacher/classes/{other['id']}/students", headers=auth(teacher)).get_json() == []
    csv_lines = client.get(f"/api/teacher/classes/{other['id']}/export.csv",
                           headers=auth(teacher)).get_data().decode("utf-8-sig").splitlines()
    assert len(csv_lines) == 1
    for path in ("students", "export.csv"):
        response = client.get(f"/api/teacher/classes/{school_class['id']}/{path}", headers=auth(teacher))
        assert response.status_code == 404

    # der alte Klassencode gilt nicht mehr
    response = register(client, "Lena", class_code=school_class["class_code"])
    assert response.status_code == 404
    assert response.get_json()["code"] == "class_code_wrong"
    with app.app_context():
        assert User.query.filter_by(username="Lena").first() is None

    # ohne Klasse geht "Klasse beitreten" wieder, aber nicht mit dem alten Code
    assert join_class(client, token, school_class["class_code"]).get_json()["code"] == "class_code_wrong"
    assert join_class(client, token, other["class_code"]).status_code == 200
    assert client.get("/api/teacher/classes", headers=auth(teacher)).get_json()[0]["student_count"] == 1


def test_only_owner_can_delete_class(client, app, teacher, student, school_class):
    path = f"/api/teacher/classes/{school_class['id']}"
    other = register(client, "herr_meier", role="teacher").get_json()["access_token"]
    # fremde und unbekannte Klasse: beides 404, damit sich IDs nicht ausprobieren lassen
    body = {"class_code": school_class["class_code"]}
    assert client.delete(path, headers=auth(other), json=body).status_code == 404
    assert client.delete("/api/teacher/classes/9999", headers=auth(teacher), json=body).status_code == 404
    assert client.delete(path, headers=auth(student), json=body).status_code == 403
    assert client.delete(path, json=body).status_code == 401
    # ohne oder mit falschem Klassencode bleibt die Klasse
    assert client.delete(path, headers=auth(teacher)).status_code == 400
    assert client.delete(path, headers=auth(teacher), json=["x"]).status_code == 400
    assert delete_class(client, teacher, school_class, code="").status_code == 400
    assert delete_class(client, teacher, school_class, code="AAAAAA").status_code == 404
    with app.app_context():
        assert db.session.get(SchoolClass, school_class["id"]) is not None
        assert User.query.filter_by(username="Khalil").one().class_id == school_class["id"]
    assert class_names(client, teacher) == ["HBFI 12"]


def test_stale_tab_cannot_delete_class_that_reused_the_id(client, teacher, student, school_class):
    # SQLite vergibt die ID der zuletzt gelöschten Klasse neu
    assert delete_class(client, teacher, school_class).status_code == 200
    new = client.post("/api/teacher/classes", json={"name": "8c"}, headers=auth(teacher)).get_json()
    assert new["id"] == school_class["id"]
    assert register(client, "Kim", class_code=new["class_code"]).status_code == 201

    # ein Tab mit der alten Liste löscht mit ID und altem Code: 404, die neue Klasse bleibt
    response = delete_class(client, teacher, school_class)
    assert response.status_code == 404
    assert response.get_json()["error"] == "Klasse nicht gefunden"
    assert class_names(client, teacher) == ["8c"]
    assert client.get("/api/teacher/classes", headers=auth(teacher)).get_json()[0]["student_count"] == 1
    # Kleinschreibung und Leerzeichen im Code stören nicht
    assert delete_class(client, teacher, new, code=f" {new['class_code'].lower()} ").status_code == 200


# ---------- Persistenz ----------

def test_progress_survives_new_login_and_restart(client, student, env):
    play_level(client, student, 1, 4, 2)
    before = pass_level(client, student, 2, city_name="Nova City").get_json()

    # neue Anmeldung
    token = login(client, "Khalil").get_json()["access_token"]
    assert get_state(client, token) == before

    # Neustart der App mit derselben Datenbank: nichts geht verloren, Katalog nicht doppelt
    app2 = create_app()
    try:
        client2 = app2.test_client()
        token = login(client2, "Khalil").get_json()["access_token"]
        assert get_state(client2, token) == before
        with app2.app_context():
            assert Level.query.count() == 20
    finally:
        close(app2)


# ---------- Öffentlicher Server: Grenzen und Tokens ----------

def test_register_limits(client, school_class):
    assert register(client, "kurz", role="teacher", password="12345").status_code == 400
    assert register(client, "x" * 33, role="teacher").status_code == 400
    assert register(client, "   ", role="teacher").status_code == 400
    # Leerzeichen am Rand zählen nicht zum Namen
    response = register(client, "  Lena  ", class_code=school_class["class_code"])
    assert response.status_code == 201
    assert response.get_json()["username"] == "Lena"
    assert login(client, "Lena").status_code == 200


def test_class_name_limits(client, teacher):
    for name in ["", "   ", None, 42, "x" * 81]:
        response = client.post("/api/teacher/classes", json={"name": name}, headers=auth(teacher))
        assert response.status_code == 400, name
    response = client.post("/api/teacher/classes", json={"name": "  BFI 11  "}, headers=auth(teacher))
    assert response.get_json()["name"] == "BFI 11"


def test_request_body_limit(client):
    response = client.post("/api/auth/login", data=json.dumps({"name": "x" * 100_000, "password": "y"}),
                           content_type="application/json")
    assert response.status_code == 413


def test_token_only_valid_for_the_same_account(client, app, teacher):
    from flask_jwt_extended import create_access_token
    with app.app_context():
        teacher_id = User.query.filter_by(username="frau_schmidt").one().id
        # gleiche id, aber anderer Name oder andere Rolle -> abgelehnt
        wrong_name = create_access_token(identity=str(teacher_id), additional_claims={"role": "teacher", "name": "jemand"})
        wrong_role = create_access_token(identity=str(teacher_id), additional_claims={"role": "student", "name": "frau_schmidt"})
        no_user = create_access_token(identity="9999", additional_claims={"role": "teacher", "name": "frau_schmidt"})
    for token in (wrong_name, wrong_role, no_user):
        assert client.get("/api/teacher/classes", headers=auth(token)).status_code == 401
    assert client.get("/api/teacher/classes", headers=auth(teacher)).status_code == 200


# ---------- Demo-Zugang für eine Lehrkraft (demo.py) ----------

def test_demo_accounts(app, client, school_class):
    import demo
    result = demo.build_demo(app, "probe-1234")
    assert result and len(result["class_code"]) == 6
    # zweiter Lauf ändert nichts, mit reset wird neu angelegt
    assert demo.build_demo(app, "probe-1234") is None
    teacher = login(client, demo.TEACHER, password="probe-1234").get_json()["access_token"]
    classes = client.get("/api/teacher/classes", headers=auth(teacher)).get_json()
    assert [c["name"] for c in classes] == [demo.CLASS_NAME]
    assert login(client, demo.PLAYER, password="probe-1234").status_code == 200
    city = login(client, demo.CITY, password="probe-1234").get_json()["access_token"]
    state = get_state(client, city)
    assert [lvl["status"] for lvl in state["levels"][:2]][0] in ("completed", "placement_pending")

    # vorhandene, fremde Konten bleiben unberührt
    other = login(client, "frau_schmidt")
    assert other.status_code == 200

    assert demo.build_demo(app, "neu-5678", reset=True)["class_code"] != ""
    assert login(client, demo.TEACHER, password="neu-5678").status_code == 200
    assert login(client, demo.TEACHER, password="probe-1234").status_code == 401
    with app.app_context():
        assert User.query.filter_by(username=demo.TEACHER).count() == 1


def test_demo_works_without_access_code(app, client):
    import demo
    # Server ohne ACCESS_CODE: demo.py legt die Demo-Konten trotzdem an ...
    app.config["ACCESS_CODE"] = ""
    result = demo.build_demo(app, "probe-1234")
    assert result and result["students"] == len(demo.CLASSMATES) + 2
    for name in (demo.TEACHER, demo.PLAYER, demo.CITY):
        assert login(client, name, password="probe-1234").status_code == 200
    # ... aber nur für diesen Lauf: danach ist die Registrierung für Lehrkräfte wieder geschlossen,
    # Schüler registrieren sich weiter ohne Code
    assert app.config["ACCESS_CODE"] == ""
    response = register(client, "neu", role="teacher", access_code="irgendwas-123")
    assert response.status_code == 403
    assert response.get_json()["code"] == "registration_closed"
    assert register(client, "neu").status_code == 201
    # der Text für die Lehrkraft nennt dann keinen Code, sondern den Platzhalter
    text = demo.teacher_message("probe-1234", result, app.config["ACCESS_CODE"])
    assert "Code für Lehrkräfte:  ‹Code für Lehrkräfte›" in text
    assert "ACCESS_CODE fehlt oder erfüllt die Regel nicht" in text
    assert "probe-1234" in text and "https://cityofcode.de" in text and "Video" in text


def test_demo_message_with_access_code(app, client, monkeypatch):
    import demo
    # nur die Demo-Lehrkraft schickt den Code mit, die Demo-Schüler keinen
    bodies = []
    real_call = demo.Api.call

    def spy(self, method, path, token=None, body=None, expect=(200, 201)):
        if path == "/auth/register":
            bodies.append(body)
        return real_call(self, method, path, token, body, expect)

    monkeypatch.setattr(demo.Api, "call", spy)
    result = demo.build_demo(app, "probe-1234")
    assert [b["access_code"] for b in bodies if b["role"] == "teacher"] == [TEST_ACCESS_CODE]
    students = [b for b in bodies if b["role"] == "student"]
    assert len(students) == len(demo.CLASSMATES) + 2 and not any("access_code" in b for b in students)

    assert app.config["ACCESS_CODE"] == TEST_ACCESS_CODE
    text = demo.teacher_message("probe-1234", result, app.config["ACCESS_CODE"])
    assert f"Code für Lehrkräfte:  {TEST_ACCESS_CODE}" in text
    assert "‹Code für Lehrkräfte›" not in text and "ACCESS_CODE fehlt" not in text
    assert "Zugangscode" not in text
    # Schüler: nur Benutzername und Passwort; den Klassencode tragen sie bei der Registrierung oder
    # später im Spiel über das Menü ein (auf redesign gibt es "Klasse beitreten")
    assert "nur für Sie, nicht für Ihre Schülerinnen und" in text
    assert "brauchen nur Benutzername und Passwort" in text
    assert "später im Spiel über das Menü\noben rechts" in text
    assert "nachträglich" not in text and "freiwillig" not in text
    # eigene Klassen gehören in ein eigenes Konto, das Demo-Konto wird zurückgesetzt
    assert "Klassen darin werden dabei gelöscht" in text
    # der ganze Text zwischen den Linien passt in 72 Zeichen (so breit wie die Linien)
    line = "-" * 72
    assert text.count(line) == 2
    body = text.split(line)[1]
    assert "Betreff:" in body and "Ihr City-of-Code-Team" in body
    assert [row for row in body.splitlines() if len(row) > 72] == []
    for name in (demo.TEACHER, demo.PLAYER, demo.CITY, "probe-1234", "https://cityofcode.de"):
        assert name in text
    # die Demo-Schüler sind in der Demo-Klasse
    teacher = login(client, demo.TEACHER, password="probe-1234").get_json()["access_token"]
    classes = client.get("/api/teacher/classes", headers=auth(teacher)).get_json()
    assert classes[0]["student_count"] == len(demo.CLASSMATES) + 2


def test_demo_never_touches_real_accounts(app, client, school_class):
    import demo
    # echte Schüler heißen zufällig wie Beispiel-Schüler der Demo: demo.py nimmt Ersatznamen
    for name in ("luca.braun", "mia.schneider", demo.SPARE_NAMES[0]):
        assert register(client, name, class_code=school_class["class_code"]).status_code == 201
    with app.app_context():
        before = User.query.count()
    for reset in (False, True):
        result = demo.build_demo(app, "probe-1234", reset=reset)
        assert result["students"] == len(demo.CLASSMATES) + 2
    teacher = login(client, demo.TEACHER, password="probe-1234").get_json()["access_token"]
    class_id = client.get("/api/teacher/classes", headers=auth(teacher)).get_json()[0]["id"]
    rows = client.get(f"/api/teacher/classes/{class_id}/students", headers=auth(teacher)).get_json()
    names = [row["name"] for row in rows]
    assert "luca.braun" not in names and "mia.schneider" not in names
    assert demo.SPARE_NAMES[1] in names and demo.SPARE_NAMES[2] in names and demo.SPARE_NAMES[0] not in names
    with app.app_context():
        assert User.query.count() == before + len(demo.CLASSMATES) + 3
        for name in ("luca.braun", "mia.schneider", demo.SPARE_NAMES[0]):
            assert User.query.filter_by(username=name).one().class_id == school_class["id"]
    for name in ("luca.braun", "mia.schneider", demo.SPARE_NAMES[0]):
        assert login(client, name).status_code == 200


def test_demo_stops_if_a_login_name_is_taken(app, client, school_class):
    import demo
    # ein Anmeldename der Demo gehört einem Konto von vor der Reservierung (direkt in der Datenbank)
    with app.app_context():
        db.session.add(User(username=demo.TEACHER, password_hash=generate_password_hash("Bauamt-am-Fluss-7"),
                            role="student"))
        db.session.commit()
        before = User.query.count()
    for reset in (False, True):
        with pytest.raises(SystemExit):
            demo.build_demo(app, "probe-1234", reset=reset)
    with app.app_context():
        assert User.query.count() == before
    assert login(client, demo.TEACHER).status_code == 200


def test_demo_runs_with_closed_student_registration(app, client):
    import demo
    # der Notschalter für Schüler gilt nicht für demo.py, danach ist er wieder zu
    app.config["STUDENT_REGISTRATION_CLOSED"] = True
    assert demo.build_demo(app, "probe-1234")["students"] == len(demo.CLASSMATES) + 2
    assert app.config["STUDENT_REGISTRATION_CLOSED"] is True and not app.config.get("DEMO_SETUP")
    assert register(client, "neu").get_json()["code"] == "student_registration_closed"
    assert register(client, "noch.ein.demo").get_json()["code"] == "student_registration_closed"


# ---------- Demo: Klasse löschen, Ersatznamen und echte Konten zusammen ----------
#
# Aus klasse-loeschen übernommen und an die Ersatznamen aus registrierung angepasst: Ein echtes Konto mit
# einem Namen aus CLASSMATES lässt demo.py nicht mehr abbrechen, demo.py nimmt dann einen Ersatznamen.
# Ob ein Schülerkonto zur Demo gehört, entscheidet für jedes Konto der Zeitraum des Laufs
# (demo.run_window), nicht mehr ein "vollständiger Satz" an Namen.

def demo_class_rows(client, password):
    teacher = login(client, demo_module().TEACHER, password=password).get_json()["access_token"]
    classes = client.get("/api/teacher/classes", headers=auth(teacher)).get_json()
    assert [c["name"] for c in classes] == [demo_module().CLASS_NAME]
    rows = client.get(f"/api/teacher/classes/{classes[0]['id']}/students", headers=auth(teacher)).get_json()
    return teacher, classes[0], sorted(row["name"] for row in rows)


def demo_module():
    import demo
    return demo


def snapshot(app, name):
    """id, Klasse, Fortschritt und Gebäude eines Kontos, um zu prüfen, dass demo.py es nicht anfasst."""
    with app.app_context():
        user = User.query.filter_by(username=name).one()
        return (user.id, user.created_at, LevelProgress.query.filter_by(user_id=user.id).count(),
                BuildingInstance.query.filter_by(user_id=user.id).count())


def drop_account(app, name):
    # wie ein Konto, das es nicht mehr gibt (eine Löschfunktion für Konten hat der Prototyp nicht)
    with app.app_context():
        user = User.query.filter_by(username=name).one()
        LevelProgress.query.filter_by(user_id=user.id).delete()
        BuildingInstance.query.filter_by(user_id=user.id).delete()
        db.session.delete(user)
        db.session.commit()


def test_demo_reset_after_demo_class_was_deleted(app, client, student, school_class):
    import demo
    # ein älteres echtes Konto heißt wie ein Beispiel-Schüler: die Demo nimmt einen Ersatznamen
    assert register(client, "mia.schneider").status_code == 201
    mia = snapshot(app, "mia.schneider")
    demo.build_demo(app, "probe-1234")
    teacher, demo_class, names = demo_class_rows(client, "probe-1234")
    assert demo.SPARE_NAMES[0] in names and "mia.schneider" not in names
    with app.app_context():
        before = User.query.count()
    response = delete_class(client, teacher, demo_class)
    assert response.get_json()["unlinked_students"] == len(demo.CLASSMATES) + 2

    # schueler.demo ist jetzt ohne Klasse und tritt über das Menü der Klasse von frau_schmidt bei
    player = login(client, demo.PLAYER, password="probe-1234").get_json()["access_token"]
    assert join_class(client, player, school_class["class_code"]).status_code == 200

    # die Demo-Schüler (auch mit Ersatznamen und in fremder Klasse) zählen trotzdem als Demo-Konten
    result = demo.build_demo(app, "neu-5678", reset=True)
    assert result["students"] == len(demo.CLASSMATES) + 2
    with app.app_context():
        assert User.query.count() == before
        for name in demo.LOGIN_NAMES + demo.CLASSMATE_NAMES + demo.SPARE_NAMES[:1]:
            assert User.query.filter_by(username=name).count() == 1, name
        assert User.query.filter(User.username.in_(demo.SPARE_NAMES[1:])).count() == 0
        new_class = SchoolClass.query.filter_by(class_code=result["class_code"]).one()
        assert User.query.filter_by(class_id=new_class.id).count() == len(demo.CLASSMATES) + 2
    assert login(client, demo.CITY, password="neu-5678").status_code == 200
    # echte Konten bleiben, wo sie sind
    assert get_state(client, student)
    assert snapshot(app, "mia.schneider") == mia
    assert client.get("/api/teacher/classes", headers=auth(
        login(client, "frau_schmidt").get_json()["access_token"])).get_json()[0]["student_count"] == 1


def test_demo_reset_protects_real_classless_account_with_demo_name(app, client):
    import demo
    from datetime import timedelta
    demo.build_demo(app, "probe-1234")
    teacher, demo_class, _ = demo_class_rows(client, "probe-1234")
    assert delete_class(client, teacher, demo_class).status_code == 200

    # der Name "luca.braun" wird frei (Demo-Konto entfernt) und später von einem echten Schüler belegt
    drop_account(app, "luca.braun")
    assert register(client, "luca.braun").status_code == 201
    with app.app_context():
        start = User.query.filter_by(username=demo.TEACHER).one().created_at
        real = User.query.filter_by(username="luca.braun").one()
        real.created_at = start + timedelta(days=2)
        db.session.commit()
        before = User.query.count()
    luca = snapshot(app, "luca.braun")

    # klasse-loeschen brach hier ab. Jetzt nimmt die Demo einen Ersatznamen, das echte Konto bleibt
    result = demo.build_demo(app, "neu-5678", reset=True)
    _, _, names = demo_class_rows(client, "neu-5678")
    assert "luca.braun" not in names and demo.SPARE_NAMES[0] in names
    with app.app_context():
        # die alte Demo hatte ohne luca.braun ein Konto weniger, die neue hat wieder alle
        assert User.query.count() == before + 1
        assert User.query.filter_by(username="luca.braun").one().class_id is None
    assert result["students"] == len(demo.CLASSMATES) + 2
    assert snapshot(app, "luca.braun") == luca
    assert login(client, "luca.braun").status_code == 200
    assert login(client, demo.TEACHER, password="neu-5678").status_code == 200


def test_demo_real_classless_account_older_than_demo_is_protected(app, client):
    import demo
    # ein echter Schüler ohne Klasse heißt zufällig wie ein Demo-Konto. klasse-loeschen brach ab;
    # jetzt bekommt die Demo einen Ersatznamen, auch bei --reset
    assert register(client, "mia.schneider").status_code == 201
    mia = snapshot(app, "mia.schneider")
    for reset in (False, True):
        assert demo.build_demo(app, "probe-1234", reset=reset)["students"] == len(demo.CLASSMATES) + 2
        _, _, names = demo_class_rows(client, "probe-1234")
        assert "mia.schneider" not in names and demo.SPARE_NAMES[0] in names
    with app.app_context():
        assert User.query.count() == 1 + 1 + len(demo.CLASSMATES) + 2
        assert User.query.filter_by(username="mia.schneider").one().class_id is None
    assert snapshot(app, "mia.schneider") == mia
    assert login(client, "mia.schneider").status_code == 200


def test_demo_failed_run_keeps_account_registered_meanwhile(app, client, monkeypatch):
    import demo
    # während des Laufs registriert sich jemand (ohne Klasse) mit einem Namen, den der Lauf gleich braucht.
    # klasse-loeschen nahm dafür schueler.demo; Namen auf ".demo" sind jetzt reserviert (und im selben
    # Prozess erlaubt DEMO_SETUP sie gerade), deshalb ein Name aus CLASSMATES.
    original = demo.Api.register

    def register_with_race(self, name, password, role, class_code=None):
        if name == "luca.braun":
            assert register(client, "luca.braun").status_code == 201
        return original(self, name, password, role, class_code)

    monkeypatch.setattr(demo.Api, "register", register_with_race)
    with pytest.raises(RuntimeError, match="409"):
        demo.build_demo(app, "probe-1234")
    with app.app_context():
        assert [u.username for u in User.query.all()] == ["luca.braun"]
        assert SchoolClass.query.count() == 0
    assert login(client, "luca.braun").status_code == 200


def test_demo_run_with_registration_in_its_window_is_taken_back(app, client, monkeypatch):
    import demo
    # während des Laufs nimmt sich jemand einen Ersatznamen, den dieser Lauf nicht braucht. Das Konto
    # läge im Zeitraum des Laufs; der Lauf merkt das am Ende und nimmt sich selbst zurück.
    original = demo.Api.register

    def register_with_race(self, name, password, role, class_code=None):
        if name == "luca.braun":
            assert register(client, demo.SPARE_NAMES[0]).status_code == 201
        return original(self, name, password, role, class_code)

    monkeypatch.setattr(demo.Api, "register", register_with_race)
    with pytest.raises(SystemExit, match=demo.SPARE_NAMES[0]):
        demo.build_demo(app, "probe-1234")
    monkeypatch.undo()
    with app.app_context():
        assert [u.username for u in User.query.all()] == [demo.SPARE_NAMES[0]]
        assert SchoolClass.query.count() == 0
    spare = snapshot(app, demo.SPARE_NAMES[0])

    # der nächste Lauf klappt, das Konto ist jetzt älter als die Demo und bleibt bei jedem --reset
    for reset in (False, True):
        assert demo.build_demo(app, "probe-1234", reset=reset)["students"] == len(demo.CLASSMATES) + 2
    assert snapshot(app, demo.SPARE_NAMES[0]) == spare
    assert login(client, demo.SPARE_NAMES[0]).status_code == 200


def test_demo_interrupted_run_never_deletes_real_account(app, client, monkeypatch):
    import demo
    assert register(client, "anna").status_code == 201
    # Strg+C mitten im Lauf, bei luca.braun: der Lauf räumt seine eigenen Konten auf
    original = demo.Api.register

    def interrupted(self, name, password, role, class_code=None):
        if name == "luca.braun":
            raise KeyboardInterrupt
        return original(self, name, password, role, class_code)

    monkeypatch.setattr(demo.Api, "register", interrupted)
    with pytest.raises(KeyboardInterrupt):
        demo.build_demo(app, "probe-1234")
    with app.app_context():
        assert [u.username for u in User.query.all()] == ["anna"]
        assert SchoolClass.query.count() == 0


def test_demo_killed_run_then_reset_is_safe(app, client, monkeypatch):
    import demo
    # Prozess abgeschossen (SIGKILL): kein Aufräumen, Lehrkraft und halbe Demo-Klasse bleiben
    original = demo.Api.register
    monkeypatch.setattr(demo, "remove_users", lambda users: 0)

    def killed(self, name, password, role, class_code=None):
        if name == "luca.braun":
            raise KeyboardInterrupt
        return original(self, name, password, role, class_code)

    monkeypatch.setattr(demo.Api, "register", killed)
    with pytest.raises(KeyboardInterrupt):
        demo.build_demo(app, "probe-1234")
    monkeypatch.undo()
    with app.app_context():
        assert User.query.filter_by(username=demo.TEACHER).count() == 1
        assert User.query.filter_by(username="luca.braun").count() == 0
        leftovers = User.query.count()
        assert leftovers == 1 + len(demo.CLASSMATES) - 1

    # gleich danach (im Zeitfenster des Laufs) nehmen sich echte Schüler ohne Klasse den freien
    # Demo-Namen und einen Ersatznamen und spielen
    progress = {}
    for name in ("luca.braun", demo.SPARE_NAMES[0]):
        token = register(client, name).get_json()["access_token"]
        assert pass_level(client, token, 1).status_code == 200
        progress[name] = snapshot(app, name)
        assert progress[name][2] > 0

    # ohne --reset: die Reste gelten als Demo, nichts passiert
    assert demo.build_demo(app, "neu-5678") is None
    # --reset entfernt die Reste des abgebrochenen Laufs, aber keine Konten ohne Klasse.
    # klasse-loeschen brach hier ab; jetzt bekommen die vergebenen Namen Ersatznamen.
    result = demo.build_demo(app, "neu-5678", reset=True)
    assert result["students"] == len(demo.CLASSMATES) + 2
    _, _, names = demo_class_rows(client, "neu-5678")
    assert "luca.braun" not in names and demo.SPARE_NAMES[0] not in names and demo.SPARE_NAMES[1] in names
    with app.app_context():
        assert User.query.count() == 1 + len(demo.CLASSMATES) + 2 + 2
        for name in progress:
            assert User.query.filter_by(username=name).one().class_id is None
    for name, before in progress.items():
        assert snapshot(app, name) == before
        assert login(client, name).status_code == 200


def test_demo_reset_keeps_real_students_who_joined_the_demo_class(app, client):
    import demo
    # älter als die Demo, mit einem Namen aus CLASSMATES: die Demo nimmt dafür einen Ersatznamen
    assert register(client, "mia.schneider").status_code == 201
    demo.build_demo(app, "probe-1234")
    teacher, demo_class, names = demo_class_rows(client, "probe-1234")
    code = demo_class["class_code"]
    assert demo.SPARE_NAMES[0] in names and demo.SPARE_NAMES[1] not in names

    # nach dem Lauf: ein freier Ersatzname, ein frei gewordener Name aus CLASSMATES und ein normaler Name,
    # alle ohne Klassencode registriert und dann über "Klasse beitreten" in der Demo-Klasse
    drop_account(app, "luca.braun")
    joined = ["mia.schneider", demo.SPARE_NAMES[1], "luca.braun", "anna"]
    for name in joined:
        if name != "mia.schneider":
            assert register(client, name).status_code == 201
        token = login(client, name).get_json()["access_token"]
        assert pass_level(client, token, 1).status_code == 200
        assert join_class(client, token, code.lower()).status_code == 200
    # und eine, die sich direkt mit dem Klassencode der Demo-Klasse registriert
    assert register(client, demo.SPARE_NAMES[2], class_code=code).status_code == 201
    joined.append(demo.SPARE_NAMES[2])
    _, _, names = demo_class_rows(client, "probe-1234")
    assert set(joined) <= set(names)
    before = {name: snapshot(app, name) for name in joined}

    result = demo.build_demo(app, "neu-5678", reset=True)
    assert result["students"] == len(demo.CLASSMATES) + 2
    _, _, names = demo_class_rows(client, "neu-5678")
    # die neue Demo weicht den vergebenen Namen aus; die echten Konten sind nicht in der neuen Klasse
    assert not set(joined) & set(names)
    assert demo.SPARE_NAMES[0] in names and demo.SPARE_NAMES[3] in names
    with app.app_context():
        assert User.query.count() == len(joined) + 1 + len(demo.CLASSMATES) + 2
        for name in joined:
            # die alte Demo-Klasse gibt es nicht mehr: ohne Klasse, Fortschritt und Gebäude bleiben
            assert User.query.filter_by(username=name).one().class_id is None, name
    for name in joined:
        assert snapshot(app, name) == before[name]
        token = login(client, name).get_json()["access_token"]
        # weiterspielen geht (Mission 2 ist frei, sobald das Gebäude aus Mission 1 steht)
        assert get_state(client, token)["user"]["class_id"] is None
        assert pass_level(client, token, 2, city_name="Neustadt").status_code in (200, 409)


def test_demo_spare_names_can_change_between_runs(app, client):
    import demo
    # Lauf 1 ohne Ersatznamen
    demo.build_demo(app, "probe-1234")
    _, _, names = demo_class_rows(client, "probe-1234")
    assert not set(names) & set(demo.SPARE_NAMES)
    # luca.braun wird frei und von einem echten Konto belegt: Lauf 2 nimmt einen Ersatznamen
    drop_account(app, "luca.braun")
    assert register(client, "luca.braun").status_code == 201
    demo.build_demo(app, "probe-1234", reset=True)
    teacher, demo_class, names = demo_class_rows(client, "probe-1234")
    assert demo.SPARE_NAMES[0] in names
    # Lehrkraft löscht die Demo-Klasse; Lauf 3 erkennt auch das Konto mit Ersatznamen ohne Klasse
    # als Demo-Konto und nimmt wieder denselben Ersatznamen (er ist ja wieder frei)
    assert delete_class(client, teacher, demo_class).status_code == 200
    with app.app_context():
        before = User.query.count()
    demo.build_demo(app, "probe-1234", reset=True)
    _, _, names = demo_class_rows(client, "probe-1234")
    assert demo.SPARE_NAMES[0] in names and demo.SPARE_NAMES[1] not in names
    with app.app_context():
        assert User.query.count() == before
        assert User.query.filter_by(username=demo.SPARE_NAMES[0]).count() == 1
        assert User.query.filter_by(username="luca.braun").one().class_id is None


# ---------- Demo: nur Konten aus demo_accounts gehören zur Demo ----------

def demo_account_names(app):
    import demo
    with app.app_context():
        return sorted(u.username for u in demo.demo_users())


def test_demo_records_exactly_its_own_accounts(app, client):
    import demo
    from models import DemoAccount
    result = demo.build_demo(app, "probe-1234")
    with app.app_context():
        recorded = {row.user_id for row in DemoAccount.query.all()}
        assert len(recorded) == 1 + result["students"]
        assert {u.id for u in User.query.all()} == recorded
    # eine echte Registrierung danach steht nicht in demo_accounts
    assert register(client, "anna").status_code == 201
    with app.app_context():
        assert DemoAccount.query.count() == 1 + result["students"]
    # --reset löscht die alten Einträge mit den Konten, die neuen gehören zum neuen Lauf
    demo.build_demo(app, "neu-5678", reset=True)
    with app.app_context():
        assert DemoAccount.query.count() == 1 + result["students"]
        assert User.query.count() == 2 + result["students"]
        anna = User.query.filter_by(username="anna").one()
        assert DemoAccount.query.filter_by(user_id=anna.id).count() == 0


def test_demo_registration_in_foreign_class_during_run_survives_reset(app, client, monkeypatch):
    import demo
    # während des Laufs registriert sich ein echter Schüler mit einem Ersatznamen, den der Lauf nicht braucht,
    # in der Klasse einer echten Lehrkraft. Die Prüfung am Ende sieht ihn trotz fremder Klasse.
    meier = register(client, "herr_meier", role="teacher").get_json()["access_token"]
    klasse_7b = client.post("/api/teacher/classes", json={"name": "7b"}, headers=auth(meier)).get_json()
    original = demo.Api.register

    def register_with_race(self, name, password, role, class_code=None):
        if name == "luca.braun":
            assert register(client, demo.SPARE_NAMES[0], class_code=klasse_7b["class_code"]).status_code == 201
        return original(self, name, password, role, class_code)

    monkeypatch.setattr(demo.Api, "register", register_with_race)
    with pytest.raises(SystemExit, match=demo.SPARE_NAMES[0]):
        demo.build_demo(app, "probe-1234")
    monkeypatch.undo()
    with app.app_context():
        assert sorted(u.username for u in User.query.all()) == sorted([demo.SPARE_NAMES[0], "herr_meier"])

    # neuer Lauf, dann löscht herr_meier die 7b: der Schüler ist ohne Klasse, spielt und tritt der Demo-Klasse bei
    result = demo.build_demo(app, "probe-1234")
    real = login(client, demo.SPARE_NAMES[0]).get_json()["access_token"]
    assert pass_level(client, real, 1).status_code == 200
    assert delete_class(client, meier, klasse_7b).status_code == 200
    assert demo.SPARE_NAMES[0] not in demo_account_names(app)
    assert join_class(client, real, result["class_code"]).status_code == 200
    assert demo.SPARE_NAMES[0] not in demo_account_names(app)
    before = snapshot(app, demo.SPARE_NAMES[0])

    demo.build_demo(app, "neu-5678", reset=True)
    assert snapshot(app, demo.SPARE_NAMES[0]) == before
    with app.app_context():
        assert User.query.filter_by(username=demo.SPARE_NAMES[0]).one().class_id is None
    assert login(client, demo.SPARE_NAMES[0]).status_code == 200


def test_demo_killed_before_final_check_then_reset_is_safe(app, client, monkeypatch):
    import demo
    # Prozess abgeschossen, nachdem stadt.demo fertig ist, aber vor der Prüfung am Ende (SIGKILL: kein
    # Aufräumen). Währenddessen registrieren sich echte Schüler mit freien Ersatznamen: einer ohne Klasse,
    # einer in einer fremden Klasse, die später gelöscht wird.
    meier = register(client, "herr_meier", role="teacher").get_json()["access_token"]
    klasse_7b = client.post("/api/teacher/classes", json={"name": "7b"}, headers=auth(meier)).get_json()
    original = demo.Api.register

    def register_with_race(self, name, password, role, class_code=None):
        if name == demo.CITY:
            assert register(client, demo.SPARE_NAMES[0]).status_code == 201
            assert register(client, demo.SPARE_NAMES[1], class_code=klasse_7b["class_code"]).status_code == 201
        return original(self, name, password, role, class_code)

    def killed():
        raise KeyboardInterrupt

    monkeypatch.setattr(demo.Api, "register", register_with_race)
    monkeypatch.setattr(demo, "utcnow", killed)  # erster Aufruf nach den Missionen von stadt.demo
    monkeypatch.setattr(demo, "remove_users", lambda users: 0)
    with pytest.raises(KeyboardInterrupt):
        demo.build_demo(app, "probe-1234")
    monkeypatch.undo()
    with app.app_context():
        city = User.query.filter_by(username=demo.CITY).one()
        assert LevelProgress.query.filter_by(user_id=city.id).count() == 5
        old_class = SchoolClass.query.filter_by(name=demo.CLASS_NAME).one()
    assert demo.SPARE_NAMES[0] not in demo_account_names(app)

    assert delete_class(client, meier, klasse_7b).status_code == 200
    progress = {}
    for name in demo.SPARE_NAMES[:2]:
        token = login(client, name).get_json()["access_token"]
        assert pass_level(client, token, 1).status_code == 200
        progress[name] = token
    assert join_class(client, progress[demo.SPARE_NAMES[1]], old_class.class_code).status_code == 200
    names = demo_account_names(app)
    assert not set(demo.SPARE_NAMES[:2]) & set(names) and len(names) == 1 + len(demo.CLASSMATES) + 2
    before = {name: snapshot(app, name) for name in progress}

    # ohne --reset passiert nichts, --reset ersetzt genau die Konten des abgeschossenen Laufs
    assert demo.build_demo(app, "neu-5678") is None
    assert demo.build_demo(app, "neu-5678", reset=True)["students"] == len(demo.CLASSMATES) + 2
    with app.app_context():
        assert User.query.count() == 1 + 2 + 1 + len(demo.CLASSMATES) + 2
        for name in progress:
            assert User.query.filter_by(username=name).one().class_id is None
    for name, snap in before.items():
        assert snapshot(app, name) == snap
        assert login(client, name).status_code == 200


def test_demo_stops_for_real_teacher_named_like_the_demo_teacher(app, client):
    import demo
    # eine echte Lehrkraft hieß vor der Reservierung von ".demo" schon lehrkraft.demo (direkt in der
    # Datenbank), mit echter Klasse und echtem Schüler: demo.py darf sie nicht für die Demo-Lehrkraft halten
    with app.app_context():
        db.session.add(User(username=demo.TEACHER, password_hash=generate_password_hash("Bauamt-am-Fluss-7"),
                            role="teacher"))
        db.session.commit()
    token = login(client, demo.TEACHER).get_json()["access_token"]
    real_class = client.post("/api/teacher/classes", json={"name": "Echte 9a"}, headers=auth(token)).get_json()
    assert register(client, "echter.schueler", class_code=real_class["class_code"]).status_code == 201
    student_before = snapshot(app, "echter.schueler")
    with app.app_context():
        before = User.query.count(), SchoolClass.query.count()
    for reset in (False, True):
        with pytest.raises(SystemExit, match=demo.TEACHER):
            demo.build_demo(app, "probe-1234", reset=reset)
    with app.app_context():
        assert (User.query.count(), SchoolClass.query.count()) == before
        assert User.query.filter_by(username="echter.schueler").one().class_id == real_class["id"]
    assert snapshot(app, "echter.schueler") == student_before
    assert login(client, demo.TEACHER).status_code == 200


def test_demo_from_older_version_without_records_is_replaced(app, client):
    import demo
    from models import DemoAccount
    # Demo einer älteren Version: keine Einträge in demo_accounts. Sie wird am Zeitraum ihres Laufs
    # erkannt, auch nachdem die Lehrkraft die Demo-Klasse gelöscht hat (dann über schueler.demo und
    # stadt.demo), und --reset ersetzt sie vollständig.
    for delete_demo_class in (False, True):
        demo.build_demo(app, "probe-1234", reset=True)
        with app.app_context():
            DemoAccount.query.delete()
            db.session.commit()
            count = User.query.count()
        if delete_demo_class:
            teacher, demo_class, _ = demo_class_rows(client, "probe-1234")
            assert delete_class(client, teacher, demo_class).status_code == 200
        assert len(demo_account_names(app)) == 1 + len(demo.CLASSMATES) + 2
        assert demo.build_demo(app, "neu-5678") is None
        demo.build_demo(app, "neu-5678", reset=True)
        with app.app_context():
            assert User.query.count() == count
            assert DemoAccount.query.count() == count
        assert login(client, demo.TEACHER, password="neu-5678").status_code == 200


# ---------- Registrierung und Anmeldung: Abmelden, Namen, Passwörter, Modi ----------

def wait_for_next_second():
    """Tokens haben iat in ganzen Sekunden, und ein Token aus der Sekunde des Abmeldens gilt weiter.
    Damit ein Test zuverlässig ein "altes" Token hat, bis zur nächsten vollen Sekunde warten."""
    import time
    start = int(time.time())
    while int(time.time()) == start:
        time.sleep(0.02)


def me(client, token):
    return client.get("/api/auth/me", headers=auth(token))


def test_logout_ends_all_sessions_of_the_account(client, app, teacher, student):
    laptop = login(client, "Khalil").get_json()["access_token"]
    wait_for_next_second()
    response = client.post("/api/auth/logout", headers=auth(student))
    assert response.status_code == 200
    assert response.get_json() == {"ok": True}
    # beide alten Tokens (zwei Geräte) gelten nicht mehr
    for token in (student, laptop):
        assert me(client, token).status_code == 401
        assert client.get("/api/student/state", headers=auth(token)).status_code == 401
    # sofort neu anmelden geht, auch in derselben Sekunde wie das Abmelden
    fresh = login(client, "Khalil").get_json()["access_token"]
    assert me(client, fresh).status_code == 200
    # andere Konten sind nicht betroffen
    assert client.get("/api/teacher/classes", headers=auth(teacher)).status_code == 200
    # zweimal abmelden geht auch (die Zeile in session_cutoff wird nur geändert)
    wait_for_next_second()
    assert client.post("/api/auth/logout", headers=auth(fresh)).status_code == 200
    assert me(client, fresh).status_code == 401
    assert me(client, login(client, "Khalil").get_json()["access_token"]).status_code == 200


def test_logout_needs_a_valid_token(client, student):
    assert client.post("/api/auth/logout").status_code == 401
    assert client.post("/api/auth/logout", headers=auth("kein.gueltiges.token")).status_code in (401, 422)
    # ohne gültiges Token ändert sich nichts
    assert me(client, student).status_code == 200


def test_session_cutoff_compares_whole_seconds(app):
    from accounts import token_still_valid
    from models import SessionCutoff
    with app.app_context():
        user = User(username="zeit", password_hash="x", role="student")
        db.session.add(user)
        db.session.commit()
        assert token_still_valid(user.id, 999) is True  # noch nie abgemeldet
        db.session.add(SessionCutoff(user_id=user.id, valid_after=1000))
        db.session.commit()
        assert token_still_valid(user.id, 999) is False
        assert token_still_valid(user.id, 1000) is True
        assert token_still_valid(user.id, 1001) is True
        assert token_still_valid(user.id, None) is False


def test_register_race_gives_409_without_hash_in_log(client, app, monkeypatch, caplog):
    # zwei gleichzeitige Registrierungen: die Vorprüfung sieht den Namen noch nicht, erst die
    # Datenbank (UNIQUE) merkt es. Das ergibt 409 statt 500, und kein Hash landet im Log.
    import api.auth as auth_module
    monkeypatch.setattr(auth_module, "name_taken", lambda name: False)
    with caplog.at_level("INFO"):
        assert register(client, "Mia").status_code == 201
        response = register(client, "Mia")
    assert response.status_code == 409
    assert response.get_json()["code"] == "name_taken"
    text = "\n".join(r.getMessage() for r in caplog.records)
    assert "scrypt:" not in text and "pbkdf2:" not in text and "Bauamt-am-Fluss-7" not in text
    with app.app_context():
        assert db.engine.hide_parameters is True
        assert User.query.filter_by(username="Mia").count() == 1
    # die Sitzung ist nach dem Rollback wieder benutzbar
    assert register(client, "Ben").status_code == 201


def test_api_errors_are_json(client, app):
    @app.get("/api/test-fehler")
    def boom():
        raise RuntimeError("absichtlich")
    app.config["PROPAGATE_EXCEPTIONS"] = False

    response = client.get("/api/gibt-es-nicht")
    assert response.status_code == 404
    assert response.get_json()["code"] == "not_found"
    response = client.get("/api/auth/login")
    assert response.status_code == 405
    assert response.get_json()["code"] == "method_not_allowed"
    assert "POST" in response.headers["Allow"]
    response = client.post("/api/auth/login", data=json.dumps({"name": "x" * 100_000, "password": "y"}),
                           content_type="application/json")
    assert response.status_code == 413
    assert response.get_json()["code"] == "too_large"
    response = client.get("/api/test-fehler")
    assert response.status_code == 500
    assert response.get_json()["code"] == "server_error"
    assert "absichtlich" not in response.get_data(as_text=True)
    # außerhalb von /api bleibt die normale Seite (das Frontend liefert nginx aus)
    response = client.get("/gibt-es-nicht")
    assert response.status_code == 404 and not response.is_json


def test_api_responses_are_not_cached(client, student):
    for response in (login(client, "Khalil"), me(client, student), client.get("/api/health"),
                     client.get("/api/auth/config"), client.get("/api/gibt-es-nicht")):
        assert response.headers["Cache-Control"] == "no-store"


def test_no_cors_for_foreign_sites(client, student):
    origin = {"Origin": "https://evil.example"}
    preflight = client.open("/api/auth/login", method="OPTIONS",
                            headers={**origin, "Access-Control-Request-Method": "POST",
                                     "Access-Control-Request-Headers": "content-type"})
    assert "Access-Control-Allow-Origin" not in preflight.headers
    response = client.post("/api/auth/login", json={"name": "Khalil", "password": "Bauamt-am-Fluss-7"}, headers=origin)
    assert response.status_code == 200
    assert "Access-Control-Allow-Origin" not in response.headers
    assert "Access-Control-Allow-Origin" not in me(client, student).headers


def add_account(app, name, password, role="student"):
    """Konto direkt in die Datenbank, wie ein älteres Konto von vor den neuen Regeln."""
    with app.app_context():
        user = User(username=name, password_hash=generate_password_hash(password), role=role)
        db.session.add(user)
        db.session.commit()
        return user.id


def test_names_are_unique_ignoring_case(client, app, school_class):
    assert register(client, "Lena").status_code == 201
    for name in ("lena", "LENA", " lEnA "):
        response = register(client, name)
        assert response.status_code == 409, name
        assert response.get_json()["code"] == "name_taken"
    with app.app_context():
        assert User.query.count() == 2  # frau_schmidt und Lena


def test_login_ignores_case_when_unambiguous(client, app):
    assert register(client, "lena.schmidt").status_code == 201
    response = login(client, "Lena.Schmidt")
    assert response.status_code == 200
    token = response.get_json()["access_token"]
    assert me(client, token).get_json()["username"] == "lena.schmidt"
    assert login(client, "LENA.SCHMIDT").status_code == 200
    assert login(client, "Lena.Schmidt", password="falsch-falsch").status_code == 401


def test_old_accounts_differing_only_in_case_keep_working(client, app, monkeypatch):
    # vor dieser Regel konnten "Tom" und "tom" zwei Konten sein
    add_account(app, "Tom", "passwort-gross")
    add_account(app, "tom", "passwort-klein")
    assert login(client, "Tom", password="passwort-gross").status_code == 200
    assert login(client, "tom", password="passwort-klein").status_code == 200
    assert login(client, "Tom", password="passwort-klein").status_code == 401
    # "TOM" passt zu beiden: keine Anmeldung, aber dieselbe Arbeit wie bei einem unbekannten Namen
    import api.auth as auth_module
    calls = []
    real = auth_module.check_password_hash
    monkeypatch.setattr(auth_module, "check_password_hash", lambda h, p: calls.append(h) or real(h, p))
    for password in ("passwort-gross", "passwort-klein"):
        response = login(client, "TOM", password=password)
        assert response.status_code == 401
        assert response.get_json()["code"] == "credentials_wrong"
    assert calls == [auth_module.DUMMY_PASSWORD_HASH] * 2
    # ein drittes "TOM" gibt es nicht
    assert register(client, "TOM").get_json()["code"] == "name_taken"


def test_old_short_names_and_passwords_still_log_in(client, app):
    add_account(app, "Jo", "abc")
    assert login(client, "Jo", password="abc").status_code == 200
    assert register(client, "Al").get_json()["code"] == "name_too_short"


@pytest.mark.parametrize("name", [
    "Le\u200bna",          # Leerzeichen ohne Breite
    "\u202eanel",          # Schrift von rechts nach links
    "Lena\u200d",          # Zero-Width-Joiner am Ende (wird nicht weggetrimmt)
    "Le\tna",              # Tabulator
    "Le\x00na",            # Nullzeichen
    "Lena\ue000",          # privater Bereich
    "\u2066Lena\u2069",    # Isolate (Bidi)
    # leere Zeichen außerhalb von Kategorie C (Default_Ignorable_Code_Point, Braille-Leerzeichen)
    "\u3164\u3164\u3164",  # Hangul-Füllzeichen (gilt als Buchstabe)
    "\u2800\u2800\u2800",  # Braille ohne Punkte
    "\u115f\u1160\u3164",
    "Lena\u3164", "Lena\uffa0", "\u115fLena", "Lena\u2800", "Le\u034fna", "Lena\ufe0f",
    "Lena\U000e0100", "Lena\u17b4", "Lena\u180b",
    "Lena\u00a0S", "Lena\u3000S", "Le\u2028na",  # andere Leerzeichen als das normale
    # Sonderformen (NFKC) und gemischte Schriften: sehen aus wie andere Namen
    "\uff41\uff44\uff4d\uff49\uff4e",  # admin in Vollbreite
    "\U0001d400dmin",      # mathematisches A
    "L\u0435na",           # kyrillisches e
    "\u0430dmin",          # kyrillisches a
    "T\u03bfm",            # griechisches o
    "schueler.dem\u043e",  # kyrillisches o
])
def test_names_with_invisible_characters_are_rejected(client, app, name):
    response = register(client, name)
    assert response.status_code == 400
    assert response.get_json()["code"] == "name_invalid"
    with app.app_context():
        assert User.query.count() == 0


@pytest.mark.parametrize("name", ["admin", "Admin", "ROOT", "Lehrkraft", "lehrerin", "Teacher", "support",
                                  "CityOfCode", "city-of-code", "Team", "moderator", "system", "administrator"])
def test_reserved_names(client, name):
    for role in ("student", "teacher"):
        response = register(client, name, role=role)
        assert response.status_code == 400, (name, role)
        assert response.get_json()["code"] == "name_reserved"


def test_names_that_only_contain_a_reserved_word_are_fine(client):
    for name in ("admin2", "team_rot", "lehrer_meier", "Lena Schmidt", "Jörg", "Zoë", "Лена", "Σοφία", "Ayşe"):
        assert register(client, name).status_code == 201, name


def test_reserved_names_in_other_forms(client):
    # İ (türkisches I mit Punkt) und Akzente zählen nicht: "ADMİN" ist "admin"
    for name in ("ADMİN", "Ädmin", "Téam"):
        response = register(client, name)
        assert response.status_code == 400, name
        assert response.get_json()["code"] == "name_reserved"


def test_new_names_are_stored_normalized(client, app):
    # Zoë aus "o" und einem Trema-Zeichen wird als ein Zeichen gespeichert, doppelte Leerzeichen einzeln
    response = register(client, "Zoe\u0308")
    assert response.status_code == 201
    assert response.get_json()["username"] == "Zo\u00eb"
    assert register(client, "Lena  Schmidt").get_json()["username"] == "Lena Schmidt"
    # dieselben Namen in der anderen Schreibweise sind vergeben und melden sich an
    assert register(client, "Zo\u00eb").get_json()["code"] == "name_taken"
    assert register(client, "Lena Schmidt").get_json()["code"] == "name_taken"
    assert login(client, "Zoe\u0308").status_code == 200
    assert login(client, "Lena   Schmidt").status_code == 200


def test_name_length_rules_for_new_accounts(client):
    assert register(client, "Ida").status_code == 201
    response = register(client, "Al")
    assert response.status_code == 400
    assert response.get_json() == {"error": "Der Benutzername braucht mindestens 3 Zeichen.",
                                   "code": "name_too_short"}
    assert register(client, "  Al  ").get_json()["code"] == "name_too_short"
    assert register(client, "z" * 33).get_json()["code"] == "name_too_long"


@pytest.mark.parametrize("password, code", [
    ("abc1234", "password_too_short"),
    ("x" * 129, "password_too_long"),
    ("passwort", "password_common"),
    ("Passwort1", "password_common"),
    ("hallo123", "password_common"),
    ("schule123", "password_common"),
    ("FUSSBALL", "password_common"),
    ("Fußball1", "password_common"),
    ("12345678", "password_common"),
    ("qwertz123", "password_common"),
    ("cityofcode", "password_common"),
    ("geheim123", "password_common"),
    ("Maximilian2026", "password_contains_name"),
    # früher angenommen: Vereine, Städte (auch Limburg), Vornamen und Wörter mit Ziffern, Muster
    ("Limburg1", "password_common"),
    ("Eintracht", "password_common"),
    ("Frankfurt1", "password_common"),
    ("Schalke1904", "password_common"),
    ("Bayern1900", "password_common"),
    ("Dortmund09", "password_common"),
    ("Mama1234", "password_common"),
    ("Daniel123", "password_common"),
    ("thomas123", "password_common"),
    ("killer123", "password_common"),
    ("lol12345", "password_common"),
    ("naruto123", "password_common"),
    ("asdfghjk", "password_common"),
    ("11223344", "password_common"),
    ("01022010", "password_common"),
    ("Admin1234", "password_common"),
    ("Schmetterling", "password_common"),
    ("Hamburg1", "password_common"),
    ("Passwort!!", "password_common"),
    ("ich-bin-MAXIMILIAN", "password_contains_name"),
])
def test_password_rules_for_new_passwords(client, app, password, code):
    response = register(client, "Maximilian", password=password)
    assert response.status_code == 400, password
    assert response.get_json()["code"] == code
    assert response.get_json()["error"].endswith(".")
    with app.app_context():
        assert User.query.count() == 0


def test_good_passwords_are_accepted(client):
    assert register(client, "Ida", password="x" * 128).status_code == 201
    assert register(client, "Ben", password="Zug-4711").status_code == 201
    assert register(client, "Kim", password="leuchtturm-am-meer").status_code == 201
    # ein Wort aus der Liste mitten im Passwort ist erlaubt, nur Wort + Ziffern am Ende nicht
    assert register(client, "Ole", password="mein-hund-bello-7").status_code == 201
    assert register(client, "Eva", password="123456789012").status_code == 201


def test_password_list_is_local_and_large_enough():
    from accounts import COMMON_PASSWORDS_PATH, common_passwords
    words = common_passwords()
    assert len(words) >= 1000
    for word in ("passwort", "passwort1", "hallo123", "schule", "schule123", "fussball", "sommer", "geheim",
                 "12345678", "qwertz", "qwertz123", "cityofcode"):
        assert word in words, word
    # Passwörter aus Tests und Beispielen sind nicht versehentlich darin
    for word in ("probe-1234", "neu-5678", "bauamt-am-fluss-7", "zug-4711"):
        assert word not in words
    assert os.path.isfile(COMMON_PASSWORDS_PATH)


@pytest.mark.parametrize("value, mode", [("", "open"), ("open", "open"), ("class_code", "class_code"),
                                         (" Class_Code ", "class_code"), ("closed", "closed"), ("zu", "open")])
def test_auth_config_reports_student_registration(env, monkeypatch, value, mode):
    monkeypatch.setenv("STUDENT_REGISTRATION", value)
    app = create_app()
    try:
        response = app.test_client().get("/api/auth/config")
        assert response.status_code == 200
        assert response.get_json() == {"student_registration": mode}
    finally:
        close(app)


def test_class_code_mode_requires_a_valid_class_code(env, monkeypatch, caplog):
    monkeypatch.setenv("STUDENT_REGISTRATION", "class_code")
    with caplog.at_level("WARNING"):
        app = create_app()
    try:
        assert any("STUDENT_REGISTRATION=class_code" in r.getMessage() for r in caplog.records)
        assert app.config["STUDENT_REGISTRATION_CLOSED"] is False
        client = app.test_client()
        teacher = register(client, "frau_schmidt", role="teacher").get_json()["access_token"]
        code = client.post("/api/teacher/classes", json={"name": "HBFI 12"}, headers=auth(teacher)).get_json()["class_code"]
        for class_code in (None, "", "   "):
            response = register(client, "Mia", class_code=class_code)
            assert response.status_code == 400, class_code
            assert response.get_json()["code"] == "class_code_required"
        assert register(client, "Mia", class_code="FALSCH").get_json()["code"] == "class_code_wrong"
        response = register(client, "Mia", class_code=code.lower())
        assert response.status_code == 201
        assert response.get_json()["class_id"] is not None
        # Lehrkräfte und vorhandene Konten sind nicht betroffen
        assert register(client, "herr_meier", role="teacher").status_code == 201
        assert login(client, "Mia").status_code == 200
        # demo.py registriert seine Schüler mit dem Code der Demo-Klasse und läuft auch hier
        import demo
        assert demo.build_demo(app, "probe-1234")["students"] == len(demo.CLASSMATES) + 2
        assert login(client, demo.PLAYER, password="probe-1234").status_code == 200
    finally:
        close(app)


def test_short_jwt_secret_is_ignored_with_warning(tmp_path, monkeypatch, caplog):
    import logging
    from app import load_jwt_secret
    logger = logging.getLogger("test-jwt")
    monkeypatch.setenv("JWT_SECRET_KEY", "zu-kurz-123")
    with caplog.at_level("WARNING"):
        key = load_jwt_secret(str(tmp_path), logger)
    assert key != "zu-kurz-123" and len(key) >= 32
    assert (tmp_path / "jwt_secret").read_text(encoding="utf-8") == key
    text = "\n".join(r.getMessage() for r in caplog.records)
    assert "JWT_SECRET_KEY wird ignoriert" in text and "zu-kurz-123" not in text
    # beim nächsten Start derselbe gespeicherte Schlüssel
    assert load_jwt_secret(str(tmp_path), logger) == key
    long_key = "k" * 32
    monkeypatch.setenv("JWT_SECRET_KEY", long_key)
    assert load_jwt_secret(str(tmp_path), logger) == long_key


def test_auth_events_are_logged_without_secrets(client, app, school_class, caplog):
    caplog.clear()  # ohne die Registrierung der Lehrkraft aus der Fixture
    with caplog.at_level("INFO"):
        token = register(client, "Mia", class_code=school_class["class_code"]).get_json()["access_token"]
        login(client, "Mia", password="Bauamt-am-Fluss-7")
        client.post("/api/auth/login", json={"name": "Niemand_XYZ", "password": "geheim-geheim"},
                    headers={"X-Real-IP": "203.0.113.7"})
        # Passwort aus Versehen ins Namensfeld getippt: darf nicht ins Log
        client.post("/api/auth/login", json={"name": "Mein-Geheimes-Passwort-42", "password": "x"})
        # falsches Passwort für ein vorhandenes Konto: Nummer und gespeicherter Name
        client.post("/api/auth/login", json={"name": "mia", "password": "falsch-falsch"})
        register(client, "herr_neu", role="teacher", access_code="falscher-code-123")
        client.post("/api/auth/logout", headers=auth(token))
    lines = [r.getMessage() for r in caplog.records if r.getMessage().startswith("auth.")]
    events = [line.split()[0] for line in lines]
    assert events == ["auth.register", "auth.login_ok", "auth.login_failed", "auth.login_failed",
                      "auth.login_failed", "auth.teacher_code_wrong", "auth.logout"]
    assert "role='student'" in lines[0] and "joined_class=True" in lines[0] and "ip='127.0.0.1'" in lines[0]
    assert "name='<unbekannt>'" in lines[2] and "ip='203.0.113.7'" in lines[2]
    assert "name='<unbekannt>'" in lines[3]
    assert "user=" in lines[4] and "name='Mia'" in lines[4]
    text = "\n".join(r.getMessage() for r in caplog.records)
    for secret in ("Bauamt-am-Fluss-7", "geheim-geheim", "falscher-code-123", TEST_ACCESS_CODE, token,
                   school_class["class_code"], "scrypt:", "Niemand_XYZ", "niemand_xyz", "Geheimes",
                   "geheimes", "falsch-falsch"):
        assert secret not in text


def test_reset_password_script(client, app, student, school_class, capsys, caplog):
    import re
    import reset_password
    old_token = login(client, "Khalil").get_json()["access_token"]
    wait_for_next_second()
    with caplog.at_level("INFO"):
        assert reset_password.main(["khalil"], app=app) == 0
    out = capsys.readouterr().out
    password = re.search(r"Neues Passwort für Khalil: (\S+)", out).group(1)
    assert re.fullmatch(r"[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}", password)
    assert out.count(password) == 2  # Zeile für das Team und Text für die Lehrkraft
    assert "Sie" in out
    # neues Passwort gilt, das alte nicht mehr, alle alten Anmeldungen sind beendet
    assert login(client, "Khalil").status_code == 401
    for token in (student, old_token):
        assert me(client, token).status_code == 401
    fresh = login(client, "Khalil", password=password).get_json()["access_token"]
    # Fortschritt und Klasse bleiben
    assert me(client, fresh).get_json()["class_id"] == school_class["id"]
    text = "\n".join(r.getMessage() for r in caplog.records)
    assert "auth.password_reset" in text and password not in text


def test_reset_password_script_not_found_ambiguous_usage(client, app, capsys):
    import reset_password
    add_account(app, "Tom", "passwort-gross")
    add_account(app, "tom", "passwort-klein")
    assert reset_password.main(["niemand_xyz"], app=app) == reset_password.EXIT_NOT_FOUND
    assert reset_password.main(["TOM"], app=app) == reset_password.EXIT_AMBIGUOUS
    err = capsys.readouterr().err
    assert "Kein Konto" in err and "Mehrere Konten passen" in err and "Tom, tom" in err
    # nichts geändert
    assert login(client, "Tom", password="passwort-gross").status_code == 200
    assert login(client, "tom", password="passwort-klein").status_code == 200
    # mit dem genauen Namen geht es
    assert reset_password.main(["tom"], app=app) == 0
    assert login(client, "tom", password="passwort-klein").status_code == 401
    assert login(client, "Tom", password="passwort-gross").status_code == 200
    assert reset_password.main([], app=app) == reset_password.EXIT_USAGE


def test_demo_reset_after_demo_accounts_logged_out(app, client):
    # Demo-Konten mit einer Zeile in session_cutoff lassen sich trotzdem zurücksetzen
    import demo
    from models import SessionCutoff
    demo.build_demo(app, "probe-1234")
    for name in (demo.TEACHER, demo.PLAYER):
        token = login(client, name, password="probe-1234").get_json()["access_token"]
        assert client.post("/api/auth/logout", headers=auth(token)).status_code == 200
    assert demo.build_demo(app, "neu-5678", reset=True)
    assert login(client, demo.PLAYER, password="neu-5678").status_code == 200
    with app.app_context():
        # die Zeilen der gelöschten Konten sind weg (SQLite vergibt ids neu)
        assert SessionCutoff.query.count() == 0


def test_demo_password_must_follow_the_rules(monkeypatch):
    import demo
    for bad in ("kurz", "passwort1", "lehrkraft.demo-2026"):
        monkeypatch.setenv("DEMO_PASSWORD", bad)
        with pytest.raises(SystemExit) as stop:
            demo.main()
        assert "DEMO_PASSWORD passt nicht" in str(stop.value)


def test_logout_of_a_shared_demo_account_keeps_other_sessions(app, client):
    # alle mit der Einladung teilen sich die Demo-Konten: wer sich abmeldet, wirft die anderen nicht hinaus
    import demo
    demo.build_demo(app, "probe-1234")
    other_person = login(client, demo.PLAYER, password="probe-1234").get_json()["access_token"]
    wait_for_next_second()
    mine = login(client, demo.PLAYER, password="probe-1234").get_json()["access_token"]
    response = client.post("/api/auth/logout", headers=auth(mine))
    assert response.status_code == 200 and response.get_json() == {"ok": True}
    assert me(client, other_person).status_code == 200
    assert client.get("/api/student/state", headers=auth(other_person)).status_code == 200
    # ein echtes Konto meldet sich weiter überall ab
    token = register(client, "Mia").get_json()["access_token"]
    wait_for_next_second()
    assert client.post("/api/auth/logout", headers=auth(login(client, "Mia").get_json()["access_token"])).status_code == 200
    assert me(client, token).status_code == 401


def test_delete_account_script_for_a_student(client, app, student, school_class, capsys, caplog):
    import delete_account
    token = student
    play_level(client, token, 1, *CHAPTER_1[0][1:])
    # ohne --ja nur eine Vorschau, nichts gelöscht
    assert delete_account.main(["khalil"], app=app) == delete_account.EXIT_NOT_CONFIRMED
    out = capsys.readouterr().out
    assert "Konto: Khalil" in out and "Nichts gelöscht" in out and "--ja" in out
    assert login(client, "Khalil").status_code == 200
    with caplog.at_level("INFO"):
        assert delete_account.main(["khalil", "--ja"], app=app) == 0
    assert "Gelöscht: Khalil" in capsys.readouterr().out
    assert login(client, "Khalil").status_code == 401
    assert me(client, token).status_code == 401
    with app.app_context():
        assert User.query.filter_by(username="Khalil").count() == 0
        assert LevelProgress.query.count() == 0 and BuildingInstance.query.count() == 0
    text = "\n".join(r.getMessage() for r in caplog.records)
    assert "auth.account_deleted" in text and "Khalil" not in text
    # der Name ist danach wieder frei
    assert register(client, "Khalil").status_code == 201


def test_delete_account_script_for_a_teacher_keeps_students(client, app, teacher, student, school_class, capsys):
    import delete_account
    assert delete_account.main(["frau_schmidt"], app=app) == delete_account.EXIT_NOT_CONFIRMED
    out = capsys.readouterr().out
    assert "HBFI 12" in out and "1 Schülerkonten darin bleiben" in out
    assert delete_account.main(["frau_schmidt", "--ja"], app=app) == 0
    assert login(client, "frau_schmidt").status_code == 401
    # Schüler bleibt mit Fortschritt, nur ohne Klasse
    fresh = login(client, "Khalil").get_json()["access_token"]
    assert me(client, fresh).get_json()["class_id"] is None
    with app.app_context():
        assert SchoolClass.query.count() == 0


def test_delete_account_script_not_found_ambiguous_usage(client, app, capsys):
    import delete_account
    add_account(app, "Tom", "passwort-gross")
    add_account(app, "tom", "passwort-klein")
    assert delete_account.main(["niemand_xyz", "--ja"], app=app) == delete_account.EXIT_NOT_FOUND
    assert delete_account.main(["TOM", "--ja"], app=app) == delete_account.EXIT_AMBIGUOUS
    assert "Tom, tom" in capsys.readouterr().err
    assert delete_account.main([], app=app) == delete_account.EXIT_USAGE
    assert delete_account.main(["--ja"], app=app) == delete_account.EXIT_USAGE
    assert login(client, "Tom", password="passwort-gross").status_code == 200
    assert delete_account.main(["tom", "--ja"], app=app) == 0
    assert login(client, "tom", password="passwort-klein").status_code == 401
    assert login(client, "Tom", password="passwort-gross").status_code == 200
