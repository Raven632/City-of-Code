// Terminal command "goals": the way through all levels, grouped by module.
// `completed` comes from the server (GET /student/city); levels are completed
// strictly in order, so the number is enough.
import { escapeHTML } from "../../../core/utilities/html.js";
import { t } from "../../../core/language/language.js";
import { CHAPTERS, LEVELS } from "../tasks/levels.js";

function renderLevel(level, completed) {
    const status = level.number <= completed ? "done" : level.number === completed + 1 ? "current" : "locked";
    const icon = { done: "✓", current: "▶", locked: "🔒" }[status];

    return `
        <li class="goal goal-${status}" ${status === "current" ? 'aria-current="step"' : ""}>
            <span title="${t(`goal_${status}`)}">${icon}</span>
            ${level.number}. ${escapeHTML(level.title)}
        </li>
    `;
}

export function showGoals(area, completed) {
    area.innerHTML = `
        <h2>${t("goals_title")}</h2>
        <p>${t("goals_text").replace("{done}", completed).replace("{total}", LEVELS.length)}</p>
        <progress class="goals-progress" max="${LEVELS.length}" value="${completed}"></progress>
        <div class="goals-chapters">
            ${CHAPTERS.map(chapter => `
                <section>
                    <h3>${t("city_module")} ${chapter.number}: ${t(chapter.nameKey)}</h3>
                    <ul>
                        ${LEVELS.filter(level => level.chapter === chapter.number)
                            .map(level => renderLevel(level, completed)).join("")}
                    </ul>
                </section>
            `).join("")}
        </div>
    `;
}
