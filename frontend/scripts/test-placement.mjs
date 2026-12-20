// Prüft die Standortbewertung beim Platzieren (src/game/placementRules.js) auf der echten Stadtkarte.
// Aufruf: node scripts/test-placement.mjs   (aus frontend/)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parseCityMap, checkPlacement, occupiedCells } from "../src/game/cityMap.js";
import { createPlacementSession, rateSpot, classify, mapFeatures, centrality, rectDistance, PREFERENCES, REASON_KEYS, describeReason } from "../src/game/placementRules.js";
import de from "../src/locales/game.de.js";
import en from "../src/locales/game.en.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const map = parseCityMap(JSON.parse(readFileSync(join(root, "public/maps/city.tmj"), "utf8")));

// Katalog wie vom Backend (backend/catalog.py): quadratische Footprints, Zugang außer Ortsschild und Stadtpark
const SIZES = { bauamt: 3, ortsschild: 1, wohnhaus: 2, lagerhaus: 3, stromstation: 3, buergerbuero: 3, bank: 3, rathaus: 4,
    feuerwehr: 3, verkehrszentrale: 3, wohnkomplex: 4, forstbetrieb: 3, strassenmeisterei: 2, recyclingzentrum: 4, fabrik: 5,
    stadtpark: 5, notrufzentrale: 3, krankenhaus: 5, schule: 4, universitaet: 6 };
const catalog = Object.fromEntries(Object.entries(SIZES).map(([code, n]) => [code, { width: n, height: n, requires_access: !["ortsschild", "stadtpark"].includes(code) }]));

let passed = 0, failed = 0;
const check = (name, cond, info = "") => {
    if (cond) passed++;
    else { failed++; console.log(`FEHLER  ${name}${info ? `  (${info})` : ""}`); }
};

const item = (code, id = 999) => ({ code, id, w: catalog[code].width, h: catalog[code].height, requiresAccess: catalog[code].requires_access });
const session = (code, buildings = [], extra = {}) => createPlacementSession(map, item(code), { buildings, catalog, unlockedZones: [1], lang: "de", ...extra });
const keys = r => r.reasons.map(x => x.key);
let nextId = 1;
const placed = (code, x, y) => ({ id: nextId++, code, x, y });

// 1. Texte: jeder Schlüssel in beiden Sprachen, keine Ausrufezeichen
for (const k of REASON_KEYS) {
    check(`Text g_rule_${k} (de)`, typeof de[`g_rule_${k}`] === "string" && !de[`g_rule_${k}`].includes("!"));
    check(`Text g_rule_${k} (en)`, typeof en[`g_rule_${k}`] === "string" && !en[`g_rule_${k}`].includes("!"));
}
for (const k of ["g_spot", "g_spot_good", "g_spot_ok", "g_spot_poor", "g_spot_bad", "g_spot_neutral", "g_place_keys", "g_place_touch",
    "g_move_hint", "g_drag_hint", "g_move_touch", "g_move_keys", "g_drag_keys", "g_placed_spot", "g_snap_back", "g_undo_move_of", "g_undo_none", "g_undone", "g_undo_failed"]) {
    check(`Text ${k}`, typeof de[k] === "string" && typeof en[k] === "string" && !de[k].includes("!") && !en[k].includes("!"));
}

// 2. Gültige Plätze = harte Regeln; gelb blockiert nie; jeder erzeugte Grund hat einen Text
const emitted = new Set();
const t = k => de[k] ?? k;
const allZones = [1, 2, 3, 4];
for (const code of Object.keys(SIZES)) {
    check(`Vorlieben für ${code}`, Array.isArray(PREFERENCES[code]) && PREFERENCES[code].length > 0);
    const started = performance.now();
    const s = createPlacementSession(map, item(code), { buildings: [], catalog, unlockedZones: allZones, lang: "de" });
    const ms = performance.now() - started;
    check(`Sitzung ${code} schnell genug`, ms < 120, `${ms.toFixed(1)} ms`);
    let mismatch = 0, badRated = 0;
    const occ = occupiedCells([], catalog);
    for (let y = -1; y <= map.height; y++) {
        for (let x = -1; x <= map.width; x++) {
            const hard = checkPlacement(map, { x, y, w: SIZES[code], h: SIZES[code], requiresAccess: catalog[code].requires_access }, allZones, occ).ok;
            const r = s.rate(x, y);
            if (hard !== r.ok) mismatch++;
            if (r.ok && r.level === "bad") badRated++;
            if (!r.ok && !r.reason) badRated++;
            for (const reason of r.reasons) {
                emitted.add(reason.key);
                check(`Text für ${reason.key}`, !describeReason(reason, t, c => c).startsWith("g_rule_"));
            }
        }
    }
    check(`${code}: gültige Plätze wie die harten Regeln`, mismatch === 0, `${mismatch} Abweichungen`);
    check(`${code}: gültig heißt nie rot`, badRated === 0);
    check(`${code}: gibt gültige Plätze`, s.valid.length > 0);
}
for (const k of emitted) check(`Schlüssel ${k} in REASON_KEYS`, REASON_KEYS.includes(k));

// 3. Stufen
check("classify: zwei Vorteile = gut", classify([{ w: 2 }]).level === "good");
check("classify: nichts = geht", classify([]).level === "ok");
check("classify: kleiner Nachteil, kleiner Vorteil = geht", classify([{ w: 1 }, { w: -1 }]).level === "ok");
check("classify: Summe negativ = ungünstig", classify([{ w: 1 }, { w: -2 }]).level === "poor");
check("classify: harter Nachteil schlägt viele Vorteile", classify([{ w: 2 }, { w: 2 }, { w: -3 }]).level === "poor");
check("rectDistance angrenzend = 1", rectDistance({ x: 0, y: 0, w: 2, h: 2 }, { x: 2, y: 0, w: 1, h: 1 }) === 1);
check("rectDistance über Eck = 1", rectDistance({ x: 0, y: 0, w: 2, h: 2 }, { x: 2, y: 2, w: 1, h: 1 }) === 1);
check("rectDistance mit zwei Feldern Lücke = 3", rectDistance({ x: 0, y: 0, w: 2, h: 2 }, { x: 4, y: 0, w: 3, h: 3 }) === 3);

// 4. Geschichte im Gründerviertel (Bezirk 1)
const features = mapFeatures(map);
const gw = [...features.gateways].map(i => [i % map.width, Math.floor(i / map.width)]);
check("Einfahrt von der Brücke im Westen", gw.some(([x, y]) => x === 23 && y === 41), JSON.stringify(gw));
check("Einfahrten nach Norden", gw.some(([x, y]) => x === 30 && y === 33));
check("keine Einfahrt mitten im Viertel", !gw.some(([x, y]) => x > 23 && x < 46 && y > 33 && y < 41));

// Bauamt: Bestplatz in der Mitte, Platz am Westrand ist schlechter
{
    const s = session("bauamt");
    const best = s.best({ x: 34, y: 37 }, 1);
    check("Bauamt: bester Platz ist gut", best.rating.level === "good", JSON.stringify(best));
    check("Bauamt: bester Platz in der Mitte", centrality(map, best.x, best.y, 3, 3) <= 0.45 && keys(best.rating).includes("centre_ok"));
    const west = s.rate(24, 35);
    check("Bauamt am Westrand: weit weg von der Mitte", west.ok && keys(west).includes("centre_far") && west.level !== "good", JSON.stringify(west));
    // auch von der Kamera am Rand aus findet die Automatik die Mitte, nicht den ersten gültigen Platz
    const fromEdge = s.best({ x: 24, y: 35 }, 1);
    check("Bauamt: Automatik von der Ecke aus wählt keinen ungünstigen Platz", fromEdge.rating.level === "good", JSON.stringify(fromEdge));
    check("Bauamt: nicht einfach der erste gültige Platz", !(fromEdge.x === s.valid[0].x && fromEdge.y === s.valid[0].y) || fromEdge.rating.level === "good");
}

// Ortsschild: gehört an eine Einfahrt
{
    const s = session("ortsschild", [placed("bauamt", 31, 35)]);
    const best = s.best({ x: 34, y: 37 }, 1);
    check("Ortsschild: bester Platz an einer Einfahrt", keys(best.rating).includes("gateway_ok") && best.rating.level === "good", JSON.stringify(best));
    // mitten im Block, weit weg von Einfahrten
    const inner = s.valid.find(p => keys(s.rate(p.x, p.y)).includes("gateway_bad"));
    check("Ortsschild: Platz ohne Einfahrt ist ungünstig", inner && s.rate(inner.x, inner.y).level === "poor", JSON.stringify(inner));
    check("Ortsschild: ungünstig bleibt platzierbar", inner && s.rate(inner.x, inner.y).ok === true);
}

// Ortsschild nicht hinter ein Gebäude (das Dach verdeckt sonst den Stadtnamen)
{
    const bauamt = placed("bauamt", 34, 34);
    const s = session("ortsschild", [bauamt]);
    const behind = s.rate(33, 34);       // links oben direkt hinter dem Bauamt (Fall aus dem Review)
    check("Ortsschild hinter dem Bauamt: Nachteil 'verdeckt'", behind.ok && keys(behind).includes("hidden_sign"), JSON.stringify(behind));
    for (const [x, y] of [[33, 33], [34, 32], [32, 36], [36, 32]]) {
        const r = s.rate(x, y);
        if (r.ok) check(`Ortsschild bei ${x},${y} hinter dem Bauamt: verdeckt`, keys(r).includes("hidden_sign"), JSON.stringify(r));
    }
    for (const [x, y] of [[37, 35], [35, 37], [37, 37], [30, 34]]) {
        const r = s.rate(x, y);
        if (r.ok) check(`Ortsschild bei ${x},${y} vor oder neben dem Bauamt: nicht verdeckt`, !keys(r).includes("hidden_sign"), JSON.stringify(r));
    }
    check("Ortsschild: Text nennt das Gebäude", describeReason(behind.reasons.find(r => r.key === "hidden_sign"), t, c => ({ bauamt: "Bauamt" })[c]).startsWith("Bauamt steht davor"));
    // Automatik von allen typischen Kamerapunkten aus: nie hinter einem Gebäude
    for (const prefer of [{ x: 34, y: 34 }, { x: 35, y: 28 }, { x: 34, y: 37 }, { x: 28, y: 36 }, null]) {
        const best = s.best(prefer, 1);
        check(`Ortsschild: Automatik (${JSON.stringify(prefer)}) stellt es nicht hinter ein Gebäude`, best && !keys(best.rating).includes("hidden_sign"), JSON.stringify(best));
    }
}

// Kein Gebäude vor das Ortsschild (Gegenstück: das Gebäude würde den Stadtnamen verdecken)
{
    const sign = placed("ortsschild", 28, 34);
    const s = session("lagerhaus", [placed("bauamt", 31, 35), sign]);
    const front = s.rate(27, 35);        // Fall aus der Nachprüfung: 3x3 direkt vor dem Schild
    if (front.ok) check("Lagerhaus vor dem Ortsschild: Nachteil 'verdeckt das Schild'", keys(front).includes("covers_sign"), JSON.stringify(front));
    for (const prefer of [{ x: 28, y: 36 }, { x: 31, y: 36 }, { x: 30, y: 38 }, { x: 34, y: 37 }, null]) {
        const best = s.best(prefer, 1);
        check(`Lagerhaus: Automatik (${JSON.stringify(prefer)}) stellt es nicht vor das Ortsschild`, best && !keys(best.rating).includes("covers_sign"), JSON.stringify(best));
    }
    const w = session("wohnhaus", [placed("bauamt", 31, 35), sign]);
    for (const prefer of [{ x: 28, y: 36 }, { x: 29, y: 35 }]) {
        const best = w.best(prefer, 1);
        check(`Wohnhaus: Automatik (${JSON.stringify(prefer)}) stellt es nicht vor das Ortsschild`, best && !keys(best.rating).includes("covers_sign"), JSON.stringify(best));
    }
    const behind = s.rate(24, 31);
    if (behind.ok) check("Lagerhaus weit hinter dem Schild: kein Nachteil", !keys(behind).includes("covers_sign"), JSON.stringify(behind));
    const sOwn = session("ortsschild", [placed("bauamt", 31, 35)]);
    check("Ortsschild selbst bekommt diesen Nachteil nie", !sOwn.valid.some(p => keys(sOwn.rate(p.x, p.y)).includes("covers_sign")));
}

// Wohnhaus und Lagerhaus vertragen sich nicht
{
    const lager = placed("lagerhaus", 39, 34);
    const s = session("wohnhaus", [placed("bauamt", 31, 35), lager]);
    const close = s.rate(44, 34);       // Lücke 1 zum Lagerhaus (x 39–41)
    check("Wohnhaus neben dem Lagerhaus: ungünstig", close.ok && close.level === "poor" && keys(close).includes("away_noisy"), JSON.stringify(close));
    check("Wohnhaus neben dem Lagerhaus: Name im Text", describeReason(close.reasons.find(r => r.key === "away_noisy"), t, c => ({ lagerhaus: "Lagerhaus" })[c]).startsWith("Lagerhaus zu nah"));
    const far = s.rate(24, 34);
    check("Wohnhaus weit weg vom Lagerhaus: kein Lärm", far.ok && !keys(far).includes("away_noisy"), JSON.stringify(far));
    const best = s.best({ x: 34, y: 37 }, 1);
    check("Wohnhaus: Automatik meidet das Lagerhaus", best.rating.level !== "poor" && rectDistance({ ...best, w: 2, h: 2 }, { ...lager, w: 3, h: 3 }) > 3, JSON.stringify(best));
    check("Wohnhaus: Automatik findet Grün oder Ruhe", keys(best.rating).some(k => ["green_ok", "quiet_path", "water_ok", "plaza_ok"].includes(k)), JSON.stringify(best));
}
{
    const s = session("lagerhaus", [placed("bauamt", 31, 35), placed("wohnhaus", 24, 34)]);
    const nearHome = s.rate(27, 34);
    check("Lagerhaus neben dem Wohnhaus: ungünstig", nearHome.ok && nearHome.level === "poor" && keys(nearHome).includes("away_near_homes"), JSON.stringify(nearHome));
    const best = s.best({ x: 34, y: 37 }, 1);
    check("Lagerhaus: Automatik am Rand und weg vom Wohnhaus", best.rating.level !== "poor" && keys(best.rating).includes("edge_ok"), JSON.stringify(best));
}
{
    // Mission 5 gehört zu Kapitel 2: Bezirk 2 ist dann offen und wird vorgezogen
    const s = session("stromstation", [placed("bauamt", 31, 35), placed("wohnhaus", 24, 34), placed("lagerhaus", 41, 35)], { unlockedZones: [1, 2] });
    const best = s.best({ x: 34, y: 37 }, 2);
    check("Stromstation: Automatik im Bezirk des Kapitels", best && map.zoneOf(best.x + 1, best.y + 1) === 2, JSON.stringify(best));
    check("Stromstation: Automatik nicht ungünstig", best && best.rating.level !== "poor", JSON.stringify(best));
    // nur Bezirk 1 offen und dort ist alles nah an Häusern oder Lager: ungünstig, aber trotzdem ein Platz
    const tight = session("stromstation", [placed("bauamt", 31, 35), placed("wohnhaus", 24, 34), placed("lagerhaus", 41, 35)]);
    const fallback = tight.best({ x: 34, y: 37 }, 1);
    check("Stromstation: enger Bezirk liefert trotzdem einen gültigen Platz", fallback && fallback.rating.ok, JSON.stringify(fallback));
}

// Platz für später: die letzte große Fläche nicht verbauen (bisheriges Gelb)
{
    // Westblock belegt: im Mittelblock liegt die letzte freie 5 × 5-Fläche
    const s = session("wohnhaus", [placed("lagerhaus", 25, 35)], { futureNeed: 5 });
    const poorBySpace = s.valid.filter(p => keys(s.rate(p.x, p.y)).includes("keep_space"));
    const s2 = session("wohnhaus");
    check("Großer Platz für später: einige Plätze gelb", poorBySpace.length > 0 && poorBySpace.every(p => s.rate(p.x, p.y).level === "poor"));
    check("ohne kommendes großes Gebäude kein Hinweis", s2.valid.every(p => !keys(s2.rate(p.x, p.y)).includes("keep_space")));
}

// Belegte Felder und das verschobene Gebäude selbst
{
    const bauamt = { id: 7, code: "bauamt", x: 31, y: 35 };
    const s = createPlacementSession(map, item("bauamt", 7), { buildings: [bauamt], catalog, unlockedZones: [1], lang: "de" });
    check("Verschieben: der eigene alte Platz bleibt gültig", s.rate(31, 35).ok);
    const inner = s.rate(32, 35);
    check("ohne Zugang zur Straße rot mit Grund", !inner.ok && /Zugang/.test(inner.reason), inner.reason);
    const other = createPlacementSession(map, item("lagerhaus", 8), { buildings: [bauamt], catalog, unlockedZones: [1], lang: "de" });
    const overlap = other.rate(31, 35);
    check("Überlappung ist rot mit Grund", !overlap.ok && /Bauamt/.test(overlap.reason), overlap.reason);
    const sea = other.rate(2, 2);
    check("Wasser ist rot mit Grund", !sea.ok && /Wasser|Karte|Bauland/.test(sea.reason), sea.reason);
}

// Bewertung ist rein: gleiche Eingabe, gleiches Ergebnis
{
    const a = rateSpot({ map, code: "wohnhaus", x: 24, y: 34, w: 2, h: 2, buildings: [] });
    const b = rateSpot({ map, code: "wohnhaus", x: 24, y: 34, w: 2, h: 2, buildings: [] });
    check("rateSpot deterministisch", JSON.stringify(a) === JSON.stringify(b));
}

console.log(`\n${passed} von ${passed + failed} Prüfungen bestanden`);
if (failed) process.exit(1);
