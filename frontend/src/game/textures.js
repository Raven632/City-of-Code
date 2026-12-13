// Alle Grafiken der Stadt werden aus Code gezeichnet (wie die SVG-Stadt der Startseite):
// Boden-Kacheln, Bäume, Laternen, Bürger und die 20 Gebäudetypen in 2.5D-Optik.
// Gezeichnet wird in doppelter Auflösung (R = 2) und mit setScale(0.5) dargestellt, damit es beim Zoomen scharf bleibt.
import { BUILDINGS } from "./buildings.js";

export const TW = 64;   // Kachelbreite (Bildschirm)
export const TH = 32;   // Kachelhöhe
export const R = 2;     // Zeichenauflösung

// Rasterpunkt -> Bildschirmpunkt (obere Ecke der Kachel)
export const iso = (x, y) => ({ x: (x - y) * TW / 2, y: (x + y) * TH / 2 });

const hex = value => parseInt(value.slice(1), 16);
export function shade(color, factor) {
    const n = typeof color === "string" ? hex(color) : color;
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * factor))));
    return (c[0] << 16) | (c[1] << 8) | c[2];
}
const col = value => (typeof value === "string" ? hex(value) : value);

function pts(list) {
    return list.map(([x, y]) => ({ x: x * R, y: y * R }));
}

function diamond(g, ox, oy, color, alpha = 1) {
    g.fillStyle(col(color), alpha);
    g.fillPoints(pts([[ox + TW / 2, oy], [ox + TW, oy + TH / 2], [ox + TW / 2, oy + TH], [ox, oy + TH / 2]]), true);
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
        if (Math.abs(u) + Math.abs(v) < 0.85) return [TW / 2 + u * TW / 2, TH / 2 + v * TH / 2];
    }
}

// Gedämpfte, natürliche Farben (keine knalligen Töne)
const GROUND = {
    grass: ["#6f8a5c", "#698456", "#759061"],
    meadow: ["#5b744b", "#566f47", "#60794f"],
    sand: ["#b8ad8f", "#b3a889", "#bdb294"],
    lot: ["#a49a83", "#9f957e", "#a99f88"],
    plaza: ["#9c9a93", "#97958e", "#a19f98"],
    road: ["#40454d", "#3d424a", "#43484f"],
    path: ["#a69e88", "#a19983", "#aba38d"],
    water: ["#355068", "#334d64", "#38536b"],
    water_deep: ["#26394b", "#253748", "#283c4e"],
    rock: ["#7d7a74", "#787570", "#827f79"],
    bridge: ["#7d6650", "#78614c", "#826b55"],
    pier: ["#7a634e", "#755e4a", "#7f6852"]
};

export const GROUND_TYPES = Object.keys(GROUND);

function makeTexture(scene, key, width, height, draw) {
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({ x: 0, y: 0, add: false });
    draw(g);
    g.generateTexture(key, width * R, height * R);
    g.destroy();
}

export function createTextures(scene) {
    // --- Boden: je Typ drei Varianten ---
    for (const [type, colors] of Object.entries(GROUND)) {
        colors.forEach((color, variant) => {
            makeTexture(scene, `g_${type}_${variant}`, TW, TH, g => {
                diamond(g, 0, 0, color);
                const random = rng(17 + variant * 31 + type.length * 7);
                if (type === "grass" || type === "meadow") {
                    g.fillStyle(shade(color, 1.12), 1);
                    for (let i = 0; i < 9; i++) {
                        const [x, y] = inDiamond(random);
                        g.fillRect(x * R, y * R, 2 * R, 1 * R);
                    }
                    g.fillStyle(shade(color, 0.86), 1);
                    for (let i = 0; i < 6; i++) {
                        const [x, y] = inDiamond(random);
                        g.fillRect(x * R, y * R, 1.5 * R, 1 * R);
                    }
                } else if (type === "sand" || type === "lot" || type === "path") {
                    g.fillStyle(shade(color, 0.9), 1);
                    for (let i = 0; i < 10; i++) {
                        const [x, y] = inDiamond(random);
                        g.fillCircle(x * R, y * R, 0.6 * R);
                    }
                    if (type === "lot") {
                        // dezente Grundstückskante
                        g.lineStyle(1 * R, shade(color, 1.08), 0.9);
                        g.strokePoints(pts([[TW / 2, 3], [TW - 6, TH / 2], [TW / 2, TH - 3], [6, TH / 2]]), true);
                    }
                } else if (type === "plaza") {
                    g.lineStyle(0.6 * R, shade(color, 0.88), 1);
                    for (let i = 1; i < 4; i++) {
                        g.lineBetween((TW / 2 - i * TW / 8) * R, (i * TH / 8) * R, (TW - i * TW / 8) * R, (TH / 2 + i * TH / 8) * R);
                        g.lineBetween((TW / 2 + i * TW / 8) * R, (i * TH / 8) * R, (i * TW / 8) * R, (TH / 2 + i * TH / 8) * R);
                    }
                } else if (type === "road") {
                    g.lineStyle(1 * R, shade(color, 1.18), 1);
                    g.strokePoints(pts([[TW / 2, 0.5], [TW - 1, TH / 2], [TW / 2, TH - 0.5], [1, TH / 2]]), true);
                } else if (type === "water" || type === "water_deep") {
                    g.lineStyle(1 * R, shade(color, 1.25), 0.7);
                    for (let i = 0; i < 2; i++) {
                        const [x, y] = inDiamond(random);
                        g.lineBetween(x * R, y * R, (x + 7) * R, y * R);
                    }
                } else if (type === "bridge" || type === "pier") {
                    g.lineStyle(1 * R, shade(color, 0.7), 1);
                    // Bretter quer zur Fahrtrichtung: von Kante links-oben nach Kante rechts-unten
                    for (let i = 1; i < 6; i++) {
                        const t = i / 6;
                        g.lineBetween(TW / 2 * t * R, (TH / 2 - TH / 2 * t) * R, (TW / 2 + TW / 2 * t) * R, (TH - TH / 2 * t) * R);
                    }
                } else if (type === "rock") {
                    g.fillStyle(shade(color, 1.12), 1);
                    for (let i = 0; i < 5; i++) {
                        const [x, y] = inDiamond(random);
                        g.fillCircle(x * R, y * R, 1.5 * R);
                    }
                }
            });
        });
    }

    // Fahrbahnmarkierung (je Richtung), Raster und Nebel
    makeTexture(scene, "road_mark_x", TW, TH, g => {
        g.lineStyle(1 * R, 0xb7b9b6, 0.5);
        for (let i = 0; i < 2; i++) {
            const a = 0.15 + i * 0.45;
            const b = a + 0.25;
            g.lineBetween((TW / 4 + a * TW / 2) * R, (TH / 4 + a * TH / 2) * R, (TW / 4 + b * TW / 2) * R, (TH / 4 + b * TH / 2) * R);
        }
    });
    makeTexture(scene, "road_mark_y", TW, TH, g => {
        g.lineStyle(1 * R, 0xb7b9b6, 0.5);
        for (let i = 0; i < 2; i++) {
            const a = 0.15 + i * 0.45;
            const b = a + 0.25;
            g.lineBetween((TW * 3 / 4 - a * TW / 2) * R, (TH / 4 + a * TH / 2) * R, (TW * 3 / 4 - b * TW / 2) * R, (TH / 4 + b * TH / 2) * R);
        }
    });
    makeTexture(scene, "cell_outline", TW, TH, g => {
        g.lineStyle(1 * R, 0xc9ced6, 0.28);
        g.strokePoints(pts([[TW / 2, 1], [TW - 2, TH / 2], [TW / 2, TH - 1], [2, TH / 2]]), true);
    });
    makeTexture(scene, "cell_fill", TW, TH, g => diamond(g, 0, 0, "#ffffff"));
    makeTexture(scene, "fog", TW, TH, g => diamond(g, 0, 0, "#0a1426"));

    // Inselkante (2.5D): Seitenflächen unter einer Landkachel, wo Wasser angrenzt
    const EDGE = 12;
    makeTexture(scene, "edge_left", TW, TH + EDGE, g => {
        g.fillStyle(0x4f4436, 1);
        g.fillPoints(pts([[0, TH / 2], [TW / 2, TH], [TW / 2, TH + EDGE], [0, TH / 2 + EDGE]]), true);
        g.fillStyle(0x5c7350, 1);
        g.fillPoints(pts([[0, TH / 2], [TW / 2, TH], [TW / 2, TH + 2], [0, TH / 2 + 2]]), true);
    });
    makeTexture(scene, "edge_right", TW, TH + EDGE, g => {
        g.fillStyle(0x3f362b, 1);
        g.fillPoints(pts([[TW / 2, TH], [TW, TH / 2], [TW, TH / 2 + EDGE], [TW / 2, TH + EDGE]]), true);
        g.fillStyle(0x4f6545, 1);
        g.fillPoints(pts([[TW / 2, TH], [TW, TH / 2], [TW, TH / 2 + 2], [TW / 2, TH + 2]]), true);
    });

    // Felsen/Klippe: erhöhter Block
    const CLIFF = 20;
    makeTexture(scene, "cliff", TW, TH + CLIFF, g => {
        g.fillStyle(0x6b6862, 1);
        g.fillPoints(pts([[0, TH / 2], [TW / 2, TH], [TW / 2, TH + CLIFF], [0, TH / 2 + CLIFF]]), true);
        g.fillStyle(0x5a5753, 1);
        g.fillPoints(pts([[TW / 2, TH], [TW, TH / 2], [TW, TH / 2 + CLIFF], [TW / 2, TH + CLIFF]]), true);
        diamond(g, 0, 0, "#87847d");
        g.fillStyle(0x95928b, 1);
        g.fillCircle(TW * 0.4 * R, TH * 0.45 * R, 3 * R);
        g.fillStyle(0x5f7650, 1);
        g.fillCircle(TW * 0.62 * R, TH * 0.5 * R, 2.5 * R);
        g.lineStyle(0.8 * R, 0x5a554e, 0.8);
        g.lineBetween(TW * 0.2 * R, (TH / 2 + 6) * R, TW * 0.2 * R, (TH / 2 + CLIFF - 2) * R);
        g.lineBetween(TW * 0.8 * R, (TH / 2 + 4) * R, TW * 0.8 * R, (TH / 2 + CLIFF - 4) * R);
    });

    // Wasserfall
    makeTexture(scene, "waterfall", TW, TH + 30, g => {
        diamond(g, 0, 0, "#4a6a84");
        g.fillStyle(0xb9c8d4, 1);
        g.fillPoints(pts([[TW * 0.25, TH * 0.6], [TW * 0.75, TH * 0.6], [TW * 0.8, TH + 30], [TW * 0.2, TH + 30]]), true);
        g.lineStyle(1.2 * R, 0x8ea6b9, 1);
        for (let i = 0; i < 6; i++) {
            const x = TW * (0.28 + i * 0.09);
            g.lineBetween(x * R, TH * 0.65 * R, (x + 1) * R, (TH + 28) * R);
        }
    });
    makeTexture(scene, "foam", 24, 10, g => {
        g.fillStyle(0xd5dde3, 0.7);
        g.fillEllipse(12 * R, 5 * R, 22 * R, 8 * R);
    });
    makeTexture(scene, "sparkle", 8, 3, g => {
        g.fillStyle(0xc6d0d8, 0.5);
        g.fillRect(0, 0, 8 * R, 1.5 * R);
    });

    // Bäume
    makeTexture(scene, "tree_pine", 24, 44, g => {
        g.fillStyle(0x000000, 0.18);
        g.fillEllipse(12 * R, 41 * R, 18 * R, 6 * R);
        g.fillStyle(0x6b4a2b, 1);
        g.fillRect(10.5 * R, 32 * R, 3 * R, 9 * R);
        const layers = [[0x3b5a40, 34, 11], [0x426447, 25, 9], [0x4a6e4f, 16, 6.5]];
        for (const [c, y, half] of layers) {
            g.fillStyle(c, 1);
            g.fillTriangle(12 * R, (y - 14) * R, (12 - half) * R, y * R, (12 + half) * R, y * R);
            g.fillStyle(shade(c, 0.8), 1);
            g.fillTriangle(12 * R, (y - 14) * R, 12 * R, y * R, (12 + half) * R, y * R);
        }
    });
    makeTexture(scene, "tree_round", 26, 40, g => {
        g.fillStyle(0x000000, 0.18);
        g.fillEllipse(13 * R, 37 * R, 20 * R, 6 * R);
        g.fillStyle(0x6b4a2b, 1);
        g.fillRect(11.5 * R, 24 * R, 3 * R, 13 * R);
        g.fillStyle(0x4b6d4b, 1);
        g.fillCircle(13 * R, 17 * R, 10 * R);
        g.fillStyle(0x567a55, 1);
        g.fillCircle(10 * R, 14 * R, 6 * R);
        g.fillStyle(0x405f41, 1);
        g.fillCircle(17 * R, 21 * R, 5 * R);
    });
    makeTexture(scene, "tree_blossom", 26, 40, g => {
        g.fillStyle(0x000000, 0.18);
        g.fillEllipse(13 * R, 37 * R, 20 * R, 6 * R);
        g.fillStyle(0x6b4a2b, 1);
        g.fillRect(11.5 * R, 24 * R, 3 * R, 13 * R);
        g.fillStyle(0x4b6d4b, 1);
        g.fillCircle(13 * R, 17 * R, 9.5 * R);
        g.fillStyle(0x567a55, 1);
        g.fillCircle(10 * R, 14 * R, 5.5 * R);
    });
    makeTexture(scene, "boulder", 22, 16, g => {
        g.fillStyle(0x000000, 0.15);
        g.fillEllipse(11 * R, 13 * R, 20 * R, 5 * R);
        g.fillStyle(0x76736d, 1);
        g.fillEllipse(11 * R, 9 * R, 18 * R, 11 * R);
        g.fillStyle(0x8a8781, 1);
        g.fillEllipse(9 * R, 7 * R, 10 * R, 6 * R);
    });
    makeTexture(scene, "flowers", TW, TH, g => {
        const random = rng(5);
        const colors = [0x9a8f7a, 0xa59d86, 0x8c8a7e, 0x9a9282];
        for (let i = 0; i < 16; i++) {
            const [x, y] = inDiamond(random);
            g.fillStyle(colors[i % colors.length], 1);
            g.fillCircle(x * R, y * R, 1.4 * R);
        }
    });

    // Stadtmöbel
    makeTexture(scene, "lamp", 10, 34, g => {
        g.fillStyle(0x000000, 0.2);
        g.fillEllipse(5 * R, 32 * R, 8 * R, 3 * R);
        g.fillStyle(0x2d333b, 1);
        g.fillRect(4 * R, 6 * R, 2 * R, 26 * R);
        g.fillRect(2 * R, 4 * R, 6 * R, 3 * R);
        g.fillStyle(0xd8dde3, 1);
        g.fillRect(3 * R, 7 * R, 4 * R, 2 * R);
    });
    makeTexture(scene, "lamp_on", 10, 34, g => {
        g.fillStyle(0x2d333b, 1);
        g.fillRect(4 * R, 6 * R, 2 * R, 26 * R);
        g.fillRect(2 * R, 4 * R, 6 * R, 3 * R);
        g.fillStyle(0xffe27a, 1);
        g.fillRect(2.5 * R, 7 * R, 5 * R, 3 * R);
    });
    makeTexture(scene, "glow", 64, 64, g => {
        for (let i = 12; i > 0; i--) {
            g.fillStyle(0xffd76a, 0.05);
            g.fillCircle(32 * R, 32 * R, i * 2.6 * R);
        }
    });
    makeTexture(scene, "bench", 20, 14, g => {
        g.fillStyle(0x000000, 0.15);
        g.fillEllipse(10 * R, 12 * R, 18 * R, 4 * R);
        g.fillStyle(0x8d5a2b, 1);
        g.fillPoints(pts([[2, 7], [12, 2], [18, 5], [8, 10]]), true);
        g.fillStyle(0x6b4220, 1);
        g.fillPoints(pts([[2, 7], [8, 10], [8, 12], [2, 9]]), true);
    });
    makeTexture(scene, "fountain", TW, TH + 16, g => {
        g.fillStyle(0x9a978f, 1);
        g.fillEllipse(TW / 2 * R, (TH / 2 + 6) * R, 44 * R, 22 * R);
        g.fillStyle(0x4a6a84, 1);
        g.fillEllipse(TW / 2 * R, (TH / 2 + 5) * R, 36 * R, 16 * R);
        g.fillStyle(0x9a978f, 1);
        g.fillRect((TW / 2 - 2) * R, (TH / 2 - 8) * R, 4 * R, 12 * R);
        g.fillStyle(0xb9c8d4, 1);
        g.fillCircle(TW / 2 * R, (TH / 2 - 10) * R, 4 * R);
    });
    makeTexture(scene, "drop", 4, 4, g => {
        g.fillStyle(0xb9c8d4, 1);
        g.fillCircle(2 * R, 2 * R, 1.6 * R);
    });
    makeTexture(scene, "spark", 6, 6, g => {
        g.fillStyle(0xffffff, 1);
        g.fillCircle(3 * R, 3 * R, 2.5 * R);
    });
    makeTexture(scene, "puff", 16, 16, g => {
        g.fillStyle(0xe9ecef, 0.8);
        g.fillCircle(8 * R, 8 * R, 7 * R);
    });
    makeTexture(scene, "stake", 6, 14, g => {
        g.fillStyle(0x8d6e4b, 1);
        g.fillRect(2.5 * R, 3 * R, 1.5 * R, 11 * R);
        g.fillStyle(0xb5703f, 1);
        g.fillTriangle(4 * R, 1 * R, 4 * R, 6 * R, 8 * R, 3.5 * R);
    });
    makeTexture(scene, "signal", 8, 22, g => {
        g.fillStyle(0x2d333b, 1);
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
        g.fillStyle(0x4a72c4, 1);
        g.fillRect(0, 0, 16 * R, 10 * R);
        g.fillStyle(0xffffff, 1);
        g.fillRect(0, 4 * R, 16 * R, 2 * R);
    });
    makeTexture(scene, "crate", 10, 10, g => {
        g.fillStyle(0xb8864e, 1);
        g.fillRect(0, 2 * R, 10 * R, 8 * R);
        g.fillStyle(0x8a5f33, 1);
        g.fillRect(0, 2 * R, 10 * R, 1.5 * R);
        g.lineStyle(0.8 * R, 0x6e4a26, 1);
        g.lineBetween(0, 2 * R, 10 * R, 10 * R);
    });
    makeTexture(scene, "coin", 10, 10, g => {
        g.fillStyle(0xb99a52, 1);
        g.fillCircle(5 * R, 5 * R, 4.5 * R);
        g.fillStyle(0xcdb06a, 1);
        g.fillCircle(4.3 * R, 4.3 * R, 2.5 * R);
    });

    // Bürger: 6 Farbvarianten
    const shirts = [0x5f7896, 0x8a6f5a, 0x6c8466, 0x9a8a62, 0x7a6a86, 0x8f6262];
    const skins = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac, 0xd9a066];
    shirts.forEach((shirt, i) => {
        makeTexture(scene, `citizen_${i}`, 8, 16, g => {
            g.fillStyle(0x000000, 0.2);
            g.fillEllipse(4 * R, 15 * R, 7 * R, 2.5 * R);
            g.fillStyle(0x34404f, 1);
            g.fillRect(2.2 * R, 10 * R, 1.4 * R, 5 * R);
            g.fillRect(4.4 * R, 10 * R, 1.4 * R, 5 * R);
            g.fillStyle(shirt, 1);
            g.fillRoundedRect(1.5 * R, 5 * R, 5 * R, 6 * R, 1.5 * R);
            g.fillStyle(skins[i], 1);
            g.fillCircle(4 * R, 3 * R, 2.4 * R);
        });
    });
}

// ---------------------------------------------------------------------------
// Gebäude
// ---------------------------------------------------------------------------

// Liefert { key, originX, originY } – Ursprung = obere Ecke des Footprints
export function buildingTexture(scene, code, w, h) {
    const key = `b_${code}_${w}x${h}`;
    const look = BUILDINGS[code] || { wall: "#cccccc", roof: "#888888", height: 30, style: "office" };
    const H = look.height;
    const extra = look.style === "dome" ? Math.min(w, h) * 10 + 10 : look.accent === "chimney" || look.accent === "antenna" || look.accent === "flag" || look.accent === "crane" ? 34 : 14;
    const pad = 6;
    const width = (w + h) * TW / 2 + pad * 2;
    const height = (w + h) * TH / 2 + H + extra + pad * 2;
    const ox = h * TW / 2 + pad;      // Footprint-Ecke im Bild
    const oy = H + extra + pad;

    if (!scene.textures.exists(key)) {
        const g = scene.make.graphics({ x: 0, y: 0, add: false });
        drawBuilding(g, look, w, h, ox, oy);
        g.generateTexture(key, width * R, height * R);
        g.destroy();
    }
    return { key, originX: ox / width, originY: oy / height, width, height };
}

function drawBuilding(g, look, w, h, ox, oy) {
    const P = (x, y, z = 0) => [ox + (x - y) * TW / 2, oy + (x + y) * TH / 2 - z];
    const poly = (color, alpha, ...points) => {
        g.fillStyle(col(color), alpha);
        g.fillPoints(pts(points), true);
    };
    const wall = col(look.wall);
    const roof = col(look.roof);

    // Grundstück (leicht gepflastert)
    poly(0xcfc6b5, 1, P(0, 0), P(w, 0), P(w, h), P(0, h));
    poly(0xbdb3a1, 1, P(0, h), P(w, h), P(w, h, -2), P(0, h, -2));

    if (look.style === "park") return drawPark(g, look, w, h, P, poly);
    if (look.style === "sign") return drawSign(g, look, P, poly);

    const m = w >= 3 ? 0.35 : 0.22;     // Abstand der Mauer zum Rand
    const x0 = m, y0 = m, x1 = w - m, y1 = h - m;
    const H = look.height;

    // Schatten
    poly(0x000000, 0.14, P(x0, y1), P(x1, y1), P(x1 + 0.5, y1 + 0.3), P(x0 + 0.5, y1 + 0.3));

    // Wände
    poly(shade(wall, 0.92), 1, P(x0, y1), P(x1, y1), P(x1, y1, H), P(x0, y1, H));          // links (Südwest)
    poly(shade(wall, 0.72), 1, P(x1, y1), P(x1, y0), P(x1, y0, H), P(x1, y1, H));          // rechts (Südost)

    // Fenster
    const glass = 0x8ea3b5;
    const glassDark = 0x6c8091;
    const rows = Math.max(1, Math.floor((H - 10) / 13));
    for (let r = 0; r < rows; r++) {
        const z0 = 8 + r * 13;
        const z1 = z0 + 6;
        const nx = Math.max(1, Math.round((x1 - x0) * 1.6));
        for (let i = 0; i < nx; i++) {
            const a = x0 + (x1 - x0) * (i + 0.25) / nx;
            const b = x0 + (x1 - x0) * (i + 0.7) / nx;
            poly(glass, 1, P(a, y1, z0), P(b, y1, z0), P(b, y1, z1), P(a, y1, z1));
        }
        const ny = Math.max(1, Math.round((y1 - y0) * 1.6));
        for (let i = 0; i < ny; i++) {
            const a = y0 + (y1 - y0) * (i + 0.25) / ny;
            const b = y0 + (y1 - y0) * (i + 0.7) / ny;
            poly(glassDark, 1, P(x1, a, z0), P(x1, b, z0), P(x1, b, z1), P(x1, a, z1));
        }
    }
    // Tür
    const dm = (x0 + x1) / 2;
    poly(0x5a4632, 1, P(dm - 0.18, y1, 0), P(dm + 0.18, y1, 0), P(dm + 0.18, y1, 10), P(dm - 0.18, y1, 10));

    // Dach
    if (look.style === "house") {
        const rh = Math.min(w, h) * 9 + 6;
        const ym = (y0 + y1) / 2;
        poly(shade(roof, 1.0), 1, P(x0, y0, H), P(x1, y0, H), P(x1, ym, H + rh), P(x0, ym, H + rh));     // hintere Fläche
        poly(shade(roof, 0.82), 1, P(x0, y1, H), P(x1, y1, H), P(x1, ym, H + rh), P(x0, ym, H + rh));    // vordere Fläche
        poly(shade(wall, 0.65), 1, P(x1, y0, H), P(x1, y1, H), P(x1, ym, H + rh));                       // Giebel
        g.lineStyle(1 * R, shade(roof, 0.6), 1);
        g.lineBetween(...P(x0, ym, H + rh).map(v => v * R), ...P(x1, ym, H + rh).map(v => v * R));
    } else {
        poly(roof, 1, P(x0, y0, H), P(x1, y0, H), P(x1, y1, H), P(x0, y1, H));
        poly(shade(roof, 1.15), 1, P(x0 + 0.08, y0 + 0.08, H + 2), P(x1 - 0.08, y0 + 0.08, H + 2), P(x1 - 0.08, y1 - 0.08, H + 2), P(x0 + 0.08, y1 - 0.08, H + 2));
    }

    if (look.style === "dome") {
        const [cx, cy] = P((x0 + x1) / 2, (y0 + y1) / 2, H + 2);
        const r = Math.min(x1 - x0, y1 - y0) * 12;
        g.fillStyle(shade(look.accent === "glass" ? 0x8ea3b5 : roof, 1), 1);
        g.slice(cx * R, cy * R, r * R, Math.PI, 0, false);
        g.fillPath();
        g.fillStyle(0xffffff, 0.35);
        g.slice((cx - r * 0.3) * R, (cy - r * 0.2) * R, r * 0.35 * R, Math.PI, 0, false);
        g.fillPath();
        g.fillStyle(shade(roof, 0.75), 1);
        g.fillEllipse(cx * R, cy * R, r * 2 * R, r * 0.5 * R);
    }

    drawAccent(g, look, { P, poly, x0, y0, x1, y1, H, w, h });
}

function drawAccent(g, look, { P, poly, x0, y0, x1, y1, H }) {
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    switch (look.accent) {
        case "crane": {
            const [bx, by] = P(x1 - 0.4, y0 + 0.4, H);
            g.fillStyle(0xb99a52, 1);
            g.fillRect((bx - 1.5) * R, (by - 28) * R, 3 * R, 28 * R);
            g.fillRect((bx - 22) * R, (by - 28) * R, 34 * R, 2.5 * R);
            g.lineStyle(0.8 * R, 0x555555, 1);
            g.lineBetween((bx - 18) * R, (by - 26) * R, (bx - 18) * R, (by - 12) * R);
            g.fillStyle(0x777777, 1);
            g.fillRect((bx - 20) * R, (by - 12) * R, 4 * R, 3 * R);
            break;
        }
        case "solar": {
            for (let i = 0; i < 3; i++) {
                const a = x0 + 0.25 + i * (x1 - x0 - 0.4) / 3;
                const b = a + (x1 - x0 - 0.6) / 3;
                poly(0x2f405a, 1, P(a, y0 + 0.25, H + 3), P(b, y0 + 0.25, H + 3), P(b, y1 - 0.25, H + 3), P(a, y1 - 0.25, H + 3));
                poly(0x45597a, 1, P(a, y0 + 0.25, H + 3), P(b, y0 + 0.25, H + 3), P(b, my, H + 3), P(a, my, H + 3));
            }
            break;
        }
        case "awning":
            poly(0x56705a, 1, P(x0, y1, 14), P(x1, y1, 14), P(x1, y1 + 0.18, 10), P(x0, y1 + 0.18, 10));
            break;
        case "columns":
            for (let i = 0; i <= 4; i++) {
                const a = x0 + (x1 - x0) * i / 4;
                poly(0xfbfaf6, 1, P(a - 0.05, y1 + 0.05, 0), P(a + 0.05, y1 + 0.05, 0), P(a + 0.05, y1 + 0.05, H - 6), P(a - 0.05, y1 + 0.05, H - 6));
            }
            poly(0xd9d0bd, 1, P(x0, y1 + 0.05, H - 6), P(x1, y1 + 0.05, H - 6), P(x1, y1 + 0.05, H), P(x0, y1 + 0.05, H));
            break;
        case "flag": {
            const [fx, fy] = P(mx, my, H + 30);
            g.fillStyle(0x444444, 1);
            g.fillRect(fx * R, fy * R, 1.5 * R, 22 * R);
            break;
        }
        case "gate":
            for (let i = 0; i < 2; i++) {
                const a = x0 + 0.3 + i * (x1 - x0) / 2;
                const b = a + (x1 - x0) / 2 - 0.6;
                poly(0x3b3f45, 1, P(a, y1, 0), P(b, y1, 0), P(b, y1, 20), P(a, y1, 20));
                poly(0xffffff, 0.5, P(a, y1, 18), P(b, y1, 18), P(b, y1, 20), P(a, y1, 20));
            }
            break;
        case "antenna": {
            const [ax, ay] = P(mx, my, H);
            g.fillStyle(0x6b7380, 1);
            g.fillRect((ax - 1) * R, (ay - 30) * R, 2 * R, 30 * R);
            g.fillStyle(0xc0504d, 1);
            g.fillCircle(ax * R, (ay - 31) * R, 2 * R);
            g.lineStyle(1 * R, 0x6b7380, 1);
            g.strokeCircle(ax * R, (ay - 22) * R, 5 * R);
            break;
        }
        case "balconies":
            for (let z = 16; z < H - 4; z += 13) {
                poly(0xf7f7f7, 1, P(x0, y1 + 0.12, z), P(x1, y1 + 0.12, z), P(x1, y1 + 0.12, z + 2), P(x0, y1 + 0.12, z + 2));
                poly(0xdedede, 1, P(x1 + 0.12, y1, z), P(x1 + 0.12, y0, z), P(x1 + 0.12, y0, z + 2), P(x1 + 0.12, y1, z + 2));
            }
            break;
        case "logs":
        case "crates": {
            const color = look.accent === "logs" ? 0x8a5a2f : 0xb8864e;
            for (let i = 0; i < 3; i++) {
                const [lx, ly] = P(x0 - 0.1 + i * 0.35, y1 + 0.2, 0);
                g.fillStyle(color, 1);
                g.fillRect((lx - 4) * R, (ly - 6) * R, 8 * R, 6 * R);
                g.fillStyle(shade(color, 1.25), 1);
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
            const colors = [0x4f6a8a, 0xa58f55, 0x5c7a5c, 0x7a6655];
            colors.forEach((c, i) => {
                const [bx, by] = P(x0 + 0.2 + i * 0.32, y1 + 0.25, 0);
                g.fillStyle(c, 1);
                g.fillRect((bx - 3) * R, (by - 8) * R, 6 * R, 8 * R);
            });
            break;
        }
        case "chimney": {
            const [cx, cy] = P(x0 + 0.6, y0 + 0.6, H);
            g.fillStyle(0x8c4a3a, 1);
            g.fillRect((cx - 4) * R, (cy - 30) * R, 8 * R, 30 * R);
            g.fillStyle(0xffffff, 0.7);
            g.fillRect((cx - 4) * R, (cy - 24) * R, 8 * R, 2.5 * R);
            // Sägezahndach
            for (let i = 0; i < 3; i++) {
                const a = x0 + 0.2 + i * (x1 - x0 - 0.4) / 3;
                const b = a + (x1 - x0 - 0.4) / 3;
                poly(0x7d8a99, 1, P(a, y0 + 0.2, H), P(a, y1 - 0.2, H), P(b, y1 - 0.2, H + 10), P(b, y0 + 0.2, H + 10));
                poly(0x8ea3b5, 1, P(b, y0 + 0.2, H), P(b, y1 - 0.2, H), P(b, y1 - 0.2, H + 10), P(b, y0 + 0.2, H + 10));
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
            g.lineStyle(0.8 * R, 0x333333, 1);
            g.lineBetween((cx + 1) * R, cy * R, (cx + 1) * R, (cy - 3) * R);
            g.lineBetween((cx + 1) * R, cy * R, (cx + 3) * R, cy * R);
            break;
        }
        case "glass":
            poly(0x8ea3b5, 0.85, P(x0, y1, 10), P(x1, y1, 10), P(x1, y1, H - 6), P(x0, y1, H - 6));
            poly(0x6c8091, 0.85, P(x1, y1, 10), P(x1, y0, 10), P(x1, y0, H - 6), P(x1, y1, H - 6));
            break;
        default:
            break;
    }
}

function drawPark(g, look, w, h, P, poly) {
    poly(0x62804f, 1, P(0.1, 0.1), P(w - 0.1, 0.1), P(w - 0.1, h - 0.1), P(0.1, h - 0.1));
    // Wege als Kreuz
    poly(0xa69e88, 1, P(w / 2 - 0.3, 0.1), P(w / 2 + 0.3, 0.1), P(w / 2 + 0.3, h - 0.1), P(w / 2 - 0.3, h - 0.1));
    poly(0xa69e88, 1, P(0.1, h / 2 - 0.3), P(w - 0.1, h / 2 - 0.3), P(w - 0.1, h / 2 + 0.3), P(0.1, h / 2 + 0.3));
    // Teich
    const [px, py] = P(w * 0.25, h * 0.75);
    g.fillStyle(0x4a6a84, 1);
    g.fillEllipse(px * R, py * R, 34 * R, 15 * R);
    // Blumenbeet in der Mitte
    const [cx, cy] = P(w / 2, h / 2);
    g.fillStyle(0x8d7a6a, 1);
    g.fillEllipse(cx * R, cy * R, 22 * R, 11 * R);
    g.fillStyle(0xa59a7a, 1);
    g.fillEllipse(cx * R, cy * R, 10 * R, 5 * R);
    // Bäume
    const spots = [[0.8, 0.8], [w - 0.9, 0.9], [w - 0.8, h - 0.9], [0.9, h / 2 - 1], [w / 2 + 1.2, h / 2 + 1.3], [w / 2 - 1.3, 0.9], [w - 1.2, h / 2 - 0.4]];
    spots.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
    for (const [tx, ty] of spots) {
        const [x, y] = P(tx, ty);
        g.fillStyle(0x000000, 0.15);
        g.fillEllipse(x * R, y * R, 16 * R, 5 * R);
        g.fillStyle(0x6b4a2b, 1);
        g.fillRect((x - 1.5) * R, (y - 10) * R, 3 * R, 10 * R);
        g.fillStyle(0x4b6d4b, 1);
        g.fillCircle(x * R, (y - 16) * R, 8 * R);
        g.fillStyle(0x567a55, 1);
        g.fillCircle((x - 2.5) * R, (y - 18) * R, 4.5 * R);
    }
}

function drawSign(g, look, P, poly) {
    const [x, y] = P(0.5, 0.5);
    g.fillStyle(0x6b4a2b, 1);
    g.fillRect((x - 12) * R, (y - 22) * R, 2.5 * R, 22 * R);
    g.fillRect((x + 10) * R, (y - 22) * R, 2.5 * R, 22 * R);
    g.fillStyle(0xc9b26a, 1);
    g.fillRoundedRect((x - 16) * R, (y - 30) * R, 32 * R, 13 * R, 2 * R);
    g.lineStyle(1 * R, 0x1b5e20, 1);
    g.strokeRoundedRect((x - 15) * R, (y - 29) * R, 30 * R, 11 * R, 2 * R);
}
