// Student environment: city (game) on the left, workspace on the right.
import "./student.css";

import { t } from "../../core/language/language.js";
import { createTopbar } from "../../shared/topbar/topbar.js";
import { renderProfileBar, initProfileBar } from "./profile/profile.js";
import { renderSystemMessage, renderCityMap, mountCity } from "./game/game.js";
import { createBuilder } from "./game/builder.js";
import { createWorkspace } from "./workspace/workspace.js";
import { isPrologueSeen, showPrologue } from "./prologue/prologue.js";
import { getLevel } from "./tasks/levels.js";
import { apiErrorText } from "../../app/api-client.js";

export function showStudent(app) {
    app.innerHTML = `
        <div class="student-page">
            <main class="student-layout">

                <section class="student-city-section">
                    ${renderProfileBar()}
                    ${renderSystemMessage()}
                    ${renderCityMap()}
                </section>

                <aside class="student-workspace-section" aria-label="${t("student_workspace")}"></aside>

            </main>
        </div>
    `;

    const page = app.querySelector(".student-page");

    page.prepend(createTopbar());
    const workspace = createWorkspace({ onBuild: () => builder.show() });
    page.querySelector(".student-workspace-section").appendChild(workspace.element);

    const city = mountCity(page);
    const message = page.querySelector(".student-system-message p");

    const builder = createBuilder({
        city,
        terminal: workspace.terminal,
        onLevelCompleted: () => {
            message.textContent = t("level_completed");
            profileBar.reload(); // next level, coins, map zones
        }
    });

    // The server says which level is next; task, buildings and open map zones follow from it.
    const profileBar = initProfileBar(page, {
        onLoad: ({ level, completedMissions, totalMissions }) => {
            const chapter = getLevel(level)?.chapter ?? 1;
            city.setUnlockedModules([1, 2, 3, 4].filter(module => module <= chapter));

            workspace.setProgress({ level, completed: completedMissions });
            if (totalMissions > 0 && completedMissions >= totalMissions) workspace.setTaskMessage(t("task_all_done"));
            builder.load();
            if (completedMissions === 0 && !isPrologueSeen()) showPrologue(page);
        },
        onError: error => workspace.setError(apiErrorText(error))
    });

    page.addEventListener("code-run", ({ detail }) => {
        const { check } = detail.result;
        if (detail.level && check?.passed) builder.solve(detail.level, check.data?.city_name);
    });

    // Returned to the router; runs when leaving the student screen.
    return () => {
        profileBar.destroy();
        builder.destroy();
        city.destroy();
    };
}
