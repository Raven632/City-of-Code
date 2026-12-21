// Beschreibung des Bodens ohne Zeichnen (rein, auch in Node nutzbar): Oberfläche je Kachel, Bordsteine, Zebrastreifen,
// Wassertiefe. ground.js zeichnet daraus den Atlas, traffic.js baut daraus Fahrspuren und Gehwege.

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
const SCATTER_VARIANTS = 3;      // Streumuster je Oberfläche (gleicher Grundton)

const SEA = new Set(["water", "water_deep"]);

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
export const OVER_WATER = new Set(["water", "bridge", "pier"]);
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
