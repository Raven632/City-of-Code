"""Stadtkarte (Tiled JSON) lesen und Platzierungen pruefen.

Regeln: docs/prototyp-schnittstellen.md Abschnitt 3. Tiles werden immer ueber die
Eigenschaft "type" erkannt, nie ueber feste GIDs.
"""
import json
import os

# Tiled speichert Spiegelungen in den obersten Bits der GID
GID_MASK = 0x0FFFFFFF

WATER_TYPES = {"water_deep", "water", "waterfall"}
ZONE_TYPES = {"zone_1": 1, "zone_2": 2, "zone_3": 3, "zone_4": 4}

_cache = {}  # pfad -> (mtime, CityMap)


class MapUnavailable(Exception):
    """Karte fehlt oder ist kaputt -> API antwortet mit 503."""


def tile_type(tile):
    # bevorzugt die Eigenschaft "type", sonst Tileds eingebautes Feld type/class
    for prop in tile.get("properties") or []:
        if prop.get("name") == "type":
            return prop.get("value")
    return tile.get("type") or tile.get("class")


def all_tile_layers(layers):
    # Gruppenebenen aufloesen, damit nur die Namen zaehlen
    for layer in layers:
        if layer.get("type") == "group":
            yield from all_tile_layers(layer.get("layers") or [])
        elif layer.get("type") == "tilelayer":
            yield layer


class CityMap:
    def __init__(self, data):
        self.width = int(data["width"])
        self.height = int(data["height"])

        # gid -> type, firstgid jedes Tilesets beachten
        types = {}
        for tileset in data.get("tilesets") or []:
            firstgid = int(tileset.get("firstgid", 1))
            for tile in tileset.get("tiles") or []:
                types[firstgid + int(tile["id"])] = tile_type(tile)

        # Ebene (nach Name) -> flache Liste mit dem type je Zelle (None = leer)
        self.layers = {}
        for layer in all_tile_layers(data.get("layers") or []):
            cells = layer.get("data")
            if not isinstance(cells, list) or len(cells) != self.width * self.height:
                raise MapUnavailable(f"Die Stadtkarte ist fehlerhaft (Ebene {layer.get('name')}).")
            self.layers[layer.get("name")] = [types.get(gid & GID_MASK) if gid else None for gid in cells]

        self.properties = {p.get("name"): p.get("value") for p in data.get("properties") or []}

    def type_at(self, layer, x, y):
        cells = self.layers.get(layer)
        if cells is None or not (0 <= x < self.width and 0 <= y < self.height):
            return None
        return cells[y * self.width + x]

    def zone_at(self, x, y):
        return ZONE_TYPES.get(self.type_at("Zones", x, y), 0)

    def is_water(self, x, y):
        return (self.type_at("Ground", x, y) in WATER_TYPES
                or self.type_at("Water", x, y) in WATER_TYPES)

    def check_position(self, x, y, w, h, requires_access, unlocked_zones, occupied_cells):
        """Prueft die 5 Platzierungsregeln. occupied_cells: {(x, y): gebaeudename}.

        Rueckgabe (ok, grund); grund ist ein kurzer deutscher Satz fuer die Schueler*innen.
        """
        # 1. innerhalb der Karte
        if x < 0 or y < 0 or x + w > self.width or y + h > self.height:
            return False, "Liegt außerhalb der Karte"

        footprint = [(cx, cy) for cy in range(y, y + h) for cx in range(x, x + w)]

        # 2. Bauland (Blocked hat Vorrang vor Buildable)
        for cx, cy in footprint:
            if self.type_at("Blocked", cx, cy) == "blocked" or self.type_at("Buildable", cx, cy) != "buildable":
                if self.is_water(cx, cy):
                    return False, "Hier ist Wasser"
                return False, "Hier ist kein Bauland"

        # 3. offener Bezirk
        for cx, cy in footprint:
            zone = self.zone_at(cx, cy)
            if zone == 0:
                return False, "Liegt außerhalb der Bezirke"
            if zone not in unlocked_zones:
                return False, "Dieser Bezirk ist noch gesperrt"

        # 4. keine Ueberlappung mit eigenen Gebaeuden
        for cell in footprint:
            if cell in occupied_cells:
                return False, f"Überlappt mit {occupied_cells[cell]}"

        # 5. Zugang ueber eine Nachbarzelle (4er-Nachbarschaft, ausserhalb des Footprints)
        if requires_access:
            inside = set(footprint)
            for cx, cy in footprint:
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if (nx, ny) not in inside and self.type_at("Access", nx, ny) == "access":
                        return True, ""
            return False, "Braucht Zugang zu einer Straße oder einem Weg"

        return True, ""


def get_city_map(path):
    """Karte einmal laden und merken; neu laden, wenn sich die Datei geaendert hat."""
    try:
        mtime = os.path.getmtime(path)
    except OSError:
        raise MapUnavailable("Die Stadtkarte fehlt noch. Bitte später noch einmal versuchen.")

    cached = _cache.get(path)
    if cached and cached[0] == mtime:
        return cached[1]

    try:
        with open(path, encoding="utf-8") as f:
            city_map = CityMap(json.load(f))
    except MapUnavailable:
        raise
    except (OSError, ValueError, KeyError, TypeError) as e:
        raise MapUnavailable(f"Die Stadtkarte ist fehlerhaft ({e.__class__.__name__}).")

    _cache[path] = (mtime, city_map)
    return city_map
