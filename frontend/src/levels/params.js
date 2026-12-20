// Eigene Zahlen je Schülerin und Schüler (Missionen mit Zahlen: 3, 4, 5).
//
// Jede Person bekommt pro Mission einen festen Zahlensatz. Er hängt nur von der Benutzer-ID (aus dem
// Spielstand, ui.state.user.id) und der Missionsnummer ab – also gleich nach dem Neuladen und auf jedem Gerät.
// Nebeneinander sitzende Schüler sehen so andere Zahlen; abschreiben hilft nicht, verstehen schon.
//
// So entsteht der Zahlensatz:
//   1. Alle sinnvollen Kombinationen einer Mission stehen in einem Pool (kleine ganze Zahlen, keine 0/1,
//      Ergebnisse unter 10000, keine Zufallstreffer wie 2 + 2 = 2 * 2).
//   2. Der Pool wird mit einem kleinen PRNG (mulberry32) gemischt, Startwert = Mission + ID-Block.
//   3. Die ID wählt den Eintrag: pool[id % pool.length]. Aufeinanderfolgende IDs bekommen daher
//      garantiert verschiedene Zahlen (innerhalb eines Blocks von pool.length IDs).
//
// In den Leveltexten stehen Platzhalter wie {{erwachsene}}. personalize() setzt die Zahlen überall ein
// (Story, Frage, Ziele, Hinweise, Startcode, Musterlösung, Eingaben). Die Zahlen gehen außerdem als
// level.params an den Validator (runner.run → worker → engine.run_level → ctx.params).
// Doppelte geschweifte Klammern mit unbekanntem Namen bleiben unverändert (f-Strings sind nicht betroffen).

function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffled(list, seed) {
    const random = mulberry32(seed);
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

const range = (from, to, step = 1) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

// Pro Mission: Standardwerte (ohne Benutzer, z. B. Vorschau), Pool und abgeleitete Werte.
// Die Standardwerte entsprechen Leons Vorlage; bei Mission 3 nicht 2 + 2, weil dort 2 * 2 dasselbe ergibt.
export const PARAM_SPECS = {
    3: {
        defaults: { erwachsene: 2, kinder: 3 },
        pool: () => range(2, 9).flatMap(erwachsene => range(2, 9).map(kinder => ({ erwachsene, kinder })))
            .filter(p => p.erwachsene !== p.kinder && p.erwachsene * p.kinder !== p.erwachsene + p.kinder),
        derive: p => ({ einwohner: p.erwachsene + p.kinder })
    },
    4: {
        defaults: { holz: 100, lieferung: 50 },
        pool: () => range(60, 300, 10).flatMap(holz => range(15, 90, 5).map(lieferung => ({ holz, lieferung })))
            .filter(p => p.lieferung < p.holz && p.holz !== 2 * p.lieferung),
        derive: p => ({ bestand: p.holz + p.lieferung })
    },
    5: {
        defaults: { leistung: 200, stunden: 8 },
        pool: () => range(120, 480, 20).flatMap(leistung => range(3, 12).map(stunden => ({ leistung, stunden }))),
        derive: p => ({ verbrauch: p.leistung * p.stunden })
    }
};

const SALT = 0x5eed;
const poolCache = {};

// Zahlensatz für eine Mission und Benutzer-ID (null = Standardwerte). Missionen ohne Zahlen: null.
export function levelParams(number, userId) {
    const spec = PARAM_SPECS[number];
    if (!spec) return null;
    const id = userId === null || userId === undefined || userId === "" ? NaN : Number(userId);
    let base = spec.defaults;
    if (Number.isInteger(id) && id >= 0) {
        const pool = (poolCache[number] ??= spec.pool());
        const block = Math.floor(id / pool.length);
        base = shuffled(pool, (SALT ^ (number * 7919) ^ Math.imul(block + 1, 104729)) >>> 0)[id % pool.length];
    }
    return { ...base, ...spec.derive(base) };
}

// Platzhalter {{name}} in einem Text ersetzen
export function fillParams(text, params) {
    if (typeof text !== "string" || !params) return text;
    return text.replace(/\{\{(\w+)\}\}/g, (match, key) => (key in params ? String(params[key]) : match));
}

function fillDeep(value, params) {
    if (typeof value === "string") return fillParams(value, params);
    if (Array.isArray(value)) return value.map(item => fillDeep(item, params));
    if (value && typeof value === "object") {
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fillDeep(item, params)]));
    }
    return value;
}

// Level mit den Zahlen dieser Person (neues Objekt, das Original bleibt unverändert).
// level.params: die Zahlen für den Validator ({} bei Missionen ohne Zahlen).
export function personalize(level, userId) {
    if (!level) return level;
    const params = levelParams(level.number, userId);
    if (!params) return { ...level, params: {} };
    return { ...fillDeep(level, params), params };
}
