// The student's workspace: editor on top, terminal below. Task, goals, tools
// and sign out are commands in the terminal ("help" lists them).
import "./workspace.css";

import { t } from "../../../core/language/language.js";
import { signOut } from "../../../shared/authentication/sign-out.js";
import { createMonitor } from "../editor/monitor.js";
import { showPrologue } from "../prologue/prologue.js";
import { getLevel } from "../tasks/levels.js";
import { showTask } from "../tasks/tasks.js";
import { showGoals } from "./goals.js";
import { showTools } from "./tools.js";

// `onBuild`: shows the student's buildings (game/builder.js).
// Returns { element, terminal, setProgress({ level, completed }), setTaskMessage(text), setError(text) }.
export function createWorkspace({ onBuild } = {}) {
    const element = document.createElement("div");
    element.className = "workspace";

    let level = null;
    let completed = null; // unknown until the server has answered
    let message = t("loading"); // shown instead of the task and the goals

    const commands = [
        {
            name: "task",
            aliases: ["aufgabe"],
            descriptionKey: "command_task",
            run: () => level
                ? monitor.terminal.writeBlock(area => showTask(area, level))
                : monitor.terminal.writeLine(message, "info")
        },
        { name: "build", aliases: ["bauen"], descriptionKey: "command_build", run: () => onBuild?.() },
        {
            name: "goals",
            aliases: ["ziele"],
            descriptionKey: "command_goals",
            run: () => completed === null
                ? monitor.terminal.writeLine(message, "info")
                : monitor.terminal.writeBlock(area => showGoals(area, completed))
        },
        {
            name: "tools",
            aliases: ["werkzeuge"],
            descriptionKey: "command_tools",
            run: () => monitor.terminal.writeBlock(area => showTools(area, level?.chapter ?? 1, monitor))
        },
        { name: "reset", descriptionKey: "command_reset", run: () => monitor.resetCode() },
        {
            name: "prologue",
            aliases: ["prolog"],
            descriptionKey: "command_prologue",
            run: () => showPrologue(element.closest(".student-page"))
        },
        {
            name: "signout",
            aliases: ["sign out", "logout", "abmelden", "exit"],
            descriptionKey: "command_signout",
            run: signOut
        }
    ];

    const monitor = createMonitor({ preload: true, initialCode: "", commands });
    element.appendChild(monitor.element);
    monitor.terminal.writeLine(message, "info");

    function showMessage(text) {
        level = null;
        message = text;
        monitor.terminal.clear();
        monitor.terminal.writeLine(text, "info");
    }

    return {
        element,
        terminal: monitor.terminal,
        // `level`: current level number, `completed`: number of completed levels.
        setProgress(progress) {
            completed = progress.completed;
            const current = getLevel(progress.level);
            monitor.setLevel(current);

            if (!current) return showMessage(t("task_missing"));
            level = current;
            monitor.terminal.clear();
            monitor.terminal.execute("task");
        },
        setTaskMessage: showMessage,
        // The progress could not be loaded from the server.
        setError: showMessage
    };
}
