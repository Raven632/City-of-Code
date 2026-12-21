"""
Erzeugt die persistente Stadtkarte fuer CodeQuest: City of Code.

Ausgabe (Format siehe docs/prototyp-schnittstellen.md, Abschnitt 3):
  frontend/public/maps/city.tmj   Tiled-Karte (JSON, isometrisch, 64x32)
  frontend/public/maps/tiles.png  Tileset-Bild (nur fuer den Tiled-Editor,
                                  das Spiel zeichnet die Karte selbst)

Nur Python-Standardbibliothek, fester Zufallswert -> immer dieselbe Karte.

Aufruf:
  python frontend/scripts/generate_map.py            Karte + Tileset schreiben
  python frontend/scripts/generate_map.py --preview  zusaetzlich map_preview.png
Danach pruefen:  python frontend/scripts/check_map.py
"""

import json
import math
import os
import random
import struct
import sys
import zlib

SEED = 4711
W, H = 60, 50            # Kartengroesse in Tiles (Maximum laut Auftrag)
TILE_W, TILE_H = 64, 32

HERE = os.path.dirname(os.path.abspath(__file__))
MAP_DIR = os.path.normpath(os.path.join(HERE, "..", "public", "maps"))
PREVIEW_PATH = os.path.join(HERE, "map_preview.png")

# Tile-Typen in fester Reihenfolge: Tile-ID = Index, GID = Index + 1
TYPES = [
    "water_deep", "water", "sand", "grass", "meadow", "rock", "plaza", "lot",
    "road", "path", "bridge", "tree_pine", "tree_round", "boulder", "flowers",
    "waterfall", "lamp", "bench", "pier", "fountain",
    "buildable", "blocked", "access", "zone_1", "zone_2", "zone_3", "zone_4", "spawn",
]
GID = {t: i + 1 for i, t in enumerate(TYPES)}

LAYERS = ["Ground", "Water", "Cliffs", "Roads", "Paths", "Nature", "Decorations",
          "Buildable", "Blocked", "Access", "Zones", "Spawnpoints"]

ZONE_NAMES = ["Gründerviertel", "Neue Mitte", "Wohnstadt", "Zukunftsviertel"]
ZONE_NAMES_EN = ["Founders' Quarter", "New Centre", "Residential Town", "Future Quarter"]

# ---------------------------------------------------------------------------
# Stadtplan (Raster: x nach Osten, y nach Sueden; Norden = oben).
# In der Iso-Ansicht liegen Norden und Westen hinten (Klippen),
# Sueden und Osten vorne (Straende, Steg).
# ---------------------------------------------------------------------------

CX, CY = 30, 25                 # runder Platz mit Brunnen (Stadtmitte)
ICX, ICY = 29.5, 25.0           # Mitte der Insel
RX, RY, EXP = 27.0, 23.0, 3.0   # Superellipse der Insel
PLAZA_R2 = 6.5                  # Radius^2 des Platzes
RING_R2 = 13                    # Radius^2 inkl. Gruenring (Baenke, Blumen)

START = (30, 34)                # Kamera-Start: zwischen Platz und Gruenderviertel

# Strassen (x1, y1, x2, y2), nur waagerecht oder senkrecht
ROADS = [
    (13, 9, 46, 9),     # Nordstrasse (Bruecke unter dem Wasserfall)
    (8, 17, 18, 17),    # Querstrasse Wohnstadt Nord
    (23, 17, 53, 17),   # Querstrasse Nord
    (8, 25, 54, 25),    # Allee West-Ost (Bruecke)
    (8, 33, 18, 33),    # Querstrasse Wohnstadt Sued
    (23, 33, 53, 33),   # Querstrasse Sued
    (13, 41, 46, 41),   # Suedstrasse (Bruecke)
    (13, 9, 13, 41),    # Achse der Wohnstadt
    (23, 9, 23, 41),    # Uferstrasse
    (30, 9, 30, 41),    # Allee Nord-Sued
    (38, 9, 38, 41),
    (46, 9, 46, 41),
]

# Fusswege (x1, y1, x2, y2)
PATHS = [
    (8, 18, 8, 32),     # Klippenweg an der Westkueste
    (18, 10, 18, 40),   # Uferweg am Fluss
    (30, 42, 30, 45),   # Weg zum Suedstrand
    (47, 27, 52, 27),   # Rundweg im Seepark
    (47, 31, 52, 31),
    (47, 28, 47, 30),
    (52, 28, 52, 30),
    (49, 26, 49, 26),
    (50, 32, 50, 32),
    (47, 37, 53, 37),   # Weg zum Steg (wird bis zum Wasser verlaengert)
    (41, 38, 45, 38),   # Weg zwischen den Gruendergrundstuecken
]

STEG_Y = 37             # Hoehe des Holzstegs an der Ostkueste

# Fluss als Linienzug (Kommazahlen, Zelle x reicht von x bis x+1).
# Er entspringt als Wasserfall in den Nordklippen und muendet im Suedwesten.
RIVER = [
    (18.0, 2.0), (18.0, 6.5), (18.8, 8.8), (20.0, 10.5), (21.7, 13.0),
    (21.6, 16.0), (20.2, 18.5), (19.6, 21.0), (20.4, 24.0), (21.7, 27.0),
    (21.6, 30.0), (20.3, 32.5), (19.6, 35.0), (19.9, 38.0), (21.0, 40.5),
    (20.4, 42.8), (18.4, 44.2), (16.4, 45.3), (14.5, 46.8), (13.5, 50.0),
]
POOL = [(16, 7), (17, 7), (18, 7), (19, 7), (17, 8), (18, 8)]
LAKE = [(49, 29), (50, 29), (48, 30), (49, 30), (50, 30), (51, 30), (49, 31), (50, 31)]

# Erschlossene Grundstuecke: (bezirk, x, y, breite, hoehe)
LOTS = [
    # Bezirk 1 Gruenderviertel: suedlich des Platzes, nahe Strand und Steg
    (1, 24, 34, 6, 5), (1, 31, 34, 6, 5), (1, 39, 34, 4, 4), (1, 44, 34, 2, 4), (1, 39, 39, 7, 2),
    # Bezirk 2 Neue Mitte: vier Bloecke rund um den Platz
    (2, 24, 18, 6, 4), (2, 24, 22, 3, 3), (2, 31, 18, 7, 4), (2, 35, 22, 3, 3),
    (2, 24, 29, 6, 4), (2, 24, 26, 3, 3), (2, 31, 29, 7, 4), (2, 35, 26, 3, 3),
    # Bezirk 3 Wohnstadt: westlich des Flusses, schmale Streifen fuer Haeuser
    (3, 14, 11, 4, 6), (3, 14, 18, 4, 7), (3, 14, 26, 4, 7), (3, 14, 34, 4, 6),
    (3, 9, 18, 4, 7), (3, 9, 26, 4, 7), (3, 9, 34, 4, 6),
    # Bezirk 4 Zukunftsviertel: Norden und Osten, sechs Grundstuecke 6x6
    (4, 24, 11, 6, 6), (4, 31, 11, 6, 6), (4, 39, 11, 6, 6),
    (4, 39, 18, 6, 6), (4, 39, 27, 6, 6), (4, 47, 18, 6, 6),
]

# Bezirksflaechen (bezirk, x1, y1, x2, y2), erste passende Flaeche gewinnt
ZONE_AREAS = [
    (2, 23, 17, 38, 33),
    (4, 23, 0, 59, 16),
    (4, 39, 17, 59, 33),
    (1, 23, 34, 59, 49),
    (3, 0, 0, 22, 49),
]

# Feste Deko am Platz und im Seepark
PLAZA_LAMPS = [(29, 22), (31, 22), (29, 28), (31, 28), (27, 24), (27, 26), (33, 24), (33, 26)]
PLAZA_BENCHES = [(28, 22), (32, 22), (28, 28), (32, 28)]
PLAZA_FLOWERS = [(27, 23), (33, 23), (27, 27), (33, 27)]
PARK_BENCHES = [(48, 28), (51, 28), (48, 30), (51, 30)]

# Startpunkte fuer Buerger: vier am Brunnen, sechs auf Fusswegen
SPAWNS = [(30, 23), (30, 27), (28, 25), (32, 25),
          (18, 13), (18, 29), (8, 21), (8, 30), (49, 27), (50, 37)]


# ---------------------------------------------------------------------------
# Hilfsfunktionen
# ---------------------------------------------------------------------------

class Karte:
    """Alle Ebenen als flache Listen mit Tile-Typen (None = leer)."""

    def __init__(self):
        self.layer = {name: [None] * (W * H) for name in LAYERS}

    def get(self, name, x, y):
        if 0 <= x < W and 0 <= y < H:
            return self.layer[name][y * W + x]
        return None

    def set(self, name, x, y, value):
        self.layer[name][y * W + x] = value


def cells():
    for y in range(H):
        for x in range(W):
            yield x, y


def neighbours4(x, y):
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        nx, ny = x + dx, y + dy
        if 0 <= nx < W and 0 <= ny < H:
            yield nx, ny


def segment_cells(x1, y1, x2, y2):
    if x1 == x2:
        return [(x1, y) for y in range(min(y1, y2), max(y1, y2) + 1)]
    return [(x, y1) for x in range(min(x1, x2), max(x1, x2) + 1)]


def bfs_distance(starts, passable):
    """Abstand (4er-Nachbarschaft) von den Startzellen aus."""
    dist = [[None] * W for _ in range(H)]
    queue = []
    for x, y in starts:
        dist[y][x] = 0
        queue.append((x, y))
    i = 0
    while i < len(queue):
        x, y = queue[i]
        i += 1
        for nx, ny in neighbours4(x, y):
            if dist[ny][nx] is None and passable(nx, ny):
                dist[ny][nx] = dist[y][x] + 1
                queue.append((nx, ny))
    return dist


def point_segment_distance(px, py, ax, ay, bx, by):
    vx, vy = bx - ax, by - ay
    t = ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)
    t = max(0.0, min(1.0, t))
    return math.hypot(px - (ax + t * vx), py - (ay + t * vy))


def make_noise(rng, step):
    """Einfaches Wertrauschen (0..1), weich interpoliert."""
    gw, gh = W // step + 3, H // step + 3
    vals = [[rng.random() for _ in range(gw)] for _ in range(gh)]

    def noise(x, y):
        fx, fy = x / step, y / step
        ix, iy = int(fx), int(fy)
        tx, ty = fx - ix, fy - iy
        tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
        a, b = vals[iy][ix], vals[iy][ix + 1]
        c, d = vals[iy + 1][ix], vals[iy + 1][ix + 1]
        return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty
    return noise


# ---------------------------------------------------------------------------
# Karte erzeugen
# ---------------------------------------------------------------------------

PROBLEMS = []   # Planfehler (Strasse im Meer, Grundstueck auf Wasser, ...)


def problem(text):
    PROBLEMS.append(text)


def build_map():
    rng = random.Random(SEED)
    k = Karte()

    # 1) Insel: Superellipse mit welliger Kueste
    phases = [rng.uniform(0, 2 * math.pi) for _ in range(4)]
    land = [[False] * W for _ in range(H)]
    angle = [[0.0] * W for _ in range(H)]
    for x, y in cells():
        dx, dy = (x - ICX) / RX, (y - ICY) / RY
        r = (abs(dx) ** EXP + abs(dy) ** EXP) ** (1 / EXP)
        a = math.atan2(dy, dx)
        wave = (0.035 * math.sin(3 * a + phases[0]) + 0.025 * math.sin(5 * a + phases[1])
                + 0.018 * math.sin(8 * a + phases[2]) + 0.010 * math.sin(13 * a + phases[3]))
        land[y][x] = r < 1 + wave
        angle[y][x] = a

    # Seen im Inneren fuellen: Meer ist nur, was vom Rand aus erreichbar ist
    border = [(x, y) for x, y in cells() if (x in (0, W - 1) or y in (0, H - 1)) and not land[y][x]]
    sea_dist = bfs_distance(border, lambda x, y: not land[y][x])
    for x, y in cells():
        land[y][x] = sea_dist[y][x] is None

    sea_cells = [(x, y) for x, y in cells() if not land[y][x]]
    land_cells = [(x, y) for x, y in cells() if land[y][x]]
    dist_sea = bfs_distance(sea_cells, lambda x, y: land[y][x])    # Land: Abstand zum Meer
    dist_land = bfs_distance(land_cells, lambda x, y: not land[y][x])

    def cliff_side(x, y):
        # Klippen im Nordwesten (hinten in der Iso-Ansicht), Straende im Suedosten
        return math.cos(angle[y][x] + 0.75 * math.pi) > math.cos(math.radians(80))

    cliff_noise = make_noise(rng, 3)

    def cliff_thickness(x, y):
        if y < 12 and 13 <= x <= 23:    # Felsmassiv um den Wasserfall
            return 3
        n = cliff_noise(x, y)
        return 1 if n < 0.3 else 3 if n > 0.7 else 2

    # 2) Boden, Klippen, Strand, Meer
    shallow_noise = make_noise(rng, 5)
    for x, y in cells():
        if land[y][x]:
            d = dist_sea[y][x]
            if cliff_side(x, y):
                k.set("Ground", x, y, "grass")
                if d <= cliff_thickness(x, y):
                    k.set("Cliffs", x, y, "rock")
            else:
                k.set("Ground", x, y, "sand" if d <= 2 else "grass")
        else:
            d = dist_land[y][x]
            limit = 1 if cliff_side(x, y) else 2
            if shallow_noise(x, y) > 0.55:
                limit += 1
            k.set("Ground", x, y, "water" if d <= limit else "water_deep")

    # einzelne Felsen im Wasser vor den Klippen
    stacks = [(x, y) for x, y in cells() if not land[y][x] and dist_land[y][x] == 2 and cliff_side(x, y)]
    for x, y in rng.sample(stacks, 6):
        k.set("Cliffs", x, y, "rock")

    # 3) Fluss: im Felsband als Wasserfall, aeusserste Felsreihe bleibt (Quelle)
    for x, y in cells():
        if not land[y][x]:
            continue
        px, py = x + 0.5, y + 0.5
        d = min(point_segment_distance(px, py, *RIVER[i], *RIVER[i + 1]) for i in range(len(RIVER) - 1))
        if d > 0.95:
            continue
        if k.get("Cliffs", x, y):
            if dist_sea[y][x] > 1:
                k.set("Water", x, y, "waterfall")
                k.set("Cliffs", x, y, None)
        else:
            k.set("Water", x, y, "water")
    for x, y in POOL + LAKE:
        if k.get("Cliffs", x, y) or not land[y][x]:
            problem(f"Becken/See auf Fels oder Meer bei {x},{y}")
        k.set("Water", x, y, "water")

    # 4) Strassen und Bruecken
    for seg in ROADS:
        for x, y in segment_cells(*seg):
            if not land[y][x] or k.get("Cliffs", x, y):
                problem(f"Strasse auf Meer/Fels bei {x},{y}")
                continue
            if k.get("Water", x, y):
                k.set("Roads", x, y, "bridge")
            else:
                k.set("Roads", x, y, "road")
                if k.get("Ground", x, y) == "sand":
                    k.set("Ground", x, y, "grass")

    # 5) Runder Platz mit Brunnen
    for x, y in cells():
        if (x - CX) ** 2 + (y - CY) ** 2 <= PLAZA_R2:
            k.set("Ground", x, y, "plaza")
            k.set("Roads", x, y, None)
    k.set("Decorations", CX, CY, "fountain")

    # 6) Fusswege und Holzsteg
    path_cells = []
    for seg in PATHS:
        path_cells += segment_cells(*seg)
    # Weg zum Steg bis zum Wasser verlaengern, dann Steg mit T-Ende
    x = max(seg[2] for seg in PATHS if seg[1] == seg[3] == STEG_Y)
    while land[STEG_Y][x]:
        path_cells.append((x, STEG_Y))
        x += 1
    pier = [(x, STEG_Y), (x + 1, STEG_Y), (x + 2, STEG_Y), (x + 2, STEG_Y - 1), (x + 2, STEG_Y + 1)]
    for x, y in path_cells:
        if k.get("Roads", x, y) or k.get("Water", x, y) or k.get("Ground", x, y) == "plaza":
            continue
        if not land[y][x] or k.get("Cliffs", x, y):
            problem(f"Weg auf Meer/Fels bei {x},{y}")
            continue
        k.set("Paths", x, y, "path")
    for x, y in pier:
        if land[y][x]:
            problem(f"Steg muss im Wasser liegen ({x},{y})")
        k.set("Paths", x, y, "pier")

    # 7) Grundstuecke
    lot_zone = {}
    for zone, lx, ly, lw, lh in LOTS:
        for y in range(ly, ly + lh):
            for x in range(lx, lx + lw):
                if (x, y) in lot_zone:
                    problem(f"Grundstuecke ueberlappen bei {x},{y}")
                if (not land[y][x] or k.get("Ground", x, y) != "grass" or k.get("Water", x, y)
                        or k.get("Cliffs", x, y) or k.get("Roads", x, y) or k.get("Paths", x, y)):
                    problem(f"Grundstueck auf ungeeignetem Boden bei {x},{y}")
                    continue
                k.set("Ground", x, y, "lot")
                lot_zone[(x, y)] = zone

    def in_ring(x, y):
        return (x - CX) ** 2 + (y - CY) ** 2 <= RING_R2

    def free(x, y):
        """Freie Gras-/Wiesenzelle ohne Ueberlagerung."""
        if not (0 <= x < W and 0 <= y < H) or not land[y][x]:
            return False
        if k.get("Ground", x, y) not in ("grass", "meadow"):
            return False
        return not any(k.get(n, x, y) for n in ("Water", "Cliffs", "Roads", "Paths", "Nature", "Decorations"))

    # 8) Wiesen-Flecken fuer Abwechslung
    meadow_noise = make_noise(rng, 4)
    for x, y in cells():
        if free(x, y) and meadow_noise(x, y) > 0.6:
            k.set("Ground", x, y, "meadow")

    # 9) Deko am Platz: Laternen an den Einfahrten, Baenke und Blumen im Ring
    lamps = []
    for x, y in PLAZA_LAMPS:
        k.set("Decorations", x, y, "lamp")
        lamps.append((x, y))
    for x, y in PLAZA_BENCHES + PARK_BENCHES:
        k.set("Decorations", x, y, "bench")
    for x, y in PLAZA_FLOWERS:
        k.set("Nature", x, y, "flowers")

    # 10) Laternen entlang der Strassen (abwechselnd links/rechts, Abstand >= 3)
    def lamp_ok(x, y):
        return free(x, y) and not in_ring(x, y) and all(max(abs(x - a), abs(y - b)) >= 3 for a, b in lamps)

    for seg in ROADS:
        x1, y1, x2, y2 = seg
        sides = [(0, -1), (0, 1)] if y1 == y2 else [(-1, 0), (1, 0)]
        since = 2
        flip = 0
        for x, y in segment_cells(*seg):
            since += 1
            if since < 4 or k.get("Roads", x, y) != "road":
                continue
            for s in (sides[flip], sides[1 - flip]):
                lx, ly = x + s[0], y + s[1]
                if lamp_ok(lx, ly):
                    k.set("Decorations", lx, ly, "lamp")
                    lamps.append((lx, ly))
                    since = 0
                    flip = 1 - flip
                    break

    # 11) Baenke an den Fusswegen
    benches = PLAZA_BENCHES + PARK_BENCHES
    for x, y in path_cells:
        if k.get("Paths", x, y) != "path":
            continue
        for nx, ny in neighbours4(x, y):
            if free(nx, ny) and not in_ring(nx, ny) and all(max(abs(nx - a), abs(ny - b)) >= 5 for a, b in benches):
                if rng.random() < 0.5:
                    k.set("Decorations", nx, ny, "bench")
                    benches.append((nx, ny))
                break

    # 12) Natur: Waldguertel, Uferbaeume, Blumen, Felsbrocken
    def forest(x, y):
        """Baumdichte und Anteil Nadelbaeume je Gegend."""
        if in_ring(x, y):
            return 0.0, 0.0
        if y <= 8:                       # Nordwald unter den Klippen
            return 0.8, 0.8
        if x <= 12 and y <= 16:          # Nordwestwald
            return 0.8, 0.85
        if x >= 47 and y <= 16:          # Nordostwald
            return 0.75, 0.5
        if x <= 7:                       # Wald oberhalb der Westklippen
            return 0.6, 0.8
        if x <= 12 and y >= 41:          # Suedwestwald
            return 0.6, 0.3
        if 19 <= x <= 22:                # Flussufer
            return 0.6, 0.2
        if x >= 47 and 26 <= y <= 32:    # Seepark
            return 0.35, 0.1
        if x >= 53 or (x >= 47 and y >= 34):   # Strandpark am Steg, Ostsaum
            return 0.4, 0.0
        if y >= 42:                      # Suedstrand-Saum
            return 0.45, 0.1
        return 0.3, 0.3

    cluster = make_noise(rng, 3)
    for x, y in cells():
        if not free(x, y):
            continue
        near_lot = any((nx, ny) in lot_zone for nx, ny in neighbours4(x, y))
        near_road = any(k.get("Roads", nx, ny) for nx, ny in neighbours4(x, y))
        near_rock = any(k.get("Cliffs", nx, ny) for nx, ny in neighbours4(x, y))
        density, pine = forest(x, y)
        density *= 0.5 + cluster(x, y)      # Baumgruppen und Lichtungen
        if near_road:
            density *= 0.5
        roll = rng.random()
        if near_rock and roll < 0.15:
            k.set("Nature", x, y, "boulder")
        elif roll < density:
            k.set("Nature", x, y, "tree_pine" if rng.random() < pine else "tree_round")
        elif near_lot and roll < density + 0.25:
            k.set("Nature", x, y, "flowers")
        elif roll < density + 0.04:
            k.set("Nature", x, y, "flowers")
    # ein paar Palmen (tree_round) und Steine am Sandstrand
    for x, y in cells():
        if land[y][x] and k.get("Ground", x, y) == "sand" and not any(
                k.get(n, x, y) for n in ("Water", "Roads", "Paths", "Nature", "Decorations")):
            roll = rng.random()
            if roll < 0.05:
                k.set("Nature", x, y, "tree_round")
            elif roll < 0.07:
                k.set("Nature", x, y, "boulder")

    # 13) Bezirke (nur Land, Platz mit Ring gehoert keinem Bezirk)
    for x, y in cells():
        if not land[y][x] or in_ring(x, y):
            continue
        for zone, x1, y1, x2, y2 in ZONE_AREAS:
            if x1 <= x <= x2 and y1 <= y <= y2:
                k.set("Zones", x, y, f"zone_{zone}")
                break
    for (x, y), zone in lot_zone.items():
        if k.get("Zones", x, y) != f"zone_{zone}":
            problem(f"Grundstueck {x},{y} liegt nicht in Bezirk {zone}")

    # 14) Markierungen: Buildable, Blocked, Access
    for x, y in cells():
        if (x, y) in lot_zone:
            k.set("Buildable", x, y, "buildable")
        obstacle = (any(k.get(n, x, y) for n in ("Water", "Cliffs", "Roads", "Paths", "Nature", "Decorations"))
                    or k.get("Ground", x, y) in ("water", "water_deep", "sand", "plaza"))
        if k.get("Zones", x, y) and obstacle:
            k.set("Blocked", x, y, "blocked")
        if k.get("Roads", x, y) or k.get("Paths", x, y) or k.get("Ground", x, y) == "plaza":
            k.set("Access", x, y, "access")

    # 15) Startpunkte fuer Buerger
    for x, y in SPAWNS:
        if k.get("Access", x, y) != "access" or k.get("Decorations", x, y):
            problem(f"Startpunkt {x},{y} liegt nicht auf Weg/Platz")
        k.set("Spawnpoints", x, y, "spawn")

    return k


# ---------------------------------------------------------------------------
# Ausgabe: Tiled-JSON
# ---------------------------------------------------------------------------

def tileset_json():
    rows = (len(TYPES) + 7) // 8
    return {
        "name": "city",
        "firstgid": 1,
        "image": "tiles.png",
        "imagewidth": 8 * TILE_W,
        "imageheight": rows * TILE_H,
        "tilewidth": TILE_W,
        "tileheight": TILE_H,
        "columns": 8,
        "tilecount": len(TYPES),
        "margin": 0,
        "spacing": 0,
        "tiles": [{"id": i, "properties": [{"name": "type", "type": "string", "value": t}]}
                  for i, t in enumerate(TYPES)],
    }


def write_tmj(k, path):
    layers = []
    for i, name in enumerate(LAYERS):
        layers.append({
            "id": i + 1,
            "name": name,
            "type": "tilelayer",
            "width": W,
            "height": H,
            "x": 0,
            "y": 0,
            "opacity": 1,
            "visible": name not in ("Buildable", "Blocked", "Access", "Zones", "Spawnpoints"),
            "data": f"@@DATA{i}@@",
        })
    props = [{"name": "start_x", "type": "int", "value": START[0]},
             {"name": "start_y", "type": "int", "value": START[1]}]
    for i, (name, name_en) in enumerate(zip(ZONE_NAMES, ZONE_NAMES_EN)):
        props.append({"name": f"zone_{i + 1}_name", "type": "string", "value": name})
        props.append({"name": f"zone_{i + 1}_name_en", "type": "string", "value": name_en})
    doc = {
        "type": "map",
        "version": "1.10",
        "tiledversion": "1.11.0",
        "orientation": "isometric",
        "renderorder": "right-down",
        "width": W,
        "height": H,
        "tilewidth": TILE_W,
        "tileheight": TILE_H,
        "infinite": False,
        "compressionlevel": -1,
        "nextlayerid": len(LAYERS) + 1,
        "nextobjectid": 1,
        "properties": props,
        "tilesets": [tileset_json()],
        "layers": layers,
    }
    text = json.dumps(doc, indent=1, ensure_ascii=False)
    # Datenfelder zeilenweise (eine Kartenzeile pro Textzeile) einsetzen
    for i, name in enumerate(LAYERS):
        data = [GID[t] if t else 0 for t in k.layer[name]]
        rows = [", ".join(str(v) for v in data[y * W:(y + 1) * W]) for y in range(H)]
        text = text.replace(f'"@@DATA{i}@@"', "[\n   " + ",\n   ".join(rows) + "\n  ]")
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text + "\n")


# ---------------------------------------------------------------------------
# Ausgabe: PNG (zlib + struct)
# ---------------------------------------------------------------------------

def write_png(path, width, height, pixels):
    """pixels: bytearray mit RGBA-Werten, zeilenweise."""
    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)   # Filter "None"
        raw += pixels[y * stride:(y + 1) * stride]

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)))
        f.write(chunk(b"IDAT", zlib.compress(bytes(raw), 9)))
        f.write(chunk(b"IEND", b""))


# Farben je Typ (RGBA). Markierungen sind halbtransparent.
COLORS = {
    "water_deep": (30, 82, 150, 255), "water": (70, 156, 210, 255), "sand": (234, 214, 152, 255),
    "grass": (112, 178, 82, 255), "meadow": (152, 198, 96, 255), "rock": (128, 118, 108, 255),
    "plaza": (218, 204, 172, 255), "lot": (198, 162, 112, 255), "road": (98, 98, 108, 255),
    "path": (208, 184, 134, 255), "bridge": (150, 104, 58, 255), "tree_pine": (32, 102, 58, 255),
    "tree_round": (62, 146, 62, 255), "boulder": (150, 146, 140, 255), "flowers": (236, 120, 176, 255),
    "waterfall": (205, 236, 255, 255), "lamp": (255, 214, 80, 255), "bench": (142, 92, 52, 255),
    "pier": (164, 118, 72, 255), "fountain": (110, 200, 245, 255),
    "buildable": (70, 220, 90, 110), "blocked": (230, 50, 50, 110), "access": (250, 235, 70, 110),
    "zone_1": (255, 150, 50, 95), "zone_2": (80, 150, 255, 95), "zone_3": (200, 100, 230, 95),
    "zone_4": (40, 210, 190, 95), "spawn": (255, 255, 255, 120),
}

OBJECT_TYPES = ("tree_pine", "tree_round", "boulder", "flowers", "lamp", "bench", "fountain")


def shade(c, f):
    return (min(255, int(c[0] * f)), min(255, int(c[1] * f)), min(255, int(c[2] * f)), c[3])


def tile_pixel(t, px, py):
    """Farbe eines Pixels (px 0..63, py 0..31) im Tile vom Typ t, oder None."""
    cx, cy = px + 0.5 - 32, py + 0.5 - 16
    rhombus = abs(cx) / 32 + abs(cy) / 16
    base = COLORS[t]
    if t in OBJECT_TYPES:
        if t == "tree_pine":        # Dreieck mit Stamm
            if abs(cx) <= 2 and 8 < cy <= 13:
                return (96, 64, 36, 255)
            if -14 <= cy <= 8 and abs(cx) <= (cy + 14) * 0.5:
                return shade(base, 1.25) if cx < 0 else base
            return None
        if t == "tree_round":       # runde Krone mit Stamm
            if abs(cx) <= 2 and 4 < cy <= 12:
                return (96, 64, 36, 255)
            if cx * cx + (cy + 2) ** 2 <= 100:
                return shade(base, 1.2) if cx + cy < -4 else base
            return None
        if t == "boulder":
            if (cx / 12) ** 2 + ((cy - 2) / 8) ** 2 <= 1:
                return shade(base, 1.15) if cy < 0 else base
            return None
        if t == "flowers":
            for fx, fy, col in ((-10, -2, (236, 120, 176)), (6, -5, (255, 230, 90)), (0, 4, (236, 120, 176)),
                                (12, 3, (255, 255, 255)), (-4, -7, (255, 230, 90))):
                if (cx - fx) ** 2 + (cy - fy) ** 2 <= 6:
                    return col + (255,)
                if (cx - fx) ** 2 + (cy - fy - 4) ** 2 <= 2:
                    return (60, 140, 60, 255)
            return None
        if t == "lamp":
            if abs(cx) <= 1 and -6 <= cy <= 12:
                return (60, 60, 70, 255)
            if cx * cx + (cy + 9) ** 2 <= 16:
                return base
            return None
        if t == "bench":
            if -12 <= cx <= 12 and -2 <= cy <= 3:
                return base
            if (abs(cx + 10) <= 1 or abs(cx - 10) <= 1) and 3 < cy <= 7:
                return shade(base, 0.7)
            return None
        if t == "fountain":
            r2 = (cx / 22) ** 2 + (cy / 11) ** 2
            if r2 <= 0.25:
                return (235, 250, 255, 255)
            if r2 <= 1:
                return base if r2 <= 0.8 else (170, 170, 175, 255)
            return None
    if rhombus > 1:
        return None
    if t in ("zone_1", "zone_2", "zone_3", "zone_4", "buildable", "blocked", "access", "spawn"):
        if t == "spawn":
            if cx * cx + 4 * (cy + 2) ** 2 <= 20:      # Kopf
                return (40, 40, 90, 255)
            if abs(cx) <= 4 and 1 <= cy <= 8:          # Koerper
                return (40, 40, 90, 255)
            if rhombus > 0.88:
                return (40, 40, 90, 200)
        if t == "blocked" and abs(abs(cx) - 2 * abs(cy)) <= 1.5 and rhombus < 0.8:
            return (200, 30, 30, 200)
        return base if rhombus < 0.9 else (base[0], base[1], base[2], min(255, base[3] + 80))
    if rhombus > 0.94:
        return shade(base, 0.8)
    if t == "road" and abs(cy - cx / 2) <= 0.6 and int(cx + 40) % 10 < 5:
        return (235, 235, 220, 255)
    if t in ("bridge", "pier") and int(cx + cy * 2 + 64) % 8 < 2:
        return shade(base, 0.75)
    if t == "waterfall" and int(cx + 64) % 6 < 2:
        return (255, 255, 255, 255)
    if t in ("rock", "meadow", "sand") and (px * 7 + py * 13) % 17 == 0:
        return shade(base, 0.85 if t != "meadow" else 1.15)
    if t in ("water", "water_deep") and (py % 8 == 4) and (px // 4) % 3 == 0:
        return shade(base, 1.2)
    return base


def write_tileset_png(path):
    cols = 8
    rows = (len(TYPES) + cols - 1) // cols
    width, height = cols * TILE_W, rows * TILE_H
    pixels = bytearray(width * height * 4)
    for i, t in enumerate(TYPES):
        ox, oy = (i % cols) * TILE_W, (i // cols) * TILE_H
        for py in range(TILE_H):
            for px in range(TILE_W):
                c = tile_pixel(t, px, py)
                if c:
                    o = ((oy + py) * width + ox + px) * 4
                    pixels[o:o + 4] = bytes(c)
    write_png(path, width, height, pixels)


def write_preview(k, path, scale=10):
    """Draufsicht: ein Farbblock pro Zelle, Grundstuecke nach Bezirk getoent."""
    zone_tint = {"zone_1": (240, 150, 60), "zone_2": (90, 140, 240), "zone_3": (200, 100, 220), "zone_4": (40, 190, 170)}
    width, height = W * scale, H * scale
    pixels = bytearray(width * height * 4)
    for x, y in cells():
        top = None
        for name in ("Decorations", "Nature", "Paths", "Roads", "Cliffs", "Water", "Ground"):
            top = k.get(name, x, y)
            if top:
                break
        col = COLORS[top][:3]
        zone = k.get("Zones", x, y)
        if top == "lot" and zone:
            tint = zone_tint[zone]
            col = tuple((a + b) // 2 for a, b in zip(col, tint))
        for py in range(scale):
            for px in range(scale):
                c = col
                # Zonengrenzen als dunkle Linie
                if (px == 0 and k.get("Zones", x - 1, y) != zone) or (py == 0 and k.get("Zones", x, y - 1) != zone):
                    if zone or (x > 0 and k.get("Zones", x - 1, y)) or (y > 0 and k.get("Zones", x, y - 1)):
                        c = (30, 30, 30)
                # Objekte als Punkt auf dem Boden
                if top in OBJECT_TYPES:
                    ground = COLORS[k.get("Ground", x, y)][:3]
                    inner = abs(px - scale / 2 + 0.5) + abs(py - scale / 2 + 0.5) <= scale * 0.35
                    c = col if inner else ground
                if k.get("Spawnpoints", x, y) and abs(px - scale / 2) <= 1 and abs(py - scale / 2) <= 1:
                    c = (255, 255, 255)
                o = ((y * scale + py) * width + x * scale + px) * 4
                pixels[o:o + 4] = bytes(c + (255,))
    write_png(path, width, height, pixels)


def main():
    k = build_map()
    os.makedirs(MAP_DIR, exist_ok=True)
    write_tmj(k, os.path.join(MAP_DIR, "city.tmj"))
    write_tileset_png(os.path.join(MAP_DIR, "tiles.png"))
    print(f"Karte geschrieben: {os.path.join(MAP_DIR, 'city.tmj')} ({W}x{H})")
    print(f"Tileset geschrieben: {os.path.join(MAP_DIR, 'tiles.png')}")
    if "--preview" in sys.argv:
        write_preview(k, PREVIEW_PATH)
        print(f"Vorschau geschrieben: {PREVIEW_PATH}")
    if PROBLEMS:
        print(f"{len(PROBLEMS)} Planfehler:")
        for text in PROBLEMS:
            print("  -", text)
        sys.exit(1)


if __name__ == "__main__":
    main()
