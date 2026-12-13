// Startet Phaser in einem DOM-Container und liefert die Stadt-Szene, sobald sie bereit ist.
import Phaser from "phaser";
import { CityScene } from "./CityScene.js";

export function createCityGame(parent) {
    const scene = new CityScene();
    const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent,
        backgroundColor: "#1f2f3d",
        scale: { mode: Phaser.Scale.RESIZE, width: parent.clientWidth || 800, height: parent.clientHeight || 600 },
        render: { antialias: true, roundPixels: false },
        disableContextMenu: true,
        banner: false,
        scene
    });

    // Phaser reagiert nur auf Fenstergrößen; wenn das Panel ein-/ausgeblendet wird, ändert sich nur der Container
    const observer = new ResizeObserver(() => {
        if (parent.clientWidth && parent.clientHeight) game.scale.resize(parent.clientWidth, parent.clientHeight);
    });
    observer.observe(parent);

    const ready = new Promise(resolve => game.events.once("city-ready", resolve));
    return {
        game, scene, ready,
        destroy: () => {
            observer.disconnect();
            game.destroy(true);
        }
    };
}
