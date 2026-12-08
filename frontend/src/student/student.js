import { createMonitor } from "../components/monitor.js";
import { createTopbar } from "../components/topbar.js";
import { createCity, LEVELS } from "../components/city.js";
import { t } from "../core/language.js";
import { api } from "../core/api.js";

export function showStudent(app) {
    const hud = document.createElement("div");
    hud.className = "hud-center";
    hud.innerHTML = `
        <span class="hud-stat" data-city-name></span>
        <span class="hud-stat">${t("cc_mission")} <strong data-level>–</strong></span>
        <span class="hud-stat"><span class="bar"><div data-progress-bar style="width:0%"></div></span><strong data-progress>0%</strong></span>
        <span class="hud-stat coins">${t("cc_coins")} <strong data-coins>0</strong></span>
    `;

    app.innerHTML = `
        <main class="game">
            <section class="game-world">
                <div class="city"></div>
                <div class="toast" role="status"></div>
            </section>
        </main>
    `;
    app.prepend(createTopbar("student", hud));

    const world = app.querySelector(".game-world");
    const toast = app.querySelector(".toast");
    let city = { level: 1, completedMissions: 0, totalMissions: LEVELS.length };

    // shortcut: "Ausführen" schließt das Level ab, solange der Server den Code noch nicht prüft
    const ide = createMonitor(async () => {
        const result = await api(`/student/levels/${city.level}/complete`, { method: "POST" });
        const before = city.completedMissions;
        await load(true);
        if (city.completedMissions > before) {
            const [, building] = LEVELS[before];
            showToast(`✓ ${building} ${t("cc_built")}`);
            return `✓ Level ${result.level} ${t("cc_done")} · ${t("cc_coins")}: ${result.coins}`;
        }
        return `✓ Level ${result.level} ${t("cc_already_done")}`;
    }, `# ${t("cc_editor_hint")}\nprint("Hallo, City of Code!")\n`);
    app.querySelector(".game").append(ide);

    function showToast(text) {
        toast.textContent = text;
        toast.classList.add("show");
        setTimeout(() => toast.classList.remove("show"), 2500);
    }

    function render(highlightNew) {
        const done = city.completedMissions >= city.totalMissions;
        const [title, building] = LEVELS[Math.min(city.level, LEVELS.length) - 1];

        world.querySelector(".city").replaceWith(createCity({ built: city.completedMissions, highlightNew, showNext: !done }));

        hud.querySelector("[data-city-name]").textContent = city.name;
        hud.querySelector("[data-level]").textContent = `${String(city.level).padStart(2, "0")}/${city.totalMissions}`;
        hud.querySelector("[data-progress]").textContent = `${city.progress}%`;
        hud.querySelector("[data-progress-bar]").style.width = `${city.progress}%`;
        hud.querySelector("[data-coins]").textContent = city.coins;

        ide.setTask(
            `MISSION ${String(city.level).padStart(2, "0")} / ${city.totalMissions}`,
            done ? t("cc_all_done") : title,
            done ? t("cc_all_done_desc") : `${t("cc_unlocks")}: ${building}. ${t("cc_task_placeholder")}`
        );
    }

    async function load(highlightNew = false) {
        city = await api("/student/city");
        render(highlightNew);
    }

    load().catch(error => showToast(error.message));
}
