"""
Prueft die Stadtkarte frontend/public/maps/city.tmj gegen den Vertrag
(docs/prototyp-schnittstellen.md, Abschnitt 2 und 3).

Geprueft wird:
  - JSON-Struktur, Tileset, Ebenen (Namen, Laenge der Daten), Map-Properties
  - jede verwendete GID hat einen Typ, jede Ebene enthaelt nur erlaubte Typen
  - Regeln: Buildable nur auf lot/grass, Hindernisse in Bezirken sind Blocked,
    Access = Strasse/Bruecke/Weg/Platz, jede Buildable-Zelle liegt in einem Bezirk
  - Kapazitaet je Bezirk und Platzbedarf der grossen Gebaeude
  - Platzierungssimulation mit den Regeln aus Abschnitt 3:
      a) gierig: alle 30 Gebaeude Level fuer Level, groesste zuerst
      b) Robustheit: 300 Durchlaeufe mit zufaelliger gueltiger Position

Nur Python-Standardbibliothek.
Aufruf:  python frontend/scripts/check_map.py [pfad/zur/city.tmj]
Exit-Code 0 = alles in Ordnung, 1 = Fehler gefunden.
"""

import json
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_MAP = os.path.normpath(os.path.join(HERE, "..", "public", "maps", "city.tmj"))

LAYERS = ["Ground", "Water", "Cliffs", "Roads", "Paths", "Nature", "Decorations",
          "Buildable", "Blocked", "Access", "Zones", "Spawnpoints"]

TYPES = {
    "water_deep", "water", "sand", "grass", "meadow", "rock", "plaza", "lot",
    "road", "path", "bridge", "tree_pine", "tree_round", "boulder", "flowers",
    "waterfall", "lamp", "bench", "pier", "fountain",
    "buildable", "blocked", "access", "zone_1", "zone_2", "zone_3", "zone_4", "spawn",
}

# Erlaubte Typen je Ebene (Abschnitt 3)
LAYER_TYPES = {
    "Ground": {"water_deep", "water", "sand", "grass", "meadow", "plaza", "lot"},
    "Water": {"water", "waterfall"},
    "Cliffs": {"rock"},
    "Roads": {"road", "bridge"},
    "Paths": {"path", "pier"},
    "Nature": {"tree_pine", "tree_round", "boulder", "flowers"},
    "Decorations": {"lamp", "bench", "fountain"},
    "Buildable": {"buildable"},
    "Blocked": {"blocked"},
    "Access": {"access"},
    "Zones": {"zone_1", "zone_2", "zone_3", "zone_4"},
    "Spawnpoints": {"spawn"},
}

ZONE_NAMES = ["Gründerviertel", "Neue Mitte", "Wohnstadt", "Zukunftsviertel"]

# Gebaeudekatalog (Abschnitt 2): (level, code, groesse, requires_access)
# Reihenfolge innerhalb eines Levels wie in der Tabelle.
BUILDINGS = [
    (1, "bauamt", 3, True),
    (2, "ortsschild", 1, False),
    (3, "wohnhaus", 2, True),
    (4, "lagerhaus", 3, True),
    (5, "stromstation", 3, True),
    (6, "buergerbuero", 3, True),
    (7, "bank", 3, True),
    (8, "rathaus", 4, True),
    (9, "feuerwehr", 3, True),
    (9, "feuerwehr", 3, True),
    (10, "verkehrszentrale", 3, True),
] + [(11, "wohnhaus", 2, True)] * 9 + [
    (11, "wohnkomplex", 4, True),
    (12, "forstbetrieb", 3, True),
    (13, "strassenmeisterei", 2, True),
    (14, "recyclingzentrum", 4, True),
    (15, "fabrik", 5, True),
    (16, "stadtpark", 5, False),
    (17, "notrufzentrale", 3, True),
    (18, "krankenhaus", 5, True),
    (19, "schule", 4, True),
    (20, "universitaet", 6, True),
]

# Platzbedarf je Bezirk (Auftrag): Gebaeude, die allein in den Bezirk passen muessen
ZONE_NEEDS = {
    1: [3, 3, 2, 1],
    2: [4, 3, 3, 3, 3, 3, 3],
    3: [4, 4, 3, 2] + [2] * 10,
    4: [6, 5, 5, 5, 4, 3],
}
CAPACITY_TOTAL = (550, 650)
CAPACITY_MIN = {1: 70, 2: 200, 3: 330}    # kumuliert: Bezirk 1, 1+2, 1..3
TRIALS = 300
TARGET_RATE = 0.95
MAX_SIZE = (60, 50)


def zones_open(level):
    """Bezirk k+1 oeffnet nach Kapitel k: Level 1-4, 5-10, 11-14, 15-20."""
    if level <= 4:
        return 1
    if level <= 10:
        return 2
    if level <= 14:
        return 3
    return 4


class Checker:
    def __init__(self):
        self.errors = []
        self.warnings = []

    def error(self, text):
        self.errors.append(text)

    def warn(self, text):
        self.warnings.append(text)


def load(path, chk):
    with open(path, encoding="utf-8") as f:
        doc = json.load(f)

    expect = {"type": "map", "orientation": "isometric", "renderorder": "right-down",
              "tilewidth": 64, "tileheight": 32, "infinite": False}
    for key, value in expect.items():
        if doc.get(key) != value:
            chk.error(f"Map-Feld {key} = {doc.get(key)!r}, erwartet {value!r}")
    for key in ("version", "tiledversion", "nextlayerid", "nextobjectid", "width", "height"):
        if key not in doc:
            chk.error(f"Map-Feld {key} fehlt")
    w, h = doc["width"], doc["height"]
    if w > MAX_SIZE[0] or h > MAX_SIZE[1]:
        chk.error(f"Karte {w}x{h} groesser als {MAX_SIZE[0]}x{MAX_SIZE[1]}")

    # Tileset: genau eines, eingebettet, jedes Tile mit "type"
    tilesets = doc.get("tilesets", [])
    if len(tilesets) != 1:
        chk.error(f"{len(tilesets)} Tilesets, erwartet genau 1")
    ts = tilesets[0]
    expect_ts = {"firstgid": 1, "image": "tiles.png", "tilewidth": 64, "tileheight": 32,
                 "columns": 8, "margin": 0, "spacing": 0}
    for key, value in expect_ts.items():
        if ts.get(key) != value:
            chk.error(f"Tileset-Feld {key} = {ts.get(key)!r}, erwartet {value!r}")
    for key in ("name", "imagewidth", "imageheight", "tilecount"):
        if key not in ts:
            chk.error(f"Tileset-Feld {key} fehlt")
    gid_type = {}
    for tile in ts.get("tiles", []):
        props = {p["name"]: p for p in tile.get("properties", [])}
        if "type" not in props or props["type"].get("type") != "string":
            chk.error(f"Tile {tile.get('id')} ohne string-Eigenschaft 'type'")
            continue
        gid_type[ts["firstgid"] + tile["id"]] = props["type"]["value"]
    if ts.get("tilecount") != len(ts.get("tiles", [])):
        chk.error("tilecount passt nicht zur Anzahl der Tiles")
    if set(gid_type.values()) != TYPES:
        chk.error(f"Tile-Typen weichen ab: fehlt {TYPES - set(gid_type.values())}, "
                  f"zuviel {set(gid_type.values()) - TYPES}")
    image = os.path.join(os.path.dirname(path), ts.get("image", ""))
    if not os.path.exists(image):
        chk.error(f"Tileset-Bild fehlt: {image}")
    else:
        with open(image, "rb") as f:
            head = f.read(24)
        iw, ih = int.from_bytes(head[16:20], "big"), int.from_bytes(head[20:24], "big")
        if head[:8] != b"\x89PNG\r\n\x1a\n" or (iw, ih) != (ts.get("imagewidth"), ts.get("imageheight")):
            chk.error(f"tiles.png ist kein PNG mit {ts.get('imagewidth')}x{ts.get('imageheight')}")

    # Ebenen: Namen exakt, Reihenfolge, Laenge, erlaubte Typen
    names = [layer.get("name") for layer in doc.get("layers", [])]
    if names != LAYERS:
        chk.error(f"Ebenen {names}, erwartet {LAYERS}")
    if doc.get("nextlayerid", 0) <= max((layer.get("id", 0) for layer in doc.get("layers", [])), default=0):
        chk.error("nextlayerid ist nicht groesser als alle Ebenen-IDs")
    grid = {}
    for layer in doc.get("layers", []):
        name = layer.get("name")
        if layer.get("type") != "tilelayer":
            chk.error(f"Ebene {name} ist keine tilelayer")
            continue
        data = layer.get("data", [])
        if len(data) != w * h or layer.get("width") != w or layer.get("height") != h:
            chk.error(f"Ebene {name}: {len(data)} Werte, erwartet {w * h}")
            continue
        cells = []
        for i, gid in enumerate(data):
            gid &= 0x1FFFFFFF
            if gid == 0:
                cells.append(None)
                continue
            t = gid_type.get(gid)
            if t is None:
                chk.error(f"Ebene {name}: GID {gid} ohne Typ bei {i % w},{i // w}")
            elif name in LAYER_TYPES and t not in LAYER_TYPES[name]:
                chk.error(f"Ebene {name}: Typ {t} nicht erlaubt bei {i % w},{i // w}")
            cells.append(t)
        grid[name] = cells

    # Map-Properties
    props = {p["name"]: p for p in doc.get("properties", [])}
    for key in ("start_x", "start_y"):
        if props.get(key, {}).get("type") != "int":
            chk.error(f"Property {key} (int) fehlt")
    for i, name in enumerate(ZONE_NAMES):
        p = props.get(f"zone_{i + 1}_name", {})
        if p.get("type") != "string" or p.get("value") != name:
            chk.error(f"Property zone_{i + 1}_name = {p.get('value')!r}, erwartet {name!r}")
    start = (props.get("start_x", {}).get("value", -1), props.get("start_y", {}).get("value", -1))
    return doc, w, h, grid, start


class Map:
    def __init__(self, w, h, grid):
        self.w, self.h, self.grid = w, h, grid

    def at(self, layer, x, y):
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.grid[layer][y * self.w + x]
        return None

    def zone(self, x, y):
        z = self.at("Zones", x, y)
        return int(z.split("_")[1]) if z else 0

    def buildable(self, x, y):
        return self.at("Buildable", x, y) == "buildable" and not self.at("Blocked", x, y)

    def access(self, x, y):
        return self.at("Access", x, y) == "access"

    def cells(self):
        for y in range(self.h):
            for x in range(self.w):
                yield x, y


def neighbours4(m, x, y):
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        if 0 <= x + dx < m.w and 0 <= y + dy < m.h:
            yield x + dx, y + dy


def check_rules(m, start, chk):
    obstacle_layers = ("Water", "Cliffs", "Roads", "Paths", "Nature", "Decorations")
    for x, y in m.cells():
        ground = m.at("Ground", x, y)
        if ground is None:
            chk.error(f"Ground leer bei {x},{y}")
        overlays = [m.at(n, x, y) for n in obstacle_layers if m.at(n, x, y)]
        zone = m.zone(x, y)
        if m.at("Buildable", x, y):
            if ground not in ("lot", "grass") or overlays:
                chk.error(f"Buildable auf {ground}/{overlays} bei {x},{y}")
            if m.at("Blocked", x, y):
                chk.error(f"Zelle {x},{y} ist Buildable und Blocked")
            if not zone:
                chk.error(f"Buildable ausserhalb jedes Bezirks bei {x},{y}")
        if zone and (overlays or ground in ("water", "water_deep", "plaza")) and not m.at("Blocked", x, y):
            chk.error(f"Hindernis {overlays or ground} im Bezirk {zone} nicht Blocked bei {x},{y}")
        should_access = (m.at("Roads", x, y) in ("road", "bridge") or m.at("Paths", x, y) == "path"
                         or ground == "plaza")
        if should_access and not m.access(x, y):
            chk.error(f"Strasse/Weg/Platz ohne Access bei {x},{y}")
        if m.access(x, y) and not (should_access or m.at("Paths", x, y) == "pier"):
            chk.error(f"Access ohne Strasse/Weg/Platz bei {x},{y}")
        if m.at("Water", x, y) and ground in ("water", "water_deep"):
            chk.warn(f"Water-Ebene ueber Meer bei {x},{y}")
        if m.at("Paths", x, y) == "pier" and ground not in ("water", "water_deep"):
            chk.warn(f"Steg nicht ueber Wasser bei {x},{y}")
        if m.at("Roads", x, y) == "bridge" and m.at("Water", x, y) != "water":
            chk.error(f"Bruecke ohne Wasser bei {x},{y}")
        if m.at("Roads", x, y) == "road" and m.at("Water", x, y):
            chk.error(f"Strasse im Wasser (statt Bruecke) bei {x},{y}")

    # Startpunkte, Laternen, Bruecken
    spawns = [(x, y) for x, y in m.cells() if m.at("Spawnpoints", x, y)]
    if not 8 <= len(spawns) <= 12:
        chk.error(f"{len(spawns)} Spawnpoints, erwartet 8-12")
    for x, y in spawns:
        if not (m.at("Paths", x, y) == "path" or m.at("Ground", x, y) == "plaza") or m.at("Decorations", x, y):
            chk.error(f"Spawnpoint nicht auf freiem Weg/Platz bei {x},{y}")
    lamps = [(x, y) for x, y in m.cells() if m.at("Decorations", x, y) == "lamp"]
    roads = lambda x, y: m.at("Roads", x, y) is not None
    lamp_zone3 = 0
    for x, y in lamps:
        road_cells = [(nx, ny) for nx, ny in neighbours4(m, x, y) if roads(nx, ny)]
        if not road_cells and not any(m.at("Ground", nx, ny) == "plaza" for nx, ny in neighbours4(m, x, y)):
            chk.warn(f"Laterne {x},{y} steht nicht an einer Strasse")
        if any(m.zone(rx, ry) == 3 or any(m.zone(a, b) == 3 for a, b in neighbours4(m, rx, ry))
               for rx, ry in road_cells):
            lamp_zone3 += 1
    if len(lamps) < 20:
        chk.error(f"nur {len(lamps)} Laternen, erwartet >= 20")
    if lamp_zone3 < 5:
        chk.error(f"nur {lamp_zone3} Laternen an Strassen von Bezirk 3, erwartet >= 5")
    bridges = components(m, lambda x, y: m.at("Roads", x, y) == "bridge")
    if not 2 <= len(bridges) <= 3:
        chk.warn(f"{len(bridges)} Bruecken, geplant 2-3")
    sx, sy = start
    if not (0 <= sx < m.w and 0 <= sy < m.h) or m.at("Ground", sx, sy) in ("water", "water_deep"):
        chk.error(f"Startposition {start} liegt nicht auf der Insel")
    return {"spawns": len(spawns), "lamps": len(lamps), "lamps_zone3": lamp_zone3, "bridges": len(bridges)}


def components(m, pred):
    seen = set()
    result = []
    for x, y in m.cells():
        if (x, y) in seen or not pred(x, y):
            continue
        comp = []
        stack = [(x, y)]
        seen.add((x, y))
        while stack:
            cx, cy = stack.pop()
            comp.append((cx, cy))
            for nx, ny in neighbours4(m, cx, cy):
                if (nx, ny) not in seen and pred(nx, ny):
                    seen.add((nx, ny))
                    stack.append((nx, ny))
        result.append(comp)
    return result


def largest_square(comp):
    cellset = set(comp)
    best = 0
    size = {}
    for x, y in sorted(comp, key=lambda c: (c[1], c[0])):
        s = 1 + min(size.get((x - 1, y), 0), size.get((x, y - 1), 0), size.get((x - 1, y - 1), 0))
        if (x - 1, y) not in cellset or (x, y - 1) not in cellset or (x - 1, y - 1) not in cellset:
            s = 1
        size[(x, y)] = s
        best = max(best, s)
    return best


class Placement:
    """Vorberechnete gueltige Positionen je (Groesse, requires_access)."""

    def __init__(self, m):
        self.m = m
        self.cache = {}

    def candidates(self, size, needs_access):
        key = (size, needs_access)
        if key in self.cache:
            return self.cache[key]
        m = self.m
        result = []
        for y in range(m.h - size + 1):
            for x in range(m.w - size + 1):
                foot = [(x + i, y + j) for j in range(size) for i in range(size)]
                # Regel 2 und 3: Buildable, nicht Blocked, in einem Bezirk
                if not all(m.buildable(cx, cy) and m.zone(cx, cy) for cx, cy in foot):
                    continue
                # Regel 5: Access-Zelle direkt neben dem Footprint
                if needs_access:
                    ring = [(x - 1, y + j) for j in range(size)] + [(x + size, y + j) for j in range(size)]
                    ring += [(x + i, y - 1) for i in range(size)] + [(x + i, y + size) for i in range(size)]
                    if not any(m.access(cx, cy) for cx, cy in ring):
                        continue
                mask = 0
                for cx, cy in foot:
                    mask |= 1 << (cy * m.w + cx)
                zones = [m.zone(cx, cy) for cx, cy in foot]
                result.append((x, y, max(zones), min(zones), mask))
        self.cache[key] = result
        return result


def simulate(pl, choose, order):
    """Setzt alle Gebaeude nacheinander; liefert (erfolg, gesetzte Liste, Fehler)."""
    occupied = 0
    placed = []
    for level, code, size, acc in order:
        open_zone = zones_open(level)
        options = [c for c in pl.candidates(size, acc) if c[2] <= open_zone and not c[4] & occupied]
        if not options:
            return False, placed, (level, code, size)
        x, y, _, _, mask = choose(options)
        occupied |= mask
        placed.append((level, code, x, y, size))
    return True, placed, None


def greedy_order():
    """Level fuer Level, innerhalb eines Levels groesste zuerst."""
    return sorted(BUILDINGS, key=lambda b: (b[0], -b[2]))


def pack_zone(pl, zone, sizes):
    occupied = 0
    for size in sorted(sizes, reverse=True):
        acc = size > 1
        options = [c for c in pl.candidates(size, acc) if c[2] == zone and c[3] == zone and not c[4] & occupied]
        if not options:
            return False, size
        occupied |= options[0][4]
    return True, None


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_MAP
    chk = Checker()
    doc, w, h, grid, start = load(path, chk)
    if set(grid) != set(LAYERS):
        for text in chk.errors:
            print("FEHLER:", text)
        sys.exit(1)
    m = Map(w, h, grid)
    stats = check_rules(m, start, chk)

    # Kapazitaet je Bezirk
    per_zone = {z: 0 for z in range(1, 5)}
    for x, y in m.cells():
        if m.buildable(x, y):
            per_zone[m.zone(x, y)] = per_zone.get(m.zone(x, y), 0) + 1
    total = sum(per_zone.values())
    if not CAPACITY_TOTAL[0] <= total <= CAPACITY_TOTAL[1]:
        chk.error(f"Buildable gesamt {total}, Ziel {CAPACITY_TOTAL[0]}-{CAPACITY_TOTAL[1]}")
    for upto, need in CAPACITY_MIN.items():
        have = sum(per_zone[z] for z in range(1, upto + 1))
        if have < need:
            chk.error(f"Buildable in Bezirk 1..{upto}: {have}, mindestens {need}")
    if sum(size * size for _, _, size, _ in BUILDINGS) != 310 or len(BUILDINGS) != 30:
        chk.error("Gebaeudeliste stimmt nicht mit dem Katalog ueberein (30 Objekte, 310 Tiles)")

    # Grundstuecke = zusammenhaengende Buildable-Flaechen
    lots = []
    for comp in components(m, m.buildable):
        xs, ys = [c[0] for c in comp], [c[1] for c in comp]
        lots.append({
            "zone": m.zone(*comp[0]), "x": min(xs), "y": min(ys),
            "w": max(xs) - min(xs) + 1, "h": max(ys) - min(ys) + 1,
            "cells": len(comp), "square": largest_square(comp),
        })
    lots.sort(key=lambda l: (l["zone"], l["y"], l["x"]))
    squares = {z: sorted((l["square"] for l in lots if l["zone"] == z), reverse=True) for z in range(1, 5)}
    if not squares[2] or squares[2][0] < 4:
        chk.error("Bezirk 2 braucht ein Grundstueck >= 4x4")
    if not squares[4] or squares[4][0] < 6:
        chk.error("Bezirk 4 braucht ein Grundstueck >= 6x6")
    if sum(1 for s in squares[4] if s >= 5) < 3:
        chk.error("Bezirk 4 braucht drei Grundstuecke >= 5x5")

    pl = Placement(m)
    zone_fit = {}
    for zone, sizes in ZONE_NEEDS.items():
        ok, missing = pack_zone(pl, zone, sizes)
        zone_fit[zone] = ok
        if not ok:
            chk.error(f"Bezirk {zone}: Platzbedarf {sizes} passt nicht (scheitert an {missing}x{missing})")

    # a) gierig, groesste zuerst
    ok, placed, fail = simulate(pl, lambda options: options[0], greedy_order())
    if not ok:
        chk.error(f"Gierige Platzierung scheitert an Level {fail[0]} {fail[1]} ({fail[2]}x{fail[2]})")

    # b) zufaellige gueltige Positionen
    rng = random.Random(2026)
    successes = 0
    failures = {}
    for _ in range(TRIALS):
        good, _, why = simulate(pl, rng.choice, BUILDINGS)
        if good:
            successes += 1
        else:
            failures[why] = failures.get(why, 0) + 1
    rate = successes / TRIALS
    if rate < TARGET_RATE:
        chk.error(f"Zufallsplatzierung nur {rate:.1%} erfolgreich (Ziel >= {TARGET_RATE:.0%})")

    # Zusammenfassung
    print(f"Karte: {path}")
    print(f"Groesse: {w}x{h}, Ebenen: {len(grid)}, Tile-Typen: {len(TYPES)}")
    print(f"Buildable gesamt: {total}  (Ziel {CAPACITY_TOTAL[0]}-{CAPACITY_TOTAL[1]})")
    for z in range(1, 5):
        cum = sum(per_zone[i] for i in range(1, z + 1))
        print(f"  Bezirk {z} {ZONE_NAMES[z - 1]:<16} {per_zone[z]:>4} Zellen  (kumuliert {cum}), "
              f"Platzbedarf {'ok' if zone_fit[z] else 'FEHLT'}")
    print(f"Grundstuecke ({len(lots)}):")
    for l in lots:
        shape = f"{l['w']}x{l['h']}" + ("" if l["w"] * l["h"] == l["cells"] else f" (Form, {l['cells']} Zellen)")
        print(f"  Bezirk {l['zone']}  bei ({l['x']:>2},{l['y']:>2})  {shape:<22} groesstes Quadrat {l['square']}x{l['square']}")
    print(f"Laternen: {stats['lamps']} (davon an Strassen von Bezirk 3: {stats['lamps_zone3']}), "
          f"Spawnpoints: {stats['spawns']}, Bruecken: {stats['bridges']}")
    print(f"Gierige Platzierung (groesste zuerst): {'ok' if ok else 'GESCHEITERT'}")
    if ok:
        for level, code, x, y, size in placed:
            if size >= 4:
                print(f"  Level {level:>2} {code:<18} {size}x{size} bei ({x},{y}) Bezirk {m.zone(x, y)}")
    print(f"Zufallsplatzierung: {successes}/{TRIALS} = {rate:.1%} (Ziel >= {TARGET_RATE:.0%})")
    for (level, code, size), count in sorted(failures.items(), key=lambda f: -f[1]):
        print(f"  gescheitert {count}x an Level {level} {code} ({size}x{size})")
    for text in chk.warnings[:20]:
        print("Hinweis:", text)
    if len(chk.warnings) > 20:
        print(f"Hinweis: ... {len(chk.warnings) - 20} weitere")
    for text in chk.errors[:50]:
        print("FEHLER:", text)
    if len(chk.errors) > 50:
        print(f"FEHLER: ... {len(chk.errors) - 50} weitere")
    print("ERGEBNIS:", "OK" if not chk.errors else f"{len(chk.errors)} Fehler")
    sys.exit(0 if not chk.errors else 1)


if __name__ == "__main__":
    main()
