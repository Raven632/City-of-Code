// Web Worker that runs student Python code with Pyodide (Pflichtenheft A02).
//
// Running in a worker keeps the page usable while Python runs. An endless
// loop cannot be stopped from inside, so the main thread (sandbox.js)
// terminates this whole worker after the time limit (A12) and starts a new one.
//
// Messages (postMessage):
//   main → worker  { type: "init", indexURL }
//                  { type: "run", id, code, inputs?, level?, language? }
//                    inputs: answers for input(); level: also check the solution, messages in `language`
//   worker → main  { type: "ready" }
//                  { type: "load-error", message }
//                  { type: "output", id, stream: "stdout" | "stderr", text }
//                  { type: "truncated", id }
//                  { type: "done", id, result }
//   result = { ok: true, check?: { passed, message, data } }   (validators.py)
//          | { ok: false, errorType, message, line }   (line may be null)

import VALIDATORS from "./validators.py?raw";

// Output above this size is dropped, so a "while True: print(...)" cannot
// flood the page with messages before the time limit hits.
const MAX_OUTPUT_CHARS = 20000;

// Runs the code in a fresh namespace and reports errors with the line number
// in the student's code (A07). Internal Pyodide frames are left out.
const RUNNER = `
import sys
import traceback

def _city_of_code_run(source, inputs=None, level=None, language="de"):
    names = {"__name__": "__main__"}
    if inputs is not None:
        answers = list(inputs)

        def prepared_input(prompt=""):
            if not answers:
                raise EOFError("no more input")
            answer = answers.pop(0)
            print(f"{prompt}{answer}")
            return answer

        names["input"] = prepared_input

    try:
        try:
            code = compile(source, "<code>", "exec")
        except SyntaxError as error:
            return {"ok": False, "errorType": type(error).__name__,
                    "message": error.msg, "line": error.lineno}

        try:
            exec(code, names)
        except SystemExit:
            pass
        except BaseException as error:
            line = None
            for frame in traceback.extract_tb(error.__traceback__):
                if frame.filename == "<code>":
                    line = frame.lineno
            return {"ok": False, "errorType": type(error).__name__,
                    "message": str(error), "line": line}

        if level is None:
            return {"ok": True}
        return {"ok": True, "check": check_solution(level, source, language)}
    finally:
        sys.stdout.flush()
        sys.stderr.flush()
`;

let pyodide = null;
let runner = null;
let current = null; // { id, chars, truncated }

// Python writes bytes; they are cut into lines here. Text without a final
// newline (print("a", end="")) stays buffered until the run ends.
function createStream(name) {
    const decoder = new TextDecoder();
    let pending = "";

    return {
        write(bytes) {
            pending += decoder.decode(bytes, { stream: true });
            const lines = pending.split("\n");
            pending = lines.pop();
            lines.forEach(line => emit(name, line));
            return bytes.length;
        },
        flush() {
            pending += decoder.decode();
            if (pending) emit(name, pending);
            pending = "";
        }
    };
}

const stdout = createStream("stdout");
const stderr = createStream("stderr");

function post(message) {
    self.postMessage(message);
}

function emit(stream, text) {
    if (!current || current.truncated) return;

    current.chars += text.length + 1;
    if (current.chars > MAX_OUTPUT_CHARS) {
        current.truncated = true;
        post({ type: "truncated", id: current.id });
        return;
    }

    post({ type: "output", id: current.id, stream, text });
}

async function init(indexURL) {
    try {
        const { loadPyodide } = await import(/* @vite-ignore */ `${indexURL}pyodide.mjs`);
        pyodide = await loadPyodide({ indexURL });

        // isatty: Python then flushes after every line, so output printed
        // before an endless loop still reaches the terminal.
        pyodide.setStdout({ write: bytes => stdout.write(bytes), isatty: true });
        pyodide.setStderr({ write: bytes => stderr.write(bytes), isatty: true });
        // input() without prepared answers raises an error instead of hanging.
        pyodide.setStdin({ error: true });

        pyodide.runPython(VALIDATORS);
        pyodide.runPython(RUNNER);
        runner = pyodide.globals.get("_city_of_code_run");

        post({ type: "ready" });
    } catch (error) {
        post({ type: "load-error", message: String(error?.message ?? error) });
    }
}

function run({ id, code, inputs, level, language }) {
    current = { id, chars: 0, truncated: false };

    let result;
    try {
        const proxy = runner(code, inputs, level, language);
        result = proxy.toJs({ dict_converter: Object.fromEntries });
        proxy.destroy();
    } catch (error) {
        // Errors of the runner itself, not of the student code.
        result = { ok: false, errorType: "InternalError", message: String(error?.message ?? error), line: null };
    }

    stdout.flush();
    stderr.flush();
    post({ type: "done", id, result });
    current = null;
}

self.onmessage = ({ data }) => {
    if (data.type === "init") init(data.indexURL);
    else if (data.type === "run") run(data);
};
