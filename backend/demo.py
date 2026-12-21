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
Nur die Demo-Konten werden angefasst (siehe demo_users): Jedes Konto, das dieses Skript anlegt, steht
in derselben Transaktion in der Tabelle demo_accounts, und --reset löscht genau diese Konten, egal in
welcher Klasse sie inzwischen sind, auch nach einem abgebrochenen oder abgeschossenen Lauf.
Echte Konten bleiben, auch mit einem Demo-Namen und auch in der Demo-Klasse.
Demos älterer Versionen (ohne demo_accounts) erkennt legacy_demo_users am Zeitraum ihres Laufs.
Namen auf ".demo" kann sich auf der Seite niemand registrieren (api/auth.py), nur dieses Skript.
Gehört trotzdem einer der drei Anmeldenamen einem Konto, das nicht von diesem Skript stammt (angelegt
vor dieser Regel; bei lehrkraft.demo auch eine Lehrkraft ohne Demo-Klasse und ohne schueler.demo oder
stadt.demo aus ihrem Lauf), bricht das Skript ab, bevor es etwas löscht. Ist ein Name aus CLASSMATES
vergeben, nimmt das Skript einen Ersatznamen aus SPARE_NAMES.
Die Demo-Lehrkraft registriert sich mit ACCESS_CODE (wie jede Lehrkraft), die Demo-Schüler ohne Code.
Ist ACCESS_CODE nicht gesetzt, gilt nur für diesen Lauf und nur in dieser App-Instanz ein zufälliger
Code; für alle anderen Lehrkräfte bleibt die Registrierung geschlossen. Ebenso nur für diesen Lauf:
Namen auf ".demo" und Schüler-Registrierung trotz STUDENT_REGISTRATION=closed.

Am Ende steht ein fertiger Text für die Lehrkraft (Adresse, Code für Lehrkräfte, Demo-Konten, Passwort).
"""
import os
import random
import secrets
import sys
from datetime import timedelta, timezone

from sqlalchemy import event

from app import create_app
from citymap import get_city_map
from models import db, User, SchoolClass, BuildingInstance, LevelProgress, DemoAccount, utcnow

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
# Ersatz, falls ein Name aus CLASSMATES schon einem echten Konto gehört (normale Namen ohne ".demo")
SPARE_NAMES = ["tim.krause", "lara.fischer", "finn.weber", "marie.lange", "max.schulz", "clara.vogel",
               "leon.hartmann", "ida.kraus", "moritz.frank", "greta.berger", "anton.roth", "nele.peters"]
CITY_NAMES = ["Neustadt", "Codeburg", "Pythonia", "Nova City", "Bitstadt", "Lindenau"]


def readable_password():
    return "-".join(secrets.token_hex(2) for _ in range(3))


LOGIN_NAMES = [TEACHER, PLAYER, CITY]
CLASSMATE_NAMES = [name for name, *_ in CLASSMATES]
# alle Namen, die ein Demo-Schülerkonto haben kann (welche Ersatznamen ein Lauf nimmt, ändert sich)
STUDENT_NAMES = [PLAYER, CITY] + CLASSMATE_NAMES + SPARE_NAMES
DEMO_NAMES = [TEACHER] + STUDENT_NAMES


# So lange darf ein Lauf von demo.py höchstens dauern (lokal etwa 5 Sekunden, auf dem kleinen Server länger).
# Nur noch für Demos älterer Versionen ohne demo_accounts (legacy_demo_users).
DEMO_RUN_WINDOW = timedelta(minutes=10)

# Wahr nur, während Api.register ein Konto für die Demo registriert. Dann trägt record_demo_account das
# neue Konto in derselben Transaktion in demo_accounts ein: Es gibt keinen Moment, in dem ein Konto des
# Laufs schon besteht, aber noch nicht eingetragen ist. Registrierungen über die Seite laufen in einem
# anderen Prozess (gunicorn) und werden nie eingetragen.
_recording = False


@event.listens_for(User, "after_insert")
def record_demo_account(mapper, connection, user):
    if _recording:
        connection.execute(DemoAccount.__table__.insert().values(user_id=user.id))


def as_utc(dt):
    # SQLite liefert Zeitstempel ohne Zeitzone; gespeichert wird immer UTC
    return dt.replace(tzinfo=timezone.utc) if dt is not None and dt.tzinfo is None else dt


def run_window(teacher):
    """Nur für Demos älterer Versionen: Zeitraum, in dem der Lauf von demo.py mit dieser
    Demo-Lehrkraft seine Konten angelegt hat.

    Beginn: die Demo-Lehrkraft (sie wird als Erstes angelegt). Ende: stadt.demo, das letzte Konto
    eines fertigen Laufs. Ohne stadt.demo im Fenster wurde der Lauf abgebrochen (Fehler, Strg+C,
    abgeschossener Prozess); dann gilt höchstens DEMO_RUN_WINDOW. Rückgabe: (Beginn, Ende, fertig).
    """
    start = as_utc(teacher.created_at)
    latest = start + DEMO_RUN_WINDOW
    for city in User.query.filter_by(username=CITY, role="student"):
        if start <= as_utc(city.created_at) <= latest:
            return start, as_utc(city.created_at), True
    return start, latest, False


def demo_users():
    """Die Konten der Demo: genau die Konten in demo_accounts (siehe Api.register).

    Andere Konten gehören nie dazu, auch nicht mit einem Demo-Namen, in der Demo-Klasse, ohne Klasse
    oder während eines Laufs registriert. Nach einem abgebrochenen oder abgeschossenen Lauf stehen dort
    genau die Konten, die der Lauf schon angelegt hatte. Ohne Einträge stammt eine vorhandene Demo von
    einer älteren Version von demo.py: dann gilt legacy_demo_users.
    """
    recorded = User.query.join(DemoAccount, DemoAccount.user_id == User.id).order_by(User.id).all()
    return recorded or legacy_demo_users()


def is_legacy_demo_teacher(teacher):
    """Stammt diese Lehrkraft lehrkraft.demo aus einem Lauf einer älteren Version? Ja, wenn sie eine
    Klasse "Demo-Klasse" hat oder schueler.demo oder stadt.demo im Zeitraum ihres Laufs angelegt wurde
    (diese Namen vergab schon damals nur demo.py). Eine echte Lehrkraft, die vor der Reservierung von
    ".demo" so hieß, zählt nicht: Dann bricht build_demo über foreign_name_holders ab."""
    if SchoolClass.query.filter_by(teacher_id=teacher.id, name=CLASS_NAME).first():
        return True
    start = as_utc(teacher.created_at)
    return any(start <= as_utc(u.created_at) <= start + DEMO_RUN_WINDOW
               for u in User.query.filter(User.username.in_([PLAYER, CITY]), User.role == "student"))


def legacy_demo_users():
    """Demo einer älteren Version von demo.py (ohne demo_accounts): die Demo-Lehrkraft und die
    Schülerkonten, die derselbe Lauf angelegt hat.

    Ein Schülerkonto mit einem Namen aus STUDENT_NAMES zählt nur, wenn es im Zeitraum des Laufs
    angelegt wurde (run_window) und außerdem
      - einen Namen auf ".demo" hat (Klasse egal, denn schueler.demo kann nach dem Löschen der
        Demo-Klasse über "Klasse beitreten" in einer anderen Klasse sein), oder
      - in einer Klasse der Demo-Lehrkraft ist, oder
      - keine Klasse hat (die Demo-Klasse wurde gelöscht) und der Lauf fertig wurde.
    Echte Konten, die sich vor dem Lauf oder nach einem fertigen Lauf registriert haben, liegen außerhalb
    des Zeitraums. Grenze dieser Regel: Wer sich während eines solchen alten Laufs (einige Sekunden) mit
    einem freien Demo-Namen registriert hat, zählt als Demo-Konto, sobald er in der Demo-Klasse ist
    oder ohne Klasse und stadt.demo dieses Laufs besteht (auch wenn der Lauf danach abgeschossen wurde).
    Das erste --reset mit dieser Version ersetzt solche Demos; danach gilt nur noch demo_accounts.
    """
    teacher = User.query.filter_by(username=TEACHER, role="teacher").first()
    if not teacher or not is_legacy_demo_teacher(teacher):
        return []
    start, end, complete = run_window(teacher)
    class_ids = {c.id for c in SchoolClass.query.filter_by(teacher_id=teacher.id)}
    students = [u for u in User.query.filter(User.username.in_(STUDENT_NAMES), User.role == "student")
                if start <= as_utc(u.created_at) <= end
                and (u.username in LOGIN_NAMES or u.class_id in class_ids
                     or (complete and u.class_id is None))]
    return [teacher] + students


def foreign_name_holders():
    """Anmeldenamen der Demo (lehrkraft.demo usw.), die schon anderen Konten gehören.
    Diese Konten werden nie gelöscht. Neu registrieren lassen sich solche Namen nicht mehr."""
    own = {u.id for u in demo_users()}
    return sorted(u.username for u in User.query.filter(User.username.in_(LOGIN_NAMES)) if u.id not in own)


def classmate_names(own_ids=()):
    """Namen für die Beispiel-Schüler. Gehört ein Name schon einem anderen Konto, kommt ein Ersatz
    aus SPARE_NAMES. Konten in own_ids (die alten Demo-Konten, die gleich gelöscht werden) zählen
    nicht als vergeben. Läuft vor dem Löschen, damit ein Abbruch hier nichts ändert."""
    taken = {u.username for u in User.query.filter(User.username.in_(CLASSMATE_NAMES + SPARE_NAMES))
             if u.id not in own_ids}
    spares = [name for name in SPARE_NAMES if name not in taken]
    names = []
    for name in CLASSMATE_NAMES:
        if name not in taken:
            names.append(name)
        elif spares:
            names.append(spares.pop(0))
        else:
            raise SystemExit("Abbruch: zu viele Namen der Demo-Klasse sind vergeben (nichts geändert): "
                             + ", ".join(sorted(taken)))
    return names


def remove_users(users):
    """Löscht genau diese Konten mit Fortschritt und Gebäuden, dazu die Klassen der Demo-Lehrkraft,
    falls sie dabei ist. Andere Konten in diesen Klassen verlieren nur die Klasse."""
    ids = [u.id for u in users]
    if not ids:
        return 0
    BuildingInstance.query.filter(BuildingInstance.user_id.in_(ids)).delete(synchronize_session=False)
    LevelProgress.query.filter(LevelProgress.user_id.in_(ids)).delete(synchronize_session=False)
    DemoAccount.query.filter(DemoAccount.user_id.in_(ids)).delete(synchronize_session=False)
    teacher_ids = [u.id for u in users if u.role == "teacher" and u.username == TEACHER]
    classes = SchoolClass.query.filter(SchoolClass.teacher_id.in_(teacher_ids)).all() if teacher_ids else []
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


def remove_demo():
    """Löscht nur die Demo-Konten (demo_users), ihre Klassen, Fortschritte und Gebäude."""
    return remove_users(demo_users())


class Api:
    """Ruft die echte API auf (Flask-Testclient), damit alle Spielregeln gelten."""

    def __init__(self, app):
        self.app = app
        self.client = app.test_client()
        # IDs der Konten, die dieser Lauf angelegt hat (nur sie werden nach einem Fehler entfernt)
        self.created = []

    def call(self, method, path, token=None, body=None, expect=(200, 201)):
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        response = self.client.open(f"/api{path}", method=method, json=body, headers=headers)
        if response.status_code not in expect:
            raise RuntimeError(f"{method} {path}: {response.status_code} {response.get_json()}")
        return response.get_json()

    def register(self, name, password, role, class_code=None):
        """Registrieren: Lehrkräfte mit dem Code dieser App-Instanz (ACCESS_CODE), Schüler ohne Code.
        Das neue Konto steht in derselben Transaktion in demo_accounts (record_demo_account)."""
        global _recording
        body = {"name": name, "password": password, "role": role, "class_code": class_code}
        if role == "teacher":
            body["access_code"] = self.app.config.get("ACCESS_CODE")
        _recording = True
        try:
            result = self.call("POST", "/auth/register", body=body)
        finally:
            _recording = False
        self.created.append(result["id"])
        return result["access_token"]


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
        # alles prüfen, bevor etwas gelöscht wird: bei einem Abbruch bleiben auch die alten Demo-Konten
        taken = foreign_name_holders()
        if taken:
            raise SystemExit("Abbruch: Diese Namen gehören schon anderen Konten (nichts geändert): " + ", ".join(taken))
        names = classmate_names({u.id for u in existing})
        if existing:
            remove_users(existing)
        api = Api(app)
        try:
            return create_demo(app, api, password, rng, names)
        except BaseException:
            # nichts Halbfertiges zurücklassen, auch nicht bei Strg+C. Entfernt wird nur, was dieser Lauf
            # selbst angelegt hat (api.created); wer sich währenddessen registriert hat, bleibt.
            db.session.rollback()
            remove_users(User.query.filter(User.id.in_(api.created)).all())
            raise


def create_demo(app, api, password, rng, names):
    """Ohne ACCESS_CODE gilt für diesen Lauf ein zufälliger Code, nur in dieser App-Instanz.
    DEMO_SETUP erlaubt nur für diesen Lauf Namen auf ".demo" und Schüler trotz
    STUDENT_REGISTRATION=closed. Danach ist alles wieder wie vorher."""
    before = app.config.get("ACCESS_CODE"), app.config.get("DEMO_SETUP")
    app.config["ACCESS_CODE"] = before[0] or secrets.token_hex(16)
    app.config["DEMO_SETUP"] = True
    try:
        return fill_demo(app, api, password, rng, names)
    finally:
        app.config["ACCESS_CODE"], app.config["DEMO_SETUP"] = before


def fill_demo(app, api, password, rng, names):
    teacher_token = api.register(TEACHER, password, "teacher")
    school_class = api.call("POST", "/teacher/classes", teacher_token, {"name": CLASS_NAME})
    code = school_class["class_code"]

    for i, (name, (_, completed, after, days)) in enumerate(zip(names, CLASSMATES)):
        token = api.register(name, secrets.token_urlsafe(16), "student", code)
        play(app, api, token, completed, after, rng, CITY_NAMES[i % len(CITY_NAMES)])

    api.register(PLAYER, password, "student", code)
    city_token = api.register(CITY, password, "student", code)
    play(app, api, city_token, 5, None, rng, "Nova City")

    # letzte Aktivität wie in einer echten Klasse verteilen (die API setzt sie sonst auf "jetzt")
    now = utcnow()
    activity = {name: days for name, (_, _, _, days) in zip(names, CLASSMATES)}
    activity[PLAYER] = None
    activity[CITY] = 0
    for user in User.query.filter(User.username.in_(list(activity))).all():
        days = activity[user.username]
        user.last_active_at = None if days is None else now - timedelta(days=days, hours=rng.randint(1, 8))
    db.session.commit()

    # Hat sich während des Laufs jemand mit einem noch freien Demo-Namen registriert, egal in welcher
    # Klasse und mit welcher Rolle, liegt sein Konto im Zeitraum des Laufs. Für diese Version ist das
    # harmlos (demo_users zählt nur demo_accounts), aber eine Version ohne demo_accounts (Zurückrollen)
    # hielte es später für ein Demo-Konto, sobald es ohne Klasse oder in der Demo-Klasse ist. Deshalb den
    # Lauf zurücknehmen (build_demo entfernt nur die Konten dieses Laufs); beim nächsten Lauf ist das
    # Konto älter als die Demo-Lehrkraft und damit auch nach der alten Regel geschützt.
    created = set(api.created)
    start, end = as_utc(db.session.get(User, api.created[0]).created_at), utcnow()
    others = sorted(u.username for u in User.query.filter(User.username.in_(STUDENT_NAMES))
                    if u.id not in created and start <= as_utc(u.created_at) <= end)
    if others:
        raise SystemExit("Abbruch: Während des Laufs hat sich jemand mit einem Demo-Namen registriert ("
                         + ", ".join(others) + "). Die Demo wurde wieder entfernt, dieses Konto bleibt. "
                         "Bitte demo.py noch einmal starten.")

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
                "nur Buchstaben, Ziffern, Bindestriche), die Registrierung für Lehrkräfte ist geschlossen\n"
                "(Schüler können sich weiter registrieren). Vor dem Senden ACCESS_CODE in .env setzen,\n"
                "das Backend neu starten und ‹Code für Lehrkräfte› ersetzen.\n\n")
    code = access_code or "‹Code für Lehrkräfte›"
    line = "-" * 72
    return f"""
{note}Text für die Lehrkraft (zwischen den Linien kopieren):
{line}
Betreff: City of Code – Zugang zum Prototyp

Guten Tag,

hier ist der Zugang zu City of Code, unserem Python-Lernspiel. Es ist
ein Prototyp mit den ersten 5 Missionen.

Adresse:              {SITE}
Code für Lehrkräfte:  {code}
                      (nur für Sie, nicht für Ihre Schülerinnen und
                      Schüler; Groß- und Kleinschreibung zählt)

Demo-Konten, Passwort für alle drei: {password}
  {TEACHER:<15} Lehrkraft mit der Klasse „{CLASS_NAME}“
                  ({result["students"]} Schülerinnen und Schüler, {len(CLASSMATES)} davon mit
                  Beispiel-Fortschritt)
  {PLAYER:<15} neues Schülerkonto, beginnt bei Mission 1
  {CITY:<15} alle 5 Missionen gelöst, fertige Stadt

Sie können auch ein eigenes Konto anlegen: „Registrieren“, bei „Ich bin“
„Lehrkraft“ wählen und den Code für Lehrkräfte eingeben. Eigene Klassen
legen Sie bitte dort an: Das Demo-Konto wird von Zeit zu Zeit
zurückgesetzt, Klassen darin werden dabei gelöscht.

Schülerinnen und Schüler brauchen nur Benutzername und Passwort. Damit
sie in Ihrer Übersicht erscheinen, geben sie den Klassencode Ihrer
Klasse bei der Registrierung ein oder später im Spiel über das Menü
oben rechts.

Ein kurzes Video mit einem Rundgang ist angehängt.

Über eine Rückmeldung freuen wir uns, eine Antwort auf diese
Nachricht genügt.

Viele Grüße
Ihr City-of-Code-Team
{line}
Klassencode der Demo-Klasse: {result["class_code"]}
"""


if __name__ == "__main__":
    main()
