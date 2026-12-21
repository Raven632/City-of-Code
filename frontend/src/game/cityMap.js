// Liest die Tiled-Karte (public/maps/city.tmj) und prüft Platzierungen.
// Die Regeln sind dieselben wie im Backend (backend/citymap.py), siehe docs/prototyp-schnittstellen.md.

import { BUILDINGS } from "./buildings.js";

const buildingLabel = (code, de) => BUILDINGS[code] ? BUILDINGS[code].name[de ? "de" : "en"] : null;

export const LAYERS = ["Ground", "Water", "Cliffs", "Roads", "Paths", "Nature", "Decorations",
    "Buildable", "Blocked", "Access", "Zones", "Spawnpoints"];

export async function loadCityMap(url = `${import.meta.env.BASE_URL}maps/city.tmj`) {
    const response = await fetch(url, { cache: "no-cache" });
    if (!response.ok) throw new Error(`Karte nicht gefunden (${response.status})`);
    return parseCityMap(await response.json());
}

export function parseCityMap(json) {
    // GID -> Tile-Typ über die Eigenschaft "type" im Tileset
    const types = new Map();
    for (const tileset of json.tilesets || []) {
        for (const tile of tileset.tiles || []) {
            const prop = (tile.properties || []).find(p => p.name === "type");
            if (prop) types.set(tileset.firstgid + tile.id, prop.value);
        }
    }

    const { width, height } = json;
    const layers = {};
    for (const name of LAYERS) {
        const layer = (json.layers || []).find(l => l.name === name && l.type === "tilelayer");
        const grid = new Array(width * height).fill(null);
        if (layer) {
            layer.data.forEach((gid, i) => {
                // Bits für Spiegelung entfernen
                const clean = gid & 0x1fffffff;
                if (clean) grid[i] = types.get(clean) || null;
            });
        }
        layers[name] = grid;
    }

    const props = {};
    for (const p of json.properties || []) props[p.name] = p.value;

    const map = {
        width, height, layers, props,
        index: (x, y) => y * width + x,
        inside: (x, y) => x >= 0 && y >= 0 && x < width && y < height,
        at(layer, x, y) {
            return this.inside(x, y) ? layers[layer][y * width + x] : null;
        },
        zoneOf(x, y) {
            const z = this.at("Zones", x, y);
            return z ? Number(z.split("_")[1]) : 0;
        },
        isBuildable(x, y) {
            return this.at("Buildable", x, y) === "buildable" && !this.at("Blocked", x, y);
        },
        isAccess(x, y) {
            return this.at("Access", x, y) === "access";
        },
        // Name eines Bezirks in der Sprache der Oberfläche (zone_N_name_en, sonst der deutsche zone_N_name)
        zoneName(z, lang = "de") {
            return props[`zone_${z}_name_${lang}`] || props[`zone_${z}_name`] || null;
        }
    };

    map.zones = computeZones(map);
    return map;
}

// Mittelpunkt und Ausdehnung jedes Bezirks (für Kamera und Beschriftung).
// Maßgeblich sind die Bauflächen, nicht Strand und Felsen, die auch zum Bezirk gehören.
function computeZones(map) {
    const zones = {};
    const add = (zone, x, y) => {
        zone.cells++;
        zone.sx += x;
        zone.sy += y;
        zone.minX = Math.min(zone.minX, x);
        zone.maxX = Math.max(zone.maxX, x);
        zone.minY = Math.min(zone.minY, y);
        zone.maxY = Math.max(zone.maxY, y);
    };
    for (let y = 0; y < map.height; y++) {
        for (let x = 0; x < map.width; x++) {
            const z = map.zoneOf(x, y);
            if (!z) continue;
            const zone = zones[z] ||= { number: z, cells: 0, sx: 0, sy: 0, minX: x, maxX: x, minY: y, maxY: y,
                build: { cells: 0, sx: 0, sy: 0, minX: x, maxX: x, minY: y, maxY: y } };
            add(zone, x, y);
            if (map.isBuildable(x, y)) {
                if (!zone.build.cells) Object.assign(zone.build, { minX: x, maxX: x, minY: y, maxY: y });
                add(zone.build, x, y);
            }
        }
    }
    for (const zone of Object.values(zones)) {
        const area = zone.build.cells ? zone.build : zone;
        zone.cx = area.sx / area.cells;
        zone.cy = area.sy / area.cells;
        zone.span = Math.max(area.maxX - area.minX, area.maxY - area.minY) + 1;
    }
    return zones;
}

// Belegte Zellen aller platzierten Gebäude (außer `ignoreId`)
export function occupiedCells(buildings, catalog, ignoreId = null) {
    const cells = new Map();
    for (const b of buildings) {
        if (b.x == null || b.id === ignoreId) continue;
        const size = catalog[b.code];
        if (!size) continue;
        for (let dy = 0; dy < size.height; dy++) {
            for (let dx = 0; dx < size.width; dx++) cells.set(`${b.x + dx},${b.y + dy}`, b);
        }
    }
    return cells;
}

// Prüft eine Position. Ergebnis: { ok, reason, warn }
// Reihenfolge wie im Backend: Karte → Bauland → Bezirk → Überlappung → Zugang
export function checkPlacement(map, { x, y, w, h, requiresAccess }, unlockedZones, occupied, lang = "de") {
    const de = lang !== "en";
    if (x < 0 || y < 0 || x + w > map.width || y + h > map.height) {
        return { ok: false, reason: de ? "Liegt außerhalb der Karte" : "Outside the map" };
    }
    const cells = [];
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) cells.push([x + dx, y + dy]);

    for (const [cx, cy] of cells) {
        if (map.isBuildable(cx, cy)) continue;
        const water = map.at("Water", cx, cy) || (map.at("Ground", cx, cy) || "").startsWith("water");
        const reason = water ? (de ? "Hier ist Wasser" : "This is water")
            : map.at("Roads", cx, cy) || map.at("Paths", cx, cy) ? (de ? "Straßen und Wege bleiben frei" : "Roads and paths stay free")
            : (de ? "Hier ist kein Bauland" : "This is not building land");
        return { ok: false, reason };
    }
    for (const [cx, cy] of cells) {
        if (!map.zoneOf(cx, cy)) return { ok: false, reason: de ? "Liegt außerhalb der Bezirke" : "Outside the districts" };
    }
    for (const [cx, cy] of cells) {
        if (!unlockedZones.includes(map.zoneOf(cx, cy))) {
            return { ok: false, reason: de ? "Dieser Bezirk ist noch gesperrt" : "This district is still locked" };
        }
    }
    for (const [cx, cy] of cells) {
        const other = occupied.get(`${cx},${cy}`);
        if (other) {
            const name = other.code ? buildingLabel(other.code, de) : null;
            return { ok: false, reason: de ? `Überlappt mit ${name || "einem anderen Gebäude"}` : `Overlaps ${name || "another building"}`, other };
        }
    }
    if (requiresAccess && !hasAccess(map, x, y, w, h)) {
        return { ok: false, reason: de ? "Braucht Zugang zu einer Straße oder einem Weg" : "Needs access to a road or path" };
    }
    return { ok: true };
}

export function hasAccess(map, x, y, w, h) {
    for (let dx = 0; dx < w; dx++) {
        if (map.isAccess(x + dx, y - 1) || map.isAccess(x + dx, y + h)) return true;
    }
    for (let dy = 0; dy < h; dy++) {
        if (map.isAccess(x - 1, y + dy) || map.isAccess(x + w, y + dy)) return true;
    }
    return false;
}

// Größtes freies Quadrat (in Tiles) in den offenen Bezirken – für "gelb: gültig, aber ungünstig"
export function largestFreeSquare(map, unlockedZones, occupied) {
    const { width, height } = map;
    const dp = new Array(width * height).fill(0);
    let best = 0;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const free = map.isBuildable(x, y) && unlockedZones.includes(map.zoneOf(x, y)) && !occupied.has(`${x},${y}`);
            if (!free) continue;
            const up = y > 0 ? dp[(y - 1) * width + x] : 0;
            const left = x > 0 ? dp[y * width + x - 1] : 0;
            const diag = x > 0 && y > 0 ? dp[(y - 1) * width + x - 1] : 0;
            const v = 1 + Math.min(up, left, diag);
            dp[y * width + x] = v;
            if (v > best) best = v;
        }
    }
    return best;
}

// Erste gültige Position (für "Automatisch platzieren" und den Schutz vor verbauten Städten)
export function findPlacement(map, item, unlockedZones, occupied, prefer = null) {
    const candidates = [];
    for (let y = 0; y <= map.height - item.h; y++) {
        for (let x = 0; x <= map.width - item.w; x++) {
            if (checkPlacement(map, { ...item, x, y }, unlockedZones, occupied).ok) candidates.push({ x, y });
        }
    }
    if (!candidates.length) return null;
    if (prefer) {
        candidates.sort((a, b) => (Math.hypot(a.x - prefer.x, a.y - prefer.y) - Math.hypot(b.x - prefer.x, b.y - prefer.y)));
    }
    return candidates[0];
}

// Bezirk je Feld; Felder ohne Bezirk (Platz, Straßenstummel, Strand) zählen zum nächstgelegenen Bezirk
export function nearestZoneGrid(map) {
    const { width, height } = map;
    const area = new Int32Array(width * height);
    const queue = [];
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const z = map.zoneOf(x, y);
            area[y * width + x] = z;
            if (z) queue.push(y * width + x);
        }
    }
    for (let i = 0; i < queue.length; i++) {
        const c = queue[i], x = c % width, y = (c - x) / width;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            const j = ny * width + nx;
            if (area[j]) continue;
            area[j] = area[c];
            queue.push(j);
        }
    }
    return area;
}
