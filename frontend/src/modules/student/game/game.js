// Student game area: system message and the city map.
//
// The city is a Phaser 4 game (city-game.js, city-scene.js) on an isometric
// tilemap. It uses a TEMPORARY test map (test-map.js) until the real Tiled
// maps exist.
//
// Buildings are unlocked, placed and saved by builder.js, with tile
// coordinates (tile_x, tile_y) matching the BuildingInstance model.
import "./game.css";

import { t } from "../../../core/language/language.js";
import { BUILDING_TYPES } from "./building-types.js";

export function renderSystemMessage() {
    return `
        <div class="student-system-message" role="status" aria-live="polite">
            <span class="student-system-message-icon">i</span>
            <div>
                <strong>${t("student_system_message")}</strong>
                <p>${t("student_system_ready")}</p>
            </div>
        </div>
    `;
}

export function renderCityMap() {
    return `
        <div class="student-city-map" id="student-game-container">
            <div class="student-city-placeholder" data-city-status>
                <div class="student-city-icon">⌂</div>
                <h2>City of Code</h2>
                <p>${t("city_loading")}</p>
            </div>
        </div>
    `;
}

// Module zones open until the server has answered: only module 1 (Pflichtenheft
// A08). student.js opens the others from the current level.
const NEW_ACCOUNT_MODULES = [1];

// Starts the city inside the map element. Phaser is loaded on demand, so other
// screens do not download it. Returns a controller; every method also works
// before Phaser has finished loading:
//   setUnlockedModules([1, 2])     – opens zones
//   setBuildings([...])            – replaces the placed buildings
//   addBuilding({ id, building_code, tile_x, tile_y })
//                                  – shows one more building (animated, A04).
//                                    Call it only AFTER the backend confirmed
//                                    it (PLACE BUILDING), never optimistically.
//   canPlace(code, tileX, tileY)   – { ok } or { ok: false, reason }
//   startPlacement(code, onPlace, { movingKey })
//                                  – build mode, see CityScene.startPlacement().
//                                    Returns false if it could not start.
//   stopPlacement()                – leaves build mode
//   destroy()                      – cleanup for the router
export function mountCity(page) {
    const container = page.querySelector("#student-game-container");
    const status = container.querySelector("[data-city-status]");

    const state = {
        unlockedModules: NEW_ACCOUNT_MODULES,
        // Replaced by the rows from the server as soon as they are loaded (builder.js).
        buildingTypes: BUILDING_TYPES,
        // A new account has no buildings. Nothing is invented here.
        buildings: []
    };
    let city = null;
    let left = false;

    import("./city-game.js")
        .then(({ startCity }) => {
            if (left) return;
            city = startCity(container, state);
            status.remove();
        })
        .catch(error => {
            console.error("City could not be started:", error);
            status.querySelector("p").textContent = t("city_load_error");
        });

    const controller = {
        setUnlockedModules(modules) {
            state.unlockedModules = modules;
            city?.setUnlockedModules(modules);
        },
        setBuildingTypes(types) {
            state.buildingTypes = types;
            city?.setBuildingTypes(types);
        },
        setBuildings(buildings) {
            state.buildings = buildings;
            city?.setBuildings(buildings);
        },
        addBuilding(building) {
            controller.setBuildings([...state.buildings, building]);
        },
        canPlace(code, tileX, tileY) {
            return city ? city.canPlace(code, tileX, tileY) : { ok: false, reason: "loading" };
        },
        startPlacement(code, onPlace, options) {
            return city ? city.startPlacement(code, onPlace, options) : false;
        },
        stopPlacement() {
            city?.stopPlacement();
        },
        destroy() {
            left = true;
            city?.destroy();
            if (import.meta.env.DEV && window.__city === controller) delete window.__city;
        }
    };

    // Dev only: try the city from the browser console, e.g.
    //   __city.addBuilding({ id: 1, building_code: "wohnhaus", tile_x: 5, tile_y: 5 })
    if (import.meta.env.DEV) window.__city = controller;

    return controller;
}
