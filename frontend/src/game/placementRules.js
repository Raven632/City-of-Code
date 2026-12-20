// Standortbewertung beim Platzieren (weiche Regeln, nur im Browser).
//
// Harte Regeln (Karte, Bauland, Bezirk, Überlappung, Zugang) prüft checkPlacement wie das Backend;
// der Server bleibt dafür maßgeblich. Hier kommt dazu, ob ein gültiger Platz zur Geschichte passt:
// Wohnhäuser mögen Grün und ruhige Lagen, Lager und Stromstation gehören an den Rand und weg von den
// Häusern, das Bauamt in die Mitte, das Ortsschild an eine Einfahrt.
//
// Ergebnis je Position: level "good" (grün, Standort gut), "ok" (grün, Standort in Ordnung),
// "poor" (gelb, erlaubt, aber ungünstig) oder "bad" (rot, nicht erlaubt). Gelb blockiert nie.
// Keine Punkte, kein XP: die Bewertung ist nur ein Hinweis.
//
// Texte stehen in den Sprachdateien (game.de.js / game.en.js) unter den Schlüsseln `g_rule_<key>`;
// Platzhalter wie {name} werden in describeReason ersetzt.

import { checkPlacement, occupiedCells, largestFreeSquare } from "./cityMap.js";

// Gruppen von Gebäudetypen (für "in der Nähe von ...")
export const GROUPS = {
    home: ["wohnhaus", "wohnkomplex"],
    industry: ["lagerhaus", "stromstation", "fabrik", "recyclingzentrum", "strassenmeisterei", "forstbetrieb"],
    park: ["stadtpark"]
};

// Schwellen
const CENTRE = 0.45;        // normierter Abstand zur Mitte des Bezirks: bis hier "Mitte"
const EDGE = 0.55;          // ab hier "Rand"
const NOISY = 3;            // Industrie stört Wohnhäuser bis zu diesem Abstand (Felder, Chebyshev, 1 = angrenzend)
const VETO = -3;            // ein Nachteil mit diesem Gewicht macht den Platz immer ungünstig (gelb)

// ---------------------------------------------------------------------------
// Vorlieben je Gebäudetyp (datengetrieben). Jeder Eintrag: [Regel, Optionen]
// Gewichte: Vorteile +1/+2, Nachteile -1/-2, harte Nachteile -3 (VETO).
// ---------------------------------------------------------------------------

const industryRules = (extra = []) => [
    ["edge", { plus: 1, minus: -1 }],
    ["road", { plus: 1, minus: -2, key: "truck" }],
    ["awayFrom", { group: "home", within: NOISY, minus: VETO, key: "near_homes" }],
    ...extra
];

const civicRules = (extra = []) => [
    ["centre", { plus: 2, minus: -1 }],
    ["road", { plus: 1 }],
    ...extra
];

export const PREFERENCES = {
    bauamt: [
        ["centre", { plus: 2, minus: -2 }],
        ["road", { plus: 1 }]
    ],
    ortsschild: [
        ["gateway", { within: 3, plus: 2, minus: -2 }],
        ["road", { plus: 1, minus: -1, key: "sign" }],
        // kleines Schild mit dem Stadtnamen: nicht hinter ein Gebäude stellen, sonst verdeckt dessen Dach die Schrift
        ["inFront", { within: 2, minus: -2, key: "sign" }]
    ],
    wohnhaus: [
        ["green", { within: 2, plus: 2 }],
        ["nearGroup", { group: "park", within: 3, plus: 2, key: "park" }],
        ["plaza", { within: 4, plus: 1 }],
        ["water", { within: 2, plus: 1 }],
        ["quiet", { plus: 1, minus: -1 }],
        ["awayFrom", { group: "industry", within: NOISY, minus: VETO, key: "noisy" }]
    ],
    wohnkomplex: [
        ["green", { within: 2, plus: 1 }],
        ["road", { plus: 1 }],
        ["awayFrom", { group: "industry", within: NOISY, minus: VETO, key: "noisy" }]
    ],
    lagerhaus: industryRules(),
    stromstation: industryRules(),
    strassenmeisterei: industryRules([["intersection", { within: 2, plus: 1, key: "depot" }]]),
    recyclingzentrum: industryRules(),
    fabrik: industryRules([["water", { within: 3, plus: 1, key: "factory" }]]),
    forstbetrieb: industryRules([["green", { within: 2, plus: 2, key: "forest" }]]),
    buergerbuero: civicRules(),
    bank: civicRules(),
    rathaus: civicRules([["plaza", { within: 4, plus: 1, key: "townhall" }]]),
    verkehrszentrale: civicRules([["intersection", { within: 2, plus: 1, key: "traffic" }]]),
    schule: civicRules([["awayFrom", { group: "industry", within: NOISY, minus: VETO, key: "noisy_school" }]]),
    krankenhaus: [
        ["road", { plus: 1, minus: -2, key: "ambulance" }],
        ["awayFrom", { group: "industry", within: NOISY, minus: VETO, key: "noisy_hospital" }]
    ],
    universitaet: civicRules([["green", { within: 3, plus: 1 }]]),
    feuerwehr: [
        ["road", { plus: 1, minus: -2, key: "fire" }],
        ["intersection", { within: 2, plus: 1, key: "fire" }]
    ],
    notrufzentrale: [
        ["road", { plus: 1, minus: -2, key: "fire" }],
        ["centre", { plus: 1 }]
    ],
    stadtpark: [
        ["nearGroup", { group: "home", within: 3, plus: 2, key: "park_homes" }],
        ["awayFrom", { group: "industry", within: NOISY, minus: -2, key: "park_noise" }]
    ]
};

// ---------------------------------------------------------------------------
// Merkmale der Karte, einmal je Karte berechnet
// ---------------------------------------------------------------------------

const FEATURE_CACHE = new WeakMap();
const FAR = 99;

// Chebyshev-Abstandsfeld (8er-Nachbarschaft) zu allen Zellen, für die `test` gilt. 0 = Zelle selbst.
function distanceField(map, test) {
    const { width, height } = map;
    const d = new Int16Array(width * height).fill(FAR);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (test(x, y)) d[y * width + x] = 0;
    const relax = (i, j) => { if (d[j] + 1 < d[i]) d[i] = d[j] + 1; };
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = y * width + x;
            if (x > 0) relax(i, i - 1);
            if (y > 0) {
                relax(i, i - width);
                if (x > 0) relax(i, i - width - 1);
                if (x < width - 1) relax(i, i - width + 1);
            }
        }
    }
    for (let y = height - 1; y >= 0; y--) {
        for (let x = width - 1; x >= 0; x--) {
            const i = y * width + x;
            if (x < width - 1) relax(i, i + 1);
            if (y < height - 1) {
                relax(i, i + width);
                if (x < width - 1) relax(i, i + width + 1);
                if (x > 0) relax(i, i + width - 1);
            }
        }
    }
    return d;
}

const isRoad = (map, x, y) => {
    const r = map.at("Roads", x, y);
    return r === "road" || r === "bridge";
};

export function mapFeatures(map) {
    let f = FEATURE_CACHE.get(map);
    if (f) return f;
    const nature = (x, y) => {
        const n = map.at("Nature", x, y);
        return n === "tree_pine" || n === "tree_round" || n === "flowers";
    };
    const water = (x, y) => Boolean(map.at("Water", x, y)) || (map.at("Ground", x, y) || "").startsWith("water");
    const plaza = (x, y) => map.at("Ground", x, y) === "plaza" || map.at("Decorations", x, y) === "fountain";
    const path = (x, y) => map.at("Paths", x, y) === "path";
    const roadNeighbours = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => isRoad(map, x + dx, y + dy)).length;
    const intersection = (x, y) => isRoad(map, x, y) && roadNeighbours(x, y) >= 3;

    // Einfahrten je Bezirk: Straßenzellen auf dem Straßenring um die Bauflächen, von denen eine Straße
    // aus dem Bezirk hinausführt (zur Brücke oder in den Nachbarbezirk)
    const gateways = new Set();
    for (const zone of Object.values(map.zones)) {
        const b = zone.build;
        if (!b?.cells) continue;
        const ring = { minX: b.minX - 1, maxX: b.maxX + 1, minY: b.minY - 1, maxY: b.maxY + 1 };
        const inRing = (x, y) => x >= ring.minX && x <= ring.maxX && y >= ring.minY && y <= ring.maxY;
        for (let y = ring.minY; y <= ring.maxY; y++) {
            for (let x = ring.minX; x <= ring.maxX; x++) {
                if (!isRoad(map, x, y)) continue;
                const border = x === ring.minX || x === ring.maxX || y === ring.minY || y === ring.maxY;
                if (!border) continue;
                const out = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !inRing(x + dx, y + dy) && isRoad(map, x + dx, y + dy));
                if (out) gateways.add(y * map.width + x);
            }
        }
    }

    f = {
        green: distanceField(map, nature),
        water: distanceField(map, water),
        plaza: distanceField(map, plaza),
        path: distanceField(map, path),
        road: distanceField(map, (x, y) => map.at("Roads", x, y) === "road"),
        intersection: distanceField(map, intersection),
        gateway: distanceField(map, (x, y) => gateways.has(y * map.width + x)),
        gateways
    };
    FEATURE_CACHE.set(map, f);
    return f;
}

// kleinster Abstand des Footprints zu einem Merkmal (1 = direkt angrenzend, auch über Eck)
function fieldDistance(map, field, x, y, w, h) {
    let best = FAR;
    for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
            const v = field[(y + dy) * map.width + x + dx];
            if (v < best) best = v;
        }
    }
    return best;
}

// Abstand zwischen zwei Rechtecken in Feldern (Chebyshev, 1 = angrenzend)
export function rectDistance(a, b) {
    const gx = Math.max(0, b.x - (a.x + a.w), a.x - (b.x + b.w));
    const gy = Math.max(0, b.y - (a.y + a.h), a.y - (b.y + b.h));
    return Math.max(gx, gy) + 1;
}

// Liegt ein 4er-Nachbar außerhalb des Footprints auf einer Straße?
function frontsRoad(map, x, y, w, h) {
    for (let dx = 0; dx < w; dx++) {
        if (map.at("Roads", x + dx, y - 1) === "road" || map.at("Roads", x + dx, y + h) === "road") return true;
    }
    for (let dy = 0; dy < h; dy++) {
        if (map.at("Roads", x - 1, y + dy) === "road" || map.at("Roads", x + w, y + dy) === "road") return true;
    }
    return false;
}

// Bezirk des Gebäudes (Mitte des Footprints)
function zoneFor(map, x, y, w, h) {
    const z = map.zoneOf(x + Math.floor(w / 2), y + Math.floor(h / 2)) || map.zoneOf(x, y);
    return map.zones[z] || null;
}

// normierter Abstand der Gebäudemitte zur Mitte der Bauflächen des Bezirks (0 = Mitte, 1 = Rand)
export function centrality(map, x, y, w, h) {
    const zone = zoneFor(map, x, y, w, h);
    if (!zone) return null;
    const b = zone.build.cells ? zone.build : zone;
    const hx = Math.max(1, (b.maxX - b.minX + 1) / 2);
    const hy = Math.max(1, (b.maxY - b.minY + 1) / 2);
    const bx = x + (w - 1) / 2;
    const by = y + (h - 1) / 2;
    return Math.max(Math.abs(bx - zone.cx) / hx, Math.abs(by - zone.cy) / hy);
}

// ---------------------------------------------------------------------------
// Regeln: (ctx, opt) -> Liste von Gründen { w, key, params }
// ---------------------------------------------------------------------------

const reason = (w, key, params) => ({ w, key, params: params || {} });

const RULES = {
    centre(ctx, opt) {
        const r = centrality(ctx.map, ctx.x, ctx.y, ctx.w, ctx.h);
        if (r == null) return [];
        if (r <= CENTRE && opt.plus) return [reason(opt.plus, "centre_ok")];
        if (r >= EDGE + 0.15 && opt.minus) return [reason(opt.minus, "centre_far")];
        return [];
    },
    edge(ctx, opt) {
        const r = centrality(ctx.map, ctx.x, ctx.y, ctx.w, ctx.h);
        if (r == null) return [];
        if (r >= EDGE && opt.plus) return [reason(opt.plus, "edge_ok")];
        if (r <= CENTRE && opt.minus) return [reason(opt.minus, "edge_centre")];
        return [];
    },
    road(ctx, opt) {
        const key = opt.key ? `road_${opt.key}` : "road";
        if (frontsRoad(ctx.map, ctx.x, ctx.y, ctx.w, ctx.h)) return opt.plus ? [reason(opt.plus, `${key}_ok`)] : [];
        return opt.minus ? [reason(opt.minus, `${key}_bad`)] : [];
    },
    gateway(ctx, opt) {
        const d = fieldDistance(ctx.map, ctx.features.gateway, ctx.x, ctx.y, ctx.w, ctx.h);
        if (d <= opt.within) return [reason(opt.plus, "gateway_ok")];
        return opt.minus ? [reason(opt.minus, "gateway_bad")] : [];
    },
    green(ctx, opt) {
        const d = fieldDistance(ctx.map, ctx.features.green, ctx.x, ctx.y, ctx.w, ctx.h);
        if (d <= opt.within) return [reason(opt.plus, opt.key ? `green_${opt.key}` : "green_ok")];
        return [];
    },
    water(ctx, opt) {
        const d = fieldDistance(ctx.map, ctx.features.water, ctx.x, ctx.y, ctx.w, ctx.h);
        if (d <= opt.within) return [reason(opt.plus, opt.key ? `water_${opt.key}` : "water_ok")];
        return [];
    },
    plaza(ctx, opt) {
        const d = fieldDistance(ctx.map, ctx.features.plaza, ctx.x, ctx.y, ctx.w, ctx.h);
        if (d <= opt.within) return [reason(opt.plus, opt.key ? `plaza_${opt.key}` : "plaza_ok")];
        return [];
    },
    intersection(ctx, opt) {
        const d = fieldDistance(ctx.map, ctx.features.intersection, ctx.x, ctx.y, ctx.w, ctx.h);
        if (d <= opt.within) return [reason(opt.plus, `intersection_${opt.key}`)];
        return [];
    },
    // ruhige Lage: nicht direkt an einer Kreuzung; ein Fußweg nebenan ist ein Vorteil
    quiet(ctx, opt) {
        const crossing = fieldDistance(ctx.map, ctx.features.intersection, ctx.x, ctx.y, ctx.w, ctx.h);
        if (crossing <= 1) return opt.minus ? [reason(opt.minus, "quiet_bad")] : [];
        const path = fieldDistance(ctx.map, ctx.features.path, ctx.x, ctx.y, ctx.w, ctx.h);
        if (path <= 1) return [reason(opt.plus, "quiet_path")];
        return [];
    },
    // Gebäude direkt davor (in der Ansicht weiter unten: größeres x oder y) verdeckt kleine Objekte.
    // Geprüft werden die Zellen bis `within` Felder vor dem Footprint (schräg rechts, schräg links, gerade nach vorne).
    inFront(ctx, opt) {
        for (const b of ctx.buildings) {
            const ahead = b.x <= ctx.x + ctx.w - 1 + opt.within && b.y <= ctx.y + ctx.h - 1 + opt.within
                && b.x + b.w - 1 >= ctx.x && b.y + b.h - 1 >= ctx.y;
            if (ahead) return [reason(opt.minus, `hidden_${opt.key}`, { code: b.code })];
        }
        return [];
    },
    nearGroup(ctx, opt) {
        const hit = nearest(ctx, GROUPS[opt.group]);
        if (hit && hit.d <= opt.within) return [reason(opt.plus, `near_${opt.key}`, { code: hit.code })];
        return [];
    },
    awayFrom(ctx, opt) {
        const hit = nearest(ctx, GROUPS[opt.group]);
        if (hit && hit.d <= opt.within) return [reason(opt.minus, `away_${opt.key}`, { code: hit.code })];
        return [];
    }
};

// nächstes platziertes Gebäude einer Gruppe
function nearest(ctx, codes) {
    let best = null;
    for (const b of ctx.buildings) {
        if (!codes.includes(b.code)) continue;
        const d = rectDistance(ctx, b);
        if (!best || d < best.d) best = { d, code: b.code };
    }
    return best;
}

// ---------------------------------------------------------------------------
// Bewertung
// ---------------------------------------------------------------------------

// Gründe zu einer Stufe zusammenfassen
export function classify(reasons) {
    const score = reasons.reduce((s, r) => s + r.w, 0);
    const veto = reasons.some(r => r.w <= VETO);
    const level = veto || score < 0 ? "poor" : score >= 2 ? "good" : "ok";
    return { score, level };
}

// Bewertung einer gültigen Position (harte Regeln vorher geprüft).
// ctx: { map, code, x, y, w, h, buildings: [{ code, x, y, w, h }], features?, futureNeed?, freeBefore?, unlockedZones?, occupied? }
export function rateSpot(ctx) {
    const features = ctx.features || mapFeatures(ctx.map);
    const full = { ...ctx, features };
    const reasons = [];
    for (const [name, opt] of PREFERENCES[ctx.code] || []) reasons.push(...RULES[name](full, opt));

    // Gegenstück zu inFront: kein Gebäude direkt vor das Ortsschild stellen, sonst verdeckt es den Stadtnamen
    if (ctx.code !== "ortsschild") {
        const within = 2;
        const sign = (ctx.buildings || []).find(b => b.code === "ortsschild"
            && ctx.x <= b.x + b.w - 1 + within && ctx.y <= b.y + b.h - 1 + within
            && ctx.x + ctx.w - 1 >= b.x && ctx.y + ctx.h - 1 >= b.y);
        if (sign) reasons.push(reason(-2, "covers_sign"));
    }

    // Die letzte große freie Fläche nicht verbauen, wenn im Kapitel noch ein größeres Gebäude kommt
    if (ctx.futureNeed > Math.max(ctx.w, ctx.h) && ctx.freeBefore >= ctx.futureNeed && ctx.occupied) {
        const after = new Map(ctx.occupied);
        for (let dy = 0; dy < ctx.h; dy++) for (let dx = 0; dx < ctx.w; dx++) after.set(`${ctx.x + dx},${ctx.y + dy}`, true);
        if (largestFreeSquare(ctx.map, ctx.unlockedZones, after) < ctx.futureNeed) reasons.push(reason(VETO, "keep_space"));
    }

    // Vorteile zuerst, dann Nachteile; je Gruppe die gewichtigsten zuerst
    reasons.sort((a, b) => (Math.sign(b.w) - Math.sign(a.w)) || (Math.abs(b.w) - Math.abs(a.w)));
    return { reasons, ...classify(reasons) };
}

// Platzierungs-Sitzung: gültige Positionen einmal berechnen, Bewertungen zwischenspeichern.
// item: { code, w, h, requiresAccess, id }
// world: { buildings (Spielstand), catalog, unlockedZones, futureNeed, lang }
export function createPlacementSession(map, item, world) {
    const unlockedZones = world.unlockedZones || [1];
    const occupied = occupiedCells(world.buildings || [], world.catalog || {}, item.id ?? null);
    const others = (world.buildings || [])
        .filter(b => b.x != null && b.id !== item.id && world.catalog?.[b.code])
        .map(b => ({ id: b.id, code: b.code, x: b.x, y: b.y, w: world.catalog[b.code].width, h: world.catalog[b.code].height }));
    const features = mapFeatures(map);
    const futureNeed = world.futureNeed || 0;
    const freeBefore = futureNeed > Math.max(item.w, item.h) ? largestFreeSquare(map, unlockedZones, occupied) : 0;
    const hard = { w: item.w, h: item.h, requiresAccess: item.requiresAccess };

    // alle gültigen Anker (linke obere Ecke) und die Zellen, die von mindestens einem gültigen Platz bedeckt werden
    const valid = [];
    const validSet = new Set();
    const cover = new Set();
    for (let y = 0; y <= map.height - item.h; y++) {
        for (let x = 0; x <= map.width - item.w; x++) {
            if (!checkPlacement(map, { ...hard, x, y }, unlockedZones, occupied).ok) continue;
            valid.push({ x, y });
            validSet.add(`${x},${y}`);
            for (let dy = 0; dy < item.h; dy++) for (let dx = 0; dx < item.w; dx++) cover.add(`${x + dx},${y + dy}`);
        }
    }

    const cache = new Map();
    function rate(x, y) {
        const k = `${x},${y}`;
        if (cache.has(k)) return cache.get(k);
        let result;
        if (!validSet.has(k)) {
            const check = checkPlacement(map, { ...hard, x, y }, unlockedZones, occupied, world.lang);
            result = { ok: false, level: "bad", reason: check.reason, reasons: [], score: 0 };
        } else {
            const rating = rateSpot({
                map, features, code: item.code, x, y, w: item.w, h: item.h, buildings: others,
                futureNeed, freeBefore, unlockedZones, occupied
            });
            result = { ok: true, ...rating };
        }
        cache.set(k, result);
        return result;
    }

    // bester gültiger Platz in der Nähe von `prefer` (Rasterpunkt); preferZone wird vorgezogen, wenn dort Platz ist
    function best(prefer = null, preferZone = null) {
        let pool = valid;
        if (preferZone) {
            const inZone = valid.filter(p => map.zoneOf(p.x + Math.floor(item.w / 2), p.y + Math.floor(item.h / 2)) === preferZone);
            if (inZone.length) pool = inZone;
        }
        let top = null;
        for (const p of pool) {
            const r = rate(p.x, p.y);
            const dist = prefer ? Math.hypot(p.x + (item.w - 1) / 2 - prefer.x, p.y + (item.h - 1) / 2 - prefer.y) : 0;
            const rank = r.score - (r.level === "poor" ? 10 : 0) - 0.05 * dist;
            if (!top || rank > top.rank) top = { ...p, rank, rating: r };
        }
        return top;
    }

    return { valid, validSet, cover, rate, best, occupied, others };
}

// Grund als Text: t = Übersetzungsfunktion, name = (code) -> Gebäudename
export function describeReason(r, t, name = code => code) {
    let text = t(`g_rule_${r.key}`);
    if (r.params?.code) text = text.replace("{name}", name(r.params.code));
    return text;
}

// alle Textschlüssel, die die Regeln erzeugen können (für Tests der Sprachdateien)
export const REASON_KEYS = [
    "centre_ok", "centre_far", "edge_ok", "edge_centre",
    "road_ok", "road_truck_ok", "road_truck_bad", "road_sign_ok", "road_sign_bad",
    "road_ambulance_ok", "road_ambulance_bad", "road_fire_ok", "road_fire_bad",
    "gateway_ok", "gateway_bad", "green_ok", "green_forest", "water_ok", "water_factory",
    "plaza_ok", "plaza_townhall", "intersection_depot", "intersection_traffic", "intersection_fire",
    "quiet_bad", "quiet_path", "hidden_sign", "covers_sign", "near_park", "near_park_homes",
    "away_noisy", "away_near_homes", "away_noisy_school", "away_noisy_hospital", "away_park_noise",
    "keep_space"
];
