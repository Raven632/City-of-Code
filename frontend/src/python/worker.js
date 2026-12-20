// Web Worker: lädt Pyodide (Python als WebAssembly) und führt Schülercode aus (A02).
// Der Hauptthread bleibt dadurch bedienbar; hängt der Code, beendet runner.js diesen Worker (A12).
import engineSource from "./engine.py?raw";
import validatorsSource from "./validators.py?raw";
import chapter1 from "./validators_ch1.py?raw";
import chapter2 from "./validators_ch2.py?raw";
import chapter3 from "./validators_ch3.py?raw";
import chapter4 from "./validators_ch4.py?raw";

const PYTHON_FILES = {
    "engine.py": engineSource,
    "validators.py": validatorsSource,
    "validators_ch1.py": chapter1,
    "validators_ch2.py": chapter2,
    "validators_ch3.py": chapter3,
    "validators_ch4.py": chapter4
};

const base = new URL(`${import.meta.env.BASE_URL}pyodide/`, self.location.origin).href;
let pyodide = null;

const ready = (async () => {
    const started = performance.now();
    const { loadPyodide } = await import(/* @vite-ignore */ `${base}pyodide.mjs`);
    pyodide = await loadPyodide({ indexURL: base });

    pyodide.FS.mkdirTree("/cityofcode");
    for (const [name, source] of Object.entries(PYTHON_FILES)) {
        pyodide.FS.writeFile(`/cityofcode/${name}`, source);
    }
    pyodide.runPython("import sys\nsys.path.insert(0, '/cityofcode')\nimport engine, validators");
    self.postMessage({ type: "ready", ms: Math.round(performance.now() - started) });
})().catch(error => {
    self.postMessage({ type: "failed", message: String(error?.message || error) });
});

self.onmessage = async ({ data }) => {
    if (data.type !== "run") return;
    await ready;
    if (!pyodide) return;

    let result;
    try {
        pyodide.globals.set("_cc_code", data.code);
        pyodide.globals.set("_cc_key", data.key);
        pyodide.globals.set("_cc_inputs", JSON.stringify(data.inputs || []));
        pyodide.globals.set("_cc_lang", data.lang || "de");
        // eigene Zahlen der Person für diese Mission (levels/params.js)
        pyodide.globals.set("_cc_params", JSON.stringify(data.params || {}));
        result = JSON.parse(pyodide.runPython("engine.run_level(_cc_code, _cc_key, _cc_inputs, _cc_lang, _cc_params)"));
    } catch (error) {
        // Fehler in der Laufzeit selbst (nicht im Schülercode)
        result = {
            passed: false, goals: null, terminal: "", lines: [],
            error: { type: "InternalError", title: "Interner Fehler", text: String(error?.message || error), line: null, detail: String(error?.stack || "") }
        };
    }
    self.postMessage({ type: "result", id: data.id, result });
};
