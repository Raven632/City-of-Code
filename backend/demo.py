"""Demo-Zugang für eine Lehrkraft, die City of Code ausprobieren möchte.

Legt an (ohne die Datenbank zu leeren):
  - Lehrkraft  lehrkraft.demo  mit der Klasse "Demo-Klasse" (zufälliger Klassencode)
  - 12 Schülerinnen und Schüler mit unterschiedlichem Fortschritt (für Tabelle und Diagramme)
  - schueler.demo  – neues Schülerkonto zum Selberspielen (Mission 1)
  - stadt.demo     – Schülerkonto mit allen 5 Missionen und fertiger Stadt

Der Fortschritt entsteht über dieselbe API wie im Spiel (Versuche, Bestehen, Gebäude setzen),
also mit Münzen, Freischaltungen und gültigen Bauplätzen nach den normalen Regeln.

Auf dem Server (im Projektordner, nach dem Aktualisieren des Backends):
    docker compose exec backend python demo.py                       # Passwort zufällig, wird angezeigt
    docker compose exec -e DEMO_PASSWORD=... backend python demo.py  # eigenes Passwort
    docker compose exec backend python demo.py --reset               # Demo-Konten neu anlegen
Lokal im Ordner backend: python demo.py (gleiche Optionen).
Nur die Demo-Konten werden angefasst: die Demo-Lehrkraft, Konten mit Demo-Namen in ihren Klassen und,
falls die Lehrkraft die Demo-Klasse gelöscht hat, Konten mit Demo-Namen ohne Klasse, die demo.py im selben
Lauf wie die Demo-Lehrkraft angelegt hat (siehe demo_users).
Gehört ein Demo-Name schon einem anderen Konto, bricht das Skript ab, ohne etwas zu ändern.
Die Demo-Konten registrieren sich mit ACCESS_CODE (wie alle anderen auch). Ist er nicht gesetzt, gilt nur
für diesen Lauf und nur in dieser App-Instanz ein zufälliger Code; für alle anderen bleibt die
Registrierung geschlossen.

Am Ende steht ein fertiger Text für die Lehrkraft (Adresse, Zugangscode, Demo-Konten, Passwort).
"""
import os
import random
import secrets
import sys
from datetime import timedelta, timezone

from app import create_app
from citymap import get_city_map
from models import db, User, SchoolClass, BuildingType, BuildingInstance, LevelProgress, utcnow

TEACHER = "lehrkraft.demo"
PLAYER = "schueler.demo"
CITY = "stadt.demo"
CLASS_NAME = "Demo-Klasse"
SITE = os.environ.get("DEMO_URL", "https://cityofcode.de")

# Name, abgeschlossene Missionen, danach: "pending" = Code gelöst, Gebäude noch nicht gesetzt,
# "trying" = nächste Mission angefangen (nur Versuche), None = nichts weiter; Tage seit letzter Aktivität
CLASSMATES = [
    ("mia.schneider", 5, None, 0),
    ("noah.becker", 5, None, 1),
    ("lea.hoffmann", 4, "trying", 0),
    ("ben.wagner", 4, "pending", 2),
    ("emma.koch", 3, "trying", 1),
    ("paul.richter", 3, None, 3),
    ("sofia.klein", 2, "pending", 0),
    ("elias.wolf", 2, "trying", 4),
    ("hannah.neumann", 1, "trying", 1),
    ("jonas.schwarz", 1, None, 6),
    ("lina.zimmermann", 0, "trying", 2),
    ("luca.braun", 0, None, 9),
]
CITY_NAMES = ["Neustadt", "Codeburg", "Pythonia", "Nova City", "Bitstadt", "Lindenau"]


def readable_password():
    return "-".join(secrets.token_hex(2) for _ in range(3))


DEMO_NAMES = [TEACHER, PLAYER, CITY] + [name for name, *_ in CLASSMATES]
STUDENT_NAMES = set(DEMO_NAMES) - {TEACHER}


# So lange darf ein Lauf von demo.py höchstens dauern (lokal etwa 5 Sekunden, auf dem kleinen Server länger).
DEMO_RUN_WINDOW = timedelta(minutes=10)


def as_utc(dt):
    # SQLite liefert Zeitstempel ohne Zeitzone; gespeichert wird immer UTC
    return dt.replace(tzinfo=timezone.utc) if dt is not None and dt.tzinfo is None else dt


def demo_users(classless=True):
    """Nur echte Demo-Konten: die Demo-Lehrkraft und Konten mit Demo-Namen in ihren Klassen.

    Hat die Lehrkraft die Demo-Klasse gelöscht, sind die Demo-Schüler ohne Klasse. Konten ohne Klasse
    mit Demo-Namen zählen nur dann als Demo-Konten, wenn beides gilt:
      - Sie wurden nach der Demo-Lehrkraft und höchstens DEMO_RUN_WINDOW danach angelegt, also im
        selben Lauf von demo.py. Ein echtes Konto, das den Namen vorher hatte, ist älter. Mit ihm bricht
        demo.py ab und legt die Lehrkraft gar nicht erst an.
      - Der Demo-Satz ist vollständig: Jeder Schülername aus DEMO_NAMES gehört einem Schülerkonto in
        einer Klasse der Lehrkraft oder einem solchen Konto ohne Klasse. Ein fertiger Lauf legt alle
        Namen an. Ein abgebrochener Lauf (Fehler, Strg+C, abgeschossener Prozess) nicht; dann zählen
        Konten ohne Klasse als fremd, und demo.py bricht ab, statt sie zu löschen. So kann ein echter
        Schüler, der sich nach einem abgebrochenen Lauf einen noch freien Demo-Namen nimmt, nie als
        Demo-Konto gelöscht werden.
      - Ein Name, der später frei wird (etwa wenn ein Demo-Konto gelöscht wird) und dann von jemand
        anderem registriert wird, liegt außerhalb des Fensters und bleibt geschützt.
    classless=False: nur die Konten in den Klassen (Aufräumen nach einem abgebrochenen Lauf, siehe build_demo).
    """
    teacher = User.query.filter_by(username=TEACHER, role="teacher").first()
    if not teacher:
        return []
    class_ids = [c.id for c in SchoolClass.query.filter_by(teacher_id=teacher.id)]
    students = User.query.filter(User.username.in_(DEMO_NAMES), User.role == "student",
                                 User.class_id.in_(class_ids)).all() if class_ids else []
    if not classless:
        return [teacher] + students
    start = as_utc(teacher.created_at)
    without_class = [u for u in User.query.filter(User.username.in_(DEMO_NAMES), User.role == "student",
                                                  User.class_id.is_(None))
                     if start <= as_utc(u.created_at) <= start + DEMO_RUN_WINDOW]
    if {u.username for u in students + without_class} != STUDENT_NAMES:
        return [teacher] + students
    return [teacher] + students + without_class


def foreign_name_holders():
    """Demo-Namen, die schon anderen (echten) Konten gehören – diese werden nie gelöscht."""
    own = {u.id for u in demo_users()}
    return sorted(u.username for u in User.query.filter(User.username.in_(DEMO_NAMES)) if u.id not in own)


def remove_demo(classless=True):
    """Löscht nur die Demo-Konten, ihre Klasse, Fortschritte und Gebäude."""
    users = demo_users(classless)
    ids = [u.id for u in users]
    if not ids:
        return 0
    BuildingInstance.query.filter(BuildingInstance.user_id.in_(ids)).delete(synchronize_session=False)
    LevelProgress.query.filter(LevelProgress.user_id.in_(ids)).delete(synchronize_session=False)
    teacher = next((u for u in users if u.username == TEACHER), None)
    classes = SchoolClass.query.filter_by(teacher_id=teacher.id).all() if teacher else []
    class_ids = [c.id for c in classes]
    # Konten anderer Personen, die sich in die Demo-Klasse eingetragen haben, verlieren nur die Klasse
    if class_ids:
        User.query.filter(User.class_id.in_(class_ids), ~User.id.in_(ids)).update(
            {User.class_id: None}, synchronize_session=False)
    for user in users:
        user.class_id = None
    db.session.flush()
    for school_class in classes:
        db.session.delete(school_class)
    db.session.flush()
    for user in users:
        db.session.delete(user)
    db.session.commit()
    return len(users)


class Api:
    """Ruft die echte API auf (Flask-Testclient), damit alle Spielregeln gelten."""

    def __init__(self, app):
        self.app = app
        self.client = app.test_client()

    def call(self, method, path, token=None, body=None, expect=(200, 201)):
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        response = self.client.open(f"/api{path}", method=method, json=body, headers=headers)
        if response.status_code not in expect:
            raise RuntimeError(f"{method} {path}: {response.status_code} {response.get_json()}")
        return response.get_json()

    def register(self, name, password, role, class_code=None):
        """Registrieren mit dem Zugangscode dieser App-Instanz (ACCESS_CODE)."""
        body = {"name": name, "password": password, "role": role, "class_code": class_code,
                "access_code": self.app.config.get("ACCESS_CODE")}
        return self.call("POST", "/auth/register", body=body)["access_token"]


def place_all(app, api, token, rng):
    """Setzt alle noch nicht gesetzten Gebäude auf gültige Plätze, möglichst nah an der Stadtmitte."""
    city_map = get_city_map(app.config["CITY_MAP_PATH"])
    state = api.call("GET", "/student/state", token)
    catalog = state["catalog"]
    start_x = int(city_map.properties.get("start_x", city_map.width // 2))
    start_y = int(city_map.properties.get("start_y", city_map.height // 2))
    # jede Stadt etwas anders: der bevorzugte Mittelpunkt wandert ein paar Felder
    cx, cy = start_x + rng.randint(-3, 3), start_y + rng.randint(-3, 3)
    candidates = sorted(
        ((x, y) for y in range(city_map.height) for x in range(city_map.width)),
        key=lambda p: (p[0] - cx) ** 2 + (p[1] - cy) ** 2 + rng.random(),
    )
    occupied = {}
    for b in state["buildings"]:
        if b["x"] is not None:
            t = catalog[b["code"]]
            for dy in range(t["height"]):
                for dx in range(t["width"]):
                    occupied[(b["x"] + dx, b["y"] + dy)] = t["name"]
    placed = 0
    for b in state["buildings"]:
        if b["x"] is not None:
            continue
        t = catalog[b["code"]]
        for x, y in candidates:
            ok, _ = city_map.check_position(x, y, t["width"], t["height"], t["requires_access"],
                                            state["unlocked_zones"], occupied)
            if not ok:
                continue
            # ein Feld Abstand zu eigenen Gebäuden, damit die Stadt nicht zusammenklebt
            ring = [(x + dx, y + dy) for dy in range(-1, t["height"] + 1) for dx in range(-1, t["width"] + 1)]
            if any(cell in occupied for cell in ring):
                continue
            state = api.call("PUT", f"/student/buildings/{b['id']}/position", token, {"x": x, "y": y})
            for dy in range(t["height"]):
                for dx in range(t["width"]):
                    occupied[(x + dx, y + dy)] = t["name"]
            placed += 1
            break
    return placed


def play(app, api, token, completed, after, rng, city_name):
    """Spielt die ersten `completed` Missionen durch; danach optional angefangen oder ohne Platzierung."""
    for number in range(1, completed + 1):
        for _ in range(rng.randint(0, 3)):
            api.call("POST", f"/student/levels/{number}/attempt", token)
        body = {"city_name": city_name} if number == 2 else {}
        api.call("POST", f"/student/levels/{number}/pass", token, body)
        place_all(app, api, token, rng)
    nxt = completed + 1
    if after == "trying" and nxt <= 5:
        for _ in range(rng.randint(1, 4)):
            api.call("POST", f"/student/levels/{nxt}/attempt", token)
    elif after == "pending" and nxt <= 5:
        for _ in range(rng.randint(0, 2)):
            api.call("POST", f"/student/levels/{nxt}/attempt", token)
        body = {"city_name": city_name} if nxt == 2 else {}
        api.call("POST", f"/student/levels/{nxt}/pass", token, body)


def build_demo(app, password, reset=False, seed=7):
    rng = random.Random(seed)
    with app.app_context():
        existing = demo_users()
        if existing and not reset:
            return None
        # vor dem Löschen prüfen, damit bei einem Abbruch auch die alten Demo-Konten bleiben
        taken = foreign_name_holders()
        if taken:
            raise SystemExit("Abbruch: Diese Namen gehören schon anderen Konten (nichts geändert): " + ", ".join(taken))
        if existing:
            remove_demo()
        try:
            return create_demo(app, password, rng)
        except BaseException:
            # nichts Halbfertiges zurücklassen, auch nicht bei Strg+C. Alles, was dieser Lauf angelegt
            # hat, steht in der Demo-Klasse; ein Konto ohne Klasse mit Demo-Namen hat sich währenddessen
            # jemand anderes registriert (daran ist der Lauf gescheitert) und bleibt.
            db.session.rollback()
            remove_demo(classless=False)
            raise


def create_demo(app, password, rng):
    """Ohne ACCESS_CODE gilt für diesen Lauf ein zufälliger Code, nur in dieser App-Instanz;
    danach ist alles wieder wie vorher (Registrierung für alle anderen geschlossen)."""
    before = app.config.get("ACCESS_CODE")
    app.config["ACCESS_CODE"] = before or secrets.token_hex(16)
    try:
        return fill_demo(app, Api(app), password, rng)
    finally:
        app.config["ACCESS_CODE"] = before


def fill_demo(app, api, password, rng):
    teacher_token = api.register(TEACHER, password, "teacher")
    school_class = api.call("POST", "/teacher/classes", teacher_token, {"name": CLASS_NAME})
    code = school_class["class_code"]

    for i, (name, completed, after, days) in enumerate(CLASSMATES):
        token = api.register(name, secrets.token_urlsafe(16), "student", code)
        play(app, api, token, completed, after, rng, CITY_NAMES[i % len(CITY_NAMES)])

    api.register(PLAYER, password, "student", code)
    city_token = api.register(CITY, password, "student", code)
    play(app, api, city_token, 5, None, rng, "Nova City")

    # letzte Aktivität wie in einer echten Klasse verteilen (die API setzt sie sonst auf "jetzt")
    now = utcnow()
    activity = {name: days for name, _, _, days in CLASSMATES}
    activity[PLAYER] = None
    activity[CITY] = 0
    for user in User.query.filter(User.username.in_(list(activity))).all():
        days = activity[user.username]
        user.last_active_at = None if days is None else now - timedelta(days=days, hours=rng.randint(1, 8))
    db.session.commit()

    return {"class_code": code, "students": len(CLASSMATES) + 2}


def main():
    reset = "--reset" in sys.argv
    password = os.environ.get("DEMO_PASSWORD") or readable_password()
    if len(password) < 6:
        sys.exit("Abbruch: DEMO_PASSWORD braucht mindestens 6 Zeichen.")

    app = create_app()
    result = build_demo(app, password, reset=reset)
    if result is None:
        sys.exit("Die Demo-Konten gibt es schon. Neu anlegen (alter Demo-Fortschritt geht verloren):\n"
                 "  docker compose exec backend python demo.py --reset   (lokal: python demo.py --reset)")

    print(teacher_message(password, result, app.config.get("ACCESS_CODE")))


def teacher_message(password, result, access_code):
    """Fertiger Text für die Lehrkraft. Ohne ACCESS_CODE steht dort ein Platzhalter."""
    note = ""
    if not access_code:
        note = ("Hinweis für das Team: ACCESS_CODE fehlt oder erfüllt die Regel nicht (mindestens 10 Zeichen,\n"
                "nur Buchstaben, Ziffern, Bindestriche), die Registrierung ist geschlossen.\n"
                "Vor dem Senden ACCESS_CODE in .env setzen, das Backend neu starten und ‹Zugangscode› ersetzen.\n\n")
    code = access_code or "‹Zugangscode›"
    line = "-" * 72
    return f"""
{note}Text für die Lehrkraft (zwischen den Linien kopieren):
{line}
Betreff: City of Code – Zugang zum Prototyp

Guten Tag,

hier ist der Zugang zu City of Code, unserem Python-Lernspiel. Es ist ein
Prototyp mit den ersten 5 Missionen.

Adresse:      {SITE}
Zugangscode:  {code}
              (für eigene Konten; Groß- und Kleinschreibung zählt)

Demo-Konten, Passwort für alle drei: {password}
  {TEACHER:<15} Lehrkraft mit der Klasse „{CLASS_NAME}“ ({result["students"]} Schülerinnen
                  und Schüler, {len(CLASSMATES)} davon mit Beispiel-Fortschritt)
  {PLAYER:<15} neues Schülerkonto, beginnt bei Mission 1
  {CITY:<15} alle 5 Missionen gelöst, fertige Stadt

Sie können auch ein eigenes Konto anlegen: „Registrieren“, Rolle Lehrkraft,
mit dem Zugangscode. Schülerinnen und Schüler brauchen ebenfalls den
Zugangscode. Damit sie in Ihrer Klassenübersicht erscheinen, geben sie bei
der Registrierung zusätzlich den Klassencode Ihrer Klasse ein. Wer schon ein
Konto hat, trägt den Klassencode im Spiel über das Menü oben rechts ein.

Ein kurzes Video mit einem Rundgang ist angehängt.

Über eine Rückmeldung freuen wir uns, eine Antwort auf diese Nachricht genügt.

Viele Grüße
Ihr City-of-Code-Team
{line}
Klassencode der Demo-Klasse: {result["class_code"]}
"""


if __name__ == "__main__":
    main()
