import { createCodeMirror } from "./codemirror.js";
import { t } from "../core/language.js";

// Aufgabe + Editor + Ausführen + Terminal. onRun(code) liefert den Erfolgstext oder wirft einen Fehler.
export function createMonitor(onRun, startCode = "") {
    const ide = document.createElement("section");
    ide.className = "ide";

    ide.innerHTML = `
        <div class="ide-task">
            <span class="mono task-label"></span>
            <h2 class="task-title"></h2>
            <p class="task-description"></p>
        </div>
        <div class="ide-editor"></div>
        <div class="ide-bar">
            <span class="mono muted">main.py</span>
            <button type="button" class="btn btn-run run-button">▶ ${t("cc_run")}</button>
        </div>
        <div class="ide-terminal" role="log" aria-live="polite"></div>
    `;

    const editor = createCodeMirror(ide.querySelector(".ide-editor"), startCode);
    const terminal = ide.querySelector(".ide-terminal");
    const runButton = ide.querySelector(".run-button");

    const print = (line, cls = "") => {
        const row = document.createElement("div");
        row.className = cls;
        row.textContent = line;
        terminal.appendChild(row);
        terminal.scrollTop = terminal.scrollHeight;
    };

    print(`$ ${t("cc_terminal_ready")}`);

    runButton.addEventListener("click", async () => {
        terminal.replaceChildren();
        print("$ python main.py");

        if (typeof onRun !== "function") return;
        runButton.disabled = true;
        try {
            print(await onRun(editor.state.doc.toString()), "ok");
        } catch (error) {
            print(error.message, "err");
        } finally {
            runButton.disabled = false;
        }
    });

    ide.setTask = (label, title, description) => {
        ide.querySelector(".task-label").textContent = label;
        ide.querySelector(".task-title").textContent = title;
        ide.querySelector(".task-description").textContent = description;
    };

    return ide;
}
