// Automatischer Test aller Validatoren mit echtem Pyodide (wie im Browser), ohne Browser.
// Aufruf: npm run test:levels            (alle Missionen des Prototyps)
//         npm run test:levels -- 3 4     (nur diese Missionen)
//         npm run test:levels -- --all   (auch die Entwürfe ab Mission 6)
// Geprüft wird je Mission und je Benutzer-ID (eigene Zahlen, siehe src/levels/params.js):
//   - Musterlösung (level.solution) besteht
//   - jede richtige Beispiellösung besteht (bei note: mit dem erwarteten Tipp)
//   - jede falsche Beispiellösung besteht nicht, und zwar mit der erwarteten Rückmeldung (expect)
//   - der Startcode besteht nicht
//   - Anzahl der Ziele des Validators == Anzahl der Ziele im Leveltext
//   - im Leveltext bleibt kein Platzhalter {{...}} übrig
// Missionen mit eigenen Zahlen laufen mit den Standardwerten und mehreren Benutzer-IDs.
// Zusätzlich werden die Zahlenpools geprüft (sinnvolle Zahlen, Nachbar-IDs bekommen verschiedene Zahlen).
// Ohne Auswahl wird docs/testprotokoll-validatoren.md geschrieben (A03, Testprotokoll AP13).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { loadPyodide } from "pyodide";
import { PARAM_SPECS, levelParams, personalize, fillParams } from "../src/levels/params.js";

// Kapitel einzeln laden: ein kaputtes Kapitel soll die Tests der anderen nicht verhindern
const LEVELS = [];
const SOLUTIONS = {};
for (const n of [1, 2, 3, 4]) {
    try {
        LEVELS.push(...(await import(`../src/levels/chapter${n}.js`)).default);
        Object.assign(SOLUTIONS, (await import(`../src/levels/solutions_ch${n}.js`)).default);
    } catch (error) {
        console.log(`✗ Kapitel ${n} lässt sich nicht laden: ${error.message}`);
    }
}
LEVELS.sort((a, b) => a.number - b.number);

const here = dirname(fileURLToPath(import.meta.url));
const pythonDir = join(here, "..", "src", "python");
// ohne Angabe: alle Missionen des Prototyps (siehe PROTOTYPE_LAST_LEVEL in levels.js); --all: auch Entwürfe
const { PROTOTYPE_LAST_LEVEL } = await import("../src/levels/levels.js");
const allFlag = process.argv.includes("--all");
const only = process.argv.slice(2).map(Number).filter(Boolean);

// Benutzer-IDs für die eigenen Zahlen (null = Standardwerte ohne Konto)
const USER_IDS = [null, 1, 2, 3, 17, 42, 311, 4711];

const py = await loadPyodide();
py.FS.mkdirTree("/cityofcode");
for (const file of ["engine.py", "validators.py", "validators_ch1.py", "validators_ch2.py", "validators_ch3.py", "validators_ch4.py"]) {
    py.FS.writeFile(`/cityofcode/${file}`, readFileSync(join(pythonDir, file), "utf8"));
}
py.runPython("import sys\nsys.path.insert(0, '/cityofcode')\nimport engine, validators");
const importErrors = py.runPython("import json\njson.dumps(validators.IMPORT_ERRORS)");
for (const [module, error] of Object.entries(JSON.parse(importErrors))) {
    console.log(`✗ ${module}.py lässt sich nicht importieren:\n${error}`);
}

function run(code, key, inputs, lang = "de", params = {}) {
    py.globals.set("_c", code);
    py.globals.set("_k", key);
    py.globals.set("_i", JSON.stringify(inputs || []));
    py.globals.set("_l", lang);
    py.globals.set("_p", JSON.stringify(params || {}));
    return JSON.parse(py.runPython("engine.run_level(_c, _k, _i, _l, _p)"));
}

const feedbackOf = result => [result.message, result.error && `${result.error.title}: ${result.error.text}`].filter(Boolean).join(" | ");
const describe = result => result.error
    ? `${result.error.title}: ${result.error.text}`
    : `goals=${JSON.stringify(result.goals)} ${result.message ? "– " + result.message : ""}`;
const idLabel = id => (id === null ? "Standard" : `ID ${id}`);

let failures = 0;
let checks = 0;
// Protokoll: je Mission und Fall, wie viele Benutzer-IDs ok waren
const summary = new Map();
const verbose = !!only.length;

function record(level, label, expectPass, ok, expectText = "") {
    const key = `${level.number}|${label}`;
    const row = summary.get(key) || { level: level.number, label, expected: expectPass ? "besteht" : "besteht nicht", expectText, ok: 0, total: 0 };
    row.total++;
    if (ok) row.ok++;
    summary.set(key, row);
}

function check(level, userId, label, expectPass, code, inputs, { why = "", expect = "", note = "", city = null, cityVar = null } = {}) {
    checks++;
    const params = level.params || {};
    const fill = text => fillParams(text, params);
    code = fill(code);
    inputs = (inputs ?? level.inputs ?? []).map(fill);
    const wanted = fill(expectPass ? note : expect);
    const caseLabel = label + (why ? ` (${why})` : "");
    let result;
    try {
        result = run(code, level.key, inputs, "de", params);
        // Englische Meldungen müssen ebenfalls funktionieren
        run(code, level.key, inputs, "en", params);
    } catch (error) {
        failures++;
        console.log(`  ✗ [${idLabel(userId)}] ${caseLabel}: Ausnahme ${error.message.split("\n").slice(-2).join(" ")}`);
        record(level, caseLabel, expectPass, false, wanted);
        return null;
    }
    let ok = result.passed === expectPass;
    let reason = "";
    if (ok && wanted && !feedbackOf(result).includes(wanted)) {
        ok = false;
        reason = ` – erwartete Rückmeldung »${wanted}« fehlt`;
    }
    // Mission 2: welcher Name aufs Ortsschild kommt und welche Variable dafür gewählt wurde
    if (ok && city !== null && result.data?.city_name !== city) {
        ok = false;
        reason += ` – Stadtname »${result.data?.city_name}« statt »${city}«`;
    }
    if (ok && cityVar !== null && result.data?.city_var !== cityVar) {
        ok = false;
        reason += ` – Variable »${result.data?.city_var}« statt »${cityVar}«`;
    }
    const goalCount = Array.isArray(result.goals) ? result.goals.length : null;
    if (goalCount !== null && goalCount !== level.goals.length) {
        ok = false;
        reason += ` – Validator liefert ${goalCount} Ziele, Level hat ${level.goals.length}`;
    }
    if (!ok) failures++;
    if (!ok || verbose) {
        console.log(`  ${ok ? "✓" : "✗"} [${idLabel(userId)}] ${caseLabel}: ${result.passed ? "bestanden" : "nicht bestanden"}${reason}${ok && expectPass && !result.message ? "" : " – " + describe(result)}`);
    }
    record(level, caseLabel, expectPass, ok, expectPass ? note : expect);
    return result;
}

function checkTexts(level, userId) {
    checks++;
    const leftovers = new Set();
    const walk = value => {
        if (typeof value === "string") (value.match(/\{\{\w+\}\}/g) || []).forEach(m => leftovers.add(m));
        else if (Array.isArray(value)) value.forEach(walk);
        else if (value && typeof value === "object") Object.values(value).forEach(walk);
    };
    walk({ ...level, params: undefined });
    const ok = leftovers.size === 0;
    if (!ok) {
        failures++;
        console.log(`  ✗ [${idLabel(userId)}] Platzhalter nicht ersetzt: ${[...leftovers].join(", ")}`);
    }
    record(level, "Leveltext ohne offene Platzhalter", true, ok);
}

// --- Zahlenpools: sinnvolle Zahlen und verschiedene Zahlen für benachbarte IDs ---
const poolRows = [];
function checkPools() {
    for (const [number, spec] of Object.entries(PARAM_SPECS)) {
        checks++;
        const pool = spec.pool();
        const problems = [];
        for (const base of [spec.defaults, ...pool]) {
            const p = { ...base, ...spec.derive(base) };
            for (const [key, value] of Object.entries(p)) {
                if (!Number.isInteger(value) || value < 2 || value >= 10000) problems.push(`${key}=${value}`);
            }
        }
        // die ersten pool.length IDs bekommen alle verschiedene Zahlen; Stabilität: gleiche ID, gleiche Zahlen
        const seen = new Set();
        let duplicates = 0;
        for (let id = 0; id < pool.length; id++) {
            const sig = JSON.stringify(levelParams(Number(number), id));
            if (seen.has(sig)) duplicates++;
            seen.add(sig);
        }
        const stable = JSON.stringify(levelParams(Number(number), 42)) === JSON.stringify(levelParams(Number(number), "42"));
        const ok = !problems.length && !duplicates && stable;
        if (!ok) failures++;
        console.log(`${ok ? "✓" : "✗"} Zahlenpool Mission ${number}: ${pool.length} Kombinationen${problems.length ? `, ungeeignet: ${problems.slice(0, 5).join(", ")}` : ""}${duplicates ? `, ${duplicates} doppelte bei Nachbar-IDs` : ""}${stable ? "" : ", nicht stabil"}`);
        poolRows.push([number, pool.length, ok ? "✓" : "✗"]);
    }
}
checkPools();

for (const base of LEVELS) {
    if (only.length && !only.includes(base.number)) continue;
    if (!only.length && !allFlag && base.number > PROTOTYPE_LAST_LEVEL) continue;
    console.log(`Mission ${base.number} – ${base.title.de} (${base.key})`);
    const samples = SOLUTIONS[base.number] || { correct: [], wrong: [] };
    if (!samples.correct?.length || !samples.wrong?.length) {
        failures++;
        console.log("  ✗ es fehlen richtige oder falsche Beispiellösungen");
    }
    const ids = PARAM_SPECS[base.number] ? USER_IDS : [null];
    for (const userId of ids) {
        const level = personalize(base, userId);
        if (PARAM_SPECS[base.number]) console.log(`  [${idLabel(userId)}] Zahlen: ${JSON.stringify(level.params)}`);
        checkTexts(level, userId);
        check(level, userId, "Musterlösung", true, level.solution, level.inputs);
        samples.correct?.forEach((sample, i) => check(level, userId, `richtig #${i + 1}`, true, sample.code, sample.inputs, { note: sample.note, city: sample.city ?? null, cityVar: sample.cityVar ?? null }));
        samples.wrong?.forEach((sample, i) => check(level, userId, `falsch #${i + 1}`, false, sample.code, sample.inputs, { why: sample.why, expect: sample.expect }));
        check(level, userId, "Startcode", false, level.starter.de, level.inputs);
    }
}

console.log(`\n${checks - failures} von ${checks} Prüfungen ok, ${failures} Fehler.`);

if (!only.length) {
    const docs = join(here, "..", "..", "docs");
    mkdirSync(docs, { recursive: true });
    const examples = Object.keys(PARAM_SPECS).map(number => {
        const cells = USER_IDS.map(id => Object.entries(levelParams(Number(number), id)).map(([k, v]) => `${k} ${v}`).join(", "));
        return `| ${number} | ${cells.join(" | ")} |`;
    }).join("\n");
    const table = [...summary.values()].map(r =>
        `| ${r.level} | ${r.label.replace(/\|/g, "\\|")} | ${r.expected} | ${r.expectText ? `»${String(r.expectText).replace(/\|/g, "\\|")}«` : ""} | ${r.ok} von ${r.total} | ${r.ok === r.total ? "✓" : "✗"} |`).join("\n");
    writeFileSync(join(docs, "testprotokoll-validatoren.md"),
        `# Testprotokoll: Validatoren (A03)\n\n` +
        `Automatisch erzeugt mit \`npm run test:levels\` (Pyodide ${py.version}).\n\n` +
        `Ergebnis: **${checks - failures} von ${checks} Prüfungen bestanden**.\n\n` +
        `## Was geprüft wird\n\n` +
        `- Jede Mission läuft mit der Musterlösung, mehreren richtigen und falschen Beispiellösungen und dem Startcode.\n` +
        `- Richtige Lösungen sind absichtlich verschieden geschrieben: andere Variablennamen, andere Reihenfolge, f-String, \`+\` oder \`print()\` mit mehreren Werten, \`+=\` oder \`x = x + n\`.\n` +
        `- Falsche Lösungen müssen nicht nur durchfallen, sondern die passende Rückmeldung zeigen (Spalte „Rückmeldung enthält“).\n` +
        `- Die Validatoren prüfen das Verhalten: Versteckte Tests tauschen die Zahlen bzw. Eingaben aus und führen das Programm erneut aus. Fest eingetippte Ergebnisse fallen so auf.\n` +
        `- Missionen 3–5 haben eigene Zahlen je Konto. Sie laufen mit den Standardwerten und ${USER_IDS.length - 1} Benutzer-IDs; die Spalte „ok“ zählt die Durchläufe.\n\n` +
        `## Eigene Zahlen\n\n` +
        `Die Zahlen hängen nur von Benutzer-ID und Mission ab (\`frontend/src/levels/params.js\`). Benachbarte IDs bekommen immer verschiedene Zahlen.\n\n` +
        `| Mission | Kombinationen | Pool ok |\n|---|---|---|\n${poolRows.map(r => `| ${r.join(" | ")} |`).join("\n")}\n\n` +
        `Beispiele:\n\n| Mission | ${USER_IDS.map(idLabel).join(" | ")} |\n|---|${USER_IDS.map(() => "---").join("|")}|\n${examples}\n\n` +
        `## Ergebnisse\n\n` +
        `| Mission | Fall | erwartet | Rückmeldung enthält | ok | |\n|---|---|---|---|---|---|\n${table}\n`);
}

process.exit(failures ? 1 : 0);
