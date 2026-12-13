// The terminal: shows the program's output and accepts commands (help, run, ...).
// It knows no commands itself; they come from monitor.js and workspace/workspace.js.
//
// A command: { name, aliases?, descriptionKey, run() }
import { escapeHTML } from "../../../core/utilities/html.js";
import { t } from "../../../core/language/language.js";

const MAX_ENTRIES = 1000; // older lines are removed

// Returns { element, writeLine(text, kind), writeBlock(fill), execute(text), clear() }.
export function createTerminal(commands) {
    const element = document.createElement("div");
    element.className = "terminal";
    element.innerHTML = `
        <div class="terminal-header">
            <span>Terminal</span>
            <button type="button" class="terminal-clear">${t("terminal_clear")}</button>
        </div>
        <div class="terminal-output" role="log"></div>
        <form class="terminal-form">
            <span aria-hidden="true">&gt;</span>
            <input type="text" class="terminal-input" autocomplete="off" autocapitalize="off" spellcheck="false"
                   maxlength="200" aria-label="${t("terminal_input")}" placeholder="${t("terminal_placeholder")}">
        </form>
    `;

    const output = element.querySelector(".terminal-output");
    const input = element.querySelector(".terminal-input");
    const history = [];
    let historyIndex = 0;

    function append(entry) {
        output.appendChild(entry);
        while (output.childElementCount > MAX_ENTRIES) output.firstElementChild.remove();
    }

    // Output is added as text (textContent), never as HTML: it is user-controlled.
    function writeLine(text, kind = "stdout") {
        const line = document.createElement("div");
        line.className = `terminal-line terminal-line-${kind}`;
        line.textContent = text;
        append(line);
        output.scrollTop = output.scrollHeight;
    }

    // Formatted content, e.g. the task. `fill(area)` renders into the new block.
    // Scrolls to the beginning of the block, so it can be read from the top.
    function writeBlock(fill) {
        const block = document.createElement("div");
        block.className = "terminal-block";
        fill(block);
        append(block);
        output.scrollTop += block.getBoundingClientRect().top - output.getBoundingClientRect().top;
    }

    function showHelp() {
        writeBlock(area => {
            area.innerHTML = `
                <p>${t("terminal_help")}</p>
                <dl class="terminal-commands">
                    ${all.map(command => `
                        <dt><button type="button" data-command="${command.name}">${command.name}</button></dt>
                        <dd>${escapeHTML(t(command.descriptionKey))}</dd>
                    `).join("")}
                </dl>
            `;
        });
    }

    const all = [
        { name: "help", aliases: ["hilfe", "?"], descriptionKey: "command_help", run: showHelp },
        ...commands,
        { name: "clear", aliases: ["cls"], descriptionKey: "command_clear", run: clear }
    ];

    function clear() {
        output.replaceChildren();
    }

    function execute(text) {
        // "Sign  out" and "help()" are understood as well.
        const name = text.trim().toLowerCase().replace(/\s+/g, " ").replace(/\(\)$/, "");
        if (!name) return;

        writeLine(`> ${text.trim()}`, "command");
        const command = all.find(item => item.name === name || item.aliases?.includes(name));
        if (command) command.run();
        else writeLine(t("terminal_unknown").replace("{command}", () => text.trim()), "hint");
    }

    element.querySelector(".terminal-form").addEventListener("submit", event => {
        event.preventDefault();
        const text = input.value;
        input.value = "";
        if (text.trim()) history.push(text);
        historyIndex = history.length;
        execute(text);
    });

    // Arrow keys: earlier commands.
    input.addEventListener("keydown", event => {
        const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        historyIndex = Math.min(history.length, Math.max(0, historyIndex + step));
        input.value = history[historyIndex] ?? "";
    });

    output.addEventListener("click", event => {
        const name = event.target.closest("[data-command]")?.dataset.command;
        if (name) execute(name);
    });
    element.querySelector(".terminal-clear").addEventListener("click", clear);

    return { element, writeLine, writeBlock, execute, clear };
}
