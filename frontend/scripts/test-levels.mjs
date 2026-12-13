// Automatischer Test aller Validatoren mit echtem Pyodide (wie im Browser), ohne Browser.
// Aufruf: npm run test:levels            (alle Level)
//         npm run test:levels -- 5 6 7   (nur diese Level)
// Geprüft wird je Level:
//   - Musterlösung (level.solution) besteht
//   - jede richtige Beispiellösung besteht, jede falsche nicht
//   - der Startcode besteht nicht
//   - Anzahl der Ziele des Validators == Anzahl der Ziele im Leveltext
// Zusätzlich wird docs/testprotokoll-validatoren.md geschrieben (A03, Testprotokoll AP13).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { loadPyodide } from "pyodide";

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

function run(code, key, inputs, lang = "de") {
    py.globals.set("_c", code);
    py.globals.set("_k", key);
    py.globals.set("_i", JSON.stringify(inputs || []));
    py.globals.set("_l", lang);
    return JSON.parse(py.runPython("engine.run_level(_c, _k, _i, _l)"));
}

const describe = result => result.error
    ? `${result.error.title}: ${result.error.text}`
    : `goals=${JSON.stringify(result.goals)} ${result.message ? "– " + result.message : ""}`;

let failures = 0;
let checks = 0;
const rows = [];

function check(level, label, expectPass, code, inputs, why = "") {
    checks++;
    let result;
    try {
        result = run(code, level.key, inputs ?? level.inputs ?? []);
        // Englische Meldungen müssen ebenfalls funktionieren
        run(code, level.key, inputs ?? level.inputs ?? [], "en");
    } catch (error) {
        failures++;
        console.log(`  ✗ ${label}: Ausnahme ${error.message.split("\n").slice(-2).join(" ")}`);
        rows.push([level.number, label, expectPass ? "besteht" : "besteht nicht", "Ausnahme", "✗"]);
        return null;
    }
    const ok = result.passed === expectPass;
    if (!ok) failures++;
    const goalCount = Array.isArray(result.goals) ? result.goals.length : null;
    if (goalCount !== null && goalCount !== level.goals.length) {
        failures++;
        console.log(`  ✗ ${label}: Validator liefert ${goalCount} Ziele, Level hat ${level.goals.length}`);
    }
    console.log(`  ${ok ? "✓" : "✗"} ${label}${why ? ` (${why})` : ""}: ${result.passed ? "bestanden" : "nicht bestanden"}${ok && expectPass ? "" : " – " + describe(result)}`);
    rows.push([level.number, label + (why ? ` (${why})` : ""), expectPass ? "besteht" : "besteht nicht", result.passed ? "besteht" : "besteht nicht", ok ? "✓" : "✗"]);
    return result;
}

for (const level of LEVELS) {
    if (only.length && !only.includes(level.number)) continue;
    if (!only.length && !allFlag && level.number > PROTOTYPE_LAST_LEVEL) continue;
    console.log(`Level ${level.number} – ${level.title.de} (${level.key})`);
    const samples = SOLUTIONS[level.number] || { correct: [], wrong: [] };
    if (!samples.correct?.length || !samples.wrong?.length) {
        failures++;
        console.log("  ✗ es fehlen richtige oder falsche Beispiellösungen");
    }
    check(level, "Musterlösung", true, level.solution, level.inputs);
    samples.correct?.forEach((sample, i) => check(level, `richtig #${i + 1}`, true, sample.code, sample.inputs));
    samples.wrong?.forEach((sample, i) => check(level, `falsch #${i + 1}`, false, sample.code, sample.inputs, sample.why));
    check(level, "Startcode", false, level.starter.de, level.inputs);
}

console.log(`\n${checks - failures} von ${checks} Prüfungen ok, ${failures} Fehler.`);

if (!only.length) {
    const docs = join(here, "..", "..", "docs");
    mkdirSync(docs, { recursive: true });
    const table = rows.map(r => `| ${r.join(" | ")} |`).join("\n");
    writeFileSync(join(docs, "testprotokoll-validatoren.md"),
        `# Testprotokoll: Validatoren (A03)\n\nAutomatisch erzeugt mit \`npm run test:levels\` (Pyodide ${py.version}).\n` +
        `Je Level werden die Musterlösung, richtige und falsche Beispiellösungen und der Startcode geprüft.\n\n` +
        `Ergebnis: **${checks - failures} von ${checks} Prüfungen bestanden**.\n\n` +
        `| Level | Fall | erwartet | tatsächlich | ok |\n|---|---|---|---|---|\n${table}\n`);
}

process.exit(failures ? 1 : 0);
