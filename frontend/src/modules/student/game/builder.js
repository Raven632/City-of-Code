// The game loop between terminal, map and server:
//   solution correct → solveLevel() unlocks buildings → the student places them
//   on the map → placeBuilding() → all placed: the level is completed.
// Nothing is shown as unlocked or placed before the server has confirmed it.
import "./builder.css";

import { apiErrorText } from "../../../app/api-client.js";
import { t } from "../../../core/language/language.js";
import { escapeHTML } from "../../../core/utilities/html.js";
import { loadBuildings, placeBuilding, solveLevel } from "../api/student.api.js";
import { buildingImageUrl } from "./building-images.js";
import { BUILDING_TYPES } from "./building-types.js";
import { buildingKey, isPlaced } from "./buildings.js";

const MAP_RETRY_MS = 400; // the map may still be loading

// `city`: controller from mountCity(), `terminal`: from createTerminal().
// onLevelCompleted() runs after the server has completed a level.
// Returns { load(), solve(number, cityName), show(), destroy() }.
export function createBuilder({ city, terminal, onLevelCompleted }) {
    let buildings = null; // null = not loaded yet
    let retry = null;
    let destroyed = false;

    const typeOf = building => BUILDING_TYPES.find(type => type.code === building.building_code);

    function nameOf(building) {
        const type = typeOf(building);
        const name = type?.name ?? building.building_code;
        return type?.max_count > 1 ? `${name} ${building.instance_number}` : name;
    }

    function update(changed) {
        const byId = new Map((buildings ?? []).map(building => [building.id, building]));
        changed.forEach(building => byId.set(building.id, building));
        buildings = [...byId.values()];
        city.setBuildings(buildings);
    }

    // Build mode for one building; also used to move a placed one.
    function start(building) {
        clearTimeout(retry);
        if (destroyed) return;

        const movingKey = isPlaced(building) ? buildingKey(building) : null;
        const started = city.startPlacement(building.building_code, spot => save(building, spot), { movingKey });
        if (!started) {
            retry = setTimeout(() => start(building), MAP_RETRY_MS);
            return;
        }
        terminal.writeLine(t("build_click").replace("{name}", () => nameOf(building)), "hint");
    }

    async function save(building, spot) {
        let result;
        try {
            result = await placeBuilding(building.id, spot);
        } catch (error) {
            if (!destroyed) terminal.writeLine(`✗ ${t("build_not_saved")} ${apiErrorText(error)}`, "error");
            throw error; // the map stays in build mode
        }
        if (destroyed) return;

        update([result.building]);
        terminal.writeLine(`✓ ${t("build_placed").replace("{name}", () => nameOf(building))}`, "success");

        if (result.level_completed) {
            onLevelCompleted();
            return;
        }
        const next = buildings.find(item => !isPlaced(item));
        if (next) start(next);
    }

    // Terminal command "build": all buildings, the ones without a place first.
    function show() {
        if (!buildings) return terminal.writeLine(t("loading"), "info");
        if (!buildings.length) return terminal.writeLine(t("build_none"), "info");

        const open = buildings.filter(building => !isPlaced(building));
        const row = building => {
            const type = typeOf(building);
            const url = buildingImageUrl(building.building_code);
            return `
                <li>
                    ${url ? `<img src="${url}" alt="">` : '<span class="builder-icon" aria-hidden="true">🏗</span>'}
                    <span><strong>${escapeHTML(nameOf(building))}</strong>
                        ${type ? `${type.width} × ${type.height} ${t("task_tiles")}` : ""}</span>
                    <button type="button" class="workspace-button" data-building="${building.id}">
                        ${t(isPlaced(building) ? "build_move" : "build_place")}
                    </button>
                </li>
            `;
        };

        terminal.writeBlock(area => {
            area.innerHTML = `
                ${open.length ? `<h3>${t("build_open")}</h3><ul class="builder-list">${open.map(row).join("")}</ul>` : ""}
                ${open.length < buildings.length
                    ? `<h3>${t("build_done")}</h3><ul class="builder-list">${buildings.filter(isPlaced).map(row).join("")}</ul>`
                    : ""}
                <button type="button" class="workspace-button" data-stop>${t("build_stop")}</button>
            `;
            area.addEventListener("click", event => {
                const button = event.target.closest("button");
                if (!button) return;
                if ("stop" in button.dataset) {
                    clearTimeout(retry);
                    city.stopPlacement();
                    return;
                }
                const building = buildings.find(item => item.id === Number(button.dataset.building));
                if (building) start(building);
            });
        });
    }

    function startNext() {
        const next = buildings.find(building => !isPlaced(building));
        if (!next) return;
        show();
        start(next);
    }

    return {
        show,
        // Loads the city. Buildings still waiting for a place are offered at once.
        async load() {
            try {
                const data = await loadBuildings();
                if (destroyed) return;
                city.setBuildingTypes(data.building_types);
                buildings = null;
                update(data.buildings);
                startNext();
            } catch (error) {
                if (!destroyed) terminal.writeLine(`✗ ${t("build_load_error")} ${apiErrorText(error)}`, "error");
            }
        },
        // The solution of level `number` is correct.
        async solve(number, cityName) {
            try {
                const result = await solveLevel(number, cityName);
                if (destroyed) return;
                update(result.buildings);
                if (result.level_completed) onLevelCompleted();
                else startNext();
            } catch (error) {
                if (!destroyed) terminal.writeLine(`✗ ${t("task_not_saved")} ${apiErrorText(error)}`, "error");
            }
        },
        destroy() {
            destroyed = true;
            clearTimeout(retry);
        }
    };
}
