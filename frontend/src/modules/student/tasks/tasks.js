// Terminal command "task": story, steps and hints of the current level.
// Whether a solution is correct is decided in ../sandbox/validators.py.
import "./tasks.css";

import { escapeHTML } from "../../../core/utilities/html.js";
import { t } from "../../../core/language/language.js";
import { buildingImageUrl } from "../game/building-images.js";
import { unlocksOfLevel } from "../game/building-types.js";
import { LEVELS } from "./levels.js";
import { portraitOf } from "./portraits.js";

// The person who gives the task: portrait, or the first letter without an image.
function renderPerson(name) {
    const url = portraitOf(name);
    return `
        <div class="task-person">
            ${url
                ? `<img src="${url}" alt="">`
                : `<span class="task-person-letter" aria-hidden="true">${escapeHTML(name[0])}</span>`}
            <strong>${escapeHTML(name)}</strong>
        </div>
    `;
}

function renderUnlock({ type, count }) {
    const url = buildingImageUrl(type.asset_key);
    return `
        <span class="task-unlock">
            ${url ? `<img src="${url}" alt="">` : '<span aria-hidden="true">🏗</span>'}
            <span>${count > 1 ? `${count} × ` : ""}<strong>${escapeHTML(type.name)}</strong>
                (${type.width} × ${type.height} ${t("task_tiles")})</span>
        </span>
    `;
}

// Hints appear one at a time; the model solution comes last and only on request.
export function showTask(area, level) {
    const help = [
        ...level.hints.map((text, index) => ({ title: `${t("task_hint")} ${index + 1}`, text })),
        { title: t("task_solution"), text: level.solution.join("\n") }
    ];
    let shown = 0;

    area.innerHTML = `
        <span class="task-chapter">${t("city_module")} ${level.chapter} · Level ${level.number} / ${LEVELS.length}</span>
        <h2>${escapeHTML(level.title)}</h2>
        <div class="task-story">
            ${renderPerson(level.npc)}
            <p class="task-speech">${escapeHTML(level.story)}</p>
        </div>
        <div class="task-unlocks">
            <span>${t("task_unlocks")}</span>
            ${unlocksOfLevel(level.number).map(renderUnlock).join("")}
        </div>

        <h3>${t("task_steps")}</h3>
        <ol class="task-steps">
            ${level.task.map(step => `<li>${escapeHTML(step)}</li>`).join("")}
        </ol>
        ${level.inputs ? `
            <p>${t("task_inputs")} ${level.inputs.map(value => `<code>${escapeHTML(value)}</code>`).join(" ")}</p>
        ` : ""}

        <p class="task-learn">${escapeHTML(level.learn)}</p>
        <p class="task-note">${t("task_language_note")}</p>

        <div class="task-help" aria-live="polite"></div>
        <button type="button" class="workspace-button task-help-button"></button>
    `;

    const list = area.querySelector(".task-help");
    const button = area.querySelector(".task-help-button");

    const updateButton = () => {
        button.hidden = shown >= help.length;
        button.textContent = shown === help.length - 1
            ? t("task_show_solution")
            : `${t("task_show_hint")} (${shown + 1}/${level.hints.length})`;
    };

    button.addEventListener("click", () => {
        const { title, text } = help[shown++];
        list.insertAdjacentHTML("beforeend", `
            <div class="task-hint"><strong>${escapeHTML(title)}</strong><pre>${escapeHTML(text)}</pre></div>
        `);
        updateButton();
        (button.hidden ? list.lastElementChild : button).scrollIntoView({ block: "nearest" });
    });

    updateButton();
}
