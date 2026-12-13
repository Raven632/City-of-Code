// The "monitor": header with run button, Python editor, terminal.
// Used in the student workspace (workspace/workspace.js) and in the management
// dashboard's slide-out drawer. It fills its container; editor and terminal
// scroll on their own, so the terminal is always visible.
import "./monitor.css";

import { STORAGE_KEYS } from "../../../core/configuration/config.js";
import { getLanguage, t } from "../../../core/language/language.js";
import { createEditor, getCode, insertCode, setCode } from "./editor.js";
import { preloadPython, runPython, TIME_LIMIT_MS } from "../sandbox/sandbox.js";
import { createTerminal } from "./terminal.js";
import { readDraft, removeDraft, saveDraft } from "./drafts.js";

// Short German/English hints for the most common beginner errors (A07).
const ERROR_HINTS = {
    SyntaxError: "python_hint_syntax",
    IndentationError: "python_hint_indentation",
    NameError: "python_hint_name",
    TypeError: "python_hint_type",
    ZeroDivisionError: "python_hint_zero_division",
    EOFError: "python_hint_input",
    OSError: "python_hint_input"
};

const FONT_SIZE = { min: 12, max: 24, default: 15 };

function readFontSize() {
    const saved = Number(localStorage.getItem(STORAGE_KEYS.editorFontSize));
    return saved >= FONT_SIZE.min && saved <= FONT_SIZE.max ? saved : FONT_SIZE.default;
}

// `preload`: start loading Python right away (student workspace). Otherwise it
// loads on the first click on "Run" (e.g. the management drawer).
//
// After every run the monitor dispatches a bubbling "code-run" event with
// detail { code, result, level } (level = null without a task). With a level,
// result.check says whether the solution is correct.
//
// `commands`: more terminal commands besides help, run and clear (terminal.js).
//
// Returns { element, terminal, setLevel(level | null), insertCode(code), resetCode(),
// changeFontSize(step) }. `level` is an entry from tasks/levels.js.
export function createMonitor({ preload = false, initialCode, commands = [] } = {}) {
    const monitor = document.createElement("div");
    monitor.className = "monitor";

    monitor.innerHTML = `
        <div class="monitor-header">
            <span class="monitor-file">main.py</span>
            <button type="button" class="run-button">▶ ${t("monitor_run")}</button>
        </div>

        <div class="code-editor"></div>
    `;

    const terminal = createTerminal([
        { name: "run", aliases: ["start"], descriptionKey: "command_run", run: () => runCode() },
        ...commands
    ]);
    const { writeLine } = terminal;
    monitor.appendChild(terminal.element);

    const runButton = monitor.querySelector(".run-button");
    let level = null;

    const editor = createEditor(monitor.querySelector(".code-editor"), {
        initialCode,
        onChange: code => {
            if (level) saveDraft(level.number, code);
        }
    });

    let fontSize = readFontSize();

    function applyFontSize() {
        monitor.style.setProperty("--code-font-size", `${fontSize}px`);
        editor.requestMeasure();
    }

    function writeResult(result) {
        if (result.truncated) writeLine(t("python_output_truncated"), "info");

        if (result.status === "ok") {
            writeLine(`✓ ${t("python_done")} (${result.durationMs} ms)`, "info");
            if (result.check?.passed) writeLine(`★ ${t("task_solved")}`, "success");
            else if (result.check) writeLine(`${t("task_not_solved")} ${result.check.message}`, "hint");
        } else if (result.status === "error") {
            const { errorType, message, line } = result.error;
            const where = line ? `${t("python_error_line")} ${line}: ` : "";
            writeLine(`✗ ${where}${errorType}${message ? ` – ${message}` : ""}`, "error");
            if (ERROR_HINTS[errorType]) writeLine(t(ERROR_HINTS[errorType]), "hint");
        } else if (result.status === "timeout") {
            writeLine(`✗ ${t("python_timeout").replace("{seconds}", TIME_LIMIT_MS / 1000)}`, "error");
        } else if (result.status === "load-error") {
            writeLine(`✗ ${t("python_load_error")}`, "error");
        }
    }

    async function runCode() {
        if (runButton.disabled) return; // still running

        const code = getCode(editor);
        const task = level; // may change while the code runs

        runButton.disabled = true;
        let hasOutput = false;

        const result = await runPython(code, {
            level: task?.number,
            inputs: task ? task.inputs ?? [] : undefined,
            language: getLanguage(),
            onStatus: status => {
                if (status === "loading") writeLine(t("python_loading"), "info");
                if (status === "running") writeLine(t("monitor_running"), "info");
            },
            onOutput: ({ stream, text }) => {
                hasOutput = true;
                writeLine(text, stream);
            }
        });

        if (result.status === "ok" && !hasOutput) writeLine(t("python_no_output"), "info");
        writeResult(result);

        runButton.disabled = false;

        monitor.dispatchEvent(new CustomEvent("code-run", {
            bubbles: true,
            detail: { code, result, level: task?.number ?? null }
        }));
    }

    runButton.addEventListener("click", () => terminal.execute("run"));

    if (preload) preloadPython()?.catch(() => {
        // Reported to the student on the first run.
    });

    applyFontSize();

    return {
        element: monitor,
        terminal,
        // Loads the student's saved draft of this level, or its starter code.
        setLevel(next) {
            if (next && level?.number === next.number) return;

            level = null; // loading code below is not an edit of the old level
            if (!next) return;
            setCode(editor, readDraft(next.number) ?? next.starter.join("\n"));
            level = next;
        },
        insertCode: code => insertCode(editor, code),
        resetCode() {
            if (!level || !window.confirm(t("task_reset_confirm"))) return;
            setCode(editor, level.starter.join("\n"));
            removeDraft(level.number);
        },
        changeFontSize(step) {
            fontSize = Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, fontSize + step));
            localStorage.setItem(STORAGE_KEYS.editorFontSize, fontSize);
            applyFontSize();
        }
    };
}
