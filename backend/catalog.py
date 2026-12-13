"""Eingefrorener Katalog: 20 Gebaeudetypen, 20 Level und ihre Freischaltungen.

Quelle: docs/prototyp-schnittstellen.md Abschnitt 2 (Production-Dokument Abschnitt 13/18/19, Leon Abschnitt 5/6).
ensure_catalog() wird beim Start der App aufgerufen und von seed.py benutzt.
"""
from models import db, BuildingType, Level, LevelUnlock

# Gebaeudetypen: (code, name, anzahl, groesse, requires_access)
# groesse = Kantenlaenge, alle Footprints sind quadratisch
BUILDING_TYPES = [
    ("bauamt", "Bauamt", 1, 3, True),
    ("ortsschild", "Ortsschild", 1, 1, False),
    ("wohnhaus", "Wohnhaus", 10, 2, True),
    ("lagerhaus", "Lagerhaus", 1, 3, True),
    ("stromstation", "Stromstation", 1, 3, True),
    ("buergerbuero", "Bürgerbüro", 1, 3, True),
    ("bank", "Bank", 1, 3, True),
    ("rathaus", "Rathaus", 1, 4, True),
    ("feuerwehr", "Feuerwehr", 2, 3, True),
    ("verkehrszentrale", "Verkehrszentrale", 1, 3, True),
    ("wohnkomplex", "Wohnkomplex", 1, 4, True),
    ("forstbetrieb", "Forstbetrieb", 1, 3, True),
    ("strassenmeisterei", "Straßenmeisterei", 1, 2, True),
    ("recyclingzentrum", "Recyclingzentrum", 1, 4, True),
    ("fabrik", "Fabrik", 1, 5, True),
    ("stadtpark", "Stadtpark", 1, 5, False),
    ("notrufzentrale", "Notrufzentrale", 1, 3, True),
    ("krankenhaus", "Krankenhaus", 1, 5, True),
    ("schule", "Schule", 1, 4, True),
    ("universitaet", "Universität", 1, 6, True),
]

# Level: (nummer, titel, kapitel, python_woche, {gebaeude_code: anzahl})
# python_woche: Landingpage "LERNE ECHTES PYTHON" (Woche 1-6)
LEVELS = [
    (1, "Systemstart", 1, 1, {"bauamt": 1}),
    (2, "Der Name der Stadt", 1, 1, {"ortsschild": 1}),
    (3, "Die ersten Bewohner", 1, 1, {"wohnhaus": 1}),
    (4, "Das Materialdepot", 1, 1, {"lagerhaus": 1}),
    (5, "Energieversorgung", 2, 2, {"stromstation": 1}),
    (6, "Bürgerregistrierung", 2, 2, {"buergerbuero": 1}),
    (7, "Das Stadtbudget", 2, 2, {"bank": 1}),
    (8, "Das Rathaus", 2, 3, {"rathaus": 1}),
    (9, "Feueralarm", 2, 3, {"feuerwehr": 2}),
    (10, "Verkehrssteuerung", 2, 3, {"verkehrszentrale": 1}),
    (11, "Wohnungsnot", 3, 4, {"wohnhaus": 9, "wohnkomplex": 1}),
    (12, "Holzversorgung", 3, 4, {"forstbetrieb": 1}),
    (13, "Die Nachtschicht", 3, 4, {"strassenmeisterei": 1}),
    (14, "Der Müllkreislauf", 3, 4, {"recyclingzentrum": 1}),
    (15, "Die Produktionsroutine", 4, 5, {"fabrik": 1}),
    (16, "Das grüne Herz", 4, 5, {"stadtpark": 1}),
    (17, "Die Notrufzentrale", 4, 5, {"notrufzentrale": 1}),
    (18, "Krankenhausbetrieb", 4, 6, {"krankenhaus": 1}),
    (19, "Das Bildungszentrum", 4, 6, {"schule": 1}),
    (20, "Der Systemcheck", 4, 6, {"universitaet": 1}),
]

COIN_REWARD = 25  # Platzhalter, exakte Werte erst nach Prototyp (Abschnitt 72)


def ensure_catalog():
    """Legt fehlende Katalogzeilen an und gleicht bestehende an. Spielstaende bleiben unberuehrt."""
    # 1. Gebaeudetypen (Pflichtobjekte sind immer kostenlos -> price=None)
    types = {bt.code: bt for bt in BuildingType.query.all()}
    for code, name, anzahl, groesse, zugang in BUILDING_TYPES:
        bt = types.get(code)
        if not bt:
            bt = BuildingType(code=code)
            db.session.add(bt)
        bt.name = name
        bt.category = "main"
        bt.width = groesse
        bt.height = groesse
        bt.max_count = anzahl
        bt.price = None
        bt.requires_access = zugang
        bt.asset_key = code
    db.session.flush()  # Typen muessen vor den Freischaltungen existieren (foreign_keys=ON)

    # 2. Level
    levels = {lv.number: lv for lv in Level.query.all()}
    for nummer, titel, kapitel, woche, _ in LEVELS:
        level = levels.get(nummer)
        if not level:
            level = Level(number=nummer)
            db.session.add(level)
            levels[nummer] = level
        level.title = titel
        level.chapter = kapitel
        level.python_week = woche
        level.validator_key = f"level_{nummer:02d}"
        level.coin_reward = COIN_REWARD
    db.session.flush()  # level.id wird fuer LevelUnlock gebraucht

    # 3. Freischaltungen (Level 11 schaltet zwei Typen frei)
    for nummer, _, _, _, unlocks in LEVELS:
        level = levels[nummer]
        existing = {u.building_code: u for u in LevelUnlock.query.filter_by(level_id=level.id)}
        for code, anzahl in unlocks.items():
            unlock = existing.pop(code, None)
            if unlock:
                unlock.count = anzahl
            else:
                db.session.add(LevelUnlock(level_id=level.id, building_code=code, count=anzahl))
        # veraltete Freischaltungen sind reine Katalogdaten und duerfen weg
        for unlock in existing.values():
            db.session.delete(unlock)

    db.session.commit()
