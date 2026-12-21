"""Setzt die Datenbank komplett zurück und legt Katalog und Testkonten an.

Achtung: löscht alle Spielstände. Für den normalen Start reicht app.py (legt nur Fehlendes an).
Gibt es schon Konten, bricht das Skript ab, außer es wird mit --force gestartet.

Ohne Angaben entstehen die bekannten Demo-Konten (herr_mueller/lehrer123, Khalil/schueler123,
Klassencode AB12CD) – nur für den eigenen Rechner. Mit eigenen Passwörtern bekommt die Klasse
einen zufälligen Code (für einen öffentlichen Server):
    SEED_TEACHER_PASSWORD=...  SEED_STUDENT_PASSWORD=...  python seed.py
Im Docker-Image (SEED_REQUIRE_PASSWORDS=1) sind die Demo-Konten nur mit --demo erlaubt.
"""
import os
import sys

from werkzeug.security import generate_password_hash

from accounts import password_problem
from app import create_app
from catalog import ensure_catalog
from models import db, User, SchoolClass, BuildingType, Level, LevelUnlock
from api.classes import generate_class_code

TEACHER_PASSWORD = os.environ.get("SEED_TEACHER_PASSWORD", "")
STUDENT_PASSWORD = os.environ.get("SEED_STUDENT_PASSWORD", "")
CUSTOM = bool(TEACHER_PASSWORD or STUDENT_PASSWORD)

if CUSTOM and not (TEACHER_PASSWORD and STUDENT_PASSWORD):
    sys.exit("Abbruch: SEED_TEACHER_PASSWORD und SEED_STUDENT_PASSWORD bitte beide setzen.")
# eigene Passwörter für einen Server: dieselben Regeln wie bei der Registrierung (accounts.py)
if CUSTOM:
    for seed_password, seed_name in ((TEACHER_PASSWORD, "herr_mueller"), (STUDENT_PASSWORD, "Khalil")):
        problem = password_problem(seed_password, seed_name)
        if problem:
            sys.exit(f"Abbruch: Passwort für {seed_name} passt nicht ({problem[0]}): {problem[1]}")
if not CUSTOM and os.environ.get("SEED_REQUIRE_PASSWORDS") == "1" and "--demo" not in sys.argv:
    sys.exit(
        "Abbruch: Auf einem Server keine bekannten Demo-Passwörter. Eigene setzen:\n"
        "  docker compose exec -e SEED_TEACHER_PASSWORD=... -e SEED_STUDENT_PASSWORD=... backend python seed.py\n"
        "Nur zum Ausprobieren auf dem eigenen Rechner: docker compose exec backend python seed.py --demo"
    )

TEACHER = ("herr_mueller", TEACHER_PASSWORD or "lehrer123")
STUDENT = ("Khalil", STUDENT_PASSWORD or "schueler123")
CLASS_NAME = "HBFI 12"
# der bekannte Demo-Code nur für Demo-Konten; sonst kann sich jeder in die Klasse eintragen
DEMO_CLASS_CODE = "AB12CD"

app = create_app()


def reset_database():
    # users <-> classes verweisen gegenseitig aufeinander; mit foreign_keys=ON
    # liesse sich keine der beiden Tabellen löschen, solange Daten drin sind
    with db.engine.connect() as conn:
        is_sqlite = conn.dialect.name == "sqlite"
        if is_sqlite:
            conn.exec_driver_sql("PRAGMA foreign_keys=OFF")
        db.metadata.drop_all(bind=conn)
        db.metadata.create_all(bind=conn)
        conn.commit()
        if is_sqlite:
            conn.exec_driver_sql("PRAGMA foreign_keys=ON")


with app.app_context():
    # Schutz vor versehentlichem Löschen echter Spielstände
    # (create_app() hat die Tabellen schon angelegt)
    existing = User.query.count()
    if existing and "--force" not in sys.argv:
        print(f"Abbruch: Die Datenbank enthält schon {existing} Konten. Alles löschen und neu anlegen mit:")
        print("  python seed.py --force")
        sys.exit(1)

    reset_database()

    # 1. Katalog: Gebäudetypen, Level, Freischaltungen (catalog.py)
    ensure_catalog()

    # 2. Lehrer -> flush, damit lehrer.id existiert (noch kein commit)
    lehrer = User(
        username=TEACHER[0],
        password_hash=generate_password_hash(TEACHER[1]),
        role="teacher",
    )
    db.session.add(lehrer)
    db.session.flush()

    # 3. Klasse braucht lehrer.id
    bfi1 = SchoolClass(
        name=CLASS_NAME,
        class_code=generate_class_code() if CUSTOM else DEMO_CLASS_CODE,
        teacher_id=lehrer.id,
    )
    db.session.add(bfi1)
    db.session.flush()

    # 4. Schueler braucht bfi1.id
    student = User(
        username=STUDENT[0],
        password_hash=generate_password_hash(STUDENT[1]),
        role="student",
        class_id=bfi1.id,
    )
    db.session.add(student)

    # Ein commit am Ende: entweder alle Konten oder keins
    db.session.commit()

    # Kontrolle gegen das Production-Dokument: 30 Pflichtobjekte, 310 Tiles
    unlocks = LevelUnlock.query.all()
    types = {bt.code: bt for bt in BuildingType.query.all()}
    objekte = sum(u.count for u in unlocks)
    tiles = sum(u.count * types[u.building_code].width * types[u.building_code].height for u in unlocks)

    print("Datenbank:", db.engine.url)
    print("Level:", Level.query.count(), "| Gebaeudetypen:", len(types), "| Objekte:", objekte, "| Tiles:", tiles)
    print()
    print("Testkonten:")
    print(f"  Lehrkraft: {TEACHER[0]} / {TEACHER[1]}")
    print(f"  Schueler:  {STUDENT[0]} / {STUDENT[1]}  (Klasse {CLASS_NAME}, Code {bfi1.class_code})")
