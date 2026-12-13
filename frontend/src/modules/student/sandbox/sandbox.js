// Python execution sandbox (Pflichtenheft A02, A07, A12).
//
// Student code runs with Pyodide inside a Web Worker (python-worker.js), so the
// page stays usable. Code that runs longer than TIME_LIMIT_MS (e.g.
// "while True: pass") is stopped by terminating the worker; a fresh worker is
// started right away for the next run.
//
// Usage:
//   preloadPython()                         – start loading Pyodide early
//   const result = await runPython(code, { onOutput, onStatus, inputs, level, language })
//     onOutput({ stream: "stdout" | "stderr", text })  – one line of output
//     onStatus("loading" | "running")                 – for the UI
//     inputs: ["5", ...]                              – answers for input()
//     level: 1–20                                     – also check the solution
//     language: "de" | "en"                         – of the check's message
//   result.check: { passed, message, data } when a level was checked
//   result.status: "ok" | "error" | "timeout" | "load-error" | "busy"
//   result.error:  { errorType, message, line } when status is "error"
//
// Whether a solution is CORRECT is decided in validators.py (AP10a, one check
// function per level). The time limit covers the run and the check together.

import { PYODIDE_INDEX_URL } from "../../../core/configuration/config.js";

export const TIME_LIMIT_MS = 5000;
const LOAD_TIMEOUT_MS = 60000;

let worker = null;
let ready = null;      // Promise that resolves when Pyodide is loaded
let current = null;    // the run in progress
let nextId = 1;

function startWorker() {
    worker = new Worker(new URL("./python-worker.js", import.meta.url), { type: "module" });

    ready = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Pyodide load timeout")), LOAD_TIMEOUT_MS);

        worker.addEventListener("message", ({ data }) => {
            if (data.type === "ready") {
                clearTimeout(timer);
                resolve();
            } else if (data.type === "load-error") {
                clearTimeout(timer);
                reject(new Error(data.message));
            }
        });

        worker.addEventListener("error", event => {
            clearTimeout(timer);
            reject(new Error(event.message || "Worker error"));
        });
    });

    // A failed load must not stay cached forever: the next run tries again.
    const thisWorker = worker;
    ready.catch(() => {
        if (worker === thisWorker) stopWorker();
    });

    worker.addEventListener("message", ({ data }) => handleRunMessage(data));
    worker.postMessage({ type: "init", indexURL: PYODIDE_INDEX_URL });
}

function stopWorker() {
    worker?.terminate();
    worker = null;
    ready = null;
}

function handleRunMessage(data) {
    if (!current || data.id !== current.id) return;

    if (data.type === "output") {
        current.onOutput?.({ stream: data.stream, text: data.text });
    } else if (data.type === "truncated") {
        current.truncated = true;
    } else if (data.type === "done") {
        finish(data.result.ok
            ? { status: "ok", check: data.result.check }
            : { status: "error", error: data.result });
    }
}

function finish(result) {
    const run = current;
    if (!run) return;

    clearTimeout(run.timer);
    current = null;
    run.resolve({
        ...result,
        truncated: run.truncated,
        durationMs: Math.round(performance.now() - run.startedAt)
    });
}

export function preloadPython() {
    if (!worker) startWorker();
    return ready;
}

export async function runPython(code, { onOutput, onStatus, inputs, level, language = "de" } = {}) {
    if (current) return { status: "busy" };

    if (!worker) startWorker();

    onStatus?.("loading");
    try {
        await ready;
    } catch (error) {
        return { status: "load-error", message: error.message };
    }

    // Another run may have started while we were waiting for Pyodide.
    if (current) return { status: "busy" };

    onStatus?.("running");

    return new Promise(resolve => {
        const id = nextId++;

        current = {
            id,
            onOutput,
            resolve,
            truncated: false,
            startedAt: performance.now(),
            // A12: stop endless code. The worker is blocked, so it can only be
            // terminated from here, then replaced by a fresh one.
            timer: setTimeout(() => {
                stopWorker();
                finish({ status: "timeout" });
                startWorker();
            }, TIME_LIMIT_MS)
        };

        worker.postMessage({ type: "run", id, code, inputs, level, language });
    });
}
