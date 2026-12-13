// Starts and stops the Phaser game inside a page element.
import * as Phaser from "phaser";

import {
    BUILDING_TYPES_KEY,
    BUILDINGS_KEY,
    CityScene,
    UNLOCKED_MODULES_KEY
} from "./city-scene.js";

const BACKGROUND_COLOR = "#102b49";

// Creates the city inside `parent` from `state` ({ unlockedModules,
// buildingTypes, buildings }). Returns a small controller for the page.
export function startCity(parent, state) {
    const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent,
        backgroundColor: BACKGROUND_COLOR,
        scale: {
            // The canvas always fills the map element and follows its size.
            mode: Phaser.Scale.RESIZE,
            width: "100%",
            height: "100%"
        },
        banner: false,
        scene: [CityScene]
    });

    // The registry is shared by all scenes; the city scene reads it on start
    // and reacts to later changes.
    game.registry.set(UNLOCKED_MODULES_KEY, [...state.unlockedModules]);
    game.registry.set(BUILDING_TYPES_KEY, [...state.buildingTypes]);
    game.registry.set(BUILDINGS_KEY, [...state.buildings]);

    // Dev only: lets you inspect the game in the browser console
    // (e.g. __cityGame.scene.getScene("city").cameras.main).
    if (import.meta.env.DEV) window.__cityGame = game;

    return {
        setUnlockedModules: modules => game.registry.set(UNLOCKED_MODULES_KEY, [...modules]),
        setBuildingTypes: types => game.registry.set(BUILDING_TYPES_KEY, [...types]),
        setBuildings: buildings => game.registry.set(BUILDINGS_KEY, [...buildings]),
        canPlace: (code, tileX, tileY) => {
            const scene = game.scene.getScene("city");
            // The scene exists before its create() has run; grid is set in create().
            return scene?.grid ? scene.canPlace(code, tileX, tileY) : { ok: false, reason: "loading" };
        },
        startPlacement: (code, onPlace, options) => {
            const scene = game.scene.getScene("city");
            return scene?.grid ? scene.startPlacement(code, onPlace, options) : false;
        },
        stopPlacement: () => game.scene.getScene("city")?.stopPlacement(),
        destroy: () => game.destroy(true)
    };
}
