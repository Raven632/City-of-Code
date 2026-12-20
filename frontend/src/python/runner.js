// Hauptthread-Seite der Python-Ausführung.
// - startet den Worker vorab, damit Pyodide geladen ist, bevor der Schüler auf "Ausführen" klickt (A02: < 3 s)
// - bricht nach 5 Sekunden ab, beendet den Worker und startet einen neuen (A12: Endlosschleife)
// - Quelltext und Ergebnis werden per postMessage ausgetauscht

export const RUN_TIMEOUT_MS = 5000;
// Nach dieser Zeit melden wir "langsam", warten aber weiter (langsames Schul-WLAN)
const SLOW_LOAD_MS = 20000;

export function createRunner({ onStatus = () => {} } = {}) {
    let worker = null;
    let readyPromise = null;
    let disposed = false;
    let nextId = 1;
    const pending = new Map();

    function settleAll(result) {
        for (const job of pending.values()) {
            clearTimeout(job.timer);
            job.resolve(result);
        }
        pending.clear();
    }

    function start() {
        if (disposed) return;
        worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
        onStatus("loading");

        readyPromise = new Promise((resolve, reject) => {
            const slow = setTimeout(() => onStatus("slow"), SLOW_LOAD_MS);

            worker.onmessage = ({ data }) => {
                if (data.type === "ready") {
                    clearTimeout(slow);
                    onStatus("ready", data.ms);
                    resolve();
                } else if (data.type === "failed") {
                    clearTimeout(slow);
                    onStatus("failed");
                    reject(new Error(data.message));
                } else if (data.type === "result") {
                    const job = pending.get(data.id);
                    if (!job) return;
                    clearTimeout(job.timer);
                    pending.delete(data.id);
                    job.resolve(data.result);
                    // Fehler in der Laufzeit selbst: frischen Worker holen
                    if (data.result?.error?.type === "InternalError") restart();
                }
            };
            worker.onerror = event => {
                clearTimeout(slow);
                onStatus("failed");
                reject(new Error(event.message || "Worker-Fehler"));
            };
        });
        readyPromise.catch(() => {});
    }

    function restart() {
        worker?.terminate();
        worker = null;
        settleAll({ passed: false, cancelled: true, goals: null, terminal: "", lines: [], error: null });
        start();
    }

    start();

    return {
        get ready() { return readyPromise; },

        // code: Schülercode, key: validator_key, inputs: Liste der Eingaben für input(), lang: "de" | "en",
        // params: eigene Zahlen der Person für diese Mission (level.params, siehe levels/params.js)
        async run({ code, key, inputs = [], lang = "de", params = {} }) {
            try {
                await readyPromise;
            } catch (error) {
                // Laden fehlgeschlagen: einmal neu versuchen
                if (disposed) throw error;
                restart();
                await readyPromise;
            }
            if (disposed) return { passed: false, cancelled: true, goals: null, terminal: "", lines: [], error: null };

            const id = nextId++;
            const started = performance.now();
            return new Promise(resolve => {
                const timer = setTimeout(() => {
                    if (disposed || !pending.has(id)) return;
                    pending.delete(id);
                    resolve({ passed: false, timeout: true, goals: null, terminal: "", lines: [], ms: RUN_TIMEOUT_MS, error: null });
                    restart();
                }, RUN_TIMEOUT_MS);

                pending.set(id, {
                    timer,
                    resolve: result => resolve({ ...result, totalMs: Math.round(performance.now() - started) })
                });
                worker.postMessage({ type: "run", id, code, key, inputs, lang, params });
            });
        },

        // laufenden Code abbrechen ("Stopp"): Worker beenden und neu starten
        stop() {
            if (pending.size) restart();
        },

        dispose() {
            disposed = true;
            settleAll({ passed: false, cancelled: true, goals: null, terminal: "", lines: [], error: null });
            worker?.terminate();
            worker = null;
        }
    };
}
