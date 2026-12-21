// Alle Grafiken der Stadt werden aus Code gezeichnet: Canvas2D mit Verläufen und weichen Schatten, keine Bilddateien.
// Der Boden steht in ground.js.
// EINE Sonne für alles: Licht von links (leicht von vorn), Höhe etwa 45 Grad.
//   - linke Fassade (zeigt nach +y): hell und warm
//   - rechte Fassade (zeigt nach +x): im Schatten, kühler
//   - Schlagschatten fallen nach rechts (leicht nach hinten), Länge proportional zur Höhe
// Gezeichnet wird in R-facher Auflösung (Gebäude und Autos RB-fach) und mit setScale(1 / R) bzw. 1 / RB dargestellt,
// damit es beim Zoomen scharf bleibt. Auf HiDPI-Bildschirmen ist R = 3 und RB = 4, sonst 2.
import { BUILDINGS } from "./buildings.js";

export const TW = 64;   // Kachelbreite (Bildschirm)
export const TH = 32;   // Kachelhöhe
// Leistungsmodus (cityGame.js): ist er in dieser Sitzung schon aktiv, rendert die Karte mit Pixeldichte 1.
// Dann reichen auch Texturen für Pixeldichte 1 (halber Speicher, weniger Zeichenarbeit beim Start).
export const LOW_RATIO_KEY = "cc_city_pixel_ratio_1";
export const lowRatioStored = () => { try { return sessionStorage.getItem(LOW_RATIO_KEY) === "1"; } catch { return false; } };
const DEVICE_RATIO = typeof window !== "undefined" ? (lowRatioStored() ? 1 : (window.devicePixelRatio || 1)) : 1;
export const R = DEVICE_RATIO > 1.25 ? 3 : 2;     // Zeichenauflösung Boden und Kleinteile
export const S = 1 / R;
export const RB = DEVICE_RATIO > 1.25 ? 4 : 2;    // Gebäude und Autos: bis Zoom 2.2 scharf

export const iso = (x, y) => ({ x: (x - y) * TW / 2, y: (x + y) * TH / 2 });

// ---------------------------------------------------------------------------
// Farben und Licht
// ---------------------------------------------------------------------------
const hex = value => parseInt(value.slice(1), 16);
const col = value => (typeof value === "string" ? hex(value) : value);
export function shade(color, factor) {
    const n = col(color);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * factor))));
    return (c[0] << 16) | (c[1] << 8) | c[2];
}
export function mix(a, b, t) {
    const x = col(a), y = col(b);
    const ch = s => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t);
    return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}
const rgbOf = c => { const n = col(c); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const css = (c, a = 1) => { const [r, g, b] = rgbOf(c); return a >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`; };

// Sonne: Richtung, aus der das Licht kommt (Raster, waagerecht) und Schattenversatz je Pixel Höhe
export const SUN = { shadowX: 0.85 / 38, shadowY: -0.45 / 38 };
const SHADOW_RGB = 0x2a3350;       // kühler, leicht bläulicher Schatten
const SKY = 0x7d8fb0;              // Himmelslicht in den Schattenflächen
const WARM = 0xfff1da;             // Sonnenlicht
// Helligkeit je Fläche (wie ein Lambert-Modell mit Himmelslicht, einmal ausgerechnet)
export function lit(color, side) {
    switch (side) {
        case "top": return mix(color, WARM, 0.06);
        case "left": return mix(shade(color, 0.93), WARM, 0.04);
        case "right": return mix(shade(color, 0.74), SKY, 0.12);
        case "back": return mix(shade(color, 0.8), SKY, 0.08);
        case "roofFront": return mix(shade(color, 1.04), WARM, 0.05);
        case "roofBack": return mix(shade(color, 0.8), SKY, 0.08);
        default: return col(color);
    }
}

export const CARD = 0xf3f1ec;

// Gesperrte Bezirke und Platzieren: unbemaltes Architekturmodell. Jede Textur bekommt eine Variante "<key>_model":
// Farbe raus, Helligkeit auf mattes Weiß gezogen; Schattierung, Kanten und Schatten (Alpha) bleiben.
// Bunte Flächen (Rasen, Laub, Autos) werden heller als neutrale (Asphalt): Straßen bleiben als graue Bänder lesbar.
export const MODEL_WHITE = 0xf2f0eb;
const MODEL_DARK = 0x77736c;           // Ton der dunkelsten Stellen (Schatten, Fugen)
const MODEL_LO = 0.12, MODEL_HI = 0.8;  // Helligkeit, die auf MODEL_DARK bzw. MODEL_WHITE fällt
const MODEL_CHROMA = 0.55;             // Aufhellung je Sättigung
const MODEL_WATER = 0xdfeceb;          // Wasser bleibt Wasser, nur blasser
const MODEL_WATER_MIX = 0.5;
export const TREE_KEYS = ["tree_round_a", "tree_round_b", "tree_round_c", "tree_birch", "tree_pine_a", "tree_pine_b", "bush_a", "bush_b", "bush_c", "tuft"];
const CAR_COLORS = [0xa8574c, 0x5d7291, 0xe9e6df, 0x5f7a62];
export const CAR_KEYS = CAR_COLORS.flatMap((c, i) => [`car_${i}_x`, `car_${i}_y`]);
// Fahrende Autos: Bild je Fahrtrichtung 0..3 (+x, +y, -x, -y). "x" zeigt die Front (+x), "y" das Heck (fährt nach -y);
// dazu die beiden Gegenrichtungen mit Rücklicht bzw. Scheinwerfer an der sichtbaren Stirnseite.
export const CAR_DIR_KEYS = ["x", "yp", "xn", "y"];
export const BIKE_VARIANTS = 4;
const WATER_KEYS = new Set();      // Texturen, die im Modell Wasser bleiben (nur blasser); der Wasserfall wird weiß
const modelKey = key => `${key}_model`;

// lift > 0 hebt alles Richtung Weiß. from/to: nur dieser Bereich der Daten (Byte-Index, für Atlas-Ausschnitte)
export function toModel(d, water, lift = 0, from = 0, to = d.length) {
    const [wr, wg, wb] = rgbOf(MODEL_WHITE), [dr, dg, db] = rgbOf(MODEL_DARK), [qr, qg, qb] = rgbOf(MODEL_WATER);
    const span = 1 / (MODEL_HI - MODEL_LO);
    for (let i = from; i < to; i += 4) {
        if (!d[i + 3]) continue;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (water) {
            d[i] = r + (qr - r) * MODEL_WATER_MIX;
            d[i + 1] = g + (qg - g) * MODEL_WATER_MIX;
            d[i + 2] = b + (qb - b) * MODEL_WATER_MIX;
            continue;
        }
        const max = r > g ? (r > b ? r : b) : (g > b ? g : b), min = r < g ? (r < b ? r : b) : (g < b ? g : b);
        let t = ((0.299 * r + 0.587 * g + 0.114 * b) / 255 - MODEL_LO) * span + (max - min) / 255 * MODEL_CHROMA;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        t = lift + (1 - lift) * t;
        d[i] = dr + (wr - dr) * t;
        d[i + 1] = dg + (wg - dg) * t;
        d[i + 2] = db + (wb - db) * t;
    }
}

// Modell-Variante einer Textur. Boden-Atlas ("ground") und Kleinteile-Atlas ("sprites") bekommen ihre Variante schon
// beim Zeichnen auf der CPU (kein Zurücklesen von der Grafikkarte); für alles andere wird sie hier einmalig gebacken.
// Ausschnitte (Atlas) gleich benannt. Rückgabe: Schlüssel
export function modelTexture(scene, key, { water = WATER_KEYS.has(key) } = {}) {
    const out = modelKey(key);
    const from = key;
    if (scene.textures.exists(out) || !scene.textures.exists(from)) return out;
    const source = scene.textures.get(from);
    const src = source.getSourceImage();
    const texture = scene.textures.createCanvas(out, src.width, src.height);
    const ctx = texture.getContext();
    ctx.drawImage(src, 0, 0);
    const image = ctx.getImageData(0, 0, src.width, src.height);
    toModel(image.data, water);
    ctx.putImageData(image, 0, 0);
    for (const name of source.getFrameNames()) {
        const f = source.get(name);
        texture.add(name, 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight);
    }
    texture.refresh();
    return out;
}

// Ghost beim Platzieren: kühl getöntes Modell mit dunkler Silhouettenkante (lesbar vor grünen Grundstücken und
// vor weißen, gesperrten Bezirken). Kante: Pixel bis `k` Texel vom transparenten Rand, Mischung mit dem Schattenton.
const GHOST_TINT = 0xd9e1ee, GHOST_TINT_MIX = 0.55;
const GHOST_EDGE_ALPHA = 0.5;
function ghostFinish(d, width, height, k) {
    const [tr, tg, tb] = rgbOf(GHOST_TINT).map(v => v / 255), [sr, sg, sb] = rgbOf(SHADOW_RGB);
    const n = width * height;
    // Erosion des Alphakanals mit quadratischem Fenster (2k+1), getrennt in Zeilen und Spalten
    const solid = new Uint8Array(n);
    for (let i = 0; i < n; i++) solid[i] = d[i * 4 + 3] > 96 ? 1 : 0;
    const rows = new Uint8Array(n);
    for (let y = 0; y < height; y++) {
        let run = 0;   // Abstand zum letzten Loch links, dann rechts
        const row = y * width;
        for (let x = 0; x < width; x++) { run = solid[row + x] ? run + 1 : 0; rows[row + x] = run > k ? 1 : 0; }
        run = 0;
        for (let x = width - 1; x >= 0; x--) { run = solid[row + x] ? run + 1 : 0; if (run <= k) rows[row + x] = 0; }
    }
    const inner = new Uint8Array(n);
    for (let x = 0; x < width; x++) {
        let run = 0;
        for (let y = 0; y < height; y++) { const i = y * width + x; run = rows[i] ? run + 1 : 0; inner[i] = run > k ? 1 : 0; }
        run = 0;
        for (let y = height - 1; y >= 0; y--) { const i = y * width + x; run = rows[i] ? run + 1 : 0; if (run <= k) inner[i] = 0; }
    }
    for (let i = 0; i < n; i++) {
        const o = i * 4;
        if (!d[o + 3]) continue;
        let r = d[o] * (1 - GHOST_TINT_MIX + GHOST_TINT_MIX * tr);
        let g = d[o + 1] * (1 - GHOST_TINT_MIX + GHOST_TINT_MIX * tg);
        let b = d[o + 2] * (1 - GHOST_TINT_MIX + GHOST_TINT_MIX * tb);
        if (!inner[i]) {
            r += (sr - r) * GHOST_EDGE_ALPHA; g += (sg - g) * GHOST_EDGE_ALPHA; b += (sb - b) * GHOST_EDGE_ALPHA;
            if (d[o + 3] > 40) d[o + 3] = Math.max(d[o + 3], 200);
        }
        d[o] = r; d[o + 1] = g; d[o + 2] = b;
    }
}

const CANVAS_FILTER = typeof CanvasRenderingContext2D !== "undefined" && "filter" in CanvasRenderingContext2D.prototype;

// Weich zeichnen (Schlagschatten): Unschärfe `px` in Leinwand-Pixeln. Mit ctx.filter, wo es das gibt; sonst (Safari)
// über shadowBlur: die Form wird weit links außerhalb gezeichnet und nur ihr unscharfer Schatten landet am Platz.
// Alle Schatten haben den Ton SHADOW_RGB, die Deckkraft kommt aus der Füllfarbe bzw. globalAlpha.
const SOFT_OFF = 8192;
function soft(ctx, px, draw) {
    ctx.save();
    if (CANVAS_FILTER) {
        ctx.filter = `blur(${px}px)`;
        draw();
    } else {
        const m = ctx.getTransform();
        ctx.setTransform(m.a, m.b, m.c, m.d, m.e - SOFT_OFF, m.f);
        ctx.shadowColor = css(SHADOW_RGB);
        ctx.shadowBlur = px * 2;
        ctx.shadowOffsetX = SOFT_OFF;
        ctx.shadowOffsetY = 0;
        draw();
    }
    ctx.restore();
}

// Leinwand-Textur: gezeichnet wird in Welt-Pixeln (ctx ist auf res skaliert).
// post(ctx, width, height) bearbeitet danach die Pixel: dann auf einer Leinwand im Arbeitsspeicher
// (willReadFrequently), damit getImageData nicht erst von der Grafikkarte zurücklesen muss.
function canvasTexture(scene, key, w, h, draw, res = R, post = null) {
    if (scene.textures.exists(key)) return;
    if (post) {
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(w * res);
        canvas.height = Math.ceil(h * res);
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.save();
        ctx.scale(res, res);
        draw(ctx, res);
        ctx.restore();
        post(ctx, canvas.width, canvas.height);
        scene.textures.addCanvas(key, canvas);
        return;
    }
    const t = scene.textures.createCanvas(key, Math.ceil(w * res), Math.ceil(h * res));
    const ctx = t.getContext();
    ctx.save();
    ctx.scale(res, res);
    draw(ctx, res);
    ctx.restore();
    t.refresh();
}

// ---------------------------------------------------------------------------
// Kleinteile-Atlas: alle kleinen Bilder (Bäume, Laternen, Uferkanten, Autos, Bürger, Partikel, ...) als Ausschnitte
// EINER Textur "sprites", dazu "sprites_model" mit denselben Ausschnitten als weißes Modell. So zeichnet Phaser die
// sortierte Welt in wenigen Durchgängen (sonst wechselt es bei jedem anderen Bild die Textur).
// Gezeichnet wird auf einer Leinwand im Arbeitsspeicher; das Modell entsteht aus denselben Pixeln (kein Zurücklesen).
// ---------------------------------------------------------------------------
export const SPRITES = "sprites";
let spriteDefs = null;
function sprite(scene, key, w, h, draw, res = R) {
    if (spriteDefs) spriteDefs.push({ key, w, h, draw, res });
    else canvasTexture(scene, key, w, h, draw, res);
}
// Vorlage für das Modell, wenn nicht der Ausschnitt selbst (Felsen: ohne Moos, wirkte dort wie Noppen)
const modelFrom = key => (key.startsWith("cliff_") ? "cliff_bare" : key);
const ATLAS_W = 2048;
const ATLAS_GAP = 8;     // Abstand und Raster der Ausschnitte (falls die Textur doch Mipmaps bekommt, mischt nichts Fremdes ein)
const ATLAS_EXTRUDE = 3; // Randpixel nach außen fortgesetzt (Filter an der Kante)

function buildSpriteAtlas(scene, defs) {
    const up = v => Math.ceil(v / ATLAS_GAP) * ATLAS_GAP;
    const items = defs.map(d => ({ ...d, cw: Math.ceil(d.w * d.res), ch: Math.ceil(d.h * d.res) }));
    let x = ATLAS_GAP, y = ATLAS_GAP, shelf = 0;
    for (const it of [...items].sort((a, b) => b.ch - a.ch || b.cw - a.cw)) {
        if (x + it.cw + ATLAS_GAP > ATLAS_W) { x = ATLAS_GAP; y += up(shelf) + ATLAS_GAP; shelf = 0; }
        it.x = x;
        it.y = y;
        x += up(it.cw) + ATLAS_GAP;
        shelf = Math.max(shelf, it.ch);
    }
    // Höhe genau nach Inhalt (keine Zweierpotenz): spart Speicher; Mipmaps hatten die einzelnen Kleinteile auch nicht
    const height = y + up(shelf) + ATLAS_GAP;
    const canvas = document.createElement("canvas");
    canvas.width = ATLAS_W;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    for (const it of items) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(it.x, it.y, it.cw, it.ch);
        ctx.clip();
        ctx.translate(it.x, it.y);
        ctx.scale(it.res, it.res);
        it.draw(ctx, it.res);
        ctx.restore();
    }
    const image = ctx.getImageData(0, 0, ATLAS_W, height);
    const d = image.data;
    for (const it of items) extrudeFrame(d, ATLAS_W, it);
    ctx.putImageData(image, 0, 0);

    const model = new Uint8ClampedArray(d);
    const byKey = new Map(items.map(it => [it.key, it]));
    const e = ATLAS_EXTRUDE;
    for (const it of items) {
        const src = byKey.get(modelFrom(it.key));
        if (!src || src === it || src.cw !== it.cw || src.ch !== it.ch) continue;
        for (let row = -e; row < it.ch + e; row++) {
            const a = ((src.y + row) * ATLAS_W + src.x - e) * 4, b = ((it.y + row) * ATLAS_W + it.x - e) * 4;
            model.set(d.subarray(a, a + (it.cw + 2 * e) * 4), b);
        }
    }
    toModel(model, false);
    const modelCanvas = document.createElement("canvas");
    modelCanvas.width = ATLAS_W;
    modelCanvas.height = height;
    modelCanvas.getContext("2d").putImageData(new ImageData(model, ATLAS_W, height), 0, 0);

    const tex = scene.textures.addCanvas(SPRITES, canvas);
    const mtex = scene.textures.addCanvas(modelKey(SPRITES), modelCanvas);
    for (const it of items) {
        tex.add(it.key, 0, it.x, it.y, it.cw, it.ch);
        mtex.add(it.key, 0, it.x, it.y, it.cw, it.ch);
    }
}

// Randpixel eines Ausschnitts nach außen kopieren (erst Spalten, dann Zeilen samt Ecken)
function extrudeFrame(d, width, it) {
    const e = ATLAS_EXTRUDE;
    const copy = (from, to) => { d[to] = d[from]; d[to + 1] = d[from + 1]; d[to + 2] = d[from + 2]; d[to + 3] = d[from + 3]; };
    for (let row = it.y; row < it.y + it.ch; row++) {
        const l = (row * width + it.x) * 4, r = (row * width + it.x + it.cw - 1) * 4;
        for (let k = 1; k <= e; k++) { copy(l, l - k * 4); copy(r, r + k * 4); }
    }
    const span = (it.cw + 2 * e) * 4;
    const top = (it.y * width + it.x - e) * 4, bottom = ((it.y + it.ch - 1) * width + it.x - e) * 4;
    for (let k = 1; k <= e; k++) {
        d.copyWithin(top - k * width * 4, top, top + span);
        d.copyWithin(bottom + k * width * 4, bottom, bottom + span);
    }
}

function rng(seed) {
    let s = seed;
    return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}

// Isometrischer Zeichner auf einer Leinwand, Ursprung (ox, oy) = obere Ecke des Rasters (0, 0)
function painter(ctx, ox, oy) {
    const P = (x, y, z = 0) => [ox + (x - y) * TW / 2, oy + (x + y) * TH / 2 - z];
    const path = pts => {
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
        ctx.closePath();
    };
    const fill = (pts, style, alpha = 1) => {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = typeof style === "number" ? css(style) : style;
        path(pts);
        ctx.fill();
        ctx.globalAlpha = 1;
    };
    const line = (a, b, style, width = 0.5, alpha = 1) => {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = typeof style === "number" ? css(style) : style;
        ctx.lineWidth = width;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
        ctx.globalAlpha = 1;
    };
    const grad = (a, b, stops) => {
        const g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
        stops.forEach(([t, c]) => g.addColorStop(t, typeof c === "number" ? css(c) : c));
        return g;
    };
    // Flächen: Wand entlang x (Fassade links, zeigt nach +y), Wand entlang y (rechts, zeigt nach +x), Rechteck auf Höhe z
    const wallY = (yy, xa, xb, za, zb) => [P(xa, yy, za), P(xb, yy, za), P(xb, yy, zb), P(xa, yy, zb)];
    const wallX = (xx, ya, yb, za, zb) => [P(xx, yb, za), P(xx, ya, za), P(xx, ya, zb), P(xx, yb, zb)];
    const rect = (x0, y0, x1, y1, z = 0) => [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)];
    // Quader mit Licht: Deckfläche, linke und rechte Seite; Verlauf zum Boden hin dunkler (Umgebungsverdeckung)
    const box = (x0, y0, x1, y1, z0, z1, color, { top = null, edges = true, ao = 0.1 } = {}) => {
        const L = lit(color, "left"), Rt = lit(color, "right");
        fill(wallY(y1, x0, x1, z0, z1), grad(P(x0, y1, z1), P(x0, y1, z0), [[0, shade(L, 1.02)], [1, shade(L, 1 - ao)]]));
        fill(wallX(x1, y0, y1, z0, z1), grad(P(x1, y1, z1), P(x1, y1, z0), [[0, shade(Rt, 1.03)], [1, shade(Rt, 1 - ao)]]));
        fill(rect(x0, y0, x1, y1, z1), top ?? lit(color, "top"));
        if (edges) {
            line(P(x0, y1, z1), P(x1, y1, z1), 0xffffff, 0.45, 0.55);
            line(P(x1, y1, z1), P(x1, y0, z1), 0xffffff, 0.4, 0.3);
            line(P(x1, y1, z0), P(x1, y1, z1), 0xffffff, 0.35, 0.35);
        }
    };
    return { ctx, P, path, fill, line, grad, wallY, wallX, rect, box };
}

// Schatten-Sammler: Körper als Grundriss + Höhe; alles in EINE Fläche, dann weich und halbtransparent auf den Boden
function shadowCaster() {
    const polys = [];
    const hullOf = points => {
        const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
        const lower = [];
        for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
        const upper = [];
        for (const q of p.reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
        return lower.slice(0, -1).concat(upper.slice(0, -1));
    };
    return {
        // Punkte im Raster mit Höhe [x, y, z]
        solid(points) {
            const flat = [];
            for (const [x, y, z] of points) {
                flat.push([x, y]);
                flat.push([x + SUN.shadowX * z, y + SUN.shadowY * z]);
            }
            polys.push(hullOf(flat));
        },
        box(x0, y0, x1, y1, z) {
            this.solid([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]);
        },
        pole(x, y, z, r = 0.03) {
            this.box(x - r, y - r, x + r, y + r, z);
        },
        // auf ein Canvas zeichnen (p = painter), weich. Alle Körper zuerst deckend in eine eigene kleine Leinwand
        // (Überlappungen dunkeln nicht nach), dann EINMAL unscharf und halbtransparent hinein.
        draw(p, res, alpha = 0.3, blur = 1.1) {
            if (!polys.length) return;
            const { ctx } = p;
            const flat = polys.map(poly => poly.map(([x, y]) => p.P(x, y, 0)));
            const xs = flat.flat().map(q => q[0]), ys = flat.flat().map(q => q[1]);
            const m = blur * 3 + 1;
            const x0 = Math.floor(Math.min(...xs) - m), y0 = Math.floor(Math.min(...ys) - m);
            const w = Math.ceil(Math.max(...xs) + m) - x0, h = Math.ceil(Math.max(...ys) + m) - y0;
            const off = document.createElement("canvas");
            off.width = Math.ceil(w * res);
            off.height = Math.ceil(h * res);
            const o = off.getContext("2d");
            o.scale(res, res);
            o.translate(-x0, -y0);
            o.fillStyle = css(SHADOW_RGB);
            for (const poly of flat) {
                o.beginPath();
                poly.forEach((q, i) => (i ? o.lineTo(q[0], q[1]) : o.moveTo(q[0], q[1])));
                o.closePath();
                o.fill();
            }
            ctx.save();
            ctx.globalAlpha = alpha;
            soft(ctx, blur * res, () => ctx.drawImage(off, x0, y0, off.width / res, off.height / res));
            ctx.restore();
        }
    };
}

// weicher Bodenschatten (Ellipse), z. B. unter Bäumen; nach rechts versetzt
function softEllipse(ctx, x, y, rx, ry, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
    g.addColorStop(0, css(SHADOW_RGB, alpha));
    g.addColorStop(0.6, css(SHADOW_RGB, alpha * 0.75));
    g.addColorStop(1, css(SHADOW_RGB, 0));
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.translate(-x, -y);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

// Kugelige Laubmasse mit Licht von links oben
function blob(ctx, x, y, r, c) {
    const g = ctx.createRadialGradient(x - r * 0.45, y - r * 0.5, r * 0.1, x, y, r * 1.05);
    g.addColorStop(0, css(c.light));
    g.addColorStop(0.45, css(c.mid));
    g.addColorStop(1, css(c.dark));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
}

// ---------------------------------------------------------------------------
// Vegetation
// ---------------------------------------------------------------------------
const LEAVES = {
    a: { dark: 0x4f6d4a, mid: 0x6f8f5e, light: 0xa3bd83 },
    b: { dark: 0x5a6f45, mid: 0x7c9259, light: 0xb2c283 },   // olivgrün
    c: { dark: 0x47654f, mid: 0x628a68, light: 0x93b58e },   // kühler
    birch: { dark: 0x6e8a4f, mid: 0x93ad68, light: 0xc5d59a },
    pine: { dark: 0x3d5a48, mid: 0x557560, light: 0x7d9c82 },
    pine2: { dark: 0x445f45, mid: 0x5f7d57, light: 0x8ba57c },
    bush: { dark: 0x4f6a44, mid: 0x6d8a58, light: 0x9db57f },
    bush2: { dark: 0x5d6a40, mid: 0x7e8b55, light: 0xb0b97f }
};
// Ursprung je Baumtextur (Fußpunkt des Stamms, Anteil der Texturgröße)
export const SPRITE_ORIGIN = {};

function treeRound(scene, key, colors, r, trunk = 0x6e5843, birch = false) {
    const w = r * 2 + 4 + r * 1.6, h = r * 3.4 + 4;
    const bx = r + 2, by = h - 2;          // Fußpunkt
    SPRITE_ORIGIN[key] = [bx / w, by / h];
    sprite(scene, key, w, h, ctx => {
        // Schatten der Krone nach rechts, Stamm-Kontakt dunkler
        softEllipse(ctx, bx + r * 0.95, by - 0.4, r * 1.25, r * 0.5, 0.3);
        softEllipse(ctx, bx + 0.6, by, 2.4, 1.1, 0.35);
        // Stamm
        const tw = birch ? 1.5 : 1.9;
        ctx.fillStyle = css(birch ? 0xe6e2d8 : trunk);
        ctx.fillRect(bx - tw / 2, by - r * 1.4, tw, r * 1.4);
        ctx.fillStyle = css(birch ? 0x9d988c : shade(trunk, 0.7));
        ctx.fillRect(bx, by - r * 1.4, tw / 2, r * 1.4);
        if (birch) {
            ctx.fillStyle = css(0x4a4a46);
            for (let i = 0; i < 4; i++) ctx.fillRect(bx - tw / 2, by - 2 - i * r * 0.32, tw * 0.6, 0.45);
        }
        // Krone aus mehreren Ballen
        const cy = by - r * 1.85;
        const parts = birch
            ? [[0.15, 0.55, 0.62], [-0.35, 0.1, 0.6], [0.35, 0.05, 0.62], [0, -0.45, 0.6]]
            : [[0.05, 0.4, 0.72], [-0.45, 0.05, 0.66], [0.45, 0.1, 0.68], [0, -0.35, 0.74]];
        for (const [dx, dy, s] of parts) blob(ctx, bx + dx * r, cy + dy * r, r * s, colors);
        // ein paar Glanzpunkte links oben
        const rand = rng(key.length * 31 + r * 7);
        ctx.fillStyle = css(colors.light, 0.7);
        for (let i = 0; i < 7; i++) {
            const a = Math.PI * (0.9 + rand() * 0.8), d = r * (0.3 + rand() * 0.45);
            ctx.beginPath();
            ctx.arc(bx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.9, 0.9, 0, Math.PI * 2);
            ctx.fill();
        }
    });
}

function treePine(scene, key, colors, height) {
    const half = height * 0.24;
    const w = half * 2 + 4 + height * 0.8, h = height + 4;
    const bx = half + 2, by = h - 2;
    SPRITE_ORIGIN[key] = [bx / w, by / h];
    sprite(scene, key, w, h, ctx => {
        // langer, schmaler Schatten nach rechts
        soft(ctx, 0.8, () => {
            ctx.fillStyle = css(SHADOW_RGB, 0.26);
            ctx.beginPath();
            ctx.moveTo(bx - 1, by - 1.5);
            ctx.lineTo(bx + height * 0.72, by - 3.5);
            ctx.lineTo(bx + height * 0.2, by + 2.2);
            ctx.lineTo(bx - 1, by + 1.2);
            ctx.closePath();
            ctx.fill();
        });
        ctx.fillStyle = css(0x6a5541);
        ctx.fillRect(bx - 1, by - height * 0.25, 2, height * 0.25);
        const tiers = 4;
        for (let i = 0; i < tiers; i++) {
            const t = i / tiers;
            const yb = by - height * (0.16 + t * 0.62);
            const yt = yb - height * 0.36;
            const hw = half * (1 - t * 0.55);
            ctx.fillStyle = css(colors.mid);
            ctx.beginPath(); ctx.moveTo(bx, yt); ctx.lineTo(bx - hw, yb); ctx.lineTo(bx + hw, yb); ctx.closePath(); ctx.fill();
            // Sonnenseite links heller, Schattenseite rechts dunkel
            ctx.fillStyle = css(colors.light, 0.85);
            ctx.beginPath(); ctx.moveTo(bx, yt); ctx.lineTo(bx - hw, yb); ctx.lineTo(bx - hw * 0.35, yb); ctx.closePath(); ctx.fill();
            ctx.fillStyle = css(colors.dark);
            ctx.beginPath(); ctx.moveTo(bx, yt); ctx.lineTo(bx + hw * 0.15, yb); ctx.lineTo(bx + hw, yb); ctx.closePath(); ctx.fill();
            // dunkle Unterkante (Verschattung der Etage darunter)
            ctx.fillStyle = css(SHADOW_RGB, 0.18);
            ctx.fillRect(bx - hw * 0.8, yb - 0.6, hw * 1.6, 0.9);
        }
    });
}

function bush(scene, key, colors, r, n = 3) {
    const w = r * 4 + 6, h = r * 2.4 + 3;
    const bx = r * 1.6 + 2, by = h - 1.5;
    SPRITE_ORIGIN[key] = [bx / w, by / h];
    sprite(scene, key, w, h, ctx => {
        softEllipse(ctx, bx + r * 0.9, by - 0.3, r * 1.8, r * 0.6, 0.28);
        const parts = n === 3 ? [[-0.7, -0.6, 0.75], [0.65, -0.55, 0.7], [0, -0.95, 0.85]] : [[-0.4, -0.65, 0.8], [0.45, -0.75, 0.8]];
        for (const [dx, dy, s] of parts) blob(ctx, bx + dx * r, by + dy * r, r * s, colors);
    });
}

// ---------------------------------------------------------------------------
// Texturen der Karte
// ---------------------------------------------------------------------------
export const GROUND_TYPES = ["grass", "meadow", "sand", "lot", "plaza", "road", "path", "water", "water_deep", "bridge", "pier"];

// Kreis / Vieleck auf einer Leinwand (für die kleinen Partikel und Signale)
function disc(ctx, x, y, r, color, alpha = 1) {
    ctx.fillStyle = css(color, alpha);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
function polygon(ctx, points, color, alpha = 1) {
    ctx.fillStyle = css(color, alpha);
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
}

export const EDGE = 9;       // Höhe der Uferkante (Land über Wasser)
export const CLIFF = 20;     // Höhe der Felskante

export function createTextures(scene) {
    if (scene.textures.exists(SPRITES)) return;
    spriteDefs = [];
    // Ein Feld im Baumodus (Umriss / Fläche), weiß, Farbe per Tint
    sprite(scene, "cell_outline", TW, TH, ctx => {
        ctx.strokeStyle = "rgba(255,255,255,0.6)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(TW / 2, 1.5); ctx.lineTo(TW - 3, TH / 2); ctx.lineTo(TW / 2, TH - 1.5); ctx.lineTo(3, TH / 2); ctx.closePath(); ctx.stroke();
    });
    sprite(scene, "cell_fill", TW, TH, ctx => {
        ctx.fillStyle = "#fff";
        ctx.beginPath(); ctx.moveTo(TW / 2, 0); ctx.lineTo(TW, TH / 2); ctx.lineTo(TW / 2, TH); ctx.lineTo(0, TH / 2); ctx.closePath(); ctx.fill();
    });

    // Uferkanten: je nach Oberfläche Naturufer (Grasnarbe, Erde, Steine) oder Kaimauer (gepflastert)
    const banks = {
        grass: { lip: 0x8fa676, face: 0xb59c78, low: 0x8d7a5f },
        sand: { lip: 0xe0d3b2, face: 0xcdb991, low: 0xa99677 },
        quay: { lip: 0xe6e2da, face: 0xc3beb4, low: 0x9f9a91 }
    };
    for (const [name, c] of Object.entries(banks)) {
        for (const side of ["left", "right"]) {
            sprite(scene, `edge_${side}_${name}`, TW, TH + EDGE + 3, ctx => {
                const p = painter(ctx, TW / 2, 0);
                const right = side === "right";
                const face = right ? p.wallX(1, 0, 1, -EDGE, 0) : p.wallY(1, 0, 1, -EDGE, 0);
                const top = right ? p.P(1, 1, 0) : p.P(0, 1, 0), bot = right ? p.P(1, 1, -EDGE) : p.P(0, 1, -EDGE);
                const f = right ? lit(c.face, "right") : lit(c.face, "left");
                p.fill(face, p.grad(top, bot, [[0, shade(f, 1.02)], [0.75, shade(f, 0.92)], [1, lit(c.low, right ? "right" : "left")]]));
                // Fugen (Kaimauer) oder Erdschichten/Steine (Naturufer)
                const rand = rng(name.length * 17 + (right ? 3 : 0));
                if (name === "quay") {
                    for (let z = -3; z > -EDGE; z -= 3) {
                        const a = right ? p.P(1, 1, z) : p.P(0, 1, z), b = right ? p.P(1, 0, z) : p.P(1, 1, z);
                        p.line(a, b, shade(f, 0.86), 0.35, 0.8);
                    }
                } else {
                    // feine Erdschichten statt einzelner Steine (wirken sonst wie eine Punktreihe)
                    for (const z of [-3.6, -6.2]) {
                        const a = right ? p.P(1, 1, z) : p.P(0, 1, z), b = right ? p.P(1, 0, z) : p.P(1, 1, z);
                        p.line(a, b, shade(f, 0.9), 0.5, 0.5);
                    }
                    for (let i = 0; i < 3; i++) {
                        const t = 0.15 + rand() * 0.7, z = -4 - rand() * 3;
                        const q = right ? p.P(1, 1 - t, z) : p.P(t, 1, z);
                        ctx.fillStyle = css(shade(f, 0.92), 0.7);
                        ctx.beginPath(); ctx.ellipse(q[0], q[1], 1.4, 0.7, 0, 0, Math.PI * 2); ctx.fill();
                    }
                }
                // Grasnarbe / Kante oben
                const lip = right ? p.wallX(1, 0, 1, -1.4, 0) : p.wallY(1, 0, 1, -1.4, 0);
                p.fill(lip, right ? lit(c.lip, "right") : lit(c.lip, "left"));
                // nasser Fuß und Schaumlinie im Wasser
                const w0 = right ? p.P(1, 1, -EDGE) : p.P(0, 1, -EDGE), w1 = right ? p.P(1, 0, -EDGE) : p.P(1, 1, -EDGE);
                p.fill(right ? p.wallX(1, 0, 1, -EDGE, -EDGE + 1.6) : p.wallY(1, 0, 1, -EDGE, -EDGE + 1.6), 0x5f6f73, 0.35);
                p.line([w0[0], w0[1] + 0.6], [w1[0], w1[1] + 0.6], 0xf4f8f6, 0.9, 0.85);
            });
        }
    }

    // Brücke über Wasser: Deckkante und weicher Schatten auf dem Wasser
    const DECK = 3;
    sprite(scene, "deck_left", TW, TH + DECK + 8, ctx => {
        const p = painter(ctx, TW / 2, 0);
        soft(ctx, 1.5, () => p.fill([p.P(0, 1, 0), p.P(1, 1, 0), p.P(1.1, 1.1, -DECK - 6), p.P(0.1, 1.1, -DECK - 6)], css(SHADOW_RGB, 0.22)));
        p.fill(p.wallY(1, 0, 1, -DECK, 0), lit(0xd9d5cc, "left"));
    });
    sprite(scene, "deck_right", TW, TH + DECK + 8, ctx => {
        const p = painter(ctx, TW / 2, 0);
        soft(ctx, 1.5, () => p.fill([p.P(1, 0, 0), p.P(1, 1, 0), p.P(1.1, 1.1, -DECK - 6), p.P(1.1, 0.1, -DECK - 6)], css(SHADOW_RGB, 0.22)));
        p.fill(p.wallX(1, 0, 1, -DECK, 0), lit(0xd9d5cc, "right"));
    });

    // Felsen: Steinblock mit Grasnarbe, Seiten mit Kanten und Spalten. Vier Varianten (Szene wählt per Hash):
    // Spalten je Variante anders, Moos nur auf einem Teil der Blöcke und an verschiedenen Stellen.
    // "cliff_bare" ohne Moos ist die Vorlage für das Modell (Moosflecken wirkten dort wie Noppen)
    const cliff = variant => ctx => {
        const p = painter(ctx, TW / 2, 0);
        const stone = 0xb9b2a5;
        p.fill(p.wallY(1, 0, 1, -CLIFF, 0), p.grad(p.P(0, 1, 0), p.P(0, 1, -CLIFF), [[0, lit(stone, "left")], [1, shade(lit(stone, "left"), 0.85)]]));
        p.fill(p.wallX(1, 0, 1, -CLIFF, 0), p.grad(p.P(1, 1, 0), p.P(1, 1, -CLIFF), [[0, lit(stone, "right")], [1, shade(lit(stone, "right"), 0.85)]]));
        // Spalten nur am bemalten Felsen: am weißen Modell standen sie an jeder Kante gleich da (Stempelmuster)
        const rand = rng(77 + Math.max(0, variant) * 31);
        for (let i = 0; i < (variant < 0 ? 0 : 5); i++) {
            const t = 0.1 + rand() * 0.8;
            p.line(p.P(t, 1, -3 - rand() * 4), p.P(t + 0.04, 1, -CLIFF + 2), shade(stone, 0.7), 0.5, 0.7);
            p.line(p.P(1, 1 - t, -2 - rand() * 4), p.P(1, 1 - t - 0.04, -CLIFF + 3), shade(stone, 0.55), 0.5, 0.7);
        }
        p.fill(p.rect(0, 0, 1, 1, 0), lit(0xcfc9bd, "top"));
        p.line(p.P(0, 1, 0), p.P(1, 1, 0), 0xffffff, 0.6, 0.5);
        if (variant < 0) return;
        // Moos: unregelmäßiger Saum aus kleinen Polstern entlang einer Kante der Deckfläche (u0..u1 bzw. v0..v1
        // im Feld), kein runder Fleck: Kreise wiederholen sich an der Küste sonst als Punktraster
        const mr = rng(131 + variant * 57);
        const moss = (from, to, n) => {
            for (let i = 0; i < n; i++) {
                const t = i / Math.max(1, n - 1);
                const u = from[0] + (to[0] - from[0]) * t + (mr() - 0.5) * 0.08;
                const v = from[1] + (to[1] - from[1]) * t + (mr() - 0.5) * 0.08;
                const [x, y] = p.P(u, v, 0);
                const rx = 2 + mr() * 2.6;
                ctx.fillStyle = css(mr() < 0.6 ? 0x93ab78 : 0x87a06d, 0.95);
                ctx.beginPath(); ctx.ellipse(x, y, rx, rx * 0.5, 0, 0, Math.PI * 2); ctx.fill();
                if (mr() < 0.5) {
                    ctx.fillStyle = css(0xa9bf8c);
                    ctx.beginPath(); ctx.ellipse(x - rx * 0.25, y - rx * 0.12, rx * 0.5, rx * 0.22, 0, 0, Math.PI * 2); ctx.fill();
                }
            }
        };
        // Gras an der Vorderkante (kurze Halme über die Kante)
        const grass = (u0, u1) => {
            const r = rng(91 + variant * 7);
            ctx.strokeStyle = css(0x7f9963);
            ctx.lineWidth = 0.5;
            for (let u = u0; u < u1; u += 0.05 + r() * 0.04) {
                const [x, y] = p.P(u, 1, 0);
                ctx.beginPath(); ctx.moveTo(x, y + 0.6); ctx.lineTo(x + (r() - 0.5) * 1.2, y - 1 - r() * 1.4); ctx.stroke();
            }
        };
        if (variant === 1) { moss([0.12, 0.86], [0.5, 0.9], 5); grass(0.1, 0.45); }
        else if (variant === 2) { moss([0.9, 0.35], [0.88, 0.8], 5); grass(0.6, 0.95); }
        else if (variant === 3) moss([0.15, 0.2], [0.42, 0.12], 4);
    };
    for (let v = 0; v < 4; v++) sprite(scene, `cliff_${v}`, TW, TH + CLIFF, cliff(v));
    sprite(scene, "cliff_bare", TW, TH + CLIFF, cliff(-1));

    // Bäume und Büsche
    treeRound(scene, "tree_round_a", LEAVES.a, 9.5);
    treeRound(scene, "tree_round_b", LEAVES.b, 8);
    treeRound(scene, "tree_round_c", LEAVES.c, 11);
    treeRound(scene, "tree_birch", LEAVES.birch, 7.5, 0xe6e2d8, true);
    treePine(scene, "tree_pine_a", LEAVES.pine, 40);
    treePine(scene, "tree_pine_b", LEAVES.pine2, 32);
    bush(scene, "bush_a", LEAVES.bush, 4.2, 3);
    bush(scene, "bush_b", LEAVES.bush2, 3.6, 2);
    bush(scene, "bush_c", LEAVES.a, 5, 3);
    // Grasbüschel
    SPRITE_ORIGIN.tuft = [0.4, 0.9];
    sprite(scene, "tuft", 12, 8, ctx => {
        ctx.strokeStyle = css(0x6f8a58);
        ctx.lineWidth = 0.6;
        const rand = rng(3);
        for (let i = 0; i < 9; i++) {
            const x = 3 + rand() * 4;
            ctx.beginPath(); ctx.moveTo(x, 7.2); ctx.lineTo(x + (rand() - 0.5) * 4, 2 + rand() * 3); ctx.stroke();
        }
        ctx.strokeStyle = css(0xa4bb84);
        for (let i = 0; i < 5; i++) {
            const x = 3 + rand() * 4;
            ctx.beginPath(); ctx.moveTo(x, 7.2); ctx.lineTo(x - 1 - rand() * 2, 3 + rand() * 2); ctx.stroke();
        }
    });

    SPRITE_ORIGIN.boulder = [0.42, 0.8];
    sprite(scene, "boulder", 26, 16, ctx => {
        softEllipse(ctx, 15, 12.5, 10, 3, 0.3);
        const g = ctx.createRadialGradient(8, 6, 1, 11, 9, 10);
        g.addColorStop(0, css(0xd5d0c6)); g.addColorStop(0.6, css(0xaaa497)); g.addColorStop(1, css(0x7f7a70));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(11, 9, 9, 5.8, -0.15, 0, Math.PI * 2); ctx.fill();
    });
    sprite(scene, "flowers", TW, TH, ctx => {
        const random = rng(5);
        const colors = [0xf6f3ea, 0xe3c46e, 0xd68f88, 0xf6f3ea, 0xb39bc8];
        for (let i = 0; i < 26; i++) {
            let u, v;
            do { u = random() * 2 - 1; v = random() * 2 - 1; } while (Math.abs(u) + Math.abs(v) > 0.75);
            const x = TW / 2 + u * TW / 2, y = TH / 2 + v * TH / 2;
            ctx.fillStyle = css(0x6f8a58);
            ctx.fillRect(x - 0.2, y, 0.4, 1.6);
            ctx.fillStyle = css(colors[i % colors.length]);
            ctx.beginPath(); ctx.arc(x, y, 0.95, 0, Math.PI * 2); ctx.fill();
        }
    });

    // Laterne: schlanker Mast mit Ausleger, ca. 6 m. Tagsüber aus, nachts mit Lichtkegel.
    const lamp = on => ctx => {
        const bx = 4, by = 29;
        soft(ctx, 0.5, () => {
            ctx.strokeStyle = css(SHADOW_RGB, 0.28);
            ctx.lineWidth = 1.1;
            ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 24, by - 4); ctx.stroke();
        });
        softEllipse(ctx, bx + 0.5, by, 2, 0.9, 0.35);
        ctx.fillStyle = css(0x7d838b);
        ctx.fillRect(bx - 0.65, by - 24, 1.3, 24);
        ctx.fillStyle = css(0x5b6068);
        ctx.fillRect(bx, by - 24, 0.65, 24);
        ctx.fillRect(bx - 1, by - 2.5, 2, 2.5);
        // Ausleger und Leuchte
        ctx.fillStyle = css(0x6d727a);
        ctx.fillRect(bx - 0.6, by - 24.5, 4.5, 1);
        ctx.fillStyle = css(0x50555d);
        ctx.fillRect(bx + 2.2, by - 24.8, 3.6, 1.8);
        ctx.fillStyle = css(on ? 0xffe7a3 : 0xe4e2dc);
        ctx.fillRect(bx + 2.5, by - 23.1, 3, 0.8);
    };
    SPRITE_ORIGIN.lamp = SPRITE_ORIGIN.lamp_on = [4 / 32, 29 / 31];
    sprite(scene, "lamp", 32, 31, lamp(false));
    sprite(scene, "lamp_on", 32, 31, lamp(true));
    // Lichtkegel nachts: weiche Scheibe aus übereinanderliegenden Kreisen (additiv gezeichnet)
    sprite(scene, "glow", 64, 64, ctx => {
        for (let i = 12; i > 0; i--) disc(ctx, 32, 32, i * 2.6, 0xffd76a, 0.05);
    });
    // Bank mit Lehne
    SPRITE_ORIGIN.bench = [0.42, 0.78];
    sprite(scene, "bench", 22, 14, ctx => {
        const p = painter(ctx, 9, 1);
        const sc = shadowCaster();
        sc.box(0.05, 0.1, 0.3, 0.2, 4);
        sc.draw(p, R, 0.25, 0.4);
        p.box(0.06, 0.1, 0.3, 0.13, 0, 5, 0xa98563, { edges: false });
        p.box(0.06, 0.13, 0.3, 0.21, 2.6, 3.2, 0xc29a70, { edges: false });
        p.fill(p.wallY(0.21, 0.07, 0.09, 0, 2.6), 0x4d5056);
        p.fill(p.wallY(0.21, 0.27, 0.29, 0, 2.6), 0x4d5056);
    });
    sprite(scene, "fountain", TW, TH + 16, ctx => {
        const cx = TW / 2, cy = TH / 2 + 6;
        softEllipse(ctx, cx + 6, cy + 3, 24, 11, 0.25);
        ctx.fillStyle = css(lit(0xd9d4ca, "right"));
        ctx.beginPath(); ctx.ellipse(cx, cy + 1.5, 22, 11, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = css(0xefece6);
        ctx.beginPath(); ctx.ellipse(cx, cy, 22, 11, 0, 0, Math.PI * 2); ctx.fill();
        const g = ctx.createRadialGradient(cx - 4, cy - 2, 1, cx, cy, 18);
        g.addColorStop(0, css(0xbfe0e2)); g.addColorStop(1, css(0x7fb0bf));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(cx, cy, 18, 8.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = css(0xd6d1c7);
        ctx.fillRect(cx - 1.8, cy - 13, 3.6, 13);
        ctx.fillStyle = css(0xeef4f2);
        ctx.beginPath(); ctx.arc(cx, cy - 14, 3.6, 0, Math.PI * 2); ctx.fill();
    });
    sprite(scene, "drop", 4, 4, ctx => disc(ctx, 2, 2, 1.6, 0xdbe8ec));
    sprite(scene, "chip", 5, 4, ctx => polygon(ctx, [[0.4, 1.2], [4.6, 0.3], [4.2, 3.4], [0.8, 3.7]], 0xffffff));
    sprite(scene, "puff", 16, 16, ctx => {
        for (let i = 4; i >= 1; i--) disc(ctx, 8, 8, 2 + i * 1.5, 0xe9e6df, 0.2);
    });
    sprite(scene, "stake", 8, 14, ctx => {
        ctx.fillStyle = css(0xa3865f);
        ctx.fillRect(2.5, 3, 1.5, 11);
        polygon(ctx, [[4, 1], [4, 6], [8, 3.5]], 0xc27a4a);
    });
    // Vermessungspflock an den Ecken der Baugrundstücke (weiß-rot, klein)
    SPRITE_ORIGIN.stake_plot = [2 / 14, 9 / 10];
    sprite(scene, "stake_plot", 14, 10, ctx => {
        ctx.strokeStyle = css(SHADOW_RGB, 0.25);
        ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(2, 9); ctx.lineTo(9, 8); ctx.stroke();
        ctx.fillStyle = css(0xf1eee8); ctx.fillRect(1.4, 3, 1.2, 6);
        ctx.fillStyle = css(0xc4675a); ctx.fillRect(1.4, 3, 1.2, 1.6);
        ctx.fillStyle = css(0xbab4aa); ctx.fillRect(2, 3, 0.6, 6);
    });
    sprite(scene, "signal", 8, 22, ctx => {
        ctx.fillStyle = css(0x4a5058);
        ctx.fillRect(3, 8, 2, 14);
        ctx.fillRect(1, 0, 6, 10);
        disc(ctx, 4, 2.5, 1.3, 0xb85a5a);
        disc(ctx, 4, 5, 1.3, 0xbfa25a);
        disc(ctx, 4, 7.5, 1.3, 0x6fae84);
    });
    sprite(scene, "alarm", 12, 12, ctx => {
        disc(ctx, 6, 6, 5, 0xc0504d);
        disc(ctx, 4.5, 4.5, 1.6, 0xffffff, 0.6);
    });
    sprite(scene, "flagcloth", 16, 10, ctx => {
        ctx.fillStyle = css(0x4f6f9e); ctx.fillRect(0, 0, 16, 10);
        ctx.fillStyle = css(0xf3f1ec); ctx.fillRect(0, 4, 16, 2);
    });
    // Holzkiste (Reaktion "materials"): kleiner Quader im Licht von links, Latten auf den Seiten
    sprite(scene, "crate", 14, 14, ctx => {
        const p = painter(ctx, 7, 10);
        p.box(-0.08, -0.08, 0.08, 0.08, 0, 7, 0xc99d6a, { edges: true, ao: 0.08 });
        p.line(p.P(-0.08, 0.08, 3.5), p.P(0.08, 0.08, 3.5), shade(lit(0xc99d6a, "left"), 0.8), 0.5, 0.9);
        p.line(p.P(0.08, 0.08, 3.5), p.P(0.08, -0.08, 3.5), shade(lit(0xc99d6a, "right"), 0.8), 0.5, 0.9);
    });
    sprite(scene, "coin", 10, 10, ctx => {
        disc(ctx, 5, 5, 4.5, 0xb99a52);
        disc(ctx, 4.3, 4.3, 2.5, 0xd3b878);
    });

    // Bürger, 6 Varianten, Schatten nach rechts. Gezeichnet gut 10 px hoch, die Szene stellt sie mit CITIZEN_SCALE
    // dar: etwa 7,6 px = 1,75 m (ein Geschoss = 13 px), 0,8 einer Haustür und gut 1,1 Autohöhen.
    const shirts = [0x5f7896, 0xb0715f, 0x6c8466, 0xc9a24f, 0x7a6a86, 0xe6e1d6];
    const pants = [0x3f4856, 0x4a4f57, 0x6b5a48, 0x39414d, 0x55606e, 0x4a5563];
    const skins = [0xf1c9a0, 0xe0ac79, 0xc68642, 0x8d5524, 0xf6dcc0, 0xd9a066];
    const hair = [0x3b2f28, 0x6b4a2f, 0x1f1d1c, 0xb48a4e, 0x2b2522, 0x8a8178];
    SPRITE_ORIGIN.citizen = [3 / 16, 11 / 12];
    shirts.forEach((shirt, i) => {
        sprite(scene, `citizen_${i}`, 16, 12, ctx => {
            const bx = 3, by = 11;
            soft(ctx, 0.35, () => {
                ctx.strokeStyle = css(SHADOW_RGB, 0.3);
                ctx.lineWidth = 1.6;
                ctx.lineCap = "round";
                ctx.beginPath(); ctx.moveTo(bx + 0.5, by); ctx.lineTo(bx + 8, by - 1.2); ctx.stroke();
            });
            ctx.fillStyle = css(pants[i]);
            ctx.fillRect(bx - 1.1, by - 4, 0.95, 4);
            ctx.fillRect(bx + 0.15, by - 4, 0.95, 4);
            ctx.fillStyle = css(shirt);
            ctx.beginPath(); ctx.roundRect?.(bx - 1.4, by - 7.6, 2.8, 4, 0.8); if (!ctx.roundRect) ctx.rect(bx - 1.4, by - 7.6, 2.8, 4); ctx.fill();
            ctx.fillStyle = css(shade(shirt, 0.72));
            ctx.fillRect(bx + 0.4, by - 7.3, 1, 3.6);
            ctx.fillStyle = css(skins[i]);
            ctx.beginPath(); ctx.arc(bx, by - 8.9, 1.25, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = css(hair[i]);
            ctx.beginPath(); ctx.arc(bx, by - 9.3, 1.25, Math.PI, 0); ctx.fill();
        });
    });

    // Autos (geparkt und fahrend), entlang x oder y, 4 Farben; Licht von links wie alles andere (nicht gespiegelt)
    CAR_COLORS.forEach((c, i) => {
        carTexture(scene, `car_${i}_x`, c, "x");
        carTexture(scene, `car_${i}_y`, c, "y");
        carTexture(scene, `car_${i}_xn`, c, "x", -1);
        carTexture(scene, `car_${i}_yp`, c, "y", 1);
    });

    // Radfahrer: Rad mit Fahrer im Stil der Bürger (gleicher Maßstab, CITIZEN_SCALE), 4 Varianten × 4 Richtungen
    SPRITE_ORIGIN.bike = [BIKE_OX / BIKE_W, BIKE_OY / BIKE_H];
    for (let i = 0; i < BIKE_VARIANTS; i++) {
        for (let d = 0; d < 4; d++) sprite(scene, `bike_${i}_${d}`, BIKE_W, BIKE_H, ctx => drawBike(ctx, i, d));
    }
    // Scheinwerferlicht nachts: weicher, warmer Fleck auf der Fahrbahn vor dem Auto (additiv), entlang x bzw. y
    for (const axis of ["x", "y"]) {
        sprite(scene, `beam_${axis}`, BEAM_W, BEAM_H, ctx => {
            const ux = axis === "x" ? 1 : -1;
            // Einheitskreis -> Ellipse auf dem Boden: lange Achse entlang der Fahrtrichtung
            ctx.setTransform(ctx.getTransform().multiply(new DOMMatrix([ux * TW / 2 * 0.2, TH / 2 * 0.2, -ux * TW / 2 * 0.075, TH / 2 * 0.075, BEAM_W / 2, BEAM_H / 2])));
            const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
            g.addColorStop(0, "rgba(255,226,160,0.9)");
            g.addColorStop(0.55, "rgba(255,214,140,0.45)");
            g.addColorStop(1, "rgba(255,206,130,0)");
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
        });
    }

    buildSpriteAtlas(scene, spriteDefs);
    spriteDefs = null;
}

// Auto, Mittelpunkt = Ursprung. dir "x": Längsachse entlang x. facing: Richtung der Front entlang der Achse
// (Standard wie bisher: "x" fährt nach +x, "y" nach -y). Sichtbar ist nur die Stirnseite bei +x bzw. +y:
// dort Scheinwerfer, wenn die Front dorthin zeigt, sonst Rücklichter.
function carTexture(scene, key, color, dir, facing = dir === "x" ? 1 : -1) {
    const w = 46, h = 28;
    const ox = 18, oy = 16;        // Rasterpunkt (0,0) = Mitte des Autos
    SPRITE_ORIGIN[key] = [ox / w, oy / h];
    sprite(scene, key, w, h, ctx => {
        const p = painter(ctx, ox, oy);
        const L = 0.23, W = 0.09;
        const [x0, x1, y0, y1] = dir === "x" ? [-L, L, -W, W] : [-W, W, -L, L];
        const sc = shadowCaster();
        sc.box(x0, y0, x1, y1, 6);
        sc.draw(p, RB, 0.32, 0.6);
        // Räder
        const wheel = (x, y) => p.fill(p.rect(x - 0.035, y - 0.012, x + 0.035, y + 0.012, 0.3), 0x2c2f33);
        if (dir === "x") { wheel(x0 + 0.08, y1); wheel(x1 - 0.08, y1); } else { wheel(x1, y1 - 0.08); wheel(x1, y0 + 0.08); }
        p.box(x0, y0, x1, y1, 1.2, 4.2, color, { edges: false, ao: 0.05 });
        // Kabine (etwas zum Heck hin, die Motorhaube ist länger)
        const back = facing > 0 ? 0.12 : 0.1, front = facing > 0 ? 0.1 : 0.12;
        const [cx0, cx1, cy0, cy1] = dir === "x" ? [x0 + back, x1 - front, y0 + 0.012, y1 - 0.012] : [x0 + 0.012, x1 - 0.012, y0 + 0.12, y1 - 0.1];
        const glass = 0x4f6070;
        p.fill(p.wallY(cy1, cx0, cx1, 4.2, 7), lit(glass, "left"));
        p.fill(p.wallX(cx1, cy0, cy1, 4.2, 7), lit(glass, "right"));
        p.fill(p.rect(cx0, cy0, cx1, cy1, 7), lit(color, "top"));
        p.line(p.P(cx0, cy1, 7), p.P(cx1, cy1, 7), 0xffffff, 0.35, 0.6);
        // Scheinwerfer (Front sichtbar) bzw. Rücklicht (Heck sichtbar) an der sichtbaren Stirnseite
        const lamp = facing > 0 ? 0xf5eccf : 0xc65b52;
        if (dir === "x") p.fill(p.wallX(x1, y0 + 0.01, y1 - 0.01, 2.6, 3.4), lamp);
        else p.fill(p.wallY(y1, x0 + 0.01, x1 - 0.01, 2.6, 3.4), lamp);
    }, RB);
}

// ---------------------------------------------------------------------------
// Radfahrer, gezeichnet im Maßstab der Bürger (die Szene stellt beide mit CITIZEN_SCALE dar). Fahrtrichtung d:
// 0 = +x (zum Betrachter, rechts unten), 1 = +y (links unten), 2 = -x, 3 = -y (vom Betrachter weg).
// Fußpunkt (Mitte zwischen den Rädern am Boden) = Ursprung. Rahmen und Fahrer als feine Linien, Licht von links.
// ---------------------------------------------------------------------------
const BIKE_W = 22, BIKE_H = 16, BIKE_OX = 9, BIKE_OY = 14;
const BEAM_W = 30, BEAM_H = 16;
const BIKE_FRAMES = [0x4a5a6e, 0x7a4a44, 0x4f6a55, 0x3a3d42];
const BIKE_SHIRTS = [0xb0715f, 0x5f7896, 0xc9a24f, 0xe6e1d6];
const BIKE_PANTS = [0x3f4856, 0x55606e, 0x4a4f57, 0x6b5a48];
const BIKE_SKIN = [0xe0ac79, 0xf1c9a0, 0x8d5524, 0xf6dcc0];
const BIKE_HAIR = [0x3b2f28, 0xb48a4e, 0x1f1d1c, 0x6b4a2f];
function drawBike(ctx, variant, d) {
    const K = TW / 2 / 0.75;                       // Bürger-Maßstab: Raster -> Bildpunkte
    const along = d % 2 === 0, sign = d < 2 ? 1 : -1;
    // Punkt im Raster: a = entlang der Fahrtrichtung (Felder), c = quer (Felder), z = Höhe (Bildpunkte)
    const P = (a, c, z) => {
        const u = along ? a * sign : -c * sign, v = along ? c * sign : a * sign;
        return [BIKE_OX + (u - v) * K, BIKE_OY + (u + v) * K / 2 - z];
    };
    const ln = (pts, color, width, alpha = 1) => {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = css(color);
        ctx.lineWidth = width;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
        ctx.stroke();
        ctx.globalAlpha = 1;
    };
    const R = 2.1, hub = 0.055, wr = 0.034;
    const frame = BIKE_FRAMES[variant], shirt = BIKE_SHIRTS[variant], pants = BIKE_PANTS[variant];
    // weicher Schatten nach rechts (wie bei den Bürgern)
    soft(ctx, 0.35, () => {
        ctx.strokeStyle = css(SHADOW_RGB, 0.28);
        ctx.lineWidth = 1.6;
        ctx.lineCap = "round";
        const a = P(-hub, 0, 0), b = P(hub, 0, 0);
        ctx.beginPath(); ctx.moveTo(Math.min(a[0], b[0]) + 0.5, BIKE_OY); ctx.lineTo(Math.max(a[0], b[0]) + 7, BIKE_OY - 1.1); ctx.stroke();
    });
    const wheel = ac => {
        const pts = [];
        for (let k = 0; k <= 16; k++) { const t = k / 16 * Math.PI * 2; pts.push(P(ac + Math.cos(t) * wr, 0, R + Math.sin(t) * R)); }
        ln(pts, 0x2c2f33, 0.55);
    };
    wheel(-hub);
    wheel(hub);
    const seat = P(-0.022, 0, 5.4), bb = P(0, 0, 2.5), head = P(0.04, 0, 5.6), bar = P(0.046, 0, 6.3);
    // Fahrer zuerst das abgewandte Bein (dunkler), dann Rahmen, dann der Rest
    const hip = P(-0.016, 0, 5.9), shoulder = P(0.012, 0, 9.0);
    ln([hip, P(0.012, -0.01, 4.3), P(0.004, -0.012, 2.4)], shade(pants, 0.78), 1.0);
    ln([P(-hub, 0, R), seat, bb, P(-hub, 0, R)], frame, 0.6);
    ln([bb, head, P(hub, 0, R)], frame, 0.6);
    ln([seat, head], frame, 0.6);
    ln([P(0.046, -0.018, 6.3), P(0.046, 0.018, 6.3)], 0x2c2f33, 0.55);
    ln([hip, P(0.018, 0.01, 4.4), P(-0.004, 0.012, 2.8)], pants, 1.05);
    // Oberkörper leicht nach vorn geneigt, Arm zum Lenker
    ln([hip, shoulder], shirt, 2.2);
    ln([P(0.006, 0, 8.8), bar], shade(shirt, 0.82), 0.8);
    // Kopf: zum Betrachter (d = 0, 1) Gesicht mit Haaransatz, vom Betrachter weg Hinterkopf
    const h = P(0.02, 0, 10.4);
    ctx.fillStyle = css(BIKE_SKIN[variant]);
    ctx.beginPath(); ctx.arc(h[0], h[1], 1.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = css(BIKE_HAIR[variant]);
    ctx.beginPath();
    if (d < 2) ctx.arc(h[0], h[1] - 0.35, 1.2, Math.PI, 0);
    else ctx.arc(h[0], h[1] - 0.1, 1.25, 0, Math.PI * 2);
    ctx.fill();
}

// ---------------------------------------------------------------------------
// Wasserfall über ein ganzes Feldstück (w × h Felder in der Felskante): Wasserfläche oben, die zur Vorderkante hin
// schneller und heller wird, eine deckende Wasserwand die Felskante hinab (Licht wie die linke Felswand) und ein
// Schaumband unten. WATERFALL_FRAMES Ausschnitte mit versetzten Strähnen (die Szene schaltet sie weiter).
// Dazu "<key>_model": dasselbe als weißes Modell (gesperrter Bezirk). Ursprung = obere Ecke des Feldstücks.
// ---------------------------------------------------------------------------
export const WATERFALL_FRAMES = 3;
const WATERFALL_RES = Math.min(R, 2);    // feine Strähnen brauchen keine volle Auflösung (Speicher: Ausschnitte × Modell)
export function waterfallTexture(scene, w, h) {
    const key = `waterfall_${w}x${h}`;
    const pad = 4, foam = 9;
    const width = (w + h) * TW / 2 + pad * 2;
    const height = (w + h) * TH / 2 + CLIFF + foam + pad;
    const ox = h * TW / 2 + pad, oy = pad;
    if (!scene.textures.exists(key)) {
        const fw = Math.ceil(width * WATERFALL_RES), fh = Math.ceil(height * WATERFALL_RES);
        const canvas = document.createElement("canvas");
        canvas.width = fw * WATERFALL_FRAMES;
        canvas.height = fh;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        for (let f = 0; f < WATERFALL_FRAMES; f++) {
            ctx.save();
            ctx.beginPath(); ctx.rect(f * fw, 0, fw, fh); ctx.clip();
            ctx.translate(f * fw, 0);
            ctx.scale(WATERFALL_RES, WATERFALL_RES);
            drawWaterfall(painter(ctx, ox, oy), w, h, f / WATERFALL_FRAMES);
            ctx.restore();
        }
        const image = ctx.getImageData(0, 0, canvas.width, fh);
        const model = new Uint8ClampedArray(image.data);
        toModel(model, false);
        const modelCanvas = document.createElement("canvas");
        modelCanvas.width = canvas.width;
        modelCanvas.height = fh;
        modelCanvas.getContext("2d").putImageData(new ImageData(model, canvas.width, fh), 0, 0);
        const tex = scene.textures.addCanvas(key, canvas);
        const mtex = scene.textures.addCanvas(modelKey(key), modelCanvas);
        for (let f = 0; f < WATERFALL_FRAMES; f++) {
            tex.add(`f${f}`, 0, f * fw, 0, fw, fh);
            mtex.add(`f${f}`, 0, f * fw, 0, fw, fh);
        }
    }
    return { key, originX: ox / width, originY: oy / height, scale: 1 / WATERFALL_RES };
}

function drawWaterfall(p, w, h, phase) {
    const { P, fill, grad, line, rect, wallY, ctx } = p;
    const water = 0x8fb9c6, light = 0xd6e8ec, deep = 0x6f9fb0;
    // Wasserfläche oben: dunkler hinten, zur Kante hin hell (Wasser wird schneller); Verlauf quer zur Kante
    fill(rect(0, 0, w, h, 0), grad(P(w / 2, 0, 0), P(w / 2, h, 0), [[0, lit(deep, "top")], [0.6, lit(water, "top")], [1, lit(light, "top")]]));
    const rand = rng(w * 7 + h * 13);
    for (let i = 0; i < 9 * w; i++) {
        const u = 0.06 + rand() * (w - 0.12), v0 = rand() * h * 0.6;
        line(P(u, v0, 0), P(u + 0.02, Math.min(h, v0 + 0.35 + rand() * 0.5), 0), 0xf2f7f8, 0.45, 0.45);
    }
    // Wasserwand: deckend, Licht wie die linke Felswand, oben hell (Abriss), unten Gischt
    const face = wallY(h, 0, w, -CLIFF, 0);
    const L = c => lit(c, "left");
    fill(face, grad(P(0, h, 0), P(0, h, -CLIFF), [[0, L(0xe6f0f2)], [0.18, L(0xa9cbd4)], [0.7, L(0x93bcc8)], [1, L(0xcfe3e8)]]));
    // fallende Strähnen: gestrichelt, die Phase verschiebt die Striche nach unten
    ctx.save();
    ctx.lineCap = "round";
    const r2 = rng(w * 3 + 5);
    for (let i = 0; i < 14 * w; i++) {
        const u = 0.03 + r2() * (w - 0.06);
        const dash = 2.6 + r2() * 2.2, gap = 1.6 + r2() * 2;
        ctx.setLineDash([dash, gap]);
        ctx.lineDashOffset = -(phase + r2()) * (dash + gap);
        ctx.strokeStyle = css(r2() < 0.5 ? 0xf4f9fa : 0x7fa9b8, 0.55);
        ctx.lineWidth = 0.4 + r2() * 0.35;
        const a = P(u, h, -0.8), b = P(u, h, -CLIFF + 1);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    ctx.restore();
    // Abrisskante oben
    line(P(0, h, 0), P(w, h, 0), 0xffffff, 0.8, 0.8);
    // Schaumband unten: weiche, überlappende Ballen vor der Wand
    const r3 = rng(w * 11 + 3);
    for (let i = 0; i < 12 * w; i++) {
        const u = (i + 0.5) / (12 * w) * w;
        const [x, y] = P(u, h + 0.06 + r3() * 0.08, -CLIFF);
        const rx = 2.6 + r3() * 2.2, ry = rx * 0.5;
        const wobble = Math.sin((phase + u) * Math.PI * 2) * 0.6;
        ctx.fillStyle = css(0xf6fafa, 0.8);
        ctx.beginPath(); ctx.ellipse(x, y + wobble * 0.4, rx + wobble, ry, 0, 0, Math.PI * 2); ctx.fill();
    }
    line(P(0, h + 0.14, -CLIFF), P(w, h + 0.14, -CLIFF), 0xffffff, 1.1, 0.7);
}

// ---------------------------------------------------------------------------
// Umriss beim Platzieren (Fläche + gestrichelte Kante), weiß, Farbe per Tint
// ---------------------------------------------------------------------------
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
            ctx.fillStyle = "rgba(255,255,255,0.5)";
            path(0);
            ctx.fill();
        } else {
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 2.2 * R;
            ctx.setLineDash([6 * R, 4 * R]);
            path(0.06);
            ctx.stroke();
        }
        texture.refresh();
    }
    return { key, originX: ox / width, originY: oy / height };
}

// ---------------------------------------------------------------------------
// Gebäude
// ---------------------------------------------------------------------------

// Grundstück, Körper und Details je Typ. Werte in Rasterzellen (Footprint 0..w, 0..h) und Welt-Pixeln (Höhe).
// Typen ohne eigenen Eintrag bekommen einen allgemeinen Körper aus BUILDINGS (style, height).
const DESIGNS = {
    bauamt: { yard: "paved", body: [0.32, 0.28, 2.68, 2.32], floors: 3, roof: "flat", wall: 0xe6dfd1, roofColor: 0xb06c52, extra: "crane" },
    wohnhaus: { yard: "garden", body: [0.34, 0.36, 1.66, 1.36], floors: 2, roof: "gable", wall: 0xefe9de, roofColor: 0xb4544a, pitch: 17, extra: "chimney" },
    lagerhaus: { yard: "yard", body: [0.22, 0.22, 2.78, 2.0], floors: 0, height: 30, roof: "gable", wall: 0x9f7a5a, roofColor: 0x737c86, pitch: 11, extra: "warehouse" },
    stromstation: { yard: "gravel", body: [0.28, 0.3, 2.02, 2.7], floors: 0, height: 27, roof: "solar", wall: 0xd3d8dc, roofColor: 0x3f5f8f, extra: "transformers" },
    ortsschild: { yard: "verge", sign: true }
};

const FLOOR = 13;   // Geschosshöhe in Welt-Pixeln

// Allgemeiner Entwurf aus buildings.js: style "office" (Flachdach), "house" (Satteldach), "dome" (Flachdach mit
// Kuppel), "park" (kein Körper, Parkanlage), dazu ein Merkmal (accent) wie Flagge, Antenne, Tore oder Schornstein.
function designOf(code, w, h) {
    if (DESIGNS[code]) return DESIGNS[code];
    const look = BUILDINGS[code] || { wall: "#cccccc", roof: "#888888", height: 30, style: "office" };
    if (look.style === "park") return { yard: "park", park: true, body: null, height: 0, floors: 0 };
    const m = w >= 3 ? 0.32 : 0.22;
    const yard = look.accent === "logs" || look.accent === "bins" || look.accent === "stripes" ? "yard" : "paved";
    return {
        yard,
        body: [m, m, w - m, h - m],
        height: look.height, floors: Math.max(1, Math.floor((look.height - 6) / FLOOR)),
        roof: look.style === "house" ? "gable" : look.style === "dome" ? "dome" : "flat",
        wall: mix(look.wall, CARD, 0.35), roofColor: mix(look.roof, CARD, 0.1), pitch: Math.min(w, h) * 7 + 4,
        accent: look.accent || null
    };
}

// Kuppel: Radius in Rasterzellen, Höhe der Trommel und Scheitelhöhe über dem Dach (Welt-Pixel)
const DOME_DRUM = 6;
function domeOf(d) {
    const [x0, y0, x1, y1] = d.body;
    const rc = Math.min(x1 - x0, y1 - y0) * 0.31;
    const rx = rc * TW / 2 * Math.SQRT2;
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, rc, rx, ry: rx / 2, rise: rx * 0.85 };
}

// Höchster Punkt über der Traufe (für Texturgröße und Schatten)
function headroom(d) {
    let up = (d.pitch && d.roof === "gable" ? d.pitch : 0) + (d.extra === "crane" ? 40 : d.extra === "chimney" ? 8 : 10);
    if (d.roof === "dome") up = Math.max(up, 3 + DOME_DRUM + domeOf(d).rise + (d.accent === "flag" ? 30 : 6));
    if (d.accent === "antenna") up = Math.max(up, 38);
    if (d.accent === "chimney") up = Math.max(up, 42);
    if (d.accent === "flag" && d.roof !== "dome") up = Math.max(up, 34);
    if (d.park) up = 30;
    return up;
}

// Punkte für Effekte der Szene (Flaggentuch, Rauch, Blinklicht), relativ zur oberen Ecke des Footprints (Welt-Pixel)
export function buildingAnchors(code, w, h) {
    const d = designOf(code, w, h);
    const P = (x, y, z = 0) => ({ x: (x - y) * TW / 2, y: (x + y) * TH / 2 - z });
    if (!d.body) return {};
    const H = d.height ?? ((d.floors || 2) * FLOOR + 6);
    const [x0, y0, x1, y1] = d.body;
    const out = { alarm: P(x1 - 0.12, y1 - 0.12, (d.roof === "gable" ? H : H + 3) + 5) };
    if (d.roof === "dome") {
        const dm = domeOf(d);
        out.flag = P(dm.cx, dm.cy, H + 3 + DOME_DRUM + dm.rise + 26);
    } else {
        out.flag = P((x0 + x1) / 2, (y0 + y1) / 2, H + 3 + 26);
    }
    if (d.accent === "chimney") {
        const c = factoryChimney(d);
        out.smoke = P(c.x, c.y, H + c.height + 2);
    }
    return out;
}

// Liefert { key, originX, originY, scale } – Ursprung = obere Ecke des Footprints
// ghost: ohne Grundstücksfläche, damit beim Platzieren die farbige Fläche und der gestrichelte Umriss sichtbar bleiben
// model: Zahl (lift, siehe toModel) -> als helles, unbemaltes Modell gezeichnet (Ghost: kühl getönt, mit Kante)
// part: "all" (alles in einem Bild), "ground" (nur Grundstück, Schlagschatten und Kontaktschatten: liegt in der Szene
//       flach am Boden, unter Bäumen und Laternen daneben) oder "body" (Mauern, Dach, Aufbauten: wird sortiert)
// sign: { width, height } der Ortstafel (wächst mit dem Ortsnamen)
export function buildingTexture(scene, code, w, h, { ghost = false, model = null, part = "all", sign = null } = {}) {
    const d = designOf(code, w, h);
    const panel = d.sign ? signPanel(sign) : null;
    const key = `b_${code}_${w}x${h}${panel ? `_s${panel.width}x${panel.height}` : ""}${ghost ? "_ghost" : ""}${model != null ? "_model" : ""}${part !== "all" ? `_${part}` : ""}`;
    const H = d.height ?? ((d.floors || 2) * FLOOR + 6);
    const up = headroom(d);
    const shadowPad = Math.ceil((H + up) * SUN.shadowX * (TW / 2) * 1.6) + 6;
    // Ortstafel breiter als das Feld: links mehr Rand
    const pad = panel ? Math.max(6, Math.ceil(panel.width / 2 - TW / 2 + 4)) : 6;
    const top = part === "ground" ? 6 : H + up + 6;
    const width = (w + h) * TW / 2 + pad + Math.max(shadowPad, pad);
    // Boden: Schatten fallen nach rechts und etwas nach vorn, nie über die obere Ecke hinaus
    const height = (w + h) * TH / 2 + top + (part === "ground" ? 18 : pad + 4);
    const ox = h * TW / 2 + pad;
    const oy = top;
    if (!scene.textures.exists(key)) {
        const post = model == null ? null : (ctx, cw, ch) => {
            const image = ctx.getImageData(0, 0, cw, ch);
            toModel(image.data, false, model);
            if (ghost) ghostFinish(image.data, cw, ch, Math.max(1, Math.round(RB * 0.75)));
            ctx.putImageData(image, 0, 0);
        };
        canvasTexture(scene, key, width, height, ctx => drawBuilding(ctx, d, code, w, h, ox, oy, H, { ghost, part, panel }), RB, post);
    }
    return { key, originX: ox / width, originY: oy / height, scale: 1 / RB, width, height };
}

function drawBuilding(ctx, d, code, w, h, ox, oy, H, { ghost = false, part = "all", panel = null } = {}) {
    const p = painter(ctx, ox, oy);
    const { P, fill, line, grad, wallY, wallX, rect, box } = p;
    const sc = shadowCaster();
    const ground = part !== "body", body = part !== "ground";

    // 1) Grundstück
    if (ground && !ghost) drawYard(p, d.yard, w, h, code);
    if (d.sign) {
        drawSign(p, sc, panel, { ground, body });
        return;
    }
    if (d.park) {
        drawPark(p, w, h, ghost, { ground, body });
        return;
    }
    if (!d.body) return;
    const [x0, y0, x1, y1] = d.body;
    const ym = (y0 + y1) / 2;

    // 2) Schatten aller Körper (eine Fläche, weich)
    const pitch = d.roof === "gable" ? d.pitch : 0;
    if (d.roof === "gable") {
        sc.solid([[x0 - 0.1, y0 - 0.12, H], [x1 + 0.1, y0 - 0.12, H], [x1 + 0.1, y1 + 0.12, H], [x0 - 0.1, y1 + 0.12, H], [x0 - 0.1, ym, H + pitch], [x1 + 0.1, ym, H + pitch]]);
        sc.box(x0, y0, x1, y1, 1);
    } else {
        sc.box(x0, y0, x1, y1, H + 3);
    }
    extraShadows(sc, d, H);
    if (ground) sc.draw(p, RB, 0.34, 1.6);

    // 3) Kontakt-Verdeckung am Fuß der Mauern (rundum, weich)
    const ao = (a, b, nx, ny) => {
        const q = [P(a[0], a[1]), P(b[0], b[1]), P(b[0] + nx, b[1] + ny), P(a[0] + nx, a[1] + ny)];
        fill(q, grad(P(a[0], a[1]), P(a[0] + nx, a[1] + ny), [[0, css(SHADOW_RGB, 0.32)], [1, css(SHADOW_RGB, 0)]]));
    };
    const r = 0.16;
    if (ground) {
        ao([x0, y1], [x1, y1], 0, r);
        ao([x1, y0], [x1, y1], r, 0);
        ao([x0, y0], [x1, y0], 0, -r * 0.7);
        ao([x0, y0], [x0, y1], -r * 0.7, 0);
    }
    if (!body) return;

    // 4) Körper
    const wall = d.wall;
    const L = lit(wall, "left"), Rt = lit(wall, "right");
    const flat = d.roof === "flat" || d.roof === "solar" || d.roof === "dome";
    const wallTop = flat ? H + 3 : H;
    fill(wallY(y1, x0, x1, 0, wallTop), grad(P(x0, y1, wallTop), P(x0, y1, 0), [[0, shade(L, 1.03)], [0.7, L], [1, shade(L, 0.9)]]));
    fill(wallX(x1, y0, y1, 0, wallTop), grad(P(x1, y1, wallTop), P(x1, y1, 0), [[0, shade(Rt, 1.04)], [0.7, Rt], [1, shade(Rt, 0.9)]]));
    // Sockel (dunkler Streifen) und Geschossbänder
    if (code !== "lagerhaus") {
        const plinth = mix(wall, 0x6f6a62, 0.35);
        fill(wallY(y1, x0, x1, 0, 3), lit(plinth, "left"));
        fill(wallX(x1, y0, y1, 0, 3), lit(plinth, "right"));
    }
    if (d.floors >= 2 && flat && d.accent !== "glass") {
        for (let f = 1; f < d.floors; f++) {
            const z = 3 + f * FLOOR;
            fill(wallY(y1, x0, x1, z - 0.6, z + 0.4), shade(L, 1.06));
            fill(wallX(x1, y0, y1, z - 0.6, z + 0.4), shade(Rt, 1.05));
        }
    }

    // Fenster
    if (code === "lagerhaus") warehouseFacade(p, d, H);
    else if (code === "stromstation") stationFacade(p, d, H);
    else if (d.accent === "glass") glassFacade(p, d, H);
    else windowsAndDoor(p, d, H, code);

    // 5) Dach
    if (flat) flatRoof(p, d, H);
    else gableRoof(p, d, H, code);

    // Gebäudekante vorn: Lichtkante
    line(P(x1, y1, 0.5), P(x1, y1, wallTop), 0xffffff, 0.45, 0.45);

    // 6) Besonderheiten
    if (d.extra === "crane") crane(p, d, H);
    if (d.extra === "chimney") chimney(p, d, H);
    if (d.extra === "warehouse") warehouseYard(p, d, H);
    if (d.extra === "transformers") transformers(p, d, H);
    if (d.roof === "dome") dome(p, d, H);
    if (d.accent) drawAccent(p, d, H);
}

function extraShadows(sc, d, H) {
    const [x0, y0, x1, y1] = d.body;
    if (d.extra === "crane") {
        const mx = x0 + 0.5, my = y0 + 0.5;
        sc.pole(mx, my, H + 38, 0.045);
        sc.solid([[mx - 1.4, my - 0.03, H + 36], [mx + 0.55, my - 0.03, H + 36], [mx + 0.55, my + 0.03, H + 36], [mx - 1.4, my + 0.03, H + 36]]);
    }
    if (d.extra === "transformers") {
        sc.box(2.25, 0.55, 2.75, 1.0, 9);
        sc.box(2.25, 1.35, 2.75, 1.8, 9);
    }
    if (d.extra === "warehouse") {
        sc.box(0.55, 2.3, 0.95, 2.62, 6);
        sc.box(1.05, 2.35, 1.35, 2.62, 4);
        sc.box(2.05, 2.28, 2.45, 2.6, 8);
    }
    if (d.extra === "chimney") sc.box(x0 + 0.25, y0 + 0.12, x0 + 0.42, y0 + 0.26, H + d.pitch + 2);
    if (d.roof === "dome") {
        const dm = domeOf(d);
        const top = H + 3 + DOME_DRUM + dm.rise;
        const ring = [];
        for (let k = 0; k < 12; k++) {
            const a = k / 12 * Math.PI * 2;
            ring.push([dm.cx + Math.cos(a) * dm.rc, dm.cy + Math.sin(a) * dm.rc, H + 3 + DOME_DRUM + dm.rise * 0.45]);
        }
        sc.solid([...ring, [dm.cx, dm.cy, top]]);
        if (d.accent === "flag") sc.pole(dm.cx, dm.cy, top + 26, 0.02);
    }
    if (d.accent === "antenna") sc.pole((x0 + x1) / 2, (y0 + y1) / 2, H + 36, 0.03);
    if (d.accent === "chimney") {
        const c = factoryChimney(d);
        sc.box(c.x - c.r, c.y - c.r, c.x + c.r, c.y + c.r, H + c.height);
    }
}

// Fabrikschornstein: hinten links auf dem Dach
function factoryChimney(d) {
    const [x0, y0] = d.body;
    return { x: x0 + 0.55, y: y0 + 0.55, r: 0.16, height: 38 };
}

// Kuppel auf einer Trommel, Licht von links oben; "glass": Glaskuppel mit Rippen
function dome(p, d, H) {
    const { P, ctx } = p;
    const dm = domeOf(d);
    const glass = d.accent === "glass";
    const base = glass ? 0xb9cbd6 : mix(d.roofColor, CARD, 0.12);
    const z0 = H + 3, z1 = z0 + DOME_DRUM;
    const [bx, by] = P(dm.cx, dm.cy, z0);
    const ty = by - DOME_DRUM;
    const { rx, ry } = dm;
    // Trommel: Mantel zwischen unterer Hälfte der beiden Ellipsen, links hell, rechts im Schatten
    const drumColor = mix(d.wall, 0xffffff, 0.15);
    const side = ctx.createLinearGradient(bx - rx, 0, bx + rx, 0);
    side.addColorStop(0, css(lit(drumColor, "left")));
    side.addColorStop(0.45, css(lit(drumColor, "left")));
    side.addColorStop(1, css(lit(drumColor, "right")));
    ctx.fillStyle = side;
    ctx.beginPath();
    ctx.ellipse(bx, by, rx, ry, 0, 0, Math.PI);
    ctx.lineTo(bx - rx, ty);
    ctx.ellipse(bx, ty, rx, ry, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();
    // Fensterschlitze in der Trommel
    ctx.fillStyle = css(lit(0x6e8396, "left"), 0.85);
    for (let k = 1; k < 8; k++) {
        const a = Math.PI * k / 8;
        const x = bx - Math.cos(a) * rx * 0.98;
        const y = by + Math.sin(a) * ry * 0.98;
        ctx.fillRect(x - 0.5, y - DOME_DRUM + 1.4, 1, DOME_DRUM - 2.6);
    }
    // Halbkugel
    const g = ctx.createRadialGradient(bx - rx * 0.45, ty - dm.rise * 0.6, rx * 0.08, bx, ty, rx * 1.1);
    g.addColorStop(0, css(mix(lit(base, "top"), 0xffffff, 0.35)));
    g.addColorStop(0.5, css(lit(base, "left")));
    g.addColorStop(1, css(lit(base, "right")));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(bx, ty, rx, dm.rise, 0, Math.PI, Math.PI * 2);
    ctx.ellipse(bx, ty, rx, ry, 0, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    // Rippen (Längengrade): Ellipsen mit gleichem Scheitel
    ctx.strokeStyle = css(glass ? 0xe9eef2 : shade(base, 0.86), glass ? 0.8 : 0.55);
    ctx.lineWidth = glass ? 0.45 : 0.35;
    for (const t of [-0.66, -0.33, 0, 0.33, 0.66]) {
        ctx.beginPath();
        ctx.ellipse(bx + t * rx * 0.12, ty, Math.abs(rx * Math.cos(Math.asin(t))) || 0.01, dm.rise, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
    }
    if (glass) {
        for (const k of [0.35, 0.65]) {
            ctx.beginPath();
            ctx.ellipse(bx, ty - dm.rise * k, rx * Math.sqrt(1 - k * k), ry * Math.sqrt(1 - k * k), 0, 0, Math.PI);
            ctx.stroke();
        }
    }
    // Kante zur Trommel und Laterne oben
    ctx.strokeStyle = css(0xffffff, 0.6);
    ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.ellipse(bx, ty, rx, ry, 0, 0, Math.PI); ctx.stroke();
    const top = [bx, ty - dm.rise];
    ctx.fillStyle = css(lit(drumColor, "left"));
    ctx.fillRect(top[0] - 1.6, top[1] - 3.4, 2.2, 3.6);
    ctx.fillStyle = css(lit(drumColor, "right"));
    ctx.fillRect(top[0] + 0.6, top[1] - 3.4, 1, 3.6);
    ctx.fillStyle = css(shade(base, 0.8));
    ctx.beginPath(); ctx.ellipse(top[0], top[1] - 3.6, 2, 1, 0, 0, Math.PI * 2); ctx.fill();
}

// Glasfassade (Universität): Vorhangfassade mit Spiegelung, Pfosten und Geschossriegeln
function glassFacade(p, d, H) {
    const { P, fill, grad, line, wallY, wallX } = p;
    const [x0, y0, x1, y1] = d.body;
    const zt = H - 4;
    fill(wallY(y1, x0 + 0.06, x1 - 0.06, 4, zt), grad(P(x0, y1, zt), P(x0, y1, 4), [[0, lit(0xc6d6e0, "left")], [0.55, lit(0x93aabb, "left")], [1, lit(0x6f8798, "left")]]));
    fill(wallX(x1, y0 + 0.06, y1 - 0.06, 4, zt), grad(P(x1, y1, zt), P(x1, y1, 4), [[0, lit(0xa9bccb, "right")], [1, lit(0x5f7486, "right")]]));
    for (let z = 4 + FLOOR; z < zt; z += FLOOR) {
        line(P(x0 + 0.06, y1, z), P(x1 - 0.06, y1, z), 0xeef2f4, 0.6, 0.9);
        line(P(x1, y1 - 0.06, z), P(x1, y0 + 0.06, z), 0xd5dde3, 0.6, 0.8);
    }
    for (let u = x0 + 0.06; u <= x1 - 0.05; u += 0.33) line(P(u, y1, 4), P(u, y1, zt), 0xeef2f4, 0.35, 0.8);
    for (let v = y0 + 0.06; v <= y1 - 0.05; v += 0.33) line(P(x1, v, 4), P(x1, v, zt), 0xc9d2d9, 0.35, 0.7);
    // schräge Spiegelung des Himmels
    fill([P(x0 + 0.5, y1, zt), P(x0 + 1.1, y1, zt), P(x0 + 0.4, y1, 4), P(x0 + 0.1, y1, 4)], 0xffffff, 0.12);
    // Eingang mit Vordach
    const dm = (x0 + x1) / 2;
    fill(wallY(y1, dm - 0.35, dm + 0.35, 0, 11), grad(P(dm, y1, 11), P(dm, y1, 0), [[0, lit(0x9fb2c0, "left")], [1, lit(0x56697a, "left")]]));
    p.box(dm - 0.5, y1, dm + 0.5, y1 + 0.22, 12, 13.2, 0xeeebe4, { edges: false });
}

// Merkmale der übrigen Gebäudetypen (Bürgerbüro, Bank, Rathaus, Feuerwehr, ...) im Stil der Sonne von links
function drawAccent(p, d, H) {
    const { P, fill, line, grad, wallY, wallX, box, rect, ctx } = p;
    const [x0, y0, x1, y1] = d.body;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    switch (d.accent) {
        case "awning": {
            // Vordach über dem Erdgeschoss mit Schatten an der Wand
            fill(wallY(y1, x0 + 0.1, x1 - 0.1, 9.5, 13), css(SHADOW_RGB, 0.16));
            box(x0 + 0.1, y1, x1 - 0.1, y1 + 0.24, 13, 14.4, 0x6f8d72, { edges: true, ao: 0.04 });
            break;
        }
        case "columns": {
            // Säulenportikus vor der Fassade und Gebälk
            fill([P(x0 + 0.1, y1, 0), P(x1 - 0.1, y1, 0), P(x1 - 0.1, y1 + 0.3, 0), P(x0 + 0.1, y1 + 0.3, 0)], lit(0xd9d3c6, "top"));
            box(x0 + 0.08, y1, x1 - 0.08, y1 + 0.3, 0, 1.4, 0xe4ded2, { edges: false });
            const n = 6;
            for (let i = 0; i < n; i++) {
                const a = x0 + 0.24 + (x1 - x0 - 0.48) * i / (n - 1);
                box(a - 0.045, y1 + 0.14, a + 0.045, y1 + 0.23, 1.4, H - 6, 0xf6f3ec, { edges: false, ao: 0.04 });
            }
            box(x0 + 0.06, y1, x1 - 0.06, y1 + 0.3, H - 6, H - 1.5, 0xece7dc, { edges: true, ao: 0.02 });
            // Giebeldreieck
            fill([P(mx - 0.9, y1 + 0.3, H - 1.5), P(mx + 0.9, y1 + 0.3, H - 1.5), P(mx, y1 + 0.3, H + 6)], lit(0xf1ede4, "left"));
            line(P(mx - 0.9, y1 + 0.3, H - 1.5), P(mx, y1 + 0.3, H + 6), 0xffffff, 0.4, 0.7);
            break;
        }
        case "flag": {
            // Fahnenmast (Tuch legt die Szene darüber und lässt es wehen)
            const dm = domeOf(d);
            const z = d.roof === "dome" ? H + 3 + DOME_DRUM + dm.rise : H + 3;
            const cx = d.roof === "dome" ? dm.cx : mx, cy = d.roof === "dome" ? dm.cy : my;
            line(P(cx, cy, z), P(cx, cy, z + 27), 0x6a6f77, 0.8);
            line(P(cx, cy, z), P(cx, cy, z + 27), 0xffffff, 0.25, 0.5);
            break;
        }
        case "gate": {
            // Fahrzeughalle: zwei Rolltore im Erdgeschoss, darüber ein heller Sturz
            const n = 2;
            const span = (x1 - x0 - 0.3) / n;
            for (let i = 0; i < n; i++) {
                const a = x0 + 0.15 + i * span + 0.06, b = a + span - 0.12;
                fill(wallY(y1, a - 0.04, b + 0.04, 0, 18), lit(0xf1eee8, "left"));
                fill(wallY(y1, a, b, 0, 16.5), grad(P(a, y1, 16.5), P(a, y1, 0), [[0, lit(0xd9dcdf, "left")], [1, lit(0xaab0b6, "left")]]));
                for (let z = 1.6; z < 16.5; z += 1.6) line(P(a, y1, z), P(b, y1, z), lit(0x8d949b, "left"), 0.3, 0.9);
                fill(wallY(y1, a + 0.05, b - 0.05, 10.5, 13), grad(P(a, y1, 13), P(a, y1, 10.5), [[0, lit(0xb7c8d4, "left")], [1, lit(0x6e8396, "left")]]));
            }
            // Einfahrt
            fill([P(x0 + 0.15, y1, 0), P(x1 - 0.15, y1, 0), P(x1 - 0.15, y1 + 0.3, 0), P(x0 + 0.15, y1 + 0.3, 0)], 0xcfc9be);
            break;
        }
        case "antenna": {
            // Funkmast mit Parabolantenne und rotem Warnlicht
            const z = H + 3;
            box(mx - 0.1, my - 0.1, mx + 0.1, my + 0.1, z, z + 2, 0xa9aeb4, { edges: false });
            const a = P(mx, my, z + 2), b = P(mx, my, z + 36);
            line(a, b, lit(0x8a929c, "left"), 1.1);
            line([a[0] + 0.4, a[1]], [b[0] + 0.4, b[1]], lit(0x8a929c, "right"), 0.5);
            for (let k = z + 6; k < z + 34; k += 4) line(P(mx - 0.03, my, k), P(mx + 0.03, my, k + 2), 0x9aa2ab, 0.3);
            const dish = P(mx, my, z + 22);
            ctx.fillStyle = css(lit(0xe6e8ea, "left"));
            ctx.beginPath(); ctx.ellipse(dish[0] - 4.2, dish[1], 3, 5, -0.25, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = css(lit(0xb9bec4, "right"));
            ctx.beginPath(); ctx.ellipse(dish[0] - 3.1, dish[1], 1.7, 4.1, -0.25, 0, Math.PI * 2); ctx.fill();
            line([dish[0] - 4.2, dish[1]], [dish[0], dish[1]], 0x8a929c, 0.5);
            ctx.fillStyle = css(0xc0504d);
            ctx.beginPath(); ctx.arc(b[0], b[1] - 0.8, 1.2, 0, Math.PI * 2); ctx.fill();
            break;
        }
        case "balconies": {
            // Balkone je Geschoss: Platte, Glasbrüstung, Schatten darunter
            for (let f = 1; f < d.floors; f++) {
                const z = 3 + f * FLOOR;
                const n = Math.max(2, Math.round((x1 - x0) * 1.1));
                for (let i = 0; i < n; i++) {
                    const a = x0 + (x1 - x0) * (i + 0.12) / n, b = x0 + (x1 - x0) * (i + 0.88) / n;
                    fill(wallY(y1, a, b, z - 3, z), css(SHADOW_RGB, 0.12));
                    box(a, y1, b, y1 + 0.2, z, z + 0.9, 0xf4f2ee, { edges: false, ao: 0.02 });
                    fill([P(a, y1 + 0.2, z + 0.9), P(b, y1 + 0.2, z + 0.9), P(b, y1 + 0.2, z + 4.6), P(a, y1 + 0.2, z + 4.6)], 0xc7d5de, 0.55);
                    line(P(a, y1 + 0.2, z + 4.6), P(b, y1 + 0.2, z + 4.6), 0xffffff, 0.4, 0.9);
                }
                const m = Math.max(1, Math.round((y1 - y0) * 0.8));
                for (let i = 0; i < m; i++) {
                    const a = y0 + (y1 - y0) * (i + 0.15) / m, b = y0 + (y1 - y0) * (i + 0.85) / m;
                    box(x1, a, x1 + 0.18, b, z, z + 0.9, 0xe4e2dd, { edges: false, ao: 0.02 });
                    fill([P(x1 + 0.18, b, z + 0.9), P(x1 + 0.18, a, z + 0.9), P(x1 + 0.18, a, z + 4.6), P(x1 + 0.18, b, z + 4.6)], 0xa9b9c4, 0.5);
                }
            }
            break;
        }
        case "logs": {
            // Holzpolter vor der Halle: gestapelte Stämme (Stirnseiten sichtbar)
            const pile = (u, v, n) => {
                // Stammmantel nach hinten (rechts oben im Bild), davor die hellen Stirnseiten
                for (let row = 0; row < n; row++) {
                    for (let k = 0; k < n - row; k++) {
                        const c = P(u + k * 0.17 + row * 0.085, v, 2.4 + row * 4.2);
                        const back = P(u + k * 0.17 + row * 0.085, v - 0.2, 2.4 + row * 4.2);
                        ctx.strokeStyle = css(lit(0x7d5a3c, "right"));
                        ctx.lineWidth = 4.6;
                        ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(back[0], back[1]); ctx.stroke();
                        ctx.fillStyle = css(lit(0x8a6440, "left"));
                        ctx.beginPath(); ctx.ellipse(c[0], c[1], 2.5, 2.2, 0, 0, Math.PI * 2); ctx.fill();
                        ctx.fillStyle = css(0xdcc08f);
                        ctx.beginPath(); ctx.ellipse(c[0] - 0.25, c[1] - 0.15, 1.85, 1.6, 0, 0, Math.PI * 2); ctx.fill();
                    }
                }
            };
            pile(x0 + 0.05, y1 + 0.3, 3);
            pile(x0 + 0.75, y1 + 0.3, 2);
            break;
        }
        case "stripes": {
            // Warnmarkierung an der Attika, Leitkegel und Streugutsilo
            const n = 14;
            fill(wallY(y1, x0, x1, H - 5, H - 1), lit(0xf4f1ea, "left"));
            fill(wallX(x1, y0, y1, H - 5, H - 1), lit(0xf4f1ea, "right"));
            for (let i = 0; i < n; i += 2) {
                const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n;
                fill([P(a, y1, H - 5), P(b, y1, H - 5), P(b + 0.08, y1, H - 1), P(a + 0.08, y1, H - 1)], lit(0xd8772f, "left"));
                const c = y0 + (y1 - y0) * i / n, e = y0 + (y1 - y0) * (i + 1) / n;
                fill([P(x1, e, H - 5), P(x1, c, H - 5), P(x1, Math.max(y0, c - 0.08), H - 1), P(x1, e - 0.08, H - 1)], lit(0xd8772f, "right"));
            }
            for (let i = 0; i < 3; i++) {
                const c = P(x0 + 0.1 + i * 0.18, y1 + 0.14);
                ctx.fillStyle = css(lit(0xd9773a, "left"));
                ctx.beginPath(); ctx.moveTo(c[0], c[1] - 4.2); ctx.lineTo(c[0] - 1.4, c[1]); ctx.lineTo(c[0] + 1.4, c[1]); ctx.closePath(); ctx.fill();
                ctx.fillStyle = css(0xf6f3ec);
                ctx.fillRect(c[0] - 0.8, c[1] - 2.4, 1.6, 0.7);
            }
            break;
        }
        case "bins": {
            // Wertstoffcontainer vor der Halle (Farbe je Wertstoff)
            [0x5f7a9a, 0xc9a24f, 0x6c8a6c, 0x8a7665].forEach((c, i) => {
                const a = x0 + 0.05 + i * 0.42;
                box(a, y1 + 0.06, a + 0.34, y1 + 0.28, 0, 6, c, { edges: true, ao: 0.08 });
                fill(rect(a + 0.02, y1 + 0.08, a + 0.32, y1 + 0.26, 6.6), shade(lit(c, "top"), 0.9));
            });
            break;
        }
        case "chimney": {
            // Fabrik: gemauerter Schornstein hinten (Rauch kommt aus der Szene), davor ein Sheddach
            const c = factoryChimney(d);
            box(c.x - c.r, c.y - c.r, c.x + c.r, c.y + c.r, H, H + c.height, 0xa86650, { edges: true, ao: 0.12 });
            for (const z of [H + c.height - 6, H + c.height - 9]) fill(wallY(c.y + c.r, c.x - c.r, c.x + c.r, z, z + 1.6), 0xf4f1ea, 0.85);
            box(c.x - c.r - 0.02, c.y - c.r - 0.02, c.x + c.r + 0.02, c.y + c.r + 0.02, H + c.height, H + c.height + 1.2, 0x6f6a64, { edges: false });
            fill(rect(c.x - c.r + 0.03, c.y - c.r + 0.03, c.x + c.r - 0.03, c.y + c.r - 0.03, H + c.height + 1.2), 0x2f3236);
            const n = Math.max(3, Math.round((x1 - x0) / 0.9));
            const span = (x1 - x0 - 0.3) / n;
            for (let i = 0; i < n; i++) {
                const a = x0 + 0.15 + i * span, b = a + span;
                fill([P(a, y1 - 0.15, H + 3), P(b, y1 - 0.15, H + 12), P(b, y0 + 1.0, H + 12), P(a, y0 + 1.0, H + 3)], lit(0x9aa4b0, "roofFront"));
                fill([P(b, y1 - 0.15, H + 3), P(b, y1 - 0.15, H + 12), P(b, y0 + 1.0, H + 12), P(b, y0 + 1.0, H + 3)], grad(P(b, y1, H + 12), P(b, y1, H + 3), [[0, lit(0xb7c8d4, "right")], [1, lit(0x7a8fa0, "right")]]));
                fill([P(a, y1 - 0.15, H + 3), P(b, y1 - 0.15, H + 3), P(b, y1 - 0.15, H + 12)], lit(0x8f98a3, "left"));
                line(P(a, y1 - 0.15, H + 3), P(b, y1 - 0.15, H + 12), 0xffffff, 0.4, 0.6);
            }
            break;
        }
        case "cross": {
            // Krankenhaus: rotes Kreuz an der Fassade, Hubschrauberlandeplatz auf dem Dach
            const c = P(x0 + 0.5, y1, H - 10);
            ctx.fillStyle = css(0xffffff);
            ctx.fillRect(c[0] - 7, c[1] - 7, 14, 14);
            ctx.fillStyle = css(0xb0504d);
            ctx.fillRect(c[0] - 5.4, c[1] - 1.8, 10.8, 3.6);
            ctx.fillRect(c[0] - 1.8, c[1] - 5.4, 3.6, 10.8);
            const h = P(mx + 0.2, my + 0.2, H);
            ctx.fillStyle = css(0x8e959c);
            ctx.beginPath(); ctx.ellipse(h[0], h[1], 18, 9, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = css(0xf6f3ec);
            ctx.lineWidth = 0.9;
            ctx.beginPath(); ctx.ellipse(h[0], h[1], 15, 7.5, 0, 0, Math.PI * 2); ctx.stroke();
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(h[0] - 4, h[1] - 2.4); ctx.lineTo(h[0] - 4, h[1] + 2.4);
            ctx.moveTo(h[0] + 4, h[1] - 2.4); ctx.lineTo(h[0] + 4, h[1] + 2.4);
            ctx.moveTo(h[0] - 4, h[1]); ctx.lineTo(h[0] + 4, h[1]);
            ctx.stroke();
            break;
        }
        case "clock": {
            // Schuluhr im Giebel (rechte Seite)
            const rh = d.roof === "gable" ? d.pitch : 0;
            const c = P(x1, my, H + rh * 0.42);
            ctx.fillStyle = css(lit(0x5c616a, "right"));
            ctx.beginPath(); ctx.ellipse(c[0], c[1], 3.6, 4, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = css(0xf6f3ec);
            ctx.beginPath(); ctx.ellipse(c[0], c[1], 3, 3.4, 0, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = css(0x3d434c);
            ctx.lineWidth = 0.55;
            ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(c[0], c[1] - 2.4); ctx.moveTo(c[0], c[1]); ctx.lineTo(c[0] + 1.7, c[1] + 0.8); ctx.stroke();
            break;
        }
        default:
            break;
    }
}

// Stadtpark: Rasen mit Mähstreifen, Kieswege, Teich, Blumenrondell, Bänke und Bäume (alle mit Sonne von links).
// ground: alles Flache (Wege, Rondell, Teich, Baumschatten), body: Hecken, Bänke, Bäume
function drawPark(p, w, h, ghost, { ground = true, body = true } = {}) {
    const { P, fill, line, rect, grad, ctx, box } = p;
    if (!ghost && ground) {
        // Wege als Kreuz mit Rondell
        const path = 0xe2dac7;
        fill(rect(w / 2 - 0.28, 0.08, w / 2 + 0.28, h - 0.08), path);
        fill(rect(0.08, h / 2 - 0.28, w - 0.08, h / 2 + 0.28), path);
        line(P(w / 2 - 0.28, 0.08), P(w / 2 - 0.28, h - 0.08), shade(path, 0.9), 0.4, 0.8);
        line(P(0.08, h / 2 + 0.28), P(w - 0.08, h / 2 + 0.28), shade(path, 0.9), 0.4, 0.8);
    }
    if (!ghost && body) {
        // Hecke am Rand (hinten und links)
        box(0.05, 0.05, w - 0.05, 0.2, 0, 3.2, 0x5f7a4f, { edges: false, ao: 0.15 });
        box(0.05, 0.2, 0.2, h - 0.05, 0, 3.2, 0x5f7a4f, { edges: false, ao: 0.15 });
    }
    if (ground) {
        // Rondell mit Blumen
        const [cx, cy] = P(w / 2, h / 2);
        ctx.fillStyle = css(0xd9cfb9);
        ctx.beginPath(); ctx.ellipse(cx, cy, 24, 12, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = css(0x8fa676);
        ctx.beginPath(); ctx.ellipse(cx, cy, 16, 8, 0, 0, Math.PI * 2); ctx.fill();
        const rand = rng(w * 31 + h);
        for (let i = 0; i < 40; i++) {
            const a = rand() * Math.PI * 2, r = 0.3 + rand() * 0.65;
            ctx.fillStyle = css([0xf6f3ea, 0xe3c46e, 0xd68f88, 0xb39bc8][i % 4]);
            ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 14 * r, cy + Math.sin(a) * 7 * r, 0.8, 0, Math.PI * 2); ctx.fill();
        }
        // Teich mit Uferkante (vorne links)
        const [px, py] = P(w * 0.26, h * 0.74);
        ctx.fillStyle = css(0xd8d2c3);
        ctx.beginPath(); ctx.ellipse(px, py + 0.6, 30, 15, 0, 0, Math.PI * 2); ctx.fill();
        const water = ctx.createRadialGradient(px - 6, py - 3, 2, px, py, 28);
        water.addColorStop(0, css(0xbfe0e2)); water.addColorStop(1, css(0x6f9fb2));
        ctx.fillStyle = water;
        ctx.beginPath(); ctx.ellipse(px, py, 27, 13, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = css(0xf4f8f6, 0.8);
        ctx.lineWidth = 0.6;
        ctx.beginPath(); ctx.ellipse(px, py, 27, 13, 0, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
    }
    if (body) {
        // Bänke am Rondell
        for (const [u, v] of [[w / 2 - 0.95, h / 2 - 0.55], [w / 2 + 0.55, h / 2 + 0.6]]) {
            box(u, v, u + 0.34, v + 0.09, 1.6, 2.4, 0xc29a70, { edges: false });
            box(u, v, u + 0.34, v + 0.03, 2.4, 4.4, 0xa98563, { edges: false });
        }
    }
    // Bäume, von hinten nach vorn
    const q = (fx, fy) => [fx * w, fy * h];
    const spots = [[...q(0.16, 0.14), 9], [...q(0.34, 0.12), 8], [...q(0.13, 0.33), 8.5],
        [...q(0.84, 0.15), 10], [...q(0.66, 0.13), 8], [...q(0.86, 0.34), 8.5],
        [...q(0.84, 0.84), 9.5], [...q(0.66, 0.88), 8], [...q(0.88, 0.66), 8]];
    spots.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
    const colors = [LEAVES.a, LEAVES.b, LEAVES.c];
    spots.forEach(([tx, ty, r], i) => {
        const [x, y] = P(tx, ty);
        if (ground) softEllipse(ctx, x + r * 0.95, y - 0.4, r * 1.25, r * 0.5, 0.3);
        if (!body) return;
        ctx.fillStyle = css(0x6e5843);
        ctx.fillRect(x - 0.95, y - r * 1.4, 1.9, r * 1.4);
        ctx.fillStyle = css(shade(0x6e5843, 0.7));
        ctx.fillRect(x, y - r * 1.4, 0.95, r * 1.4);
        const c = colors[i % 3];
        const cy2 = y - r * 1.85;
        for (const [dx, dy, s] of [[0.05, 0.4, 0.72], [-0.45, 0.05, 0.66], [0.45, 0.1, 0.68], [0, -0.35, 0.74]]) blob(ctx, x + dx * r, cy2 + dy * r, r * s, c);
    });
}

// Grundstücksflächen
function drawYard(p, type, w, h, code) {
    const { P, fill, line, rect, ctx } = p;
    const area = rect(0, 0, w, h, 0);
    const colors = { paved: 0xdcd6cb, garden: 0xa7bd88, park: 0xa7bd88, yard: 0xc7c2b8, gravel: 0xd2cdc2, verge: 0xa9bf8b };
    const base = colors[type] || 0xdcd6cb;
    fill(area, base);
    const rand = rng(w * 13 + h * 7 + code.length);
    if (type === "paved") {
        // Plattenfugen
        for (let i = 1; i < w * 3; i++) line(P(i / 3, 0.02), P(i / 3, h - 0.02), shade(base, 0.9), 0.35, 0.8);
        for (let j = 1; j < h * 3; j++) line(P(0.02, j / 3), P(w - 0.02, j / 3), shade(base, 0.9), 0.35, 0.8);
        // Beete an der Hinterseite
        fill(rect(0.06, 0.06, w - 0.06, 0.22, 0), 0x8fa676);
        fill(rect(0.06, 0.06, 0.22, h - 0.06, 0), 0x8fa676);
    } else if (type === "garden" || type === "park") {
        // Rasen mit Mähstreifen
        for (let i = 0; i < w * 4; i += 2) fill(rect(i / 4, 0, (i + 1) / 4, h, 0), shade(base, 1.05), 0.6);
    } else if (type === "yard") {
        // Betonplatten mit Fugen und Markierung
        for (let i = 1; i < w * 2; i++) line(P(i / 2, 0.02), P(i / 2, h - 0.02), shade(base, 0.9), 0.4, 0.8);
        for (let j = 1; j < h * 2; j++) line(P(0.02, j / 2), P(w - 0.02, j / 2), shade(base, 0.9), 0.4, 0.8);
        if (code === "lagerhaus") fill(rect(1.5, 2.12, 2.4, 2.18, 0), 0xe8c766, 0.9);
    } else if (type === "gravel") {
        for (let i = 0; i < 140; i++) {
            const q = P(rand() * w, rand() * h);
            ctx.fillStyle = css(shade(base, 0.85 + rand() * 0.25));
            ctx.fillRect(q[0], q[1], 0.7, 0.5);
        }
    } else if (type === "verge") {
        for (let i = 0; i < 22; i++) {
            const q = P(0.15 + rand() * 0.7, 0.15 + rand() * 0.7);
            ctx.fillStyle = css([0xf6f3ea, 0xe3c46e, 0xd68f88][i % 3]);
            ctx.beginPath(); ctx.arc(q[0], q[1], 0.7, 0, Math.PI * 2); ctx.fill();
        }
    }
    // Rand: schmale Einfassung, Stufe an den sichtbaren Kanten (Süd/Ost)
    const edge = type === "garden" || type === "park" || type === "verge" ? 0xd8d2c5 : 0xe9e5dd;
    fill([P(0, h), P(w, h), P(w, h, -1.2), P(0, h, -1.2)], lit(shade(edge, 0.9), "left"));
    fill([P(w, 0), P(w, h), P(w, h, -1.2), P(w, 0, -1.2)], lit(shade(edge, 0.9), "right"));
    line(P(0, h), P(w, h), edge, 0.6, 0.9);
    line(P(w, 0), P(w, h), edge, 0.6, 0.9);
}

// Fenster mit Rahmen, Glas mit Himmelsspiegelung, Fensterbank
function windowRow(p, face, fixed, a0, a1, n, z0, z1, { frame = 0xf6f3ec, glassTop = 0xb7c8d4, glassBot = 0x6e8396, skip = [] } = {}) {
    const { P, fill, grad, line } = p;
    const Q = face === "left" ? (u, z) => P(u, fixed, z) : (u, z) => P(fixed, u, z);
    const quad = (ua, ub, za, zb) => face === "left"
        ? [Q(ua, za), Q(ub, za), Q(ub, zb), Q(ua, zb)]
        : [Q(ub, za), Q(ua, za), Q(ua, zb), Q(ub, zb)];
    const side = face === "left" ? "left" : "right";
    const span = (a1 - a0) / n;
    for (let i = 0; i < n; i++) {
        if (skip.includes(i)) continue;
        const ua = a0 + span * (i + 0.24), ub = a0 + span * (i + 0.76);
        const f = 0.035;
        fill(quad(ua - f, ub + f, z0 - 0.9, z1 + 0.8), lit(frame, side));
        const gt = lit(glassTop, side), gb = lit(glassBot, side);
        fill(quad(ua, ub, z0, z1), grad(Q(ua, z1), Q(ua, z0), [[0, gt], [1, gb]]));
        // Fensterkreuz und Spiegelung
        const um = (ua + ub) / 2;
        line(Q(um, z0), Q(um, z1), lit(frame, side), 0.35, 0.9);
        fill(quad(ua + (ub - ua) * 0.08, ua + (ub - ua) * 0.32, z1 - (z1 - z0) * 0.45, z1 - 0.3), 0xffffff, side === "left" ? 0.22 : 0.1);
        // Fensterbank mit kleinem Schatten
        fill(quad(ua - f * 1.4, ub + f * 1.4, z0 - 1.4, z0 - 0.8), shade(lit(frame, side), 1.04));
    }
}

function windowsAndDoor(p, d, H, code) {
    const { P, fill, grad, wallY, wallX, line, box } = p;
    const [x0, y0, x1, y1] = d.body;
    const floors = d.floors;
    const nx = Math.max(2, Math.round((x1 - x0) * 2.2));
    const ny = Math.max(1, Math.round((y1 - y0) * 2.2));
    const doorIndex = Math.floor(nx / 2);
    // Feuerwehr: Erdgeschoss vorn sind Tore (drawAccent), darum dort keine Fenster und keine Tür
    const gates = d.accent === "gate";
    for (let f = 0; f < floors; f++) {
        const z0 = 3 + f * FLOOR + 3.5, z1 = z0 + (code === "wohnhaus" ? 6 : 6.5);
        if (!(gates && f === 0)) windowRow(p, "left", y1, x0, x1, nx, z0, z1, { skip: f === 0 ? [doorIndex] : [] });
        windowRow(p, "right", x1, y0, y1, ny, z0, z1);
    }
    if (gates) return;
    // Eingang: Tür mit Glas, Vordach mit Schatten, Stufe
    const span = (x1 - x0) / nx;
    const da = x0 + span * (doorIndex + 0.22), db = x0 + span * (doorIndex + 0.78);
    const dz = code === "wohnhaus" ? 10 : 11.5;
    fill(wallY(y1, da - 0.03, db + 0.03, 0, dz + 0.8), lit(0xf3efe7, "left"));
    fill(wallY(y1, da, db, 0, dz), code === "wohnhaus" ? lit(0x7d5b45, "left") : grad(P(da, y1, dz), P(da, y1, 0), [[0, lit(0x9fb2c0, "left")], [1, lit(0x56697a, "left")]]));
    if (code !== "wohnhaus") line(P((da + db) / 2, y1, 0), P((da + db) / 2, y1, dz), 0xe9e5dd, 0.4, 0.9);
    // Schatten des Vordachs an der Wand
    fill(wallY(y1, da - 0.06, db + 0.06, dz + 0.2, dz + 2.6), 0x2a3350, 0.18);
    box(da - 0.08, y1, db + 0.08, y1 + 0.14, dz + 2.4, dz + 3.4, 0xeeebe4, { edges: false });
    box(da - 0.06, y1, db + 0.06, y1 + 0.1, 0, 0.9, 0xd2ccc1, { edges: false });
}

function flatRoof(p, d, H) {
    const { P, fill, grad, wallY, wallX, rect, line, ctx } = p;
    const [x0, y0, x1, y1] = d.body;
    const t = 0.07;
    const roof = d.roof === "solar" ? 0x9aa1a8 : d.roofColor;
    // Dachfläche (tiefer als die Attika), Innenseiten der Attika hinten
    fill(rect(x0 + t, y0 + t, x1 - t, y1 - t, H), lit(roof, "top"));
    // Bahnen der Dachhaut
    for (let u = x0 + 0.35; u < x1 - 0.1; u += 0.35) line(P(u, y0 + t, H), P(u, y1 - t, H), shade(roof, 0.92), 0.35, 0.6);
    // Schatten der Attika auf dem Dach (links und vorn)
    fill([P(x0 + t, y0 + t, H), P(x0 + t, y1 - t, H), P(x0 + t + 0.12, y1 - t, H), P(x0 + t + 0.12, y0 + t, H)], css(SHADOW_RGB, 0.16));
    fill([P(x0 + t, y1 - t, H), P(x1 - t, y1 - t, H), P(x1 - t, y1 - t - 0.07, H), P(x0 + t, y1 - t - 0.07, H)], css(SHADOW_RGB, 0.12));
    fill(wallX(x0 + t, y0 + t, y1 - t, H, H + 3), lit(d.wall, "right"));
    fill(wallY(y0 + t, x0 + t, x1 - t, H, H + 3), lit(d.wall, "left"));
    // Attika oben
    const rim = mix(d.wall, 0xffffff, 0.45);
    fill(rect(x0, y0, x1, y0 + t, H + 3), rim);
    fill(rect(x0, y1 - t, x1, y1, H + 3), rim);
    fill(rect(x0, y0, x0 + t, y1, H + 3), rim);
    fill(rect(x1 - t, y0, x1, y1, H + 3), rim);
    line(P(x0, y1, H + 3), P(x1, y1, H + 3), 0xffffff, 0.5, 0.8);
    line(P(x1, y1, H + 3), P(x1, y0, H + 3), 0xffffff, 0.4, 0.5);

    if (d.roof === "solar") solarArray(p, d, H);
    else if (d.roof !== "dome" && d.accent !== "chimney") {
        // Dachaufbauten: Treppenhaus, Lüftung, Oberlicht (Kuppel, Sheddach und Landeplatz brauchen den Platz)
        p.box(x0 + 0.25, y0 + 0.25, x0 + 0.75, y0 + 0.6, H, H + 7, mix(d.wall, 0xffffff, 0.1));
        p.box(x1 - 0.75, y1 - 0.55, x1 - 0.45, y1 - 0.3, H, H + 3.5, 0xb7bcc2);
        p.box(x1 - 0.38, y1 - 0.55, x1 - 0.2, y1 - 0.3, H, H + 3.5, 0xb7bcc2);
        if (d.accent !== "cross" && x1 - x0 > 1.8) p.box(x0 + 1.0, y0 + 0.9, x0 + 1.5, y0 + 1.25, H, H + 1.5, 0xc5d3dd);
    }
}

function solarArray(p, d, H) {
    const { P, fill, grad, line } = p;
    const [x0, y0, x1, y1] = d.body;
    // Reihen schräg aufgestellter Module (zur Sonne geneigt), Rahmen hell
    const rows = 4;
    const ya = y0 + 0.16, yb = y1 - 0.16;
    for (let i = 0; i < rows; i++) {
        const a = x0 + 0.16 + i * (x1 - x0 - 0.32) / rows;
        const b = a + (x1 - x0 - 0.32) / rows - 0.08;
        const lo = H + 1.2, hi = H + 5;
        // Modulfläche: hinten (a) hoch, vorn (b) tief
        const q = [P(a, ya, hi), P(b, ya, lo), P(b, yb, lo), P(a, yb, hi)];
        fill([P(a, yb, H), P(a, yb, hi), P(b, yb, lo), P(b, yb, H)], lit(0x8e959c, "left"));
        fill(q, grad(P(a, ya, hi), P(b, yb, lo), [[0, 0x6a88b4], [0.5, 0x40618f], [1, 0x34507a]]));
        // Zellraster
        for (let k = 1; k < 6; k++) {
            const t = k / 6;
            line(P(a, ya + (yb - ya) * t, hi), P(b, ya + (yb - ya) * t, lo), 0x9fb5d1, 0.3, 0.7);
        }
        line(P((a + b) / 2, ya, (hi + lo) / 2), P((a + b) / 2, yb, (hi + lo) / 2), 0x9fb5d1, 0.3, 0.6);
        // Rahmen und Lichtreflex
        p.path(q);
        p.ctx.strokeStyle = css(0xdfe5ec);
        p.ctx.lineWidth = 0.45;
        p.ctx.stroke();
        fill([P(a, ya + 0.1, hi), P(a + (b - a) * 0.35, ya + 0.1, hi - (hi - lo) * 0.35), P(a + (b - a) * 0.35, ya + 0.55, hi - (hi - lo) * 0.35), P(a, ya + 0.55, hi)], 0xffffff, 0.18);
    }
}

function gableRoof(p, d, H, code) {
    const { P, fill, grad, line, wallX, ctx } = p;
    const [x0, y0, x1, y1] = d.body;
    const ym = (y0 + y1) / 2;
    const o = 0.13, g = 0.09, rh = d.pitch;
    const roof = d.roofColor;
    const th = 1.4;     // Dachstärke
    // hintere Dachfläche
    fill([P(x0 - g, y0 - o, H - 1), P(x1 + g, y0 - o, H - 1), P(x1 + g, ym, H + rh), P(x0 - g, ym, H + rh)], lit(roof, "roofBack"));
    // Giebelwand (rechts, im Schatten)
    fill([P(x1, y1, H), P(x1, y0, H), P(x1, ym, H + rh)], grad(P(x1, ym, H + rh), P(x1, ym, H), [[0, shade(lit(d.wall, "right"), 1.0)], [1, shade(lit(d.wall, "right"), 1.04)]]));
    // Schatten des Ortgangs auf der Giebelwand
    fill([P(x1, y1, H), P(x1, ym, H + rh), P(x1, y0, H), P(x1, y0, H - 1.6), P(x1, ym, H + rh - 1.8), P(x1, y1, H - 1.6)], css(SHADOW_RGB, 0.18));
    if (code === "wohnhaus") {
        // rundes Giebelfenster
        const c = P(x1, ym, H + rh * 0.38);
        ctx.fillStyle = css(lit(0xf6f3ec, "right"));
        ctx.beginPath(); ctx.ellipse(c[0], c[1], 2.4, 2.6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = css(lit(0x7d91a3, "right"));
        ctx.beginPath(); ctx.ellipse(c[0], c[1], 1.7, 1.9, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Ortgang (Stirnbrett am Giebel)
    const verge = code === "lagerhaus" ? 0x5e666f : 0xf0ece4;
    fill([P(x1 + g, y1 + o, H - 1), P(x1 + g, ym, H + rh), P(x1 + g, y0 - o, H - 1), P(x1 + g, y0 - o, H - 1 - th), P(x1 + g, ym, H + rh - th), P(x1 + g, y1 + o, H - 1 - th)], lit(verge, "right"));
    // vordere Dachfläche mit Verlauf
    const front = [P(x0 - g, y1 + o, H - 1), P(x1 + g, y1 + o, H - 1), P(x1 + g, ym, H + rh), P(x0 - g, ym, H + rh)];
    const rf = lit(roof, "roofFront");
    fill(front, grad(P(x0, ym, H + rh), P(x0, y1 + o, H - 1), [[0, shade(rf, 1.06)], [1, shade(rf, 0.94)]]));
    // Struktur: Ziegelreihen (Wohnhaus) oder Stehfalz (Lagerhaus)
    if (code === "lagerhaus") {
        for (let u = x0 - g + 0.12; u < x1 + g; u += 0.12) line(P(u, y1 + o, H - 1), P(u, ym, H + rh), shade(rf, 0.88), 0.3, 0.9);
        // Lichtband (Oberlicht)
        const s0 = 0.3, s1 = 0.5;
        const lerp = t => [y1 + o + (ym - y1 - o) * t, H - 1 + (rh + 1) * t];
        const [ya, za] = lerp(s0), [yb, zb] = lerp(s1);
        fill([P(x0 + 0.3, ya, za), P(x1 - 0.3, ya, za), P(x1 - 0.3, yb, zb), P(x0 + 0.3, yb, zb)], grad(P(x0, yb, zb), P(x0, ya, za), [[0, 0xc8d6df], [1, 0x8ea3b4]]), 0.95);
    } else {
        const rows = 7;
        for (let k = 1; k < rows; k++) {
            const t = k / rows;
            const yy = y1 + o + (ym - y1 - o) * t, zz = H - 1 + (rh + 1) * t;
            line(P(x0 - g, yy, zz), P(x1 + g, yy, zz), shade(rf, 0.84), 0.4, 0.75);
        }
        for (let u = x0 - g + 0.1; u < x1 + g; u += 0.1) {
            const t = ((u * 37) % 1) * 0.1;
            line(P(u, y1 + o, H - 1), P(u, y1 + o - 0.05, H - 1 + (rh + 1) * 0.07 + t), shade(rf, 0.85), 0.25, 0.5);
        }
    }
    // Traufe (Stirnbrett vorn) und Schatten darunter an der Wand
    fill([P(x0 - g, y1 + o, H - 1), P(x1 + g, y1 + o, H - 1), P(x1 + g, y1 + o, H - 1 - th), P(x0 - g, y1 + o, H - 1 - th)], lit(verge, "left"));
    fill(p.wallY(y1, x0, x1, H - 4.5, H - 1 - th), css(SHADOW_RGB, 0.2));
    // First
    line(P(x0 - g, ym, H + rh + 0.3), P(x1 + g, ym, H + rh + 0.3), shade(rf, 1.18), 0.9, 0.9);
    line(P(x1 + g, y1 + o, H - 1), P(x1 + g, ym, H + rh), 0xffffff, 0.35, 0.5);
}

function warehouseFacade(p, d, H) {
    const { P, fill, grad, line, wallY, wallX } = p;
    const [x0, y0, x1, y1] = d.body;
    // senkrechte Holzverschalung
    const L = lit(d.wall, "left"), Rt = lit(d.wall, "right");
    for (let u = x0 + 0.08; u < x1; u += 0.08) line(P(u, y1, 0.5), P(u, y1, H - 0.5), shade(L, 0.88), 0.3, 0.8);
    for (let v = y0 + 0.08; v < y1; v += 0.08) line(P(x1, v, 0.5), P(x1, v, H - 0.5), shade(Rt, 0.86), 0.3, 0.8);
    // Rolltor mit Lamellen, Rahmen
    const ta = x0 + 0.7, tb = x0 + 1.45;
    fill(wallY(y1, ta - 0.05, tb + 0.05, 0, 21), lit(0x5e666f, "left"));
    fill(wallY(y1, ta, tb, 0, 19.5), grad(P(ta, y1, 19.5), P(ta, y1, 0), [[0, lit(0xc5c9cc, "left")], [1, lit(0x9da2a7, "left")]]));
    for (let z = 1.5; z < 19.5; z += 1.5) line(P(ta, y1, z), P(tb, y1, z), lit(0x868b91, "left"), 0.3, 0.9);
    // kleine Tür
    fill(wallY(y1, x0 + 1.75, x0 + 1.98, 0, 10), lit(0x5e666f, "left"));
    // Fensterband oben
    windowRow(p, "left", y1, x0 + 2.05, x1 - 0.05, 2, 19, 24, { frame: 0x5e666f, glassTop: 0xaab9c4, glassBot: 0x6c7f8f });
    windowRow(p, "right", x1, y0, y1, 3, 18, 23, { frame: 0x5e666f, glassTop: 0xaab9c4, glassBot: 0x6c7f8f });
    // Rampe vor dem Tor
    p.box(ta - 0.08, y1, tb + 0.08, y1 + 0.18, 0, 2.2, 0xbdb8ae, { edges: false });
}

function stationFacade(p, d, H) {
    const { P, fill, line, wallY, wallX, grad } = p;
    const [x0, y0, x1, y1] = d.body;
    // Lüftungsgitter und Stahltür, schmale Fenster oben
    for (let i = 0; i < 3; i++) {
        const a = x0 + 0.2 + i * 0.5;
        fill(wallY(y1, a, a + 0.3, 5, 11), lit(0x8d959d, "left"));
        for (let z = 6; z < 11; z += 1.2) line(P(a, y1, z), P(a + 0.3, y1, z), lit(0x6b737b, "left"), 0.35, 0.9);
    }
    fill(wallY(y1, x1 - 0.5, x1 - 0.22, 0, 12), lit(0x56708f, "left"));
    windowRow(p, "right", x1, y0, y1, 4, 15, 21, { frame: 0xe6e9ec });
    windowRow(p, "left", y1, x0, x1, 3, 16, 21, { frame: 0xe6e9ec });
    // Blitz-Schild
    const c = P(x1 - 0.36, y1, 15.5);
    p.ctx.fillStyle = css(0xe6c34f);
    p.ctx.beginPath(); p.ctx.moveTo(c[0], c[1] - 2.2); p.ctx.lineTo(c[0] + 2, c[1] + 1.4); p.ctx.lineTo(c[0] - 2, c[1] + 1.4); p.ctx.closePath(); p.ctx.fill();
}

function crane(p, d, H) {
    const { P, fill, line, box } = p;
    const [x0, y0] = d.body;
    const mx = x0 + 0.5, my = y0 + 0.5;
    const yellow = 0xd8a63c;
    const top = H + 36;
    // Fundament
    box(mx - 0.09, my - 0.09, mx + 0.09, my + 0.09, H, H + 2, 0xa9a49b, { edges: false });
    // Gittermast: zwei Kanten, Diagonalen
    const r = 0.045;
    const A = z => P(mx - r, my + r, z), B = z => P(mx + r, my + r, z), C = z => P(mx + r, my - r, z);
    fill([A(H + 2), B(H + 2), B(top), A(top)], lit(yellow, "left"), 0.25);
    fill([B(H + 2), C(H + 2), C(top), B(top)], lit(yellow, "right"), 0.25);
    line(A(H + 2), A(top), lit(yellow, "left"), 0.7);
    line(B(H + 2), B(top), shade(yellow, 0.9), 0.7);
    line(C(H + 2), C(top), lit(yellow, "right"), 0.7);
    for (let z = H + 2; z < top - 3; z += 4) {
        line(A(z), B(z + 4), lit(yellow, "left"), 0.4);
        line(B(z), C(z + 4), lit(yellow, "right"), 0.4);
    }
    // Ausleger entlang -x (nach links oben), Gegenausleger mit Ballast
    const jz = top - 2;
    const tip = P(mx - 1.45, my, jz), back = P(mx + 0.55, my, jz);
    line(P(mx, my, top + 4), tip, shade(yellow, 0.8), 0.35);
    line(P(mx, my, top + 4), back, shade(yellow, 0.8), 0.35);
    fill([P(mx - 1.45, my - 0.03, jz), P(mx + 0.55, my - 0.03, jz), P(mx + 0.55, my + 0.03, jz - 1.6), P(mx - 1.45, my + 0.03, jz - 1.6)], lit(yellow, "left"));
    line(P(mx - 1.45, my + 0.03, jz - 1.6), P(mx + 0.55, my + 0.03, jz - 1.6), shade(yellow, 0.75), 0.4);
    box(mx + 0.32, my - 0.07, mx + 0.52, my + 0.07, jz - 4.5, jz - 0.5, 0x9b9a94, { edges: false });
    // Führerhaus
    box(mx + 0.05, my - 0.06, mx + 0.16, my + 0.06, jz - 5, jz - 1.6, 0xe9e6df, { edges: false });
    // Spitze
    line(P(mx, my, top - 2), P(mx, my, top + 4), lit(yellow, "left"), 0.6);
    // Laufkatze, Seil und Haken mit einem kleinen Bündel
    const kx = mx - 0.95;
    fill([P(kx - 0.05, my, jz - 1.6), P(kx + 0.05, my, jz - 1.6), P(kx + 0.05, my, jz - 2.6), P(kx - 0.05, my, jz - 2.6)], 0x4d5258);
    line(P(kx, my, jz - 2.6), P(kx, my, jz - 17), 0x3d4146, 0.3);
    box(kx - 0.08, my - 0.06, kx + 0.08, my + 0.06, jz - 20.5, jz - 17.5, 0xc79a66, { edges: false });
}

function chimney(p, d, H) {
    const [x0, y0] = d.body;
    p.box(x0 + 0.25, y0 + 0.12, x0 + 0.42, y0 + 0.26, H, H + d.pitch + 2, 0xa45f4f);
    p.box(x0 + 0.23, y0 + 0.1, x0 + 0.44, y0 + 0.28, H + d.pitch + 2, H + d.pitch + 3, 0x8e8a84, { edges: false });
}

function warehouseYard(p) {
    const { box } = p;
    // Paletten und Kisten vor dem Lager
    const crate = (x, y, s, z0, c = 0xc99d6a) => {
        box(x, y, x + s, y + s, z0, z0 + 0.8, 0xa98a63, { edges: false });
        box(x + 0.01, y + 0.01, x + s - 0.01, y + s - 0.01, z0 + 0.8, z0 + 0.8 + s * 14, c, { edges: true, ao: 0.06 });
    };
    crate(0.55, 2.3, 0.2, 0); crate(0.75, 2.3, 0.2, 0, 0xb98f60); crate(0.55, 2.42, 0.2, 0, 0xd0a874);
    crate(0.62, 2.36, 0.2, 3.6, 0xc49866);
    crate(1.05, 2.35, 0.27, 0, 0x9c8a6c);
    // Gabelstapler (klein)
    box(2.05, 2.28, 2.4, 2.48, 0.8, 4.2, 0xdba446, { edges: false, ao: 0.05 });
    box(2.12, 2.3, 2.3, 2.46, 4.2, 7.5, 0x4d5258, { edges: false });
    box(1.96, 2.3, 2.0, 2.46, 0, 9, 0x5a5f66, { edges: false });
}

function transformers(p, d, H) {
    const { P, fill, line, box } = p;
    // zwei Trafokästen mit Rippen, Zaun am Rand
    const trafo = (y) => {
        box(2.25, y, 2.75, y + 0.45, 0, 1, 0xbdb8ae, { edges: false });
        box(2.3, y + 0.05, 2.7, y + 0.4, 1, 9, 0x9aa3a9);
        for (let z = 2.5; z < 8.5; z += 1.3) line(P(2.3, y + 0.4, z), P(2.7, y + 0.4, z), lit(0x7d868d, "left"), 0.35, 0.9);
        box(2.42, y + 0.15, 2.58, y + 0.3, 9, 11.5, 0xd9d4c8, { edges: false });
    };
    trafo(0.55);
    trafo(1.35);
    // Warnschild
    const c = P(2.5, 1.0, 5.5);
    p.ctx.fillStyle = css(0xe6c34f);
    p.ctx.fillRect(c[0] - 1.3, c[1] - 1.3, 2.6, 2.6);
    // Zaun
    const fence = (a, b) => {
        for (let t = 0; t <= 1.0001; t += 0.1) {
            const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
            line(P(x, y, 0), P(x, y, 6), 0x7a8087, 0.35);
        }
        line(P(a[0], a[1], 6), P(b[0], b[1], 6), 0x7a8087, 0.4);
        line(P(a[0], a[1], 3), P(b[0], b[1], 3), 0x9aa0a6, 0.25, 0.8);
    };
    fence([2.15, 2.9], [2.92, 2.9]);
    fence([2.92, 0.1], [2.92, 2.9]);
}

// Ortsschild: gelbe Ortstafel auf zwei Pfosten (Schrift legt die Szene darüber), kleines Beet.
// Die Tafel wächst mit dem Ortsnamen (Breite bis 1,5 Felder, bei langen Namen zwei Zeilen); die Unterkante bleibt.
export const SIGN = { width: 40, height: 15, z: 25, maxWidth: 96 };     // Welt-Pixel, z = Mitte über dem Boden
export function signPanel(size = null) {
    const width = Math.round(Math.max(SIGN.width, Math.min(SIGN.maxWidth, size?.width || SIGN.width)));
    const height = Math.round(Math.max(SIGN.height, size?.height || SIGN.height));
    return { width, height, z: SIGN.z - SIGN.height / 2 + height / 2 };
}
function drawSign(p, sc, panel = signPanel(), { ground = true, body = true } = {}) {
    const { P, ctx } = p;
    const { width, height, z } = panel;
    // Pfosten nahe den Enden der Tafel (Rasterabstand entlang x auf der Linie y = 0,5)
    const half = width / 2 - 6;
    const k = half / (TW / 2);
    if (ground) {
        // Schatten der Tafel (schräg nach rechts)
        const a = 0.5 - k * 0.8, b = 0.5 + k * 0.8;
        sc.solid([[a, 0.5, z + height / 2], [a, 0.5, z - height / 2], [b, 0.5, z + height / 2], [b, 0.5, z - height / 2]]);
        sc.pole(0.5 - k * 0.5, 0.5, z, 0.02);
        sc.pole(0.5 + k * 0.5, 0.5, z, 0.02);
        sc.draw(p, RB, 0.3, 0.8);
    }
    if (!body) return;
    // Pfosten
    const [cx, cy] = P(0.5, 0.5);
    const post = x => {
        ctx.fillStyle = css(0x8b9097);
        ctx.fillRect(x - 0.8, cy - z, 1.6, z);
        ctx.fillStyle = css(0x62676e);
        ctx.fillRect(x, cy - z, 0.8, z);
    };
    post(cx - half);
    post(cx + half);
    // Tafel: Rand, Fläche, Kante
    const bx = cx - width / 2, by = cy - z - height / 2;
    ctx.fillStyle = css(0x8a8070);
    ctx.fillRect(bx + 0.8, by + 0.8, width, height);
    ctx.fillStyle = css(0xf2efe6);
    ctx.fillRect(bx, by, width, height);
    ctx.fillStyle = css(0xe7c652);
    ctx.fillRect(bx + 1, by + 1, width - 2, height - 2);
    ctx.strokeStyle = css(0x2f3236);
    ctx.lineWidth = 0.7;
    ctx.strokeRect(bx + 2, by + 2, width - 4, height - 4);
}
