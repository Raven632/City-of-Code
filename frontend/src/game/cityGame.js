// Startet Phaser in einem DOM-Container und liefert die Stadt-Szene, sobald sie bereit ist.
// Scharf auf HiDPI: Die Leinwand hat Gerätepixel (CSS-Größe × devicePixelRatio, höchstens 2) und wird
// per CSS auf die Containergröße gestellt. Phaser rechnet Zeigerpositionen über displayScale selbst um.
// Leistungsmodus: Ist die Karte nach dem Start spürbar langsam (mittlerer Frame-Abstand über 34 ms, also unter 30 fps),
// rendert sie mit Pixeldichte 1 (ein Viertel der Pixel). Das passiert höchstens einmal je Sitzung und bleibt dann so,
// damit nichts hin- und herspringt. Texturen bleiben bis zum nächsten Laden gleich; danach baut textures.js sie gleich
// für Pixeldichte 1 (gemeinsamer Schlüssel LOW_RATIO_KEY).
import Phaser from "phaser";
import { CityScene, TABLE_COLOR } from "./CityScene.js";
import { reducedMotion } from "../core/motion.js";
import { LOW_RATIO_KEY, lowRatioStored } from "./textures.js";

const SLOW_FRAME_MS = 34;
let maxRatio = lowRatioStored() ? 1 : 2;
const pixelRatio = () => Math.min(maxRatio, Math.max(1, window.devicePixelRatio || 1));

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
        // Die Karte spielt keine Töne über Phaser (sound.js hat einen eigenen Kontext). Ohne das legt Phaser beim
        // Start einen AudioContext an, den Chrome vor der ersten Eingabe blockiert und im Log anmahnt.
        audio: { noAudio: true },
        banner: false,
        scene
    });

    // Leinwand auf Containergröße bringen. Phaser reagiert nur auf Fenstergrößen; wenn das Panel
    // ein-/ausgeblendet wird, ändert sich nur der Container. Auch ein Wechsel der Pixeldichte landet hier.
    // Reihenfolge bei neuer Pixeldichte: alte Bildmitte merken, Leinwand umstellen, DANN Zoom und Mitte setzen.
    // (Phaser behält beim Umstellen scrollX/Y; die Mitte würde um die halbe Größenänderung wandern.)
    const fit = () => {
        const width = parent.clientWidth;
        const height = parent.clientHeight;
        if (!width || !height || !game.canvas) return;
        const next = pixelRatio();
        const changed = next !== dpr;
        const cam = scene.cameras?.main;
        const mid = changed && cam ? { x: cam.midPoint.x, y: cam.midPoint.y } : null;
        if (changed) {
            dpr = next;
            game.scale.zoom = 1 / dpr;
        }
        game.scale.resize(Math.round(width * dpr), Math.round(height * dpr));
        game.canvas.style.width = `${width}px`;
        game.canvas.style.height = `${height}px`;
        game.scale.refresh();
        if (changed) scene.setPixelRatio?.(next, mid);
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
    let destroyed = false;
    const setMaxPixelRatio = value => {
        maxRatio = value;
        fit();
    };
    autoQuality();

    // Messung nach dem Aufbau der Karte: 45 Frame-Abstände, Median. Nur bei sichtbarer Seite, Pausen (Tab im
    // Hintergrund) machen die Messung ungültig. Schaltet nur herunter, nie zurück.
    async function autoQuality() {
        if (maxRatio <= 1 || (window.devicePixelRatio || 1) <= 1) return;
        await ready;
        const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
        while (!destroyed && !scene.map) await wait(400);
        await wait(1500);
        for (let attempt = 0; attempt < 5 && !destroyed; attempt++) {
            if (document.visibilityState !== "visible") { await wait(2000); continue; }
            const gaps = await new Promise(resolve => {
                const list = [];
                let last = 0;
                const tick = now => {
                    if (last) list.push(now - last);
                    last = now;
                    if (list.length < 45 && !destroyed) requestAnimationFrame(tick); else resolve(list);
                };
                requestAnimationFrame(tick);
            });
            if (destroyed || gaps.length < 45) return;
            if (gaps.some(gap => gap > 500)) { await wait(2000); continue; }
            gaps.sort((a, b) => a - b);
            const median = gaps[gaps.length >> 1];
            if (median > SLOW_FRAME_MS && maxRatio > 1) {
                try { sessionStorage.setItem(LOW_RATIO_KEY, "1"); } catch { /* privat: nur für diese Seite */ }
                // am Anfang eines Phaser-Schritts umschalten: die Leinwand ist dann vor dem nächsten Bild schon neu
                // (sonst zeigt der Browser einen Frame lang die leere, gerade vergrößerte Leinwand)
                game.events.once(Phaser.Core.Events.PRE_STEP, () => { if (!destroyed) setMaxPixelRatio(1); });
            }
            return;
        }
    }

    return {
        game, scene, ready, setMaxPixelRatio,
        destroy: () => {
            destroyed = true;
            observer.disconnect();
            media?.removeEventListener("change", onRatio);
            game.destroy(true);
            // Phaser hält in der statischen Kamera für Graphics.generateTexture die letzte Szene fest (und damit das
            // ganze alte Spiel). Die Karte nutzt generateTexture nicht mehr; zur Sicherheit trotzdem leeren.
            const target = Phaser.GameObjects.Graphics.TargetCamera;
            if (target) {
                if (target.renderList) target.renderList.length = 0;
                target.scene = null;
                target.sceneManager = null;
                target.scaleManager = null;
                target.cameraManager = null;
            }
        }
    };
}
