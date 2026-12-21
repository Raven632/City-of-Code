// Stadtmodell als SVG – wie ein Architekturmodell: helle Baukörper auf einer dunklen Grundplatte.
// Aus Code gezeichnet (keine Bilddateien), in denselben gedämpften Farben wie die Spielkarte.
//   variant "city":  fertige Stadt (Startseite)
//   variant "plan":  Stadt im Aufbau, geplante Gebäude als gestrichelte Umrisse
//   variant "night": fertige Stadt am Abend, Fenster und Laternen leuchten (Anmeldung)
//   built: n         nur die ersten n Gebäude in Bau-Reihenfolge stehen, der Rest ist geplant (Wachstum)
//   ghost: {...}     ein Gebäude wird gerade platziert (grüner Umriss wie im Baumodus)
import { t } from "../core/language.js";

const W = 44;          // Kachelbreite
const H = 22;          // Kachelhöhe
const N = 13;          // Raster N × N
const SLAB = 16;       // Dicke der Grundplatte

const P = (x, y, z = 0) => [(x - y) * W / 2, (x + y) * H / 2 - z];
const pts = list => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
const poly = (points, fill, extra = "") => `<polygon points="${pts(points)}" fill="${fill}" ${extra}/>`;
const hash = (a, b, c = 0) => Math.abs((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) % 100;

// Material des Modells: Tag und Abend
const DAY = {
    night: false,
    slabTop: "#171b22", slabLeft: "#0f1217", slabRight: "#0b0d11",
    grass: "#2b352c", grass2: "#2f3a30", road: "#20252d", roadLine: "#3a414c",
    water: "#18232e", waterLine: "#2a3a4a", plaza: "#252a32",
    top: "#e4e6ea", left: "#b8bdc6", right: "#8f95a0", roofBack: "#c7c1ba",
    window: "#5d7fbf", windowOff: "#5d7fbf", roofWarm: "#a98d7d",
    tree: "#56705a", treeDark: "#46604b",
    accent: "#93abd9", planLine: "#6f86b5", labelHalo: "#12151b"
};
const NIGHT = {
    ...DAY,
    night: true,
    slabTop: "#101318", slabLeft: "#0b0d11", slabRight: "#08090c",
    grass: "#1a211b", grass2: "#1d251e", road: "#14171c", roadLine: "#2a2f37",
    water: "#111a23", waterLine: "#1f2c39", plaza: "#191d23",
    top: "#5d636e", left: "#454a54", right: "#33373f", roofBack: "#4f4b48",
    window: "#e6c178", windowOff: "#262a31", roofWarm: "#5e4d44",
    tree: "#2f3f31", treeDark: "#28362a"
};
let C = DAY;

// Straßen, Fluss, Platz
const ROAD_ROWS = [6];
const ROAD_COLS = [4, 9];
const RIVER = new Set(["0,10", "1,10", "2,10", "3,11", "4,11", "5,11", "6,11", "7,12", "8,12", "9,12", "10,12", "11,12", "12,12"]);
const isRoad = (x, y) => ROAD_ROWS.includes(y) || ROAD_COLS.includes(x);
const isRiver = (x, y) => RIVER.has(`${x},${y}`);

// Gebäude: [x, y, w, h, Höhe, Form, im Plan schon gebaut?]
const BUILDINGS = [
    [0, 0, 3, 3, 30, "office", true],      // Bauamt
    [5, 0, 2, 2, 18, "house", true],       // Wohnhaus
    [7, 0, 2, 2, 20, "house", true],
    [10, 0, 3, 3, 46, "office", false],    // Bank
    [0, 4, 2, 2, 16, "house", true],
    [2, 4, 2, 2, 22, "house", false],
    [5, 2, 4, 4, 40, "dome", false],       // Rathaus
    [10, 4, 3, 2, 24, "office", false],
    [0, 7, 3, 3, 26, "office", true],      // Lagerhaus
    [5, 7, 3, 3, 64, "tower", false],      // Wohnkomplex
    [10, 7, 3, 3, 28, "office", false],
    [5, 10, 2, 1, 14, "house", false],
    [10, 10, 3, 2, 82, "tower", false],    // Universität
    [3, 7, 1, 2, 12, "office", true]
];

// Reihenfolge, in der die Stadt wächst (Indizes in BUILDINGS)
const GROWTH = [0, 1, 4, 8, 13, 2, 5, 6, 7, 3, 10, 9, 11, 12];

// Bäume an Rändern und im Park
const TREES = [[3.5, 0.5], [3.4, 2.6], [8.6, 3.2], [9.6, 2.7], [12.4, 5.4], [0.5, 9.4], [2.5, 9.5], [8.5, 9.6], [12.5, 9.5],
    [7.5, 10.4], [3.4, 5.4], [12.3, 3.5], [0.6, 3.4], [6.5, 9.6]];

// Laternen an den Straßen (nur abends sichtbar)
const LAMPS = [[1, 5.9], [3, 5.9], [6, 6.9], [8, 5.9], [11, 6.9], [3.9, 2], [4.9, 9], [9.1, 2.5], [8.9, 9.5], [12, 5.9]];

function tile(x, y, fill) {
    return poly([P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)], fill);
}

// Quader von Höhe base bis base + z
function box(x, y, w, h, z, colors, inset = 0.14, base = 0) {
    const x0 = x + inset, y0 = y + inset, x1 = x + w - inset, y1 = y + h - inset;
    const top = base + z;
    return poly([P(x0, y1, base), P(x1, y1, base), P(x1, y1, top), P(x0, y1, top)], colors.left)
        + poly([P(x1, y1, base), P(x1, y0, base), P(x1, y0, top), P(x1, y1, top)], colors.right)
        + poly([P(x0, y0, top), P(x1, y0, top), P(x1, y1, top), P(x0, y1, top)], colors.top);
}

// Fenster zwischen den Höhen from und to (für die Bausteine einzelner Etagen)
function windows(x, y, w, h, z, from = 0, to = Infinity) {
    const inset = 0.14;
    const x0 = x + inset, y0 = y + inset, x1 = x + w - inset, y1 = y + h - inset;
    let out = "";
    for (let level = 8, floor = 0; level < z - 5; level += 9, floor++) {
        if (level < from || level >= to) continue;
        if (!C.night) {
            // Tag: durchgehende Fensterbänder
            out += poly([P(x0 + 0.15, y1, level), P(x1 - 0.15, y1, level), P(x1 - 0.15, y1, level + 3), P(x0 + 0.15, y1, level + 3)], C.window, 'opacity=".55"');
            out += poly([P(x1, y1 - 0.15, level), P(x1, y0 + 0.15, level), P(x1, y0 + 0.15, level + 3), P(x1, y1 - 0.15, level + 3)], C.window, 'opacity=".35"');
            continue;
        }
        // Abend: einzelne Fenster, manche erleuchtet
        const nx = Math.max(2, Math.round((x1 - x0) * 3));
        for (let i = 0; i < nx; i++) {
            const a = x0 + (x1 - x0) * (i + 0.2) / nx;
            const b = x0 + (x1 - x0) * (i + 0.75) / nx;
            const lit = hash(x * 10 + i, y * 10 + floor, 1) < 55;
            out += poly([P(a, y1, level), P(b, y1, level), P(b, y1, level + 3.5), P(a, y1, level + 3.5)], lit ? C.window : C.windowOff, lit ? 'opacity=".9"' : "");
        }
        const ny = Math.max(2, Math.round((y1 - y0) * 3));
        for (let i = 0; i < ny; i++) {
            const a = y0 + (y1 - y0) * (i + 0.2) / ny;
            const b = y0 + (y1 - y0) * (i + 0.75) / ny;
            const lit = hash(x * 10 + floor, y * 10 + i, 2) < 45;
            out += poly([P(x1, a, level), P(x1, b, level), P(x1, b, level + 3.5), P(x1, a, level + 3.5)], lit ? C.window : C.windowOff, lit ? 'opacity=".7"' : "");
        }
    }
    return out;
}

function planned([x, y, w, h, z], color = C.planLine, cls = "cm-plan") {
    const inset = 0.14;
    const x0 = x + inset, y0 = y + inset, x1 = x + w - inset, y1 = y + h - inset;
    const dash = `fill="none" stroke="${color}" stroke-width="1" stroke-dasharray="3 3"`;
    return `<g class="${cls}">`
        + `<polygon points="${pts([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)])}" fill="${color}" fill-opacity=".08" stroke="${color}" stroke-width="1"/>`
        + `<polyline points="${pts([P(x0, y1), P(x0, y1, z), P(x1, y1, z), P(x1, y1)])}" ${dash}/>`
        + `<polyline points="${pts([P(x1, y1, z), P(x1, y0, z), P(x1, y0)])}" ${dash}/>`
        + `<polyline points="${pts([P(x0, y1, z), P(x0, y0, z), P(x1, y0, z)])}" ${dash}/>`
        + `</g>`;
}

// Etagenhöhe der Bausteine
const FLOOR = 9;

// Ein Gebäude. Mit bricks = true besteht es aus Etagen-Bausteinen, die nacheinander aufgesetzt werden
// (Platzhalter @@k@@ wird später durch die Verzögerung des k-ten Bausteins ersetzt).
function building(b, built, bricks = false) {
    const [x, y, w, h, z, shape] = b;
    if (!built) return planned(b);

    let body = "";
    let k = 0;
    const brick = svg => (bricks ? `<g class="cm-brick" style="animation-delay:@@${k++}@@">${svg}</g>` : svg);

    if (bricks) {
        for (let base = 0; base < z; base += FLOOR) {
            const height = Math.min(FLOOR, z - base);
            body += brick(box(x, y, w, h, height, C, 0.14, base) + windows(x, y, w, h, z, base, base + FLOOR));
        }
    } else {
        body += box(x, y, w, h, z, C) + windows(x, y, w, h, z);
    }

    let roof = "";
    if (shape === "house") {
        // Satteldach
        const inset = 0.14;
        const x0 = x + inset, y0 = y + inset, x1 = x + w - inset, y1 = y + h - inset;
        const ym = (y0 + y1) / 2;
        const r = 9;
        roof += poly([P(x0, y0, z), P(x1, y0, z), P(x1, ym, z + r), P(x0, ym, z + r)], C.roofBack);
        roof += poly([P(x0, y1, z), P(x1, y1, z), P(x1, ym, z + r), P(x0, ym, z + r)], C.roofWarm);
        roof += poly([P(x1, y0, z), P(x1, y1, z), P(x1, ym, z + r)], C.right);
    } else if (shape === "dome") {
        const [cx, cy] = P(x + w / 2, y + h / 2, z);
        const r = Math.min(w, h) * 7;
        roof += `<ellipse cx="${cx}" cy="${cy}" rx="${r * 1.08}" ry="${r * 0.5}" fill="${C.left}"/>`;
        roof += `<path d="M ${cx - r} ${cy} A ${r} ${r * 0.95} 0 0 1 ${cx + r} ${cy} A ${r} ${r * 0.42} 0 0 1 ${cx - r} ${cy} Z" fill="${C.top}"/>`;
        roof += `<path d="M ${cx - r} ${cy} A ${r} ${r * 0.42} 0 0 0 ${cx + r} ${cy}" fill="none" stroke="${C.right}" stroke-width="1"/>`;
        roof += `<path d="M ${cx - r * 0.55} ${cy - r * 0.55} A ${r * 0.6} ${r * 0.6} 0 0 1 ${cx} ${cy - r * 0.93}" fill="none" stroke="#ffffff" stroke-opacity="${C.night ? ".15" : ".5"}" stroke-width="1.2"/>`;
    } else if (shape === "tower") {
        // Dachaufbau
        roof += box(x + w * 0.3, y + h * 0.3, w * 0.4, h * 0.4, 8, C, 0, z);
        if (C.night) {
            const [ax, ay] = P(x + w / 2, y + h / 2, z + 8);
            roof += `<circle cx="${ax}" cy="${ay - 4}" r="1.6" fill="#c96a6a" class="cm-blink"/>`;
        }
    }
    if (roof) body += brick(roof);
    return `<g class="cm-b">${body}</g>`;
}

function tree([x, y]) {
    const [cx, cy] = P(x, y);
    return `<g class="cm-t"><ellipse cx="${cx}" cy="${cy}" rx="5" ry="2.2" fill="#000" opacity=".25"/>`
        + `<rect x="${cx - 0.8}" y="${cy - 7}" width="1.6" height="7" fill="#4a3f35"/>`
        + `<circle cx="${cx}" cy="${cy - 10}" r="5.2" fill="${C.tree}"/>`
        + `<circle cx="${cx + 1.6}" cy="${cy - 8.8}" r="3.4" fill="${C.treeDark}"/></g>`;
}

function lamp([x, y]) {
    const [cx, cy] = P(x, y);
    return `<g class="cm-lamp"><circle cx="${cx}" cy="${cy - 12}" r="14" fill="url(#cm-glow)"/>`
        + `<rect x="${cx - 0.6}" y="${cy - 12}" width="1.2" height="12" fill="#3a3f47"/>`
        + `<circle cx="${cx}" cy="${cy - 12.5}" r="1.8" fill="#f0d08a"/></g>`;
}

function label([x, y, w, h, z], text, dx, dy) {
    const [ax, ay] = P(x + w / 2, y + h / 2, z + 4);
    return pointer(ax, ay, text, dx, dy);
}

function pointer(ax, ay, text, dx, dy, color = C.accent) {
    const tx = ax + dx;
    const ty = ay + dy;
    return `<g class="cm-label"><circle cx="${ax}" cy="${ay}" r="2" fill="${color}"/>`
        + `<polyline points="${ax},${ay} ${tx},${ty} ${tx + (dx > 0 ? 8 : -8)},${ty}" fill="none" stroke="${color}" stroke-width="1"/>`
        + `<text x="${tx + (dx > 0 ? 12 : -12)}" y="${ty + 3.5}" text-anchor="${dx > 0 ? "start" : "end"}" font-size="11" fill="#c9ced6" stroke="${C.labelHalo}" stroke-width="3" paint-order="stroke" font-family="Segoe UI, system-ui, sans-serif">${text}</text></g>`;
}

// Baumodus: grüner Footprint, halbtransparenter Baukörper und Mauszeiger
function ghostSvg({ x, y, w, h, z, text }) {
    const green = "#6fae84";
    const inset = 0.14;
    const x0 = x + inset, y0 = y + inset, x1 = x + w - inset, y1 = y + h - inset;
    let cells = "";
    for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
            cells += poly([P(x + dx, y + dy), P(x + dx + 1, y + dy), P(x + dx + 1, y + dy + 1), P(x + dx, y + dy + 1)], green, `fill-opacity=".28" stroke="${green}" stroke-opacity=".7" stroke-width="1"`);
        }
    }
    const shell = poly([P(x0, y1), P(x1, y1), P(x1, y1, z), P(x0, y1, z)], "#e4e6ea", 'fill-opacity=".35"')
        + poly([P(x1, y1), P(x1, y0), P(x1, y0, z), P(x1, y1, z)], "#b8bdc6", 'fill-opacity=".3"')
        + poly([P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], "#ffffff", `fill-opacity=".4" stroke="${green}" stroke-width="1.2"`);
    const [mx, my] = P(x + w * 0.75, y + h * 0.55, z * 0.4);
    const cursor = `<path d="M ${mx} ${my} l 0 15 l 4 -4 l 3 7 l 2.6 -1.2 l -3 -6.8 l 5.6 0 Z" fill="#e6e8ec" stroke="#0c0e12" stroke-width="1" class="cm-cursor"/>`;
    return `<g class="cm-ghost">${cells}${shell}${cursor}</g>`;
}

export function createCityModel({ variant = "city", labels = [], animate = true, built = null, crane = null, ghost = null } = {}) {
    C = variant === "night" ? NIGHT : DAY;
    const plan = variant === "plan" || built !== null;
    const isBuilt = (b, i) => built !== null ? GROWTH.indexOf(i) < built : (variant !== "plan" || b[6]);
    const showCrane = crane ?? variant === "plan";
    let ground = "";

    // Grundplatte mit Dicke
    ground += poly([P(0, N), P(N, N), P(N, N, -SLAB), P(0, N, -SLAB)], C.slabLeft);
    ground += poly([P(N, N), P(N, 0), P(N, 0, -SLAB), P(N, N, -SLAB)], C.slabRight);
    ground += poly([P(0, 0), P(N, 0), P(N, N), P(0, N)], C.slabTop);

    for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
            if (isRiver(x, y)) ground += tile(x, y, C.water);
            else if (isRoad(x, y)) ground += tile(x, y, ROAD_ROWS.includes(y) && ROAD_COLS.includes(x) ? C.plaza : C.road);
            else ground += tile(x, y, (x * 7 + y * 3) % 5 === 0 ? C.grass2 : C.grass);
        }
    }
    // Mittellinien
    for (const row of ROAD_ROWS) {
        const [ax, ay] = P(0, row + 0.5);
        const [bx, by] = P(N, row + 0.5);
        ground += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${C.roadLine}" stroke-width="1" stroke-dasharray="5 5"/>`;
    }
    for (const col of ROAD_COLS) {
        const [ax, ay] = P(col + 0.5, 0);
        const [bx, by] = P(col + 0.5, N);
        ground += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${C.roadLine}" stroke-width="1" stroke-dasharray="5 5"/>`;
    }
    // Wasserlinien
    for (const key of RIVER) {
        const [x, y] = key.split(",").map(Number);
        if ((x + y) % 2) continue;
        const [cx, cy] = P(x + 0.3, y + 0.5);
        ground += `<line x1="${cx}" y1="${cy}" x2="${cx + 9}" y2="${cy}" stroke="${C.waterLine}" stroke-width="1"/>`;
    }

    // Objekte von hinten nach vorne zeichnen
    const objects = [];
    BUILDINGS.forEach((b, i) => {
        // dort, wo gerade platziert wird, steht noch nichts
        if (ghost && ghost.x === b[0] && ghost.y === b[1]) return;
        objects.push({ depth: b[0] + b[1] + b[2] + b[3], svg: building(b, isBuilt(b, i), animate), i });
    });
    TREES.forEach(t => objects.push({ depth: t[0] + t[1] + 0.5, svg: tree(t) }));
    if (C.night) LAMPS.forEach(l => objects.push({ depth: l[0] + l[1] + 0.6, svg: lamp(l) }));
    if (ghost) objects.push({ depth: ghost.x + ghost.y + ghost.w + ghost.h, svg: ghostSvg(ghost) });
    objects.sort((a, b) => a.depth - b.depth);

    // Baukran im Plan-Modus
    let craneSvg = "";
    if (showCrane) {
        const [bx, by] = P(7.2, 5.2);
        craneSvg = `<g class="cm-crane" stroke="#8f95a0" stroke-width="1.6" fill="none">
            <line x1="${bx}" y1="${by}" x2="${bx}" y2="${by - 96}"/>
            <line x1="${bx - 30}" y1="${by - 92}" x2="${bx + 62}" y2="${by - 104}"/>
            <line class="cm-hook" x1="${bx + 48}" y1="${by - 102}" x2="${bx + 48}" y2="${by - 60}" stroke-width="1"/>
            <rect x="${bx + 44}" y="${by - 60}" width="8" height="6" fill="#8f95a0" stroke="none"/>
            <rect x="${bx - 34}" y="${by - 95}" width="10" height="7" fill="#6e7684" stroke="none"/></g>`;
    }

    let labelSvg = labels.map(([index, text, dx, dy]) => label(BUILDINGS[index], text, dx, dy)).join("");
    if (ghost?.text) {
        const [lx, ly] = P(ghost.x + ghost.w, ghost.y + ghost.h / 2, ghost.z * 0.6);
        labelSvg += pointer(lx, ly, ghost.text, 46, -34, "#6fae84");
    }

    // Animation wie mit Bausteinen: Gebäude in Bau-Reihenfolge, jede Etage einzeln von oben aufgesetzt
    const BUILDING_GAP = 0.26;
    const BRICK_GAP = 0.07;
    const body = objects.map(o => {
        if (o.i === undefined) return o.svg;
        const start = Math.max(0, GROWTH.indexOf(o.i)) * BUILDING_GAP + 0.15;
        return o.svg.replace(/@@(\d+)@@/g, (m, k) => `${(start + Number(k) * BRICK_GAP).toFixed(2)}s`);
    }).join("");
    const finished = (GROWTH.length * BUILDING_GAP + 10 * BRICK_GAP + 0.4).toFixed(2);

    const minX = -N * W / 2 - 10;
    const width = N * W + 20;
    const top = -110;
    const height = N * H + SLAB - top + 10;

    const wrapper = document.createElement("div");
    wrapper.className = `city-model city-model-${variant}`;
    wrapper.innerHTML = `
        <svg viewBox="${minX} ${top} ${width} ${height}" role="img" aria-label="${plan ? t("ui_model_plan_label") : t("ui_model_label")}">
            <defs>
                <radialGradient id="cm-glow">
                    <stop offset="0" stop-color="#f0c77a" stop-opacity=".45"/>
                    <stop offset="1" stop-color="#f0c77a" stop-opacity="0"/>
                </radialGradient>
            </defs>
            <style>
                .city-model.is-animated .cm-brick { animation: cm-brick .45s cubic-bezier(0.22, 1, 0.36, 1) both; }
                .city-model.is-animated .cm-plan { animation: cm-fade .5s cubic-bezier(0.22, 1, 0.36, 1) both .4s; }
                .city-model.is-animated .cm-label { animation: cm-fade .4s cubic-bezier(0.22, 1, 0.36, 1) both ${finished}s; }
                .city-model .cm-hook { animation: cm-hook 3s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: 50% 0; }
                .city-model .cm-blink { animation: cm-blink 1.6s steps(1) infinite; }
                .city-model .cm-ghost { animation: cm-pulse 2.4s ease-in-out infinite; }
                .city-model .cm-cursor { animation: cm-nudge 2.4s ease-in-out infinite; }
                @keyframes cm-brick { from { transform: translateY(-14px); opacity: 0; } }
                @keyframes cm-fade { from { opacity: 0; } }
                @keyframes cm-hook { from { transform: scaleY(.6); } to { transform: scaleY(1.2); } }
                @keyframes cm-blink { 50% { opacity: .15; } }
                @keyframes cm-pulse { 50% { opacity: .75; } }
                @keyframes cm-nudge { 50% { transform: translate(-3px, 2px); } }
                @media (prefers-reduced-motion: reduce) {
                    .city-model * { animation: none !important; }
                }
            </style>
            ${ground}
            ${body}
            ${craneSvg}
            ${labelSvg}
        </svg>`;
    if (animate) wrapper.classList.add("is-animated");
    C = DAY;
    return wrapper;
}
