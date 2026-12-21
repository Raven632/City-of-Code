// Boden der Stadt wie ein Architekturmodell bei Tageslicht: Rasen, Bauland, Asphalt, Stein und Wasser.
// Jede Kachel bekommt je nach Nachbarn eine eigene Ansicht (Bordsteine, Mittelstreifen, Zebrastreifen,
// Uferlinie, gestrichelte Grundstücksgrenze). Alle Ansichten landen einmalig in EINEM Atlas (Canvas),
// damit die ganze Fläche in einem Zug gezeichnet wird und keine Kachel eine eigene Kante hat.
import Phaser from "phaser";
import { TW, TH, R, iso, toModel } from "./textures.js";

// Farben (Tageslicht, gedämpft, keine knalligen Töne). Je Oberfläche genau EIN Grundton:
// Abwechslung nur über verstreute Halme/Körner im selben Ton, damit keine Kachelkante eine Tonstufe hat.
export const GROUND_COLORS = {
    grass: "#a1b886",
    meadow: "#96ad7c",
    lot: "#b8c79c",
    sand: "#e6dbbd",
    plaza: "#e2ded5",
    plazaJoint: "#cfc9bf",
    path: "#dbd1ba",
    pier: "#c7ad88",
    pierLine: "#a88d6b",
    asphalt: "#8e9297",
    sidewalk: "#e1ddd4",
    curb: "#c9c4ba",
    curbFace: "#aaa59b",
    parapet: "#ebe8e1",
    marking: "#f4f2ec",
    water: ["#acd3cf", "#87b8c3", "#6b9db4"],     // flach, mittel, tief (stufenlos gemischt)
    shore: "#f4f8f6",
    plan: "#5f7896",
    plotEdge: "#d9d3c6"
};
const SHADOW_CSS = "rgba(42,51,80,";        // gleicher Schattenton wie bei Gebäuden (textures.js)
const STEP = 1.5;                            // Stufe: Gehweg und Baugrundstück liegen etwas höher (Welt-Pixel)
const SCATTER_VARIANTS = 3;      // Streumuster je Oberfläche (gleicher Grundton)

const SEA = new Set(["water", "water_deep"]);
const M = 6;                         // Rand je Atlas-Zelle (Canvas-Pixel), verhindert Ausbluten
const CW = TW * R + M * 2;
const CH = TH * R + M * 2;
export const GROUND_ORIGIN_Y = M / CH;

const hash = (x, y) => Math.abs((x * 73856093) ^ (y * 19349663)) % 1000;

// Oberfläche einer Kachel (ohne Objekte)
function surface(map, x, y) {
    if (!map.inside(x, y)) return "water";
    const road = map.at("Roads", x, y);
    if (road === "road") return "road";
    if (road === "bridge") return "bridge";
    const path = map.at("Paths", x, y);
    if (path === "path") return "path";
    if (path === "pier") return "pier";
    if (map.at("Water", x, y)) return "water";
    const ground = map.at("Ground", x, y) || "water_deep";
    if (SEA.has(ground)) return "water";
    return GROUND_COLORS[ground] ? ground : "grass";
}

// Abstand jedes Wasserfelds zum Land (8er-Nachbarschaft), für Uferzone und tieferes Wasser.
// Brücken und Stege stehen über dem Wasser und zählen deshalb nicht als Ufer.
const OVER_WATER = new Set(["water", "bridge", "pier"]);
function waterDepth(map, kind) {
    const { width, height } = map;
    const depth = new Array(width * height).fill(99);
    const queue = [];
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const k = kind[y * width + x];
            if (!OVER_WATER.has(k)) { depth[y * width + x] = 0; queue.push(x, y); }
        }
    }
    for (let i = 0; i < queue.length; i += 2) {
        const x = queue[i], y = queue[i + 1];
        const d = depth[y * width + x];
        if (d >= 5) continue;
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx, ny = y + dy;
                if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
                const j = ny * width + nx;
                if (depth[j] > d + 1) { depth[j] = d + 1; queue.push(nx, ny); }
            }
        }
    }
    return depth;
}

// Beschreibung jeder Kachel -> Schlüssel. Gleiche Schlüssel teilen sich eine Atlas-Zelle.
export function describeGround(map) {
    const { width, height } = map;
    const kind = new Array(width * height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) kind[y * width + x] = surface(map, x, y);
    const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height) ? "water" : kind[y * width + x];
    const depth = waterDepth(map, kind);
    const roadLike = (x, y) => { const k = at(x, y); return k === "road" || k === "bridge"; };
    const roadCount = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => roadLike(x + dx, y + dy)).length;
    const junction = (x, y) => roadLike(x, y) && roadCount(x, y) >= 3;
    const bit = b => (b ? "1" : "0");

    const tiles = [];
    const specs = new Map();
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const k = at(x, y);
            const h = hash(x, y);
            let spec;
            if (k === "road" || k === "bridge") {
                const n = roadLike(x, y - 1), s = roadLike(x, y + 1), w = roadLike(x - 1, y), e = roadLike(x + 1, y);
                const along = (w || e) && !(n || s) ? "x" : (n || s) && !(w || e) ? "y" : "";
                // Zebrastreifen auf dem geraden Stück direkt vor einer Kreuzung
                const zebra = along === "x" ? [junction(x - 1, y), junction(x + 1, y)]
                    : along === "y" ? [junction(x, y - 1), junction(x, y + 1)] : [false, false];
                spec = {
                    type: k,
                    edge: { n: !n, s: !s, w: !w, e: !e },
                    nub: {
                        nw: n && w && !roadLike(x - 1, y - 1), ne: n && e && !roadLike(x + 1, y - 1),
                        sw: s && w && !roadLike(x - 1, y + 1), se: s && e && !roadLike(x + 1, y + 1)
                    },
                    along, zebra
                };
                spec.key = `${k}|${bit(!n)}${bit(!s)}${bit(!w)}${bit(!e)}|${Object.values(spec.nub).map(bit).join("")}|${along}${zebra.map(bit).join("")}`;
            } else if (k === "water") {
                // Die Wasserfarbe kommt aus einem weich gezeichneten Tiefenfeld (buildWaterField).
                // Die Kachel trägt nur die helle Uferlinie; ohne Ufer wird sie gar nicht gezeichnet.
                const land = (dx, dy) => { const o = at(x + dx, y + dy); return o !== "water" && o !== "bridge"; };
                // sichtbare Uferlinie nur nach unten (Süd/Ost); oben verdeckt die Landkante das Ufer
                spec = { type: "water", shoreS: land(0, 1), shoreE: land(1, 0) };
                spec.empty = !spec.shoreS && !spec.shoreE;
                spec.key = `water|${bit(spec.shoreS)}${bit(spec.shoreE)}`;
            } else if (k === "lot") {
                // gestrichelte Grundstücksgrenze (wie auf einem Bebauungsplan)
                const lot = (dx, dy) => at(x + dx, y + dy) === "lot";
                const edge = { n: !lot(0, -1), s: !lot(0, 1), w: !lot(-1, 0), e: !lot(1, 0) };
                const nub = {
                    nw: !edge.n && !edge.w && !lot(-1, -1), ne: !edge.n && !edge.e && !lot(1, -1),
                    sw: !edge.s && !edge.w && !lot(-1, 1), se: !edge.s && !edge.e && !lot(1, 1)
                };
                spec = { type: "lot", variant: h % SCATTER_VARIANTS, edge, nub };
                spec.key = `lot${spec.variant}|${Object.values(edge).map(bit).join("")}|${Object.values(nub).map(bit).join("")}`;
            } else if (k === "plaza") {
                spec = { type: "plaza" };
                spec.key = "plaza";
            } else if (k === "path") {
                spec = { type: "path", variant: h % SCATTER_VARIANTS };
                spec.key = `path${spec.variant}`;
            } else if (k === "pier") {
                spec = { type: "pier" };
                spec.key = "pier";
            } else {
                spec = { type: k, variant: h % SCATTER_VARIANTS };
                spec.key = `${k}${spec.variant}`;
            }
            if (!specs.has(spec.key)) specs.set(spec.key, spec);
            if (!spec.empty) tiles.push({ x, y, key: spec.key, kind: k });
        }
    }
    return { tiles, specs, kind: at, depth };
}

// Zeichnet alle Ansichten in einen Atlas. Rückgabe: Name der Textur.
// Dazu "<key>_model" mit denselben Ausschnitten als weißes Modell (gesperrte Bezirke), aus denselben Pixeln auf der
// CPU umgerechnet: kein Zurücklesen des großen Atlas von der Grafikkarte.
export function buildGroundAtlas(scene, specs, key = "ground") {
    const modelKey = `${key}_model`;
    if (scene.textures.exists(key)) scene.textures.remove(key);
    if (scene.textures.exists(modelKey)) scene.textures.remove(modelKey);
    const cols = Math.floor(2048 / CW);
    const rows = Math.ceil([...specs.values()].filter(spec => !spec.empty).length / cols);
    let height = 256;
    while (height < rows * CH) height *= 2;   // Zweierpotenz: dann gibt es Mipmaps für weites Herauszoomen
    const texture = scene.textures.createCanvas(key, 2048, height);
    const ctx = texture.getContext();
    ctx.clearRect(0, 0, 2048, height);
    const model = scene.textures.createCanvas(modelKey, 2048, height);
    const modelCtx = model.getContext();
    modelCtx.clearRect(0, 0, 2048, height);
    // Jede Ansicht zuerst in eine eigene kleine Leinwand, dort den Rand nach außen fortsetzen (Extrusion),
    // dann in den Atlas. So mischen auch die kleinen Mipmap-Stufen am Kachelrand keine Transparenz ein.
    const cell = document.createElement("canvas");
    cell.width = CW;
    cell.height = CH;
    const cellCtx = cell.getContext("2d", { willReadFrequently: true });
    let i = 0;
    for (const spec of specs.values()) {
        if (spec.empty) continue;
        const ox = (i % cols) * CW;
        const oy = Math.floor(i / cols) * CH;
        cellCtx.clearRect(0, 0, CW, CH);
        drawTile(cellCtx, 0, 0, spec);
        const image = spec.type !== "water" ? extrude(cellCtx, CW, CH, EXTRUDE) : cellCtx.getImageData(0, 0, CW, CH);
        ctx.drawImage(cell, ox, oy);
        toModel(image.data, false);
        modelCtx.putImageData(image, ox, oy);
        texture.add(spec.key, 0, ox, oy, CW, CH);
        model.add(spec.key, 0, ox, oy, CW, CH);
        i++;
    }
    texture.refresh();
    model.refresh();
    return key;
}

// Randpixel einer Kachel um `steps` Canvas-Pixel nach außen fortsetzen. Halbdeckende Kantenpixel zählen mit:
// Ihre Farbe ist eine Mischung aus allen Schichten (z. B. Gehweg über Asphalt) und würde sonst als dunkle
// Linie weitergeführt. Jedes Pixel bekommt die mittlere Farbe seiner voll deckenden Nachbarn.
const EXTRUDE = Math.max(2, Math.min(3, R));
function extrude(ctx, width, height, steps) {
    // nur die Randpixel je Durchgang (Frontier) und ohne Zwischen-Arrays
    const image = ctx.getImageData(0, 0, width, height);
    const d = image.data;
    const n = width * height;
    const solid = new Uint8Array(n);
    const queued = new Uint8Array(n);
    for (let i = 0; i < n; i++) solid[i] = d[i * 4 + 3] === 255 ? 1 : 0;
    let frontier = [];
    const pushNeighbours = (i, list) => {
        const x = i % width, y = (i / width) | 0;
        for (let dy = -1; dy <= 1; dy++) {
            const ny = y + dy;
            if (ny < 0 || ny >= height) continue;
            for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx;
                if ((!dx && !dy) || nx < 0 || nx >= width) continue;
                const j = ny * width + nx;
                if (!solid[j] && !queued[j]) { queued[j] = 1; list.push(j); }
            }
        }
    };
    for (let i = 0; i < n; i++) if (solid[i]) pushNeighbours(i, frontier);
    const fill = new Int32Array(4 * n);
    for (let pass = 0; pass <= steps && frontier.length; pass++) {
        let count = 0;
        for (const i of frontier) {
            const x = i % width, y = (i / width) | 0;
            let r = 0, g = 0, b = 0, k = 0;
            for (let dy = -1; dy <= 1; dy++) {
                const ny = y + dy;
                if (ny < 0 || ny >= height) continue;
                for (let dx = -1; dx <= 1; dx++) {
                    const nx = x + dx;
                    if ((!dx && !dy) || nx < 0 || nx >= width) continue;
                    const j = ny * width + nx;
                    if (!solid[j]) continue;
                    r += d[j * 4]; g += d[j * 4 + 1]; b += d[j * 4 + 2]; k++;
                }
            }
            if (k) { fill[count * 4] = i; fill[count * 4 + 1] = Math.round(r / k); fill[count * 4 + 2] = Math.round(g / k); fill[count * 4 + 3] = Math.round(b / k); count++; }
        }
        const next = [];
        for (let c = 0; c < count; c++) {
            const i = fill[c * 4];
            d[i * 4] = fill[c * 4 + 1]; d[i * 4 + 1] = fill[c * 4 + 2]; d[i * 4 + 2] = fill[c * 4 + 3]; d[i * 4 + 3] = 255;
            solid[i] = 1;
        }
        for (let c = 0; c < count; c++) pushNeighbours(fill[c * 4], next);
        frontier = next;
    }
    ctx.putImageData(image, 0, 0);
    return image;
}

// --------------------------------------------------------------------------
// Zeichnen einer Kachel. (u, v) sind Kachelkoordinaten 0..1 (u entlang x, v entlang y).
// --------------------------------------------------------------------------

function drawTile(ctx, ox, oy, spec) {
    const Q = (u, v) => [ox + M + (u - v + 1) * TW * R / 2, oy + M + (u + v) * TH * R / 2];
    const poly = (points, color, alpha = 1) => {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        points.forEach(([u, v], j) => { const [px, py] = Q(u, v); j ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
    };
    const rect = (u0, v0, u1, v1, color, alpha) => poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], color, alpha);
    const line = (u0, v0, u1, v1, color, width, alpha = 1) => {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = width * R;
        ctx.lineCap = "butt";
        ctx.beginPath();
        ctx.moveTo(...Q(u0, v0));
        ctx.lineTo(...Q(u1, v1));
        ctx.stroke();
        ctx.globalAlpha = 1;
    };
    // Grundfläche genau auf der Raute. Gegen Fugen wird danach der Rand der fertigen Kachel nach außen
    // fortgesetzt (extrude in buildGroundAtlas): so setzt sich z. B. der Gehweg fort, nicht der Asphalt darunter.
    const base = color => {
        const cx = ox + M + TW * R / 2;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(cx, oy + M);
        ctx.lineTo(ox + M + TW * R, oy + M + TH * R / 2);
        ctx.lineTo(cx, oy + M + TH * R);
        ctx.lineTo(ox + M, oy + M + TH * R / 2);
        ctx.closePath();
        ctx.fill();
    };
    const clip = () => {
        ctx.save();
        ctx.beginPath();
        [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], j) => { const [px, py] = Q(u, v); j ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
        ctx.closePath();
        ctx.clip();
    };
    const seeded = seed => { let s = seed; return () => (s = (s * 9301 + 49297) % 233280) / 233280; };
    const C = GROUND_COLORS;

    switch (spec.type) {
        case "grass":
        case "meadow":
        case "lot": {
            const color = C[spec.type];
            base(color);
            clip();
            const random = seeded(11 + spec.variant * 37 + spec.type.length * 5);
            if (spec.type === "lot") {
                // gepflegter Rasen: Mähstreifen quer über das ganze Grundstück (2 je Kachel, Takt läuft durch)
                rect(0, 0, 1, 0.25, shadeHex(color, 1.045), 0.9);
                rect(0, 0.5, 1, 0.75, shadeHex(color, 1.045), 0.9);
                for (let j = 0; j < 8; j++) {
                    const u = 0.08 + random() * 0.84, v = 0.08 + random() * 0.84;
                    rect(u, v, u + 0.04, v + 0.015, shadeHex(color, j % 2 ? 1.05 : 0.95), 0.7);
                }
            } else {
                // Rasen: Halme in drei Tönen, ein paar Kleepunkte; nur das Streumuster wechselt je Kachel
                const count = spec.type === "meadow" ? 30 : 22;
                for (let j = 0; j < count; j++) {
                    const u = 0.05 + random() * 0.9, v = 0.05 + random() * 0.9;
                    const tone = [0.93, 1.06, 0.97][j % 3];
                    rect(u, v, u + 0.045, v + 0.018, shadeHex(color, tone), 0.85);
                }
                for (let j = 0; j < (spec.type === "meadow" ? 5 : 2); j++) {
                    const u = 0.1 + random() * 0.8, v = 0.1 + random() * 0.8;
                    rect(u, v, u + 0.02, v + 0.02, spec.type === "meadow" ? "#efe9d6" : shadeHex(color, 1.12), 0.9);
                }
            }
            if (spec.type === "lot") {
                drawPlotLine(spec, line);
                drawStep(spec.edge, { poly, Q, ctx }, C.plotEdge);
            }
            ctx.restore();
            break;
        }
        case "sand": {
            const color = C.sand;
            base(color);
            clip();
            const random = seeded(5 + spec.variant * 13);
            for (let j = 0; j < 12; j++) {
                const u = random(), v = random();
                rect(u, v, u + 0.025, v + 0.025, shadeHex(color, 0.94), 0.9);
            }
            ctx.restore();
            break;
        }
        case "plaza": {
            base(C.plaza);
            clip();
            // Fugen um einen halben Stein versetzt: gleichmäßig 1/4 über Kachelgrenzen, keine Fuge auf der Kante
            for (let j = 0; j < 4; j++) {
                const t = (j + 0.5) / 4;
                line(t, 0, t, 1, C.plazaJoint, 0.6);
                line(0, t, 1, t, C.plazaJoint, 0.6);
            }
            ctx.restore();
            break;
        }
        case "path": {
            const color = C.path;
            base(color);
            clip();
            const random = seeded(23 + spec.variant * 7);
            for (let j = 0; j < 14; j++) {
                const u = random(), v = random();
                rect(u, v, u + 0.03, v + 0.03, shadeHex(color, j % 2 ? 0.93 : 1.04), 0.9);
            }
            ctx.restore();
            break;
        }
        case "pier": {
            base(C.pier);
            clip();
            for (let j = 1; j < 6; j++) line(0, j / 6, 1, j / 6, C.pierLine, 0.7);
            ctx.restore();
            break;
        }
        case "water": {
            clip();
            // Schaum am Ufer: kräftige Linie direkt an der Kante, eine zarte zweite etwas weiter draußen
            if (spec.shoreS) { line(0, 0.95, 1, 0.95, C.shore, 1.5, 0.9); line(0.05, 0.8, 0.95, 0.8, C.shore, 0.6, 0.35); }
            if (spec.shoreE) { line(0.95, 0, 0.95, 1, C.shore, 1.5, 0.9); line(0.8, 0.05, 0.8, 0.95, C.shore, 0.6, 0.35); }
            ctx.restore();
            break;
        }
        case "road":
        case "bridge":
            drawRoad(spec, { base, clip, rect, line, poly, C, Q, ctx, seeded });
            ctx.restore();
            break;
        default:
            base(C.grass);
    }
}

// Stufe an den sichtbaren Kanten (Süd und Ost) einer erhöhten Fläche: schmale Seitenfläche, oben eine helle Kante
function drawStep(edge, { poly, Q, ctx }, color) {
    const up = STEP * R;
    const face = (a, b, fillStyle) => {
        const [ax, ay] = Q(...a), [bx, by] = Q(...b);
        ctx.fillStyle = fillStyle;
        ctx.beginPath();
        ctx.moveTo(ax, ay - up); ctx.lineTo(bx, by - up); ctx.lineTo(bx, by); ctx.lineTo(ax, ay);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.55)";
        ctx.lineWidth = 0.5 * R;
        ctx.beginPath(); ctx.moveTo(ax, ay - up); ctx.lineTo(bx, by - up); ctx.stroke();
    };
    if (edge.s) face([0, 1], [1, 1], shadeHex(color, 0.9));
    if (edge.e) face([1, 0], [1, 1], shadeHex(color, 0.74));
}

function drawRoad(spec, { base, clip, rect, line, poly, C, Q, ctx, seeded }) {
    base(C.asphalt);
    clip();
    const bridge = spec.type === "bridge";
    const s = bridge ? 0.1 : 0.15;                 // Breite Gehweg / Brüstung
    const side = bridge ? C.parapet : C.sidewalk;
    const { n, s: south, w, e } = spec.edge;
    // Asphaltkorn (immer gleich, damit keine Kachelkanten sichtbar werden)
    const random = seeded(91);
    for (let j = 0; j < 40; j++) {
        const u = random(), v = random();
        rect(u, v, u + 0.018, v + 0.018, shadeHex(C.asphalt, j % 2 ? 1.1 : 0.9), 0.6);
    }
    // Schatten der Bordsteine auf der Fahrbahn (Sonne von links: an westlichen und südlichen Gehwegen)
    const shadow = (u0, v0, u1, v1) => rect(u0, v0, u1, v1, `${SHADOW_CSS}0.16)`);
    if (w) shadow(s, 0, s + 0.05, 1);
    if (south) shadow(0, 1 - s - 0.04, 1, 1 - s);

    // Gehwege an Kanten zu Nicht-Straße
    if (n) rect(0, 0, 1, s, side);
    if (south) rect(0, 1 - s, 1, 1, side);
    if (w) rect(0, 0, s, 1, side);
    if (e) rect(1 - s, 0, 1, 1, side);
    const nub = spec.nub;
    if (nub.nw) rect(0, 0, s, s, side);
    if (nub.ne) rect(1 - s, 0, 1, s, side);
    if (nub.sw) rect(0, 1 - s, s, 1, side);
    if (nub.se) rect(1 - s, 1 - s, 1, 1, side);

    // Bordsteinkante
    const cw = 0.7;
    const a0 = w ? s : 0, a1 = e ? 1 - s : 1;
    const b0 = n ? s : 0, b1 = south ? 1 - s : 1;
    if (n) line(a0, s, a1, s, C.curb, cw);
    if (south) line(a0, 1 - s, a1, 1 - s, C.curb, cw);
    if (w) line(s, b0, s, b1, C.curb, cw);
    if (e) line(1 - s, b0, 1 - s, b1, C.curb, cw);
    if (nub.nw) { line(0, s, s, s, C.curb, cw); line(s, 0, s, s, C.curb, cw); }
    if (nub.ne) { line(1 - s, s, 1, s, C.curb, cw); line(1 - s, 0, 1 - s, s, C.curb, cw); }
    if (nub.sw) { line(0, 1 - s, s, 1 - s, C.curb, cw); line(s, 1 - s, s, 1, C.curb, cw); }
    if (nub.se) { line(1 - s, 1 - s, 1, 1 - s, C.curb, cw); line(1 - s, 1 - s, 1 - s, 1, C.curb, cw); }

    // Plattenfugen im Gehweg (drei je Kachel)
    if (!bridge) {
        for (const t of [1 / 3, 2 / 3, 1]) {
            if (n) line(t, 0, t, s, C.curb, 0.35, 0.8);
            if (south) line(t, 1 - s, t, 1, C.curb, 0.35, 0.8);
            if (w) line(0, t, s, t, C.curb, 0.35, 0.8);
            if (e) line(1 - s, t, 1, t, C.curb, 0.35, 0.8);
        }
    }
    // sichtbare Bordsteinkante (Gehweg liegt höher): an nördlichen Gehwegen hell, an westlichen im Schatten
    const down = STEP * R;
    const curbFace = (a, b, color) => {
        const [ax, ay] = Q(...a), [bx, by] = Q(...b);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(bx, by + down); ctx.lineTo(ax, ay + down);
        ctx.closePath();
        ctx.fill();
    };
    if (n) curbFace([a0, s], [a1, s], C.curbFace);
    if (w) curbFace([s, b0], [s, b1], shadeHex(C.curbFace, 0.82));
    if (nub.nw) { curbFace([0, s], [s, s], C.curbFace); curbFace([s, 0], [s, s], shadeHex(C.curbFace, 0.82)); }
    if (nub.ne) curbFace([1 - s, s], [1, s], C.curbFace);
    if (nub.sw) curbFace([s, 1 - s], [s, 1], shadeHex(C.curbFace, 0.82));

    if (!spec.along) return;
    const [zebraStart, zebraEnd] = spec.zebra;
    // Mittelstreifen: zwei Striche je Kachel, Takt läuft über Kachelgrenzen weiter
    const dashes = [[0.1, 0.35], [0.6, 0.85]].filter(([a, b]) => !(zebraStart && a < 0.5) && !(zebraEnd && b > 0.5));
    const mw = 0.9;
    for (const [a, b] of dashes) {
        if (spec.along === "x") line(a, 0.5, b, 0.5, C.marking, mw, 0.9);
        else line(0.5, a, 0.5, b, C.marking, mw, 0.9);
    }
    // Zebrastreifen quer über die Fahrbahn, Balken in Fahrtrichtung
    const stripes = 5;
    const inner0 = s + 0.06, inner1 = 1 - s - 0.06;
    const step = (inner1 - inner0) / stripes;
    const drawZebra = (from, to) => {
        for (let k = 0; k < stripes; k++) {
            const c0 = inner0 + k * step + step * 0.2, c1 = c0 + step * 0.6;
            if (spec.along === "x") rect(from, c0, to, c1, C.marking, 0.92);
            else rect(c0, from, c1, to, C.marking, 0.92);
        }
    };
    if (zebraStart) drawZebra(0.08, 0.36);
    if (zebraEnd) drawZebra(0.64, 0.92);
}

// Gestrichelte Grenze, leicht eingerückt; drei Striche je Kachelkante, damit der Takt durchläuft
function drawPlotLine(spec, line) {
    const d = 0.1;
    const color = GROUND_COLORS.plan;
    const width = 0.9;
    const alpha = 0.6;
    const { n, s, w, e } = spec.edge;
    const dashed = (fixed, from, to, horizontal) => {
        for (let k = 0; k < 3; k++) {
            const a = Math.max(from, k / 3 + 0.07);
            const b = Math.min(to, k / 3 + 0.26);
            if (b <= a) continue;
            if (horizontal) line(a, fixed, b, fixed, color, width, alpha);
            else line(fixed, a, fixed, b, color, width, alpha);
        }
    };
    if (n) dashed(d, w ? d : 0, e ? 1 - d : 1, true);
    if (s) dashed(1 - d, w ? d : 0, e ? 1 - d : 1, true);
    if (w) dashed(d, n ? d : 0, s ? 1 - d : 1, false);
    if (e) dashed(1 - d, n ? d : 0, s ? 1 - d : 1, false);
    // Innenecken: Linie bis zum Knick weiterführen
    const nub = spec.nub;
    if (nub.nw) { line(0, d, d, d, color, width, alpha); line(d, 0, d, d, color, width, alpha); }
    if (nub.ne) { line(1 - d, d, 1, d, color, width, alpha); line(1 - d, 0, 1 - d, d, color, width, alpha); }
    if (nub.sw) { line(0, 1 - d, d, 1 - d, color, width, alpha); line(d, 1 - d, d, 1, color, width, alpha); }
    if (nub.se) { line(1 - d, 1 - d, 1, 1 - d, color, width, alpha); line(1 - d, 1 - d, 1 - d, 1, color, width, alpha); }
}

function shadeHex(color, factor) {
    const n = parseInt(color.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * factor))));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
}

// --------------------------------------------------------------------------
// Wasser: Tiefenfeld einmal in eine kleine Textur malen und weichzeichnen (Rasterraum, PX Pixel je Zelle).
// Die Szene stellt die Textur isometrisch unter die Insel. So gibt es keine Tiefenstufen entlang der
// gestuften Küste, sondern einen ruhigen Verlauf von flach (am Ufer) zu tief.
// --------------------------------------------------------------------------

export const WATER_PX = 12;

// Grundton einer Landoberfläche unter den Kacheln (falls zwischen zwei Kacheln eine Fuge entsteht)
const LAND_UNDER = { road: "asphalt" };
const landColor = kind => {
    if (!kind || OVER_WATER.has(kind)) return null;
    const c = GROUND_COLORS[LAND_UNDER[kind] || kind];
    return typeof c === "string" ? c : GROUND_COLORS.grass;
};
const rgbOf = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));

export function buildWaterField(scene, map, depth, kind = null, key = "water_field") {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const { width, height } = map;
    const PX = WATER_PX;
    const w = width * PX, h = height * PX;
    // Tiefe je Pixel (0 = Ufer, 1 = tief), Land zählt als Ufer
    let field = new Float32Array(w * h);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const d = Math.min(4, depth[y * width + x]);
            const value = Math.max(0, d - 1) / 3;
            for (let py = 0; py < PX; py++) field.fill(value, (y * PX + py) * w + x * PX, (y * PX + py) * w + x * PX + PX);
        }
    }
    // separierbare Box-Unschärfe, dreimal (nähert einen Gauß an), Radius etwa eine Zelle
    const radius = PX + 1;
    const blur = (src, horizontal) => {
        const out = new Float32Array(w * h);
        const n = horizontal ? w : h, m = horizontal ? h : w;
        for (let j = 0; j < m; j++) {
            const idx = i => (horizontal ? j * w + i : i * w + j);
            let sum = 0;
            for (let i = -radius; i <= radius; i++) sum += src[idx(Math.min(n - 1, Math.max(0, i)))];
            for (let i = 0; i < n; i++) {
                out[idx(i)] = sum / (radius * 2 + 1);
                sum += src[idx(Math.min(n - 1, i + radius + 1))] - src[idx(Math.max(0, i - radius))];
            }
        }
        return out;
    };
    for (let k = 0; k < 3; k++) field = blur(blur(field, true), false);

    const tones = GROUND_COLORS.water.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
    const texture = scene.textures.createCanvas(key, w, h);
    const ctx = texture.getContext();
    const image = ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
        const t = Math.min(1, Math.max(0, field[i])) * (tones.length - 1);
        const a = Math.min(tones.length - 2, Math.floor(t));
        const f = t - a;
        for (let c = 0; c < 3; c++) image.data[i * 4 + c] = Math.round(tones[a][c] * (1 - f) + tones[a + 1][c] * f);
        image.data[i * 4 + 3] = 255;
    }
    // Lichtglitzer auf tieferem Wasser: kurze Striche entlang (1, -1) im Raster = waagerecht auf dem Bildschirm
    {
        let seed = 7;
        const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const count = Math.round(width * height * 0.5);
        for (let k = 0; k < count; k++) {
            const x0 = Math.floor(rand() * w), y0 = Math.floor(rand() * h);
            const depthHere = field[y0 * w + x0];
            if (depthHere < 0.25) continue;
            const len = 5 + Math.floor(rand() * 7);
            const strength = (rand() < 0.6 ? 20 : -10) * Math.min(1, depthHere * 1.4);
            // zwei benachbarte Diagonalen: der Strich ist geschlossen, keine Punktreihe
            for (let j = 0; j < len; j++) {
                const fade = Math.sin(Math.PI * (j + 0.5) / len);
                for (const [x, y] of [[x0 + j, y0 - j], [x0 + j + 1, y0 - j]]) {
                    if (x >= w || y < 0) continue;
                    const i = (y * w + x) * 4;
                    for (let c = 0; c < 3; c++) image.data[i + c] = Math.max(0, Math.min(255, image.data[i + c] + strength * fade));
                }
            }
        }
    }
    // Landzellen im Grundton ihrer Oberfläche: Fugen zwischen Kacheln zeigen dann Rasen/Sand/Asphalt statt Wasser.
    // Randpixel zur Wasserseite bleiben Wasser, damit die Filterung kein Land ins Wasser mischt.
    if (kind) {
        const water = (x, y) => !landColor(kind(x, y));
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const c = landColor(kind(x, y));
                if (!c) continue;
                const rgb = rgbOf(c);
                for (let py = 0; py < PX; py++) {
                    for (let px = 0; px < PX; px++) {
                        const dx = px === 0 ? -1 : px === PX - 1 ? 1 : 0;
                        const dy = py === 0 ? -1 : py === PX - 1 ? 1 : 0;
                        if ((dx && water(x + dx, y)) || (dy && water(x, y + dy)) || (dx && dy && water(x + dx, y + dy))) continue;
                        const i = ((y * PX + py) * w + x * PX + px) * 4;
                        image.data[i] = rgb[0];
                        image.data[i + 1] = rgb[1];
                        image.data[i + 2] = rgb[2];
                    }
                }
            }
        }
    }
    ctx.putImageData(image, 0, 0);
    texture.refresh();
    return key;
}

// --------------------------------------------------------------------------
// Fläche einer Zellmenge (z. B. eines gesperrten Bezirks) als Dreiecke in Weltkoordinaten.
// Außenkanten und Löcher (z. B. der Platz in der Mitte eines Bezirks) werden zusammen trianguliert:
// jede Stelle wird genau einmal gefüllt, keine Fugen und keine doppelte Deckkraft.
// --------------------------------------------------------------------------

// Randschleifen im Raster. Außen im Uhrzeigersinn (Fläche > 0), Löcher gegen den Uhrzeigersinn.
export function outlineCells(cells) {
    const has = (x, y) => cells.has(`${x},${y}`);
    const next = new Map();       // Startpunkt -> Liste von Endpunkten (gerichtete Kanten, Fläche rechts)
    const addEdge = (ax, ay, bx, by) => {
        const k = `${ax},${ay}`;
        if (!next.has(k)) next.set(k, []);
        next.get(k).push([bx, by]);
    };
    for (const key of cells) {
        const [x, y] = key.split(",").map(Number);
        if (!has(x, y - 1)) addEdge(x, y, x + 1, y);
        if (!has(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1);
        if (!has(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1);
        if (!has(x - 1, y)) addEdge(x, y + 1, x, y);
    }
    // An Punkten, wo sich zwei Flächen nur über Eck berühren, rechts abbiegen: Schleifen bleiben einfach
    const pick = (list, px, py, cx, cy) => {
        if (list.length === 1) return list.shift();
        const dx = cx - px, dy = cy - py;
        const rank = ([nx, ny]) => {
            const ex = nx - cx, ey = ny - cy;
            if (ex === -dy && ey === dx) return 0;      // rechts
            if (ex === dx && ey === dy) return 1;       // geradeaus
            return 2;                                    // links
        };
        let best = 0;
        list.forEach((p, i) => { if (rank(p) < rank(list[best])) best = i; });
        return list.splice(best, 1)[0];
    };
    const loops = [];
    for (const [startKey, list] of next) {
        while (list.length) {
            const [sx, sy] = startKey.split(",").map(Number);
            const loop = [[sx, sy]];
            let [px, py] = [sx, sy];
            let [cx, cy] = list.shift();
            let guard = 0;
            while (!(cx === sx && cy === sy) && guard++ < 100000) {
                loop.push([cx, cy]);
                const out = next.get(`${cx},${cy}`);
                if (!out || !out.length) break;
                const n = pick(out, px, py, cx, cy);
                [px, py] = [cx, cy];
                [cx, cy] = n;
            }
            // gerade Strecken zusammenfassen
            const simple = loop.filter((p, i) => {
                const a = loop[(i - 1 + loop.length) % loop.length];
                const b = loop[(i + 1) % loop.length];
                return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1]));
            });
            if (simple.length >= 3) loops.push(simple);
        }
    }
    return loops;
}

const loopArea = loop => loop.reduce((sum, [x, y], i) => {
    const [nx, ny] = loop[(i + 1) % loop.length];
    return sum + x * ny - nx * y;
}, 0) / 2;

function insideLoop(loop, px, py) {
    let inside = false;
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
        const [xi, yi] = loop[i], [xj, yj] = loop[j];
        if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
}

// Dreiecke [x1, y1, x2, y2, x3, y3] in Weltkoordinaten
export function triangulateCells(cells) {
    const loops = outlineCells(cells);
    const outers = loops.filter(l => loopArea(l) > 0).map(loop => ({ loop, holes: [] }));
    if (!outers.length) return [];
    for (const hole of loops.filter(l => loopArea(l) < 0)) {
        // Mitte der ersten Kante liegt sicher im Inneren der umgebenden Außenkante
        const [ax, ay] = hole[0], [bx, by] = hole[1];
        const mx = (ax + bx) / 2, my = (ay + by) / 2;
        const owner = outers.find(o => insideLoop(o.loop, mx, my))
            || outers.reduce((a, b) => (loopArea(a.loop) > loopArea(b.loop) ? a : b));
        owner.holes.push(hole);
    }
    const triangles = [];
    for (const { loop, holes } of outers) {
        const coords = [];
        const holeIndices = [];
        loop.forEach(([x, y]) => coords.push(x, y));
        for (const hole of holes) {
            holeIndices.push(coords.length / 2);
            hole.forEach(([x, y]) => coords.push(x, y));
        }
        const index = Phaser.Geom.Polygon.Earcut(coords, holeIndices.length ? holeIndices : null, 2);
        for (let i = 0; i < index.length; i += 3) {
            const tri = [];
            for (let k = 0; k < 3; k++) {
                const p = iso(coords[index[i + k] * 2], coords[index[i + k] * 2 + 1]);
                tri.push(p.x, p.y);
            }
            triangles.push(tri);
        }
    }
    return triangles;
}
