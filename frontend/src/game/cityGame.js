// Startet Phaser in einem DOM-Container und liefert die Stadt-Szene, sobald sie bereit ist.
// Scharf auf HiDPI: Die Leinwand hat Gerätepixel (CSS-Größe × devicePixelRatio, höchstens 2) und wird
// per CSS auf die Containergröße gestellt. Phaser rechnet Zeigerpositionen über displayScale selbst um.
import Phaser from "phaser";
import { CityScene, TABLE_COLOR } from "./CityScene.js";
import { reducedMotion } from "../core/motion.js";

const pixelRatio = () => Math.min(2, Math.max(1, window.devicePixelRatio || 1));

export function createCityGame(parent) {
    let dpr = pixelRatio();
    const cssWidth = () => parent.clientWidth || 800;
    const cssHeight = () => parent.clientHeight || 600;

    const scene = new CityScene();
    scene.dpr = dpr;
    // Bewegung reduzieren: Kamerafahrten und große Effekte fallen weg (CityScene, "// reduced motion")
    scene.reducedMotion = reducedMotion;
    const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent,
        backgroundColor: TABLE_COLOR,
        scale: {
            mode: Phaser.Scale.NONE,
            width: Math.round(cssWidth() * dpr),
            height: Math.round(cssHeight() * dpr),
            zoom: 1 / dpr
        },
        render: { antialias: true, roundPixels: false, mipmapFilter: "LINEAR_MIPMAP_LINEAR" },
        disableContextMenu: true,
        banner: false,
        scene
    });

    // Leinwand auf Containergröße bringen. Phaser reagiert nur auf Fenstergrößen; wenn das Panel
    // ein-/ausgeblendet wird, ändert sich nur der Container. Auch ein Wechsel der Pixeldichte landet hier.
    const fit = () => {
        const width = parent.clientWidth;
        const height = parent.clientHeight;
        if (!width || !height || !game.canvas) return;
        const next = pixelRatio();
        if (next !== dpr) {
            scene.setPixelRatio?.(next);
            dpr = next;
            game.scale.zoom = 1 / dpr;
        }
        game.scale.resize(Math.round(width * dpr), Math.round(height * dpr));
        game.canvas.style.width = `${width}px`;
        game.canvas.style.height = `${height}px`;
        game.scale.refresh();
    };
    const observer = new ResizeObserver(fit);
    observer.observe(parent);
    game.events.once("ready", fit);

    // Pixeldichte ändert sich ohne Größenänderung (Browser-Zoom, anderer Bildschirm)
    let media = null;
    const watchRatio = () => {
        media?.removeEventListener("change", onRatio);
        media = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
        media.addEventListener("change", onRatio);
    };
    function onRatio() {
        fit();
        watchRatio();
    }
    watchRatio();

    const ready = new Promise(resolve => game.events.once("city-ready", resolve));
    return {
        game, scene, ready,
        destroy: () => {
            observer.disconnect();
            media?.removeEventListener("change", onRatio);
            game.destroy(true);
        }
    };
}
