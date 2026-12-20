// Alle Grafiken der Stadt werden aus Code gezeichnet: wie ein helles Architekturmodell bei Tageslicht.
// Licht kommt von links oben, Schatten fallen weich nach rechts unten.
// Gezeichnet wird in R-facher Auflösung und mit setScale(1 / R) dargestellt, damit es beim Zoomen scharf bleibt.
// Auf HiDPI-Bildschirmen (devicePixelRatio > 1) ist R = 3, sonst 2. Der Boden steht in ground.js.
import { BUILDINGS } from "./buildings.js";

export const TW = 64;   // Kachelbreite (Bildschirm)
export const TH = 32;   // Kachelhöhe
const DEVICE_RATIO = typeof window !== "undefined" ? (window.devicePixelRatio || 1) : 1;
export const R = DEVICE_RATIO > 1.25 ? 3 : 2;     // Zeichenauflösung
export const S = 1 / R;                           // Darstellungsmaßstab der Texturen

// Rasterpunkt -> Bildschirmpunkt (obere Ecke der Kachel)
export const iso = (x, y) => ({ x: (x - y) * TW / 2, y: (x + y) * TH / 2 });

const hex = value => parseInt(value.slice(1), 16);
const col = value => (typeof value === "string" ? hex(value) : value);
export function shade(color, factor) {
    const n = col(color);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * factor))));
    return (c[0] << 16) | (c[1] << 8) | c[2];
}
// Mischt zwei Farben (t = Anteil von b)
export function mix(a, b, t) {
    const x = col(a), y = col(b);
    const ch = s => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t);
    return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

const SHADOW = 0x2f3437;     // neutraler Schatten
const CARD = 0xf3f1ec;       // Karton des Modells

// Gesperrte Bezirke: Objekte bleiben deckend, nur ihre Pixel werden aufgehellt (eigene Textur "<key>_hz").
export const HAZE_COLOR = 0xeeece6;
const HAZE_STRENGTH = 0.55;
const HAZED_KEYS = ["cliff", "waterfall", "foam", "tree_pine", "tree_round", "tree_blossom", "boulder", "flowers",
    "lamp", "lamp_on", "bench", "fountain", "signal", "drop"];
export const hazeKey = key => `${key}_hz`;

// Kopie einer Textur, deren deckende Pixel im Schleierton aufgehellt sind (source-atop: Transparenz bleibt)
function bakeHazed(scene, key) {
    const out = hazeKey(key);
    if (scene.textures.exists(out) || !scene.textures.exists(key)) return;
    const src = scene.textures.get(key).getSourceImage();
    const texture = scene.textures.createCanvas(out, src.width, src.height);
    const ctx = texture.getContext();
    ctx.drawImage(src, 0, 0);
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = `rgba(${HAZE_COLOR >> 16},${(HAZE_COLOR >> 8) & 255},${HAZE_COLOR & 255},${HAZE_STRENGTH})`;
    ctx.fillRect(0, 0, src.width, src.height);
    ctx.globalCompositeOperation = "source-over";
    texture.refresh();
}

function pts(list) {
    return list.map(([x, y]) => ({ x: x * R, y: y * R }));
}

function diamond(g, ox, oy, color, alpha = 1, inset = 0) {
    g.fillStyle(col(color), alpha);
    g.fillPoints(pts([[ox + TW / 2, oy + inset], [ox + TW - inset * 2, oy + TH / 2], [ox + TW / 2, oy + TH - inset], [ox + inset * 2, oy + TH / 2]]), true);
}

// Zufallszahlen mit festem Startwert, damit die Kacheln immer gleich aussehen
function rng(seed) {
    let s = seed;
    return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}

// Punkt zufällig innerhalb der Raute
function inDiamond(random) {
    for (;;) {
        const u = random() * 2 - 1;
        const v = random() * 2 - 1;
        if (Math.abs(u) + Math.abs(v) < 0.8) return [TW / 2 + u * TW / 2, TH / 2 + v * TH / 2];
    }
}

// Für Kompatibilität (früher je Bodentyp eine Textur)
export const GROUND_TYPES = ["grass", "meadow", "sand", "lot", "plaza", "road", "path", "water", "water_deep", "bridge", "pier"];

function makeTexture(scene, key, width, height, draw) {
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({ x: 0, y: 0, add: false });
    draw(g);
    g.generateTexture(key, Math.ceil(width * R), Math.ceil(height * R));
    g.destroy();
}

// Laubbaum: zweifarbige Krone mit Glanzlicht, weicher Schatten nach rechts unten
const LEAF = { dark: 0x6a8a5c, mid: 0x7f9f6c, light: 0x9cb985 };
function roundTree(g, x, y, r, colors = LEAF) {
    g.fillStyle(SHADOW, 0.16);
    g.fillEllipse((x + r * 0.5) * R, (y - 0.5) * R, r * 1.9 * R, r * 0.7 * R);
    g.fillStyle(0x7d644c, 1);
    g.fillRect((x - 1.1) * R, (y - r - 1) * R, 2.2 * R, (r + 1) * R);
    const cy = y - r * 1.6;
    g.fillStyle(colors.dark, 1);
    g.fillCircle(x * R, cy * R, r * R);
    g.fillStyle(colors.mid, 1);
    g.fillCircle((x - r * 0.14) * R, (cy - r * 0.14) * R, r * 0.84 * R);
    g.fillStyle(colors.light, 1);
    g.fillCircle((x - r * 0.38) * R, (cy - r * 0.4) * R, r * 0.38 * R);
}

export function createTextures(scene) {
    // Fahrbahnmarkierung steckt jetzt im Boden-Atlas; hier nur Raster, Auswahl und Kanten
    makeTexture(scene, "cell_outline", TW, TH, g => {
        g.lineStyle(1 * R, 0xffffff, 0.6);
        g.strokePoints(pts([[TW / 2, 1.5], [TW - 3, TH / 2], [TW / 2, TH - 1.5], [3, TH / 2]]), true);
    });
    makeTexture(scene, "cell_fill", TW, TH, g => diamond(g, 0, 0, "#ffffff"));

    // Inselkante: Seitenfläche aus Karton unter einer Landkachel, wo Wasser angrenzt; unten eine helle Uferlinie
    const EDGE = 10;
    makeTexture(scene, "edge_left", TW, TH + EDGE, g => {
        g.fillStyle(0xcdbf9f, 1);
        g.fillPoints(pts([[0, TH / 2], [TW / 2 + 0.6, TH + 0.3], [TW / 2 + 0.6, TH + EDGE + 0.3], [0, TH / 2 + EDGE]]), true);
        g.lineStyle(1.2 * R, 0xeef4f2, 0.9);
        g.lineBetween(0, (TH / 2 + EDGE - 0.4) * R, (TW / 2 + 0.6) * R, (TH + EDGE - 0.1) * R);
    });
    makeTexture(scene, "edge_right", TW, TH + EDGE, g => {
        g.fillStyle(0xb9aa88, 1);
        g.fillPoints(pts([[TW / 2 - 0.6, TH + 0.3], [TW, TH / 2], [TW, TH / 2 + EDGE], [TW / 2 - 0.6, TH + EDGE + 0.3]]), true);
        g.lineStyle(1.2 * R, 0xeef4f2, 0.9);
        g.lineBetween((TW / 2 - 0.6) * R, (TH + EDGE - 0.1) * R, TW * R, (TH / 2 + EDGE - 0.4) * R);
    });

    // Brücke über Wasser: schmale Seitenkante des Brückendecks und ein weicher Schatten auf dem Wasser
    const DECK = 3;
    makeTexture(scene, "deck_left", TW, TH + DECK + 8, g => {
        for (let i = 3; i >= 1; i--) {
            const d = DECK + i * 2;
            g.fillStyle(SHADOW, 0.05);
            g.fillPoints(pts([[0, TH / 2], [TW / 2, TH], [TW / 2 + i * 1.5, TH + d], [i * 1.5, TH / 2 + d]]), true);
        }
        g.fillStyle(0xd9d5cc, 1);
        g.fillPoints(pts([[0, TH / 2], [TW / 2 + 0.6, TH + 0.3], [TW / 2 + 0.6, TH + DECK + 0.3], [0, TH / 2 + DECK]]), true);
    });
    makeTexture(scene, "deck_right", TW, TH + DECK + 8, g => {
        for (let i = 3; i >= 1; i--) {
            const d = DECK + i * 2;
            g.fillStyle(SHADOW, 0.05);
            g.fillPoints(pts([[TW / 2, TH], [TW, TH / 2], [TW, TH / 2 + d], [TW / 2 + i * 1.5, TH + d]]), true);
        }
        g.fillStyle(0xc4bfb5, 1);
        g.fillPoints(pts([[TW / 2 - 0.6, TH + 0.3], [TW, TH / 2], [TW, TH / 2 + DECK], [TW / 2 - 0.6, TH + DECK + 0.3]]), true);
    });

    // Felsen/Klippe: erhöhter Steinblock aus hellem Karton
    const CLIFF = 20;
    makeTexture(scene, "cliff", TW, TH + CLIFF, g => {
        g.fillStyle(0xc2bdb2, 1);
        g.fillPoints(pts([[0, TH / 2], [TW / 2, TH], [TW / 2, TH + CLIFF], [0, TH / 2 + CLIFF]]), true);
        g.fillStyle(0xa9a399, 1);
        g.fillPoints(pts([[TW / 2, TH], [TW, TH / 2], [TW, TH / 2 + CLIFF], [TW / 2, TH + CLIFF]]), true);
        diamond(g, 0, 0, "#d6d2c9");
        g.fillStyle(0xa3b88a, 1);
        g.fillEllipse(TW * 0.6 * R, TH * 0.52 * R, 16 * R, 7 * R);
        g.fillStyle(0xe3e0d8, 1);
        g.fillEllipse(TW * 0.38 * R, TH * 0.42 * R, 10 * R, 4 * R);
        g.lineStyle(0.8 * R, 0x938e85, 0.55);
        g.lineBetween(TW * 0.22 * R, (TH / 2 + 6) * R, TW * 0.22 * R, (TH / 2 + CLIFF - 3) * R);
        g.lineBetween(TW * 0.78 * R, (TH / 2 + 4) * R, TW * 0.78 * R, (TH / 2 + CLIFF - 5) * R);
        g.lineStyle(0.8 * R, 0xffffff, 0.5);
        g.lineBetween(0, (TH / 2) * R, (TW / 2) * R, TH * R);
    });

    // Wasserfall
    makeTexture(scene, "waterfall", TW, TH + 30, g => {
        diamond(g, 0, 0, "#9bbdc8");
        g.fillStyle(0xdbe8ec, 1);
        g.fillPoints(pts([[TW * 0.25, TH * 0.6], [TW * 0.75, TH * 0.6], [TW * 0.8, TH + 30], [TW * 0.2, TH + 30]]), true);
        g.lineStyle(1 * R, 0xb3cdd6, 1);
        for (let i = 0; i < 6; i++) {
            const x = TW * (0.28 + i * 0.09);
            g.lineBetween(x * R, TH * 0.65 * R, (x + 1) * R, (TH + 28) * R);
        }
    });
    makeTexture(scene, "foam", 24, 10, g => {
        g.fillStyle(0xf2f6f6, 0.85);
        g.fillEllipse(12 * R, 5 * R, 22 * R, 8 * R);
    });

    // Bäume
    makeTexture(scene, "tree_pine", 26, 44, g => {
        g.fillStyle(SHADOW, 0.16);
        g.fillEllipse(17 * R, 41.5 * R, 20 * R, 6 * R);
        g.fillStyle(0x7d644c, 1);
        g.fillRect(11.5 * R, 33 * R, 2.4 * R, 9 * R);
        const tiers = [[34, 10.5], [26, 8.5], [18, 6.5]];
        tiers.forEach(([y, half], i) => {
            g.fillStyle(i === 2 ? 0x7c9d78 : 0x6f9070, 1);
            g.fillTriangle(12.7 * R, (y - 13) * R, (12.7 - half) * R, y * R, (12.7 + half) * R, y * R);
            g.fillStyle(0x587a5c, 1);
            g.fillTriangle(12.7 * R, (y - 13) * R, 12.7 * R, y * R, (12.7 + half) * R, y * R);
        });
        g.fillStyle(0x93b28c, 1);
        g.fillTriangle(12.7 * R, 5 * R, 10 * R, 10 * R, 12.7 * R, 10 * R);
    });
    makeTexture(scene, "tree_round", 30, 40, g => roundTree(g, 15, 37, 9.5));
    makeTexture(scene, "tree_blossom", 30, 40, g => roundTree(g, 15, 37, 9, { dark: 0x7a9265, mid: 0x8fa877, light: 0xb3c79a }));
    makeTexture(scene, "boulder", 24, 16, g => {
        g.fillStyle(SHADOW, 0.15);
        g.fillEllipse(14 * R, 13 * R, 19 * R, 5 * R);
        g.fillStyle(0xaaa59c, 1);
        g.fillEllipse(11 * R, 9 * R, 18 * R, 11 * R);
        g.fillStyle(0xc6c2ba, 1);
        g.fillEllipse(9.5 * R, 7.5 * R, 11 * R, 6 * R);
    });
    makeTexture(scene, "flowers", TW, TH, g => {
        const random = rng(5);
        const colors = [0xf4f1e8, 0xdcc78e, 0xd4a7a2, 0xf4f1e8];
        for (let i = 0; i < 18; i++) {
            const [x, y] = inDiamond(random);
            g.fillStyle(colors[i % colors.length], 1);
            g.fillCircle(x * R, y * R, 1.1 * R);
        }
    });

    // Stadtmöbel. Laternen sind tagsüber nur Masten, Lichtkegel gibt es nur nachts.
    makeTexture(scene, "lamp", 12, 34, g => {
        g.fillStyle(SHADOW, 0.16);
        g.fillEllipse(8 * R, 32.5 * R, 7 * R, 2.4 * R);
        g.fillStyle(0x6d727a, 1);
        g.fillRect(5.3 * R, 6 * R, 1.4 * R, 26.5 * R);
        g.fillStyle(0x5a5f67, 1);
        g.fillRect(3.5 * R, 4 * R, 5 * R, 2.2 * R);
        g.fillStyle(0xe9e7e1, 1);
        g.fillRect(4 * R, 6.2 * R, 4 * R, 1.4 * R);
    });
    makeTexture(scene, "lamp_on", 12, 34, g => {
        g.fillStyle(SHADOW, 0.16);
        g.fillEllipse(8 * R, 32.5 * R, 7 * R, 2.4 * R);
        g.fillStyle(0x6d727a, 1);
        g.fillRect(5.3 * R, 6 * R, 1.4 * R, 26.5 * R);
        g.fillStyle(0x5a5f67, 1);
        g.fillRect(3.5 * R, 4 * R, 5 * R, 2.2 * R);
        g.fillStyle(0xf1dfa6, 1);
        g.fillRect(4 * R, 6.2 * R, 4 * R, 1.6 * R);
    });
    makeTexture(scene, "glow", 64, 64, g => {
        for (let i = 12; i > 0; i--) {
            g.fillStyle(0xffd76a, 0.05);
            g.fillCircle(32 * R, 32 * R, i * 2.6 * R);
        }
    });
    makeTexture(scene, "bench", 20, 14, g => {
        g.fillStyle(SHADOW, 0.14);
        g.fillEllipse(12 * R, 11.5 * R, 16 * R, 4 * R);
        g.fillStyle(0xbf9a72, 1);
        g.fillPoints(pts([[2, 7], [12, 2], [18, 5], [8, 10]]), true);
        g.fillStyle(0x9a7856, 1);
        g.fillPoints(pts([[2, 7], [8, 10], [8, 12], [2, 9]]), true);
    });
    makeTexture(scene, "fountain", TW, TH + 16, g => {
        g.fillStyle(SHADOW, 0.12);
        g.fillEllipse((TW / 2 + 4) * R, (TH / 2 + 9) * R, 44 * R, 20 * R);
        g.fillStyle(0xd6d1c7, 1);
        g.fillEllipse(TW / 2 * R, (TH / 2 + 7) * R, 44 * R, 22 * R);
        g.fillStyle(0xeae7e0, 1);
        g.fillEllipse(TW / 2 * R, (TH / 2 + 5.5) * R, 44 * R, 22 * R);
        g.fillStyle(0x9cc0cc, 1);
        g.fillEllipse(TW / 2 * R, (TH / 2 + 5.5) * R, 36 * R, 16 * R);
        g.fillStyle(0xd6d1c7, 1);
        g.fillRect((TW / 2 - 2) * R, (TH / 2 - 8) * R, 4 * R, 12 * R);
        g.fillStyle(0xeef4f2, 1);
        g.fillCircle(TW / 2 * R, (TH / 2 - 10) * R, 4 * R);
    });
    makeTexture(scene, "drop", 4, 4, g => {
        g.fillStyle(0xdbe8ec, 1);
        g.fillCircle(2 * R, 2 * R, 1.6 * R);
    });
    // Kartonschnipsel beim Bauen: weiß gezeichnet, Farbe per Tint (Karton, Dach, Wand)
    makeTexture(scene, "chip", 5, 4, g => {
        g.fillStyle(0xffffff, 1);
        g.fillPoints(pts([[0.4, 1.2], [4.6, 0.3], [4.2, 3.4], [0.8, 3.7]]), true);
    });
    // Staub: weich und neutral (mehrere Kreise mit wenig Deckkraft statt einer harten Scheibe)
    makeTexture(scene, "puff", 16, 16, g => {
        for (let i = 4; i >= 1; i--) {
            g.fillStyle(0xe9e6df, 0.2);
            g.fillCircle(8 * R, 8 * R, (2 + i * 1.5) * R);
        }
    });
    makeTexture(scene, "stake", 8, 14, g => {
        g.fillStyle(0xa3865f, 1);
        g.fillRect(2.5 * R, 3 * R, 1.5 * R, 11 * R);
        g.fillStyle(0xc27a4a, 1);
        g.fillTriangle(4 * R, 1 * R, 4 * R, 6 * R, 8 * R, 3.5 * R);
    });
    makeTexture(scene, "signal", 8, 22, g => {
        g.fillStyle(0x4a5058, 1);
        g.fillRect(3 * R, 8 * R, 2 * R, 14 * R);
        g.fillRect(1 * R, 0, 6 * R, 10 * R);
        g.fillStyle(0xb85a5a, 1);
        g.fillCircle(4 * R, 2.5 * R, 1.3 * R);
        g.fillStyle(0xbfa25a, 1);
        g.fillCircle(4 * R, 5 * R, 1.3 * R);
        g.fillStyle(0x6fae84, 1);
        g.fillCircle(4 * R, 7.5 * R, 1.3 * R);
    });
    makeTexture(scene, "alarm", 12, 12, g => {
        g.fillStyle(0xc0504d, 1);
        g.fillCircle(6 * R, 6 * R, 5 * R);
        g.fillStyle(0xffffff, 0.6);
        g.fillCircle(4.5 * R, 4.5 * R, 1.6 * R);
    });
    makeTexture(scene, "flagcloth", 16, 10, g => {
        g.fillStyle(0x4f6f9e, 1);
        g.fillRect(0, 0, 16 * R, 10 * R);
        g.fillStyle(0xf3f1ec, 1);
        g.fillRect(0, 4 * R, 16 * R, 2 * R);
    });
    makeTexture(scene, "crate", 10, 10, g => {
        g.fillStyle(0xc99d6a, 1);
        g.fillRect(0, 2 * R, 10 * R, 8 * R);
        g.fillStyle(0xa77d4f, 1);
        g.fillRect(0, 2 * R, 10 * R, 1.5 * R);
        g.lineStyle(0.8 * R, 0x8a6640, 1);
        g.lineBetween(0, 2 * R, 10 * R, 10 * R);
    });
    makeTexture(scene, "coin", 10, 10, g => {
        g.fillStyle(0xb99a52, 1);
        g.fillCircle(5 * R, 5 * R, 4.5 * R);
        g.fillStyle(0xd3b878, 1);
        g.fillCircle(4.3 * R, 4.3 * R, 2.5 * R);
    });

    // Bürger: 6 Farbvarianten
    const shirts = [0x5f7896, 0x9a7a62, 0x6c8466, 0xb09a62, 0x7a6a86, 0xa06a62];
    const skins = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac, 0xd9a066];
    shirts.forEach((shirt, i) => {
        makeTexture(scene, `citizen_${i}`, 8, 16, g => {
            g.fillStyle(SHADOW, 0.18);
            g.fillEllipse(5 * R, 15 * R, 6 * R, 2 * R);
            g.fillStyle(0x4a5563, 1);
            g.fillRect(2.2 * R, 10 * R, 1.4 * R, 5 * R);
            g.fillRect(4.4 * R, 10 * R, 1.4 * R, 5 * R);
            g.fillStyle(shirt, 1);
            g.fillRoundedRect(1.5 * R, 5 * R, 5 * R, 6 * R, 1.5 * R);
            g.fillStyle(skins[i], 1);
            g.fillCircle(4 * R, 3 * R, 2.4 * R);
        });
    });

    HAZED_KEYS.forEach(key => bakeHazed(scene, key));
}

// Umriss eines geplanten Gebäudes beim Platzieren: helle Fläche (part "fill", unter dem Gebäude) und
// gestrichelte Kante wie auf einem Bebauungsplan (part "line", über dem halbtransparenten Gebäude).
// Weiß gezeichnet, die Farbe (grün, gelb, rot) kommt per Tint. Ursprung = obere Ecke des Footprints.
export function footprintTexture(scene, w, h, part = "fill") {
    const key = `fp_${part}_${w}x${h}`;
    const pad = 3;
    const width = (w + h) * TW / 2 + pad * 2;
    const height = (w + h) * TH / 2 + pad * 2;
    const ox = h * TW / 2 + pad;
    const oy = pad;
    if (!scene.textures.exists(key)) {
        const texture = scene.textures.createCanvas(key, Math.ceil(width * R), Math.ceil(height * R));
        const ctx = texture.getContext();
        const P = (x, y) => [(ox + (x - y) * TW / 2) * R, (oy + (x + y) * TH / 2) * R];
        const path = d => {
            ctx.beginPath();
            [[d, d], [w - d, d], [w - d, h - d], [d, h - d]].forEach(([x, y], i) => (i ? ctx.lineTo(...P(x, y)) : ctx.moveTo(...P(x, y))));
            ctx.closePath();
        };
        if (part === "fill") {
            ctx.fillStyle = "rgba(255,255,255,0.6)";
            path(0);
            ctx.fill();
        } else {
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 2 * R;
            ctx.setLineDash([6 * R, 4 * R]);
            path(0.06);
            ctx.stroke();
        }
        texture.refresh();
    }
    return { key, originX: ox / width, originY: oy / height };
}

// ---------------------------------------------------------------------------
// Gebäude: helle Fassaden wie beim Modell auf der Startseite, gedämpfte Dachfarben,
// saubere Kanten und ein weicher Schatten nach rechts unten.
// ---------------------------------------------------------------------------

const shadowLength = look => Math.max(0.3, Math.min(1.3, look.height / 48));

// Liefert { key, originX, originY } – Ursprung = obere Ecke des Footprints
export function buildingTexture(scene, code, w, h) {
    const key = `b_${code}_${w}x${h}`;
    const look = BUILDINGS[code] || { wall: "#cccccc", roof: "#888888", height: 30, style: "office" };
    const H = look.height;
    const extra = look.style === "dome" ? Math.min(w, h) * 10 + 10 : look.accent === "chimney" || look.accent === "antenna" || look.accent === "flag" || look.accent === "crane" ? 34 : 14;
    const pad = 6;
    const sh = look.style === "park" ? 0 : shadowLength(look);
    const padRight = pad + Math.ceil(sh * TW / 2) + 2;
    const padBottom = pad + Math.ceil(sh * 1.35 * TH / 2) + 2;
    const width = (w + h) * TW / 2 + pad + padRight;
    const height = (w + h) * TH / 2 + H + extra + pad + padBottom;
    const ox = h * TW / 2 + pad;      // Footprint-Ecke im Bild
    const oy = H + extra + pad;

    if (!scene.textures.exists(key)) {
        // Drei Schritte in dieselbe Leinwand: Sockel, weicher Schatten (Canvas, einmal weichgezeichnet), Gebäude
        const texture = scene.textures.createCanvas(key, Math.ceil(width * R), Math.ceil(height * R));
        const part = which => {
            const g = scene.make.graphics({ x: 0, y: 0, add: false });
            drawBuilding(g, look, w, h, ox, oy, which);
            g.generateTexture(key, texture.width, texture.height);
            g.destroy();
        };
        part("base");
        if (sh > 0 && look.style !== "park" && look.style !== "sign") drawSoftShadow(texture.getContext(), look, w, h, ox, oy, sh);
        part("body");
        texture.refresh();
    }
    return { key, originX: ox / width, originY: oy / height, width, height };
}

// Abstand der Mauer zum Rand des Grundstücks
const wallInset = w => (w >= 3 ? 0.35 : 0.22);

// Schlagschatten: Grundriss nach rechts unten verschoben (Licht von links oben), als EINE Fläche mit
// weicher Kante (Canvas-Weichzeichner). Ohne ctx.filter: sechs leicht wachsende Flächen mit wenig Deckkraft.
const CANVAS_FILTER = typeof CanvasRenderingContext2D !== "undefined" && "filter" in CanvasRenderingContext2D.prototype;
function drawSoftShadow(ctx, look, w, h, ox, oy, sh) {
    const m = wallInset(w);
    const x0 = m, y0 = m, x1 = w - m, y1 = h - m;
    const P = (x, y) => [(ox + (x - y) * TW / 2) * R, (oy + (x + y) * TH / 2) * R];
    const outline = (grow, scale) => {
        const a = sh * scale, b = a * 0.35;
        const corners = [[x0 - grow, y0 - grow], [x1 + grow, y0 - grow], [x1 + grow, y1 + grow], [x0 - grow, y1 + grow]];
        const points = hull([...corners, ...corners.map(([x, y]) => [x + a, y + b])].map(([x, y]) => P(x, y)));
        ctx.beginPath();
        points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.fill();
    };
    const rgb = `${SHADOW >> 16},${(SHADOW >> 8) & 255},${SHADOW & 255}`;
    ctx.save();
    if (CANVAS_FILTER) {
        ctx.filter = `blur(${R}px)`;
        ctx.fillStyle = `rgba(${rgb},0.16)`;
        outline(0, 0.98);
    } else {
        ctx.fillStyle = `rgba(${rgb},0.028)`;
        for (let k = 0; k < 6; k++) outline(k * 0.02, 0.9 + k * 0.04);
    }
    ctx.restore();
}

// konvexe Hülle (für den Schatten)
function hull(points) {
    const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [];
    for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
    const upper = [];
    for (const q of p.reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
    return lower.slice(0, -1).concat(upper.slice(0, -1));
}

// part "base": Grundstückssockel (Park und Ortsschild komplett), part "body": alles darüber
function drawBuilding(g, look, w, h, ox, oy, part) {
    const P = (x, y, z = 0) => [ox + (x - y) * TW / 2, oy + (x + y) * TH / 2 - z];
    const poly = (color, alpha, ...points) => {
        g.fillStyle(col(color), alpha);
        g.fillPoints(pts(points), true);
    };
    const edge = (a, b, color, width = 0.8, alpha = 1) => {
        g.lineStyle(width * R, col(color), alpha);
        g.lineBetween(a[0] * R, a[1] * R, b[0] * R, b[1] * R);
    };

    if (part === "base") {
        // Grundstück: heller Kartonsockel
        poly(0xebe8e1, 1, P(0, 0), P(w, 0), P(w, h), P(0, h));
        poly(0xd8d3c9, 1, P(0, h), P(w, h), P(w, h, -2), P(0, h, -2));
        poly(0xc8c2b7, 1, P(w, 0), P(w, h), P(w, h, -2), P(w, 0, -2));
        if (look.style === "park") drawPark(g, look, w, h, P, poly);
        if (look.style === "sign") drawSign(g, look, P, poly);
        return;
    }
    if (look.style === "park" || look.style === "sign") return;

    const m = wallInset(w);
    const x0 = m, y0 = m, x1 = w - m, y1 = h - m;
    const H = look.height;

    // (Schlagschatten liegt schon in der Textur, siehe drawSoftShadow)
    // Kontaktschatten direkt an der Mauer
    poly(SHADOW, 0.1, P(x0, y1), P(x1, y1), P(x1 + 0.12, y1 + 0.06), P(x0 + 0.12, y1 + 0.06));
    poly(SHADOW, 0.1, P(x1, y0), P(x1, y1), P(x1 + 0.12, y1 + 0.06), P(x1 + 0.12, y0 + 0.06));

    // Wände: Modellkarton mit dem Farbton des Gebäudetyps
    const wall = mix(look.wall, CARD, 0.4);
    const roof = mix(look.roof, CARD, 0.16);
    poly(wall, 1, P(x0, y1), P(x1, y1), P(x1, y1, H), P(x0, y1, H));                    // links (Südwest), im Licht
    poly(shade(wall, 0.84), 1, P(x1, y1), P(x1, y0), P(x1, y0, H), P(x1, y1, H));        // rechts (Südost)

    // Fenster
    const glass = 0x9fb3c3;
    const glassDark = 0x8597aa;
    const rows = Math.max(1, Math.floor((H - 10) / 13));
    for (let r = 0; r < rows; r++) {
        const z0 = 8 + r * 13;
        const z1 = z0 + 6;
        const nx = Math.max(1, Math.round((x1 - x0) * 1.6));
        for (let i = 0; i < nx; i++) {
            const ua = x0 + (x1 - x0) * (i + 0.25) / nx;
            const ub = x0 + (x1 - x0) * (i + 0.7) / nx;
            poly(glass, 1, P(ua, y1, z0), P(ub, y1, z0), P(ub, y1, z1), P(ua, y1, z1));
            poly(0xffffff, 0.55, P(ua, y1, z0), P(ub, y1, z0), P(ub, y1, z0 + 0.8), P(ua, y1, z0 + 0.8));
        }
        const ny = Math.max(1, Math.round((y1 - y0) * 1.6));
        for (let i = 0; i < ny; i++) {
            const va = y0 + (y1 - y0) * (i + 0.25) / ny;
            const vb = y0 + (y1 - y0) * (i + 0.7) / ny;
            poly(glassDark, 1, P(x1, va, z0), P(x1, vb, z0), P(x1, vb, z1), P(x1, va, z1));
        }
    }
    // Tür
    const dm = (x0 + x1) / 2;
    poly(0x6f5d4b, 1, P(dm - 0.18, y1, 0), P(dm + 0.18, y1, 0), P(dm + 0.18, y1, 10), P(dm - 0.18, y1, 10));

    // Dach
    if (look.style === "house") {
        const rh = Math.min(w, h) * 9 + 6;
        const ym = (y0 + y1) / 2;
        poly(shade(roof, 0.88), 1, P(x0, y0, H), P(x1, y0, H), P(x1, ym, H + rh), P(x0, ym, H + rh));     // hintere Fläche
        poly(roof, 1, P(x0, y1, H), P(x1, y1, H), P(x1, ym, H + rh), P(x0, ym, H + rh));                  // vordere Fläche, im Licht
        poly(shade(wall, 0.8), 1, P(x1, y0, H), P(x1, y1, H), P(x1, ym, H + rh));                          // Giebel
        edge(P(x0, ym, H + rh), P(x1, ym, H + rh), 0xffffff, 0.9, 0.55);                                  // First
        edge(P(x0, y1, H), P(x1, y1, H), shade(roof, 0.7), 0.8, 0.8);                                     // Traufe
    } else {
        // Flachdach mit heller Attika
        const rim = mix(wall, 0xffffff, 0.3);
        poly(rim, 1, P(x0, y0, H), P(x1, y0, H), P(x1, y1, H), P(x0, y1, H));
        const i = 0.1;
        poly(roof, 1, P(x0 + i, y0 + i, H), P(x1 - i, y0 + i, H), P(x1 - i, y1 - i, H), P(x0 + i, y1 - i, H));
        // Schattenkante der Attika innen (oben links)
        poly(shade(roof, 0.82), 1, P(x0 + i, y0 + i, H), P(x1 - i, y0 + i, H), P(x1 - i, y0 + i + 0.06, H), P(x0 + i, y0 + i + 0.06, H));
        poly(shade(roof, 0.82), 1, P(x0 + i, y0 + i, H), P(x0 + i + 0.06, y0 + i, H), P(x0 + i + 0.06, y1 - i, H), P(x0 + i, y1 - i, H));
        edge(P(x0, y1, H), P(x1, y1, H), 0xffffff, 0.8, 0.7);
        edge(P(x1, y1, H), P(x1, y0, H), 0xffffff, 0.8, 0.45);
    }
    // Gebäudekante vorne: dünne Lichtkante
    edge(P(x1, y1, 0), P(x1, y1, H), 0xffffff, 0.7, 0.5);

    if (look.style === "dome") {
        const [cx, cy] = P((x0 + x1) / 2, (y0 + y1) / 2, H + 2);
        const r = Math.min(x1 - x0, y1 - y0) * 12;
        const dome = look.accent === "glass" ? 0xb4c5d1 : mix(roof, CARD, 0.1);
        g.fillStyle(shade(dome, 0.8), 1);
        g.fillEllipse(cx * R, cy * R, r * 2 * R, r * 0.5 * R);
        g.fillStyle(dome, 1);
        g.slice(cx * R, cy * R, r * R, Math.PI, 0, false);
        g.fillPath();
        g.fillStyle(shade(dome, 0.86), 1);
        g.slice(cx * R, cy * R, r * R, -Math.PI / 2, 0, false);
        g.fillPath();
        g.fillStyle(0xffffff, 0.4);
        g.slice((cx - r * 0.35) * R, (cy - r * 0.25) * R, r * 0.32 * R, Math.PI, 0, false);
        g.fillPath();
    }

    drawAccent(g, look, { P, poly, edge, x0, y0, x1, y1, H, w, h });
}

function drawAccent(g, look, { P, poly, x0, y0, x1, y1, H }) {
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    switch (look.accent) {
        case "crane": {
            const [bx, by] = P(x1 - 0.4, y0 + 0.4, H);
            g.fillStyle(0xc9a85a, 1);
            g.fillRect((bx - 1.2) * R, (by - 28) * R, 2.4 * R, 28 * R);
            g.fillRect((bx - 22) * R, (by - 28) * R, 34 * R, 2 * R);
            g.lineStyle(0.6 * R, 0x6d727a, 1);
            g.lineBetween((bx - 18) * R, (by - 26) * R, (bx - 18) * R, (by - 12) * R);
            g.fillStyle(0x8a8f97, 1);
            g.fillRect((bx - 20) * R, (by - 12) * R, 4 * R, 3 * R);
            break;
        }
        case "solar": {
            for (let i = 0; i < 3; i++) {
                const a = x0 + 0.25 + i * (x1 - x0 - 0.4) / 3;
                const b = a + (x1 - x0 - 0.6) / 3;
                poly(0x45597a, 1, P(a, y0 + 0.25, H + 3), P(b, y0 + 0.25, H + 3), P(b, y1 - 0.25, H + 3), P(a, y1 - 0.25, H + 3));
                poly(0x5b7196, 1, P(a, y0 + 0.25, H + 3), P(b, y0 + 0.25, H + 3), P(b, my, H + 3), P(a, my, H + 3));
            }
            break;
        }
        case "awning":
            poly(0x6f8d72, 1, P(x0, y1, 14), P(x1, y1, 14), P(x1, y1 + 0.18, 10), P(x0, y1 + 0.18, 10));
            break;
        case "columns":
            for (let i = 0; i <= 4; i++) {
                const a = x0 + (x1 - x0) * i / 4;
                poly(0xfbfaf6, 1, P(a - 0.05, y1 + 0.05, 0), P(a + 0.05, y1 + 0.05, 0), P(a + 0.05, y1 + 0.05, H - 6), P(a - 0.05, y1 + 0.05, H - 6));
            }
            poly(0xe6e0d2, 1, P(x0, y1 + 0.05, H - 6), P(x1, y1 + 0.05, H - 6), P(x1, y1 + 0.05, H), P(x0, y1 + 0.05, H));
            break;
        case "flag": {
            const [fx, fy] = P(mx, my, H + 30);
            g.fillStyle(0x6a6f77, 1);
            g.fillRect(fx * R, fy * R, 1.4 * R, 22 * R);
            break;
        }
        case "gate":
            for (let i = 0; i < 2; i++) {
                const a = x0 + 0.3 + i * (x1 - x0) / 2;
                const b = a + (x1 - x0) / 2 - 0.6;
                poly(0x5b6068, 1, P(a, y1, 0), P(b, y1, 0), P(b, y1, 20), P(a, y1, 20));
                poly(0xffffff, 0.5, P(a, y1, 18), P(b, y1, 18), P(b, y1, 20), P(a, y1, 20));
            }
            break;
        case "antenna": {
            const [ax, ay] = P(mx, my, H);
            g.fillStyle(0x8a929c, 1);
            g.fillRect((ax - 0.8) * R, (ay - 30) * R, 1.6 * R, 30 * R);
            g.fillStyle(0xc0504d, 1);
            g.fillCircle(ax * R, (ay - 31) * R, 1.8 * R);
            g.lineStyle(0.9 * R, 0x8a929c, 1);
            g.strokeCircle(ax * R, (ay - 22) * R, 5 * R);
            break;
        }
        case "balconies":
            for (let z = 16; z < H - 4; z += 13) {
                poly(0xfbfaf7, 1, P(x0, y1 + 0.12, z), P(x1, y1 + 0.12, z), P(x1, y1 + 0.12, z + 2), P(x0, y1 + 0.12, z + 2));
                poly(0xe3e1dc, 1, P(x1 + 0.12, y1, z), P(x1 + 0.12, y0, z), P(x1 + 0.12, y0, z + 2), P(x1 + 0.12, y1, z + 2));
            }
            break;
        case "logs":
        case "crates": {
            const color = look.accent === "logs" ? 0xa07450 : 0xc99d6a;
            for (let i = 0; i < 3; i++) {
                const [lx, ly] = P(x0 - 0.1 + i * 0.35, y1 + 0.2, 0);
                g.fillStyle(color, 1);
                g.fillRect((lx - 4) * R, (ly - 6) * R, 8 * R, 6 * R);
                g.fillStyle(shade(color, 1.18), 1);
                g.fillRect((lx - 4) * R, (ly - 6) * R, 8 * R, 1.5 * R);
            }
            break;
        }
        case "stripes":
            for (let i = 0; i < 6; i++) {
                const a = x0 + (x1 - x0) * i / 6;
                const b = a + (x1 - x0) / 12;
                poly(0xffffff, 0.9, P(a, y1, H - 8), P(b, y1, H - 8), P(b, y1, H - 2), P(a, y1, H - 2));
            }
            break;
        case "bins": {
            const colors = [0x5f7a9a, 0xb59f65, 0x6c8a6c, 0x8a7665];
            colors.forEach((c, i) => {
                const [bx, by] = P(x0 + 0.2 + i * 0.32, y1 + 0.25, 0);
                g.fillStyle(c, 1);
                g.fillRect((bx - 3) * R, (by - 8) * R, 6 * R, 8 * R);
            });
            break;
        }
        case "chimney": {
            const [cx, cy] = P(x0 + 0.6, y0 + 0.6, H);
            g.fillStyle(0xa86650, 1);
            g.fillRect((cx - 4) * R, (cy - 30) * R, 8 * R, 30 * R);
            g.fillStyle(0x8f5543, 1);
            g.fillRect(cx * R, (cy - 30) * R, 4 * R, 30 * R);
            g.fillStyle(0xffffff, 0.7);
            g.fillRect((cx - 4) * R, (cy - 24) * R, 8 * R, 2.5 * R);
            // Sägezahndach
            for (let i = 0; i < 3; i++) {
                const a = x0 + 0.2 + i * (x1 - x0 - 0.4) / 3;
                const b = a + (x1 - x0 - 0.4) / 3;
                poly(0x9aa4b0, 1, P(a, y0 + 0.2, H), P(a, y1 - 0.2, H), P(b, y1 - 0.2, H + 10), P(b, y0 + 0.2, H + 10));
                poly(0xa9bccb, 1, P(b, y0 + 0.2, H), P(b, y1 - 0.2, H), P(b, y1 - 0.2, H + 10), P(b, y0 + 0.2, H + 10));
            }
            break;
        }
        case "cross": {
            const [cx, cy] = P(mx, my, H + 3);
            g.fillStyle(0xffffff, 1);
            g.fillEllipse(cx * R, cy * R, 22 * R, 11 * R);
            g.fillStyle(0xb0504d, 1);
            g.fillRect((cx - 7) * R, (cy - 1.8) * R, 14 * R, 3.6 * R);
            g.fillRect((cx - 1.8) * R, (cy - 5) * R, 3.6 * R, 10 * R);
            const [fx, fy] = P(x0 + 0.4, y1, H - 14);
            g.fillStyle(0xb0504d, 1);
            g.fillRect((fx - 1) * R, (fy - 4) * R, 8 * R, 3 * R);
            g.fillRect((fx + 1.5) * R, (fy - 6.5) * R, 3 * R, 8 * R);
            break;
        }
        case "clock": {
            const [cx, cy] = P(x1, my, look.height + 10);
            g.fillStyle(0xffffff, 1);
            g.fillCircle((cx + 1) * R, cy * R, 4 * R);
            g.lineStyle(0.8 * R, 0x3d434c, 1);
            g.lineBetween((cx + 1) * R, cy * R, (cx + 1) * R, (cy - 3) * R);
            g.lineBetween((cx + 1) * R, cy * R, (cx + 3) * R, cy * R);
            break;
        }
        case "glass":
            poly(0xa9bccb, 0.9, P(x0, y1, 10), P(x1, y1, 10), P(x1, y1, H - 6), P(x0, y1, H - 6));
            poly(0x8fa3b5, 0.9, P(x1, y1, 10), P(x1, y0, 10), P(x1, y0, H - 6), P(x1, y1, H - 6));
            break;
        default:
            break;
    }
}

function drawPark(g, look, w, h, P, poly) {
    poly(0xa9c18f, 1, P(0.1, 0.1), P(w - 0.1, 0.1), P(w - 0.1, h - 0.1), P(0.1, h - 0.1));
    // Wege als Kreuz
    poly(0xe2dac7, 1, P(w / 2 - 0.3, 0.1), P(w / 2 + 0.3, 0.1), P(w / 2 + 0.3, h - 0.1), P(w / 2 - 0.3, h - 0.1));
    poly(0xe2dac7, 1, P(0.1, h / 2 - 0.3), P(w - 0.1, h / 2 - 0.3), P(w - 0.1, h / 2 + 0.3), P(0.1, h / 2 + 0.3));
    // Teich mit heller Uferkante
    const [px, py] = P(w * 0.25, h * 0.75);
    g.fillStyle(0xeef4f2, 1);
    g.fillEllipse(px * R, py * R, 37 * R, 17 * R);
    g.fillStyle(0x9bbdc8, 1);
    g.fillEllipse(px * R, (py + 0.5) * R, 34 * R, 15 * R);
    // Blumenbeet in der Mitte
    const [cx, cy] = P(w / 2, h / 2);
    g.fillStyle(0xd9cfb9, 1);
    g.fillEllipse(cx * R, cy * R, 22 * R, 11 * R);
    g.fillStyle(0xd4a7a2, 1);
    g.fillEllipse(cx * R, cy * R, 12 * R, 6 * R);
    // Bäume
    const spots = [[0.8, 0.8], [w - 0.9, 0.9], [w - 0.8, h - 0.9], [0.9, h / 2 - 1], [w / 2 + 1.2, h / 2 + 1.3], [w / 2 - 1.3, 0.9], [w - 1.2, h / 2 - 0.4]];
    spots.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
    for (const [tx, ty] of spots) {
        const [x, y] = P(tx, ty);
        roundTree(g, x, y, 7.5);
    }
}

function drawSign(g, look, P, poly) {
    const [x, y] = P(0.5, 0.5);
    g.fillStyle(SHADOW, 0.14);
    g.fillEllipse((x + 6) * R, (y + 1) * R, 34 * R, 6 * R);
    g.fillStyle(0x8b7358, 1);
    g.fillRect((x - 12) * R, (y - 22) * R, 2.2 * R, 22 * R);
    g.fillRect((x + 10) * R, (y - 22) * R, 2.2 * R, 22 * R);
    g.fillStyle(0xf0ead8, 1);
    g.fillRoundedRect((x - 16) * R, (y - 30) * R, 32 * R, 13 * R, 2 * R);
    g.lineStyle(1 * R, 0x56684c, 1);
    g.strokeRoundedRect((x - 15) * R, (y - 29) * R, 30 * R, 11 * R, 2 * R);
}
