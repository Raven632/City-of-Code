// Isometrische Stadt als SVG, aus Code gezeichnet statt generierter Bilder.
// Gleiche Kapitelfarben wie die Spielstadt, damit Startseite und Spiel zusammenpassen.

const W = 64;          // Kachelbreite
const H = 32;          // Kachelhöhe

const COLORS = ["#4f7fb0", "#b07a4f", "#6a8f4f", "#8a5fa8", "#a8b3c2"];

// buildings: [Zeile, Spalte, Höhe in px, Farbindex]
export const CITY = {
    size: 10, roadRow: 4, roadCol: 5, riverCol: 9, seed: 7,
    buildings: [
        [3, 4, 70, 0], [3, 3, 34, 1], [2, 4, 46, 3], [3, 6, 96, 0], [2, 6, 40, 4],
        [5, 4, 28, 1], [5, 6, 54, 2], [6, 6, 30, 1], [5, 3, 40, 4], [3, 7, 58, 3],
        [5, 7, 36, 0], [6, 4, 22, 2], [2, 3, 24, 1], [6, 7, 44, 4], [3, 2, 20, 2]
    ],
    dirt: [],
    cranes: []
};

// Neue Stadt im Aufbau: erste Gebäude, Baugruben, ein Kran
export const BUILD_SITE = {
    size: 7, roadRow: 3, roadCol: 3, riverCol: 6, seed: 3,
    buildings: [[2, 2, 34, 0], [4, 2, 22, 1], [2, 4, 18, 4]],
    dirt: [[4, 4], [4, 5], [5, 4], [2, 5]],
    cranes: [[4, 4]]
};

const shade = (hex, f) => {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * f))));
    return `rgb(${c.join(",")})`;
};

const pos = (r, c) => [(c - r) * W / 2, (c + r) * H / 2];
const poly = (points, fill) => `<polygon points="${points.map(p => p.join(",")).join(" ")}" fill="${fill}"/>`;

function tile(r, c, fill) {
    const [x, y] = pos(r, c);
    return poly([[x, y], [x + W / 2, y + H / 2], [x, y + H], [x - W / 2, y + H / 2]], fill);
}

function box(r, c, height, color) {
    const [x, y] = pos(r, c);
    const inset = 8;
    const top = y + inset / 2 - height;
    const hw = W / 2 - inset;
    const hh = H / 2 - inset / 2;
    const cy = y + H / 2;

    const left = [[x - hw, cy], [x, cy + hh], [x, cy + hh - height], [x - hw, cy - height]];
    const right = [[x + hw, cy], [x, cy + hh], [x, cy + hh - height], [x + hw, cy - height]];
    const roof = [[x, top + inset / 2], [x + hw, cy - height], [x, cy + hh - height], [x - hw, cy - height]];

    // Fensterreihen auf beiden Seiten
    let windows = "";
    for (let level = 12; level < height - 6; level += 12) {
        const wy = cy - level;
        windows += `<line x1="${x - hw + 5}" y1="${wy + 2}" x2="${x - 4}" y2="${wy + hh - 2}" stroke="${shade(color, 1.35)}" stroke-width="2" stroke-dasharray="4 4"/>`;
        windows += `<line x1="${x + 4}" y1="${wy + hh - 2}" x2="${x + hw - 5}" y2="${wy + 2}" stroke="${shade(color, 1.05)}" stroke-width="2" stroke-dasharray="4 4"/>`;
    }

    return poly(left, shade(color, 0.85)) + poly(right, shade(color, 0.6)) + windows + poly(roof, shade(color, 1.15));
}

function crane(r, c) {
    const [x, y] = pos(r, c);
    const base = y + H / 2;
    const topY = base - 150;
    const steel = "#e0b23e";
    return `<rect x="${x - 3}" y="${topY}" width="6" height="150" fill="${steel}"/>` +
        `<line x1="${x - 3}" y1="${topY + 8}" x2="${x + 3}" y2="${base}" stroke="#9c7a24" stroke-width="1"/>` +
        `<line x1="${x - 40}" y1="${topY + 20}" x2="${x + 110}" y2="${topY - 10}" stroke="${steel}" stroke-width="5"/>` +
        `<rect x="${x - 46}" y="${topY + 14}" width="14" height="12" fill="#6b5a2a"/>` +
        `<line x1="${x + 80}" y1="${topY - 4}" x2="${x + 80}" y2="${topY + 70}" stroke="#c9ced6" stroke-width="1.5"/>` +
        `<rect x="${x + 72}" y="${topY + 70}" width="16" height="10" fill="#b07a4f"/>`;
}

function tree(r, c, dx, dy) {
    const [x, y] = pos(r, c);
    const tx = x + dx;
    const ty = y + H / 2 + dy;
    return `<rect x="${tx - 1.5}" y="${ty - 6}" width="3" height="7" fill="#4a3826"/>` +
        `<circle cx="${tx}" cy="${ty - 11}" r="7" fill="#3f7a3a"/>` +
        `<circle cx="${tx - 2}" cy="${ty - 13}" r="3" fill="#5a9a4f"/>`;
}

export function createIsoCity(layout = CITY) {
    const { size: SIZE, roadRow: ROAD_ROW, roadCol: ROAD_COL, riverCol: RIVER_COL } = layout;
    const occupied = new Map(layout.buildings.map(([r, c, h, i]) => [`${r},${c}`, [h, i]]));
    const dirt = new Set(layout.dirt.map(String));
    const cranes = new Set(layout.cranes.map(String));
    let random = layout.seed;
    const next = () => (random = (random * 9301 + 49297) % 233280) / 233280;

    let ground = "";
    let objects = [];

    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            const isRoad = r === ROAD_ROW || c === ROAD_COL;
            const isRiver = c === RIVER_COL;
            const isDirt = dirt.has(`${r},${c}`);
            ground += tile(r, c, isRiver ? "#2f6d8f" : isRoad ? "#3c4149" : isDirt ? "#6b5537" : (r + c) % 2 ? "#3d5a32" : "#43623a");

            const building = occupied.get(`${r},${c}`);
            if (cranes.has(`${r},${c}`)) {
                objects.push([r + c + 0.5, crane(r, c)]);
            } else if (building) {
                objects.push([r + c, box(r, c, building[0], COLORS[building[1]])]);
            } else if (!isRoad && !isRiver && !isDirt && next() > 0.45) {
                objects.push([r + c, tree(r, c, (next() - 0.5) * 20, (next() - 0.5) * 8)]);
            }
        }
    }

    // Mittellinien der Straßen
    const [ax, ay] = pos(ROAD_ROW, 0);
    const [bx, by] = pos(ROAD_ROW, SIZE - 1);
    const [cx, cy] = pos(0, ROAD_COL);
    const [dx, dy] = pos(SIZE - 1, ROAD_COL);
    ground += `<line x1="${ax}" y1="${ay + H / 2}" x2="${bx}" y2="${by + H / 2}" stroke="#8a8f96" stroke-width="1.5" stroke-dasharray="6 6"/>`;
    ground += `<line x1="${cx}" y1="${cy + H / 2}" x2="${dx}" y2="${dy + H / 2}" stroke="#8a8f96" stroke-width="1.5" stroke-dasharray="6 6"/>`;

    // hinten zuerst zeichnen, damit vordere Objekte davor liegen
    objects.sort((a, b) => a[0] - b[0]);

    const minX = -SIZE * W / 2;
    const width = SIZE * W;
    const top = layout.cranes.length ? -170 : -110;
    const height = SIZE * H - top + 10;

    const wrapper = document.createElement("div");
    wrapper.className = "iso-city";
    wrapper.innerHTML = `
        <svg viewBox="${minX} ${top} ${width} ${height}" role="img" aria-label="City of Code">
            ${ground}
            ${objects.map(o => o[1]).join("")}
        </svg>`;
    return wrapper;
}
