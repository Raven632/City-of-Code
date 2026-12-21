// Verkehr und Passanten der Modellstadt: Fahrspuren, Gehwege, Routen und ein einfacher Schritt-Simulator.
// Rein (kein Phaser, kein DOM): in Node testbar, siehe scripts/test-traffic.mjs. CityScene.js zeichnet nur.
//
// Raster wie in der Karte: x nach rechts unten, y nach links unten (Bildschirm), Zelle (x, y) reicht von x bis x + 1.
// Richtungen 0..3 = +x, +y, -x, -y. Rechtsverkehr wie in Deutschland: "rechts" von Richtung d ist (d + 1) % 4
// (Raster mit y nach unten, die Isometrie spiegelt nicht).
//
// - Autos und Räder fahren auf Fahrspuren der Straßen und Brücken: je Fahrtrichtung eine Spur rechts der Mitte,
//   Räder am rechten Rand der Spur. Kreuzungen: geradeaus, links, rechts; Wenden nur in Sackgassen.
// - Weitere Räder fahren auf Wegen, dem Platz und dem Steg (eigene Spuren, rechts der Wegmitte) und queren
//   Straßen dort, wo ein Weg auf beiden Seiten weitergeht.
// - Passanten gehen auf den Gehwegen der Straßenfelder, auf Wegen, Platz, Steg und Brücken und queren Straßen nur
//   an Zebrastreifen und Wegquerungen.
// - Alles nur in offenen Bezirken; Felder ohne Bezirk zählen zum nächsten Bezirk (wie bei den Bürgern bisher).
// - Abstand: jedes Fahrzeug prüft seinen Weg der nächsten LOOK_N * LOOK_STEP Felder gegen die anderen Fahrzeuge.
//   Kreuzungen und Sackgassen sind "Tore": hinein nur, wenn kein Fahrzeug darin einen kreuzenden Weg fährt.
//   Gegen Verklemmungen: Wartezeit am Tor und hinter einem stehenden Fahrzeug ist begrenzt.
// - Geparkte Autos stehen am Bordstein (PARK_OFFSET); die Spur daneben rückt dort zur Mitte (laneParked).
import { describeGround } from "./groundSpec.js";
import { nearestZoneGrid } from "./cityMap.js";

// ---------------------------------------------------------------------------
// Stadtleben wächst mit dem Fortschritt. EINE Tabelle: abgeschlossene Missionen -> Mengen.
// Bürger wie bisher (ab Mission 3 ziehen Leute ein, Reaktion "citizens"), dazu ab Mission 1 zwei Passanten.
// Autos: je weiterem offenen Bezirk eines mehr (das neue fährt im neuen Bezirk los).
// ---------------------------------------------------------------------------
export const LIFE = [
    { missions: 0, cars: 0, bikes: 0, citizens: 0 },
    { missions: 1, cars: 1, bikes: 0, citizens: 2 },
    { missions: 2, cars: 2, bikes: 1, citizens: 2 },
    { missions: 3, cars: 3, bikes: 1, citizens: 6 },
    { missions: 4, cars: 4, bikes: 2, citizens: 8 },
    { missions: 5, cars: 6, bikes: 3, citizens: 8 },
    { missions: 6, cars: 7, bikes: 3, citizens: 14 },
    { missions: 10, cars: 8, bikes: 4, citizens: 20 },
    { missions: 11, cars: 8, bikes: 4, citizens: 30 },
    { missions: 14, cars: 9, bikes: 4, citizens: 36 },
    { missions: 19, cars: 10, bikes: 4, citizens: 46 },
    { missions: 20, cars: 10, bikes: 4, citizens: 54 }
];
export const CARS_PER_EXTRA_ZONE = 1;

export function lifeFor(completed, zones = 1) {
    let row = LIFE[0];
    for (const r of LIFE) if (completed >= r.missions) row = r;
    const extra = row.cars ? Math.max(0, zones - 1) * CARS_PER_EXTRA_ZONE : 0;
    return { cars: row.cars + extra, bikes: row.bikes, citizens: row.citizens };
}

// Maße in Feldern (1 Feld = etwa 10 m), Tempo in Feldern je Sekunde
export const CAR = { length: 0.46, width: 0.18, lane: 0.115, laneParked: 0.085, speed: [1.0, 1.35], turn: { R: 0.55, L: 0.75, U: 0.4 } };
export const BIKE = { length: 0.17, width: 0.06, lane: 0.26, laneParked: 0.13, pathLane: 0.14, speed: [0.5, 0.7], turn: { R: 0.4, L: 0.45, U: 0.3 } };
export const WALK = { speed: [0.28, 0.4], slow: 0.4, pause: [1, 3] };
export const PARK_OFFSET = 0.265;          // geparktes Auto: Abstand seiner Mitte von der Mittellinie
export const CARS_PER_ZONE = 5;            // geparkte Autos je offenem Bezirk (höchstens)
const ACCEL = 0.9, DECEL = 1.6, BRAKE = 4, CURVE_DECEL = 0.7, GAP = 0.08;
export const LOOK_STEP = 0.1, LOOK_N = 20;
// Gegen Verklemmungen: wer DEADLOCK_CHECK s steht, verfolgt die Kette "wartet auf"; läuft sie im Kreis (oder steht
// das Fahrzeug STUCK_LIMIT s), fährt es trotzdem: in die Kreuzung bzw. GHOST_TIME s ohne Abstandsprüfung
const DEADLOCK_CHECK = 2, STUCK_LIMIT = 20, GHOST_TIME = 1.5;
const CROSS_RADIUS = 1.0;                  // Querung frei, wenn kein Fahrzeug näher ist
const CROSS_ASK = 2.5;                     // s warten, dann halten die Autos vor der Querung
const CROSS_WAIT = 8;                      // s am Zebrastreifen, dann geht der Passant woandershin
const ZEBRA_AT = [0.22, 0.78];             // Mitte der Zebrastreifen im Feld (ground.js: 0.08..0.36 und 0.64..0.92)
const SIDE = 0.075, SIDE_BRIDGE = 0.05;    // Gehweglinie: Mitte des Gehwegs (0.15) bzw. der Brüstung (0.1)
export const ROAD = 0, PATH = 1;

const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const REV = d => (d + 2) & 3, RIGHT = d => (d + 1) & 3, LEFT = d => (d + 3) & 3;
const hash = (x, y) => Math.abs((x * 73856093) ^ (y * 19349663)) % 1000;
const smooth = k => k * k * (3 - 2 * k);

// Zufall mit Startwert (gleiche Läufe in Tests)
export function rng(seed = 1) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ---------------------------------------------------------------------------
// Parkplätze: nur auf geraden Straßenstücken neben einem Baugrundstück, nie auf Kreuzungen, Zebrastreifen (Feld vor
// einer Kreuzung) oder Brücken; nur am Rand zu einem Grundstück, das im Bild HINTER der Straße liegt (nordwestlich):
// ein Gebäude dort kann das Auto nie verdecken. Feste Reihenfolge je Feld (Hash), Abstand mindestens `gap` Felder
// (sonst drei). `taken`: schon belegte Plätze (für weitere Autos bei reduzierter Bewegung, dort mit Abstand zwei).
// Alle Bezirke in EINEM Durchgang über die Karte (parkingCandidates), ausgewählt wird je Bezirk (selectSpots).
// ---------------------------------------------------------------------------
export function parkingCandidates(map, areaOf) {
    const road = (x, y) => map.at("Roads", x, y) === "road";
    const roadLike = (x, y) => road(x, y) || map.at("Roads", x, y) === "bridge";
    const count = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => roadLike(x + dx, y + dy)).length;
    const junction = (x, y) => roadLike(x, y) && count(x, y) >= 3;
    const lotZone = (x, y) => (map.inside(x, y) && map.isBuildable(x, y) ? map.zoneOf(x, y) : null);
    const byZone = new Map();
    const add = (zone, spot) => { if (!byZone.has(zone)) byZone.set(zone, []); byZone.get(zone).push(spot); };
    const c = 0.5 - PARK_OFFSET;
    for (let y = 1; y < map.height - 1; y++) {
        for (let x = 1; x < map.width - 1; x++) {
            if (!road(x, y)) continue;
            const alongX = road(x - 1, y) && road(x + 1, y) && !roadLike(x, y - 1) && !roadLike(x, y + 1);
            const alongY = road(x, y - 1) && road(x, y + 1) && !roadLike(x - 1, y) && !roadLike(x + 1, y);
            // Grundstück und Straße gehören zum selben Bezirk (sonst läge das Auto unter dem Schleier des Nachbarn)
            if (alongX && !junction(x - 1, y) && !junction(x + 1, y)) {
                const zone = lotZone(x, y - 1);
                if (zone && (!areaOf || areaOf[y * map.width + x] === zone)) add(zone, { x, y, cx: x + 0.5, cy: y + c, dir: "x", order: hash(x * 7 + (x + 0.5) * 10, y * 13 + (y + 0.3) * 10) });
            } else if (alongY && !junction(x, y - 1) && !junction(x, y + 1)) {
                const zone = lotZone(x - 1, y);
                if (zone && (!areaOf || areaOf[y * map.width + x] === zone)) add(zone, { x, y, cx: x + c, cy: y + 0.5, dir: "y", order: hash(x * 7 + (x + 0.3) * 10, y * 13 + (y + 0.5) * 10) });
            }
        }
    }
    // Reihenfolge wie bisher (Hash über die frühere Lage am Rand), damit dieselben Autos an denselben Stellen stehen
    for (const spots of byZone.values()) spots.sort((a, b) => a.order - b.order || a.x - b.x || a.y - b.y);
    return byZone;
}

export function selectSpots(spots, limit = CARS_PER_ZONE, taken = [], gap = 3) {
    const chosen = [];
    const near = (list, s) => list.some(o => Math.max(Math.abs(o.x - s.x), Math.abs(o.y - s.y)) < gap);
    for (const spot of spots) {
        if (chosen.length >= limit) break;
        if (near(chosen, spot) || near(taken, spot)) continue;
        chosen.push(spot);
    }
    return chosen;
}

export function parkingSpots(map, areaOf, zone, limit = CARS_PER_ZONE, taken = [], gap = 3) {
    return selectSpots(parkingCandidates(map, areaOf).get(zone) || [], limit, taken, gap);
}

// ---------------------------------------------------------------------------
// Bewegungen in einem Feld: von der Eintrittskante (Richtung din) zur Austrittskante (dout) auf der Spur.
// Bausteine: Gerade (mit weichem seitlichem Versatz, z. B. neben einem geparkten Auto) oder Kreisbogen.
// ---------------------------------------------------------------------------
function line(x0, y0, hx, hy, len, rx = 0, ry = 0, d0 = 0, d1 = 0) {
    return { t: 0, len, x0, y0, hx, hy, rx, ry, d0, d1 };
}
// Kreisbogen; der Radius darf sich weich ändern (Spur rückt an einem geparkten Auto zur Mitte)
function arc(cx, cy, R0, a0, sweep, R1 = R0) {
    const len = Math.abs(sweep) * (R0 + R1) / 2;
    return { t: 1, len, cx, cy, R0, R1, a0, sweep };
}

function evalPrim(q, s, out) {
    const k = q.len ? Math.min(1, Math.max(0, s / q.len)) : 0;
    if (q.t === 0) {
        const f = q.d0 + (q.d1 - q.d0) * smooth(k);
        out.x = q.x0 + q.hx * s + q.rx * f;
        out.y = q.y0 + q.hy * s + q.ry * f;
        out.dx = q.hx;
        out.dy = q.hy;
    } else {
        const a = q.a0 + q.sweep * k;
        const R = q.R0 + (q.R1 - q.R0) * smooth(k);
        const c = Math.cos(a), sn = Math.sin(a);
        out.x = q.cx + R * c;
        out.y = q.cy + R * sn;
        const sg = q.sweep > 0 ? 1 : -1;
        out.dx = -sn * sg;
        out.dy = c * sg;
    }
    return out;
}

// Punkt auf einer Bewegung bei Weglänge s (out: x, y, Tangente dx, dy)
export function evalMove(m, s, out) {
    const p = m.prims;
    if (s < 0) s = 0;
    for (let i = 0; i < p.length; i++) {
        if (s <= p[i].len || i === p.length - 1) return evalPrim(p[i], Math.min(s, p[i].len), out);
        s -= p[i].len;
    }
    return out;
}

function makeMove(world, net, ci, din, dout, opts) {
    const { W } = world;
    const x = ci % W, y = (ci - x) / W;
    const hx = DX[din], hy = DY[din], rx = -hy, ry = hx;
    const cx = x + 0.5, cy = y + 0.5;
    const type = dout === din ? "S" : dout === RIGHT(din) ? "R" : dout === LEFT(din) ? "L" : "U";
    const d = opts.lane, dP = opts.laneParked;
    // Spurversatz an Ein- und Austritt: neben einem geparkten Auto (eigenes Feld oder Nachbar) zur Mitte gerückt
    const parkedAt = (c, dir) => opts.parked.has(c * 4 + dir);
    const prev = ci - hx - hy * W, out = ci + DX[dout] + DY[dout] * W;
    let prims;
    if (type === "S") {
        const here = parkedAt(ci, din);
        const d0 = here || parkedAt(prev, din) ? dP : d;
        const d1 = here || parkedAt(out, din) ? dP : d;
        prims = [line(cx - 0.5 * hx, cy - 0.5 * hy, hx, hy, 1, rx, ry, d0, d1)];
    } else if (type === "U") {
        // Wenden in der Sackgasse: ein Stück hinein (opts.uturn), Halbkreis, zurück auf der Gegenspur. Nicht bis zur
        // Feldmitte: so bleibt das Fahrzeug (wie gezeichnet) vor einem Zebrastreifen an der hinteren Feldkante.
        const u = opts.uturn;
        const d0 = parkedAt(ci, din) || parkedAt(prev, din) ? dP : d, d1 = parkedAt(ci, REV(din)) || parkedAt(prev, REV(din)) ? dP : d;
        const tx = cx - (0.5 - u) * hx, ty = cy - (0.5 - u) * hy;
        prims = [
            line(cx - 0.5 * hx, cy - 0.5 * hy, hx, hy, u, rx, ry, d0, d),
            arc(tx, ty, d, Math.atan2(ry, rx), -Math.PI),
            line(tx, ty, -hx, -hy, u, -rx, -ry, d, d1)
        ];
    } else {
        // Abbiegen: Viertelkreis um die Ecke zwischen Eintritts- und Austrittskante
        const d0 = parkedAt(prev, din) ? dP : d, d1 = parkedAt(out, dout) ? dP : d;
        const ox = cx - 0.5 * hx + 0.5 * DX[dout], oy = cy - 0.5 * hy + 0.5 * DY[dout];
        const radius = off => (type === "R" ? 0.5 - off : 0.5 + off);
        const ex = cx - 0.5 * hx + d0 * rx, ey = cy - 0.5 * hy + d0 * ry;
        const r2x = -DY[dout], r2y = DX[dout];
        const fx = cx + 0.5 * DX[dout] + d1 * r2x, fy = cy + 0.5 * DY[dout] + d1 * r2y;
        const a0 = Math.atan2(ey - oy, ex - ox);
        let sweep = Math.atan2(fy - oy, fx - ox) - a0;
        while (sweep > Math.PI) sweep -= 2 * Math.PI;
        while (sweep <= -Math.PI) sweep += 2 * Math.PI;
        prims = [arc(ox, oy, radius(d0), a0, sweep, radius(d1))];
    }
    const m = {
        id: world.moves.length, net, cell: ci, x, y, din, dout, type, prims,
        len: prims.reduce((a, p) => a + p.len, 0),
        next: null,
        crossings: [],          // [Querung, Weglänge] auf dieser Bewegung (Straßennetz)
        crossCell: -1           // Wegnetz: dieses Feld ist eine Straßenquerung (Querung)
    };
    world.moves.push(m);
    return m;
}

// Netz aus Feldern (member) mit Spuren: Bewegungen je Feld und Eintrittsrichtung
function laneNet(world, name, member, opts) {
    const { W, H } = world;
    const N = W * H;
    const net = { name, member, moves: [], entering: new Array(N * 4), open: new Uint8Array(N), openNb: new Uint8Array(N), gate: new Uint8Array(N), opts };
    const inNet = (x, y) => x >= 0 && y >= 0 && x < W && y < H && member[y * W + x];
    for (let ci = 0; ci < N; ci++) {
        if (!member[ci]) continue;
        const x = ci % W, y = (ci - x) / W;
        for (let din = 0; din < 4; din++) {
            if (!inNet(x - DX[din], y - DY[din])) continue;
            const list = [];
            for (let dout = 0; dout < 4; dout++) {
                if (!inNet(x + DX[dout], y + DY[dout])) continue;
                if (opts.straightOnly?.[ci] && dout !== din && dout !== REV(din)) continue;
                const m = makeMove(world, net, ci, din, dout, opts);
                net.moves.push(m);
                list.push(m);
            }
            net.entering[ci * 4 + din] = list;
        }
    }
    for (const m of net.moves) {
        m.next = net.entering[(m.cell + DX[m.dout] + DY[m.dout] * W) * 4 + m.dout] || [];
        // Spur rückt hier zur Mitte (neben einem geparkten Auto)
        m.ramp = m.prims.some(p => p.t === 0 && (p.rx || p.ry) && (p.d0 !== opts.lane || p.d1 !== opts.lane)) || m.prims.some(p => p.t === 1 && p.R0 !== p.R1);
    }
    return net;
}

// ---------------------------------------------------------------------------
// Gehwege als Graph: Knoten (Punkte im Raster) und Kanten; Querungskanten tragen die Nummer ihrer Querung
// ---------------------------------------------------------------------------
function walkGraph(world, kindAt, specAt, walkableCell, crossingAt) {
    const { W, H } = world;
    const nodes = [], edges = [];
    const index = new Map();
    const node = (x, y) => {
        const key = `${Math.round(x * 1000)},${Math.round(y * 1000)}`;
        let id = index.get(key);
        if (id === undefined) {
            id = nodes.length;
            index.set(key, id);
            nodes.push({ id, x, y, cell: Math.floor(y) * W + Math.floor(x), edges: [] });
        }
        return id;
    };
    const link = (a, b, cross = -1) => {
        if (a === b || nodes[a].edges.some(e => edges[e].a === b || edges[e].b === b)) return;
        const id = edges.length;
        edges.push({ id, a, b, len: Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y), cross });
        nodes[a].edges.push(id);
        nodes[b].edges.push(id);
    };
    const corners = new Map();          // Straßenfeld -> [NW, NE, SW, SE] (Knoten oder -1)
    const roadAt = (x, y) => { const k = kindAt(x, y); return k === "road" || k === "bridge"; };
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const ci = y * W + x;
            if (walkableCell(x, y)) {
                const c = node(x + 0.5, y + 0.5);
                if (walkableCell(x - 1, y)) link(node(x - 0.5, y + 0.5), c);
                if (walkableCell(x, y - 1)) link(node(x + 0.5, y - 0.5), c);
                continue;
            }
            if (!roadAt(x, y)) continue;
            const spec = specAt(x, y);
            const e = spec.type === "bridge" ? SIDE_BRIDGE : SIDE;
            const { edge, nub } = spec;
            const has = [edge.n || edge.w || nub.nw, edge.n || edge.e || nub.ne, edge.s || edge.w || nub.sw, edge.s || edge.e || nub.se];
            const pos = [[e, e], [1 - e, e], [e, 1 - e], [1 - e, 1 - e]];
            const c4 = has.map((h, i) => (h ? node(x + pos[i][0], y + pos[i][1]) : -1));
            corners.set(ci, c4);
            // Teilpunkte je Gehwegseite (Lage entlang der Seite): Zebrastreifen, Anschluss eines Weges
            const splits = { n: [], s: [], w: [], e: [] };
            const across = [];
            if (spec.along === "x") {
                spec.zebra.forEach((on, i) => { if (on) across.push({ t: ZEBRA_AT[i], a: "n", b: "s", id: crossingAt.get(`${ci}:z${i}`) }); });
            } else if (spec.along === "y") {
                spec.zebra.forEach((on, i) => { if (on) across.push({ t: ZEBRA_AT[i], a: "w", b: "e", id: crossingAt.get(`${ci}:z${i}`) }); });
            }
            const sideNb = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
            for (const side of ["n", "s", "w", "e"]) {
                if (!edge[side]) continue;
                const [dx, dy] = sideNb[side];
                if (walkableCell(x + dx, y + dy)) splits[side].push({ t: 0.5, to: node(x + dx + 0.5, y + dy + 0.5) });
            }
            if (crossingAt.has(`${ci}:p`)) across.push({ t: 0.5, a: spec.along === "x" ? "n" : "w", b: spec.along === "x" ? "s" : "e", id: crossingAt.get(`${ci}:p`) });
            for (const c of across) { splits[c.a].push({ t: c.t }); splits[c.b].push({ t: c.t }); }
            const sidePoint = (side, t) => (side === "n" ? [t, e] : side === "s" ? [t, 1 - e] : side === "w" ? [e, t] : [1 - e, t]);
            const ends = { n: [0, 1], s: [2, 3], w: [0, 2], e: [1, 3] };
            for (const side of ["n", "s", "w", "e"]) {
                if (!edge[side]) continue;
                const pts = splits[side].sort((a, b) => a.t - b.t);
                let prev = c4[ends[side][0]];
                for (const p of pts) {
                    const [u, v] = sidePoint(side, p.t);
                    const id = node(x + u, y + v);
                    link(prev, id);
                    if (p.to !== undefined) link(id, p.to);
                    prev = id;
                }
                link(prev, c4[ends[side][1]]);
            }
            for (const c of across) {
                const [u0, v0] = sidePoint(c.a, c.t), [u1, v1] = sidePoint(c.b, c.t);
                link(node(x + u0, y + v0), node(x + u1, y + v1), c.id);
            }
        }
    }
    // Gehwege benachbarter Straßenfelder verbinden (über Eck an Kreuzungen und entlang der Straße)
    for (const [ci, c4] of corners) {
        const right = corners.get(ci + 1), down = corners.get(ci + W);
        if (right && (ci % W) + 1 < W) {
            if (c4[1] >= 0 && right[0] >= 0) link(c4[1], right[0]);
            if (c4[3] >= 0 && right[2] >= 0) link(c4[3], right[2]);
        }
        if (down) {
            if (c4[2] >= 0 && down[0] >= 0) link(c4[2], down[0]);
            if (c4[3] >= 0 && down[1] >= 0) link(c4[3], down[1]);
        }
    }
    return { nodes, edges };
}

// ---------------------------------------------------------------------------
// Aufbau. Sofort nur die Parkplätze (ein Durchgang über die Karte): die braucht das erste Bild. Spuren, Querungen
// und Gehwege baut build(); mit `lazy` erst auf Abruf (die Szene: nach dem ersten Bild im Leerlauf und nur, wenn
// es überhaupt Stadtleben gibt). Ohne `lazy` gleich hier (Tests).
// ---------------------------------------------------------------------------
export function createTraffic(map, { areaOf = nearestZoneGrid(map), ground = null, seed = 1, lazy = false } = {}) {
    const W = map.width, H = map.height, N = W * H;
    const world = { W, H, map, areaOf, time: 0, moves: [], crossings: [], vehicles: [], pedestrians: [], unlocked: [], random: rng(seed),
        stats: { ghosts: 0, forcedGates: 0, crossWaitsGivenUp: 0 }, nextId: 1, ready: false };
    world.cellOpen = new Uint8Array(N);
    world.parkedAt = new Map();     // Feld -> geparktes Auto (offene Bezirke), für die Zeichentiefe

    // Parkplätze aller Bezirke (die Szene stellt sie beim Öffnen eines Bezirks auf); Seite = Fahrtrichtung, deren
    // rechte Seite das geparkte Auto hat
    const candidates = parkingCandidates(map, areaOf);
    world.parked = {};
    const parkedSides = new Set();
    for (const z of Object.keys(map.zones).map(Number)) {
        world.parked[z] = selectSpots(candidates.get(z) || [], CARS_PER_ZONE);
        for (const s of world.parked[z]) parkedSides.add((s.y * W + s.x) * 4 + (s.dir === "x" ? 2 : 1));
    }

    world.build = () => {
        if (world.ready) return world;
        buildNets(world, ground || describeGround(map), parkedSides);
        world.ready = true;
        if (world.unlocked.length) setUnlocked(world, world.unlocked);
        return world;
    };
    world.setUnlocked = zones => setUnlocked(world, zones);
    world.step = dt => { if (world.ready) step(world, dt); };
    world.spawnVehicle = (kind, opts) => (world.ready ? spawnVehicle(world, kind, opts) : null);
    world.spawnPedestrian = opts => (world.ready ? spawnPedestrian(world, opts) : null);
    world.parkedSpots = zone => world.parked[zone] || [];
    world.parkingSpotsFor = (zone, limit, taken, gap) => selectSpots(candidates.get(zone) || [], limit, taken, gap);
    if (!lazy) world.build();
    return world;
}

function buildNets(world, ground, parkedSides) {
    const { W, H, map } = world;
    const N = W * H;
    const kindAt = ground.kind;
    const specs = new Array(N).fill(null);
    for (const tile of ground.tiles) specs[tile.y * W + tile.x] = ground.specs.get(tile.key);
    const specAt = (x, y) => specs[y * W + x];
    const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
    const isRoad = (x, y) => { const k = kindAt(x, y); return k === "road" || k === "bridge"; };
    const fountain = (x, y) => map.at("Decorations", x, y) === "fountain";
    // begehbar ohne Straße: Weg, Steg, Platz (ohne Brunnen)
    const walkableCell = (x, y) => inside(x, y) && !fountain(x, y) && ["path", "pier", "plaza"].includes(kindAt(x, y));
    world.kindAt = kindAt;
    world.isRoad = isRoad;
    world.walkableCell = walkableCell;
    // Richtung gerader Straßenstücke (1: entlang x, 2: entlang y), für die Zeichentiefe der Passanten
    world.alongAt = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (specs[i]?.along && isRoad(i % W, (i - (i % W)) / W)) world.alongAt[i] = specs[i].along === "x" ? 1 : 2;

    // Querungen: Zebrastreifen (Feld vor einer Kreuzung) und Wegquerungen (Weg auf beiden Seiten der Straße)
    const crossingAt = new Map();
    const addCrossing = (key, ci, x, y, kind) => {
        const c = { id: world.crossings.length, cell: ci, x, y, kind, count: 0, requestAt: -1 };
        world.crossings.push(c);
        crossingAt.set(key, c.id);
        return c;
    };
    const pathCrossing = new Uint8Array(N);
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            if (!isRoad(x, y)) continue;
            const ci = y * W + x, spec = specAt(x, y);
            if (!spec || !spec.along) continue;
            spec.zebra.forEach((on, i) => {
                if (!on) return;
                if (spec.along === "x") addCrossing(`${ci}:z${i}`, ci, x + ZEBRA_AT[i], y + 0.5, "zebra");
                else addCrossing(`${ci}:z${i}`, ci, x + 0.5, y + ZEBRA_AT[i], "zebra");
            });
            const both = spec.along === "x" ? walkableCell(x, y - 1) && walkableCell(x, y + 1) : walkableCell(x - 1, y) && walkableCell(x + 1, y);
            if (both && kindAt(x, y) === "road") {
                addCrossing(`${ci}:p`, ci, x + 0.5, y + 0.5, "path");
                pathCrossing[ci] = 1;
            }
        }
    }

    const roadMember = new Uint8Array(N);
    const pathMember = new Uint8Array(N);
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const ci = y * W + x;
            if (isRoad(x, y)) roadMember[ci] = 1;
            if (walkableCell(x, y) || pathCrossing[ci]) pathMember[ci] = 1;
        }
    }
    world.carNet = laneNet(world, "car", roadMember, { lane: CAR.lane, laneParked: CAR.laneParked, parked: parkedSides, uturn: uturnAt(CAR, CAR.lane) });
    world.bikeNet = laneNet(world, "bike", roadMember, { lane: BIKE.lane, laneParked: BIKE.laneParked, parked: parkedSides, uturn: uturnAt(BIKE, BIKE.lane) });
    world.pathNet = laneNet(world, "path", pathMember, { lane: BIKE.pathLane, laneParked: BIKE.pathLane, parked: new Set(), straightOnly: pathCrossing, uturn: uturnAt(BIKE, BIKE.pathLane) });
    world.carNet.layer = world.bikeNet.layer = ROAD;
    world.pathNet.layer = PATH;
    world.pathCrossing = pathCrossing;
    // Querungen auf den Bewegungen eintragen. Wenden: ein Zebrastreifen, über den das Fahrzeug hinein- und wieder
    // herausfährt, liegt zweimal auf dem Weg; einen hinter dem Wendepunkt erreicht es nie (opts.uturn).
    for (const net of [world.carNet, world.bikeNet]) {
        for (const m of net.moves) {
            if (m.type !== "S" && m.type !== "U") continue;
            for (const key of [`${m.cell}:z0`, `${m.cell}:z1`, `${m.cell}:p`]) {
                const id = crossingAt.get(key);
                if (id === undefined) continue;
                const c = world.crossings[id];
                const along = m.din === 0 ? c.x - m.x : m.din === 2 ? m.x + 1 - c.x : m.din === 1 ? c.y - m.y : m.y + 1 - c.y;
                if (m.type === "S") m.crossings.push([id, along]);
                else if (along < net.opts.uturn) m.crossings.push([id, along], [id, m.len - along]);
            }
            m.crossings.sort((a, b) => a[1] - b[1]);
        }
    }
    for (const m of world.pathNet.moves) if (pathCrossing[m.cell]) m.crossCell = crossingAt.get(`${m.cell}:p`);

    world.walk = walkGraph(world, kindAt, specAt, walkableCell, crossingAt);
    world.walk.comp = new Int32Array(world.walk.nodes.length);       // Zusammenhang offener Gehwege (setUnlocked)
    world.walk.compSize = [];
    world.spawnCells = new Set();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (map.at("Spawnpoints", x, y)) world.spawnCells.add(y * W + x);

    world.gateOcc = new Map();      // Feld -> Fahrzeuge im Tor
    world.conflicts = new Map();
}

// Wendepunkt in der Sackgasse (Abstand von der Eintrittskante): Front und Bogen bleiben vor 0.6, also mit etwas Rand vor dem
// Zebrastreifen an der hinteren Kante (0.64..0.92). Bis 45° zeigt das Bild noch längs (Front ragt vor), danach quer.
function uturnAt(spec, lane) {
    return Math.min(0.5, 0.6 - Math.max(lane * Math.SQRT1_2 + spec.length / 2, lane + spec.width / 2));
}

// Offene Felder je Netz, Tore (Kreuzung: mindestens 3 offene Nachbarn; Sackgasse: höchstens 1). Vor build() nur
// die offenen Felder und geparkten Autos; die Netze übernehmen die Bezirke beim Bauen.
function setUnlocked(world, zones) {
    const { W, H, areaOf } = world;
    world.unlocked = [...zones];
    const set = new Set(zones);
    for (let i = 0; i < W * H; i++) world.cellOpen[i] = set.has(areaOf[i]) ? 1 : 0;
    world.parkedAt.clear();
    for (const z of zones) for (const s of world.parked[z] || []) world.parkedAt.set(s.y * W + s.x, s);
    if (!world.ready) return;
    for (const net of [world.carNet, world.bikeNet, world.pathNet]) {
        const { member, open, openNb, gate } = net;
        for (let i = 0; i < W * H; i++) open[i] = member[i] && world.cellOpen[i] ? 1 : 0;
        // Wegquerung im Wegnetz nur offen, wenn der Weg auf beiden Seiten offen ist
        if (net === world.pathNet) {
            for (let i = 0; i < W * H; i++) {
                if (!world.pathCrossing[i] || !open[i]) continue;
                const x = i % W, y = (i - x) / W;
                const ok = member[i - 1] && member[i + 1] ? open[i - 1] && open[i + 1] : open[i - W] && open[i + W];
                if (!ok) open[i] = 0;
            }
        }
        for (let i = 0; i < W * H; i++) {
            openNb[i] = 0;
            if (!open[i]) { gate[i] = 0; continue; }
            const x = i % W, y = (i - x) / W;
            for (let d = 0; d < 4; d++) {
                const nx = x + DX[d], ny = y + DY[d];
                if (nx >= 0 && ny >= 0 && nx < W && ny < H && open[ny * W + nx]) openNb[i]++;
            }
            // Ecke (zwei Nachbarn über Eck) ebenfalls: zwei Autos, die dort gleichzeitig abbiegen, kämen sich zu nah
            const straight = (open[i - 1] && open[i + 1] && x > 0 && x < W - 1) || (open[i - W] && open[i + W] && y > 0 && y < H - 1);
            gate[i] = openNb[i] >= 3 || openNb[i] <= 1 || !straight ? 1 : 0;
        }
    }
    // Wenden, die nach dem Öffnen keine Sackgasse mehr sind, neu planen
    for (const v of world.vehicles) {
        for (let i = 1; i < 4; i++) {
            const m = world.moves[v.q[i]];
            if (m.type === "U" && v.net.openNb[m.cell] > 1) {
                for (let j = i; j < 4; j++) v.q[j] = chooseNext(world, v, world.moves[v.q[j - 1]]).id;
                break;
            }
        }
    }
    // Gehwege: Zusammenhang über Kanten zwischen offenen Feldern. Passanten entstehen nur in großen Stücken, nie auf
    // einem Knoten, dessen Wege alle in einen gesperrten Bezirk führen (dort bliebe er für immer stehen).
    const { nodes, edges, comp, compSize } = world.walk;
    comp.fill(-1);
    compSize.length = 0;
    for (const start of nodes) {
        if (comp[start.id] >= 0 || !world.cellOpen[start.cell]) continue;
        const id = compSize.length, stack = [start.id];
        comp[start.id] = id;
        let size = 0;
        while (stack.length) {
            const n = nodes[stack.pop()];
            size++;
            for (const e of n.edges) {
                const o = edges[e].a === n.id ? edges[e].b : edges[e].a;
                if (comp[o] < 0 && world.cellOpen[nodes[o].cell]) { comp[o] = id; stack.push(o); }
            }
        }
        compSize.push(size);
    }
}

const WALK_MIN_PART = 12;           // Passanten nur in Gehweg-Stücken mit mindestens so vielen Knoten
const walkable = (world, n) => world.cellOpen[n.cell] && world.walk.compSize[world.walk.comp[n.id]] >= WALK_MIN_PART;

const exitCell = (world, m) => m.cell + DX[m.dout] + DY[m.dout] * world.W;

// Nächste Bewegung: nur offene Felder; Wenden nur, wenn nichts anderes geht (Sackgasse)
export function nextOptions(world, net, m) {
    const out = [];
    let uturn = null;
    for (const n of m.next) {
        if (!net.open[n.cell] || !net.open[exitCell(world, n)]) continue;
        if (n.type === "U") uturn = n;
        else out.push(n);
    }
    if (!out.length && uturn) out.push(uturn);
    return out;
}

const WEIGHTS = { car: { S: 3, R: 2, L: 2, U: 1 }, bike: { S: 4, R: 2, L: 1, U: 1 } };
function chooseNext(world, v, m) {
    const options = nextOptions(world, v.net, m);
    if (!options.length) return m.next.find(n => n.type === "U") || m;   // eingeschlossen: im Feld wenden
    const w = WEIGHTS[v.kind];
    let total = 0;
    for (const o of options) total += w[o.type];
    let r = world.random() * total;
    for (const o of options) { r -= w[o.type]; if (r <= 0) return o; }
    return options[options.length - 1];
}

// Route ab einer Bewegung (für Tests und Vorschau)
export function pickRoute(world, net, start, random, n = 10) {
    const route = [start];
    const v = { net, kind: net === world.carNet ? "car" : "bike" };
    const saved = world.random;
    world.random = random;
    for (let i = 1; i < n; i++) route.push(chooseNext(world, v, route[i - 1]));
    world.random = saved;
    return route;
}

// ---------------------------------------------------------------------------
// Fahrzeuge
// ---------------------------------------------------------------------------
function spawnVehicle(world, kind, { layer = ROAD, color = 0, zone = null } = {}) {
    const net = kind === "car" ? world.carNet : layer === PATH ? world.pathNet : world.bikeNet;
    const spec = kind === "car" ? CAR : BIKE;
    const { W, areaOf } = world;
    // Bezirk mit den wenigsten Fahrzeugen je offenem Spurfeld
    const cells = {}, load = {};
    for (const z of world.unlocked) { cells[z] = 0; load[z] = 0; }
    for (let i = 0; i < net.open.length; i++) if (net.open[i] && cells[areaOf[i]] !== undefined) cells[areaOf[i]]++;
    for (const v of world.vehicles) if (v.layer === net.layer) { const z = areaOf[world.moves[v.q[0]].cell]; if (load[z] !== undefined) load[z]++; }
    const zones = world.unlocked.filter(z => cells[z] > 0).sort((a, b) => load[a] / cells[a] - load[b] / cells[b] || a - b);
    if (zone != null && zones.includes(zone)) zones.unshift(zone);
    for (const z of zones) {
        const candidates = net.moves.filter(m => m.type === "S" && net.open[m.cell] && areaOf[m.cell] === z && !net.gate[m.cell]
            && net.open[exitCell(world, m)] && net.open[m.cell - DX[m.din] - DY[m.din] * W]
            && !m.crossings.length && m.crossCell < 0 && m.prims[0].d0 === m.prims[0].d1 && m.prims[0].d0 === net.opts.lane
            && !world.vehicles.some(o => Math.hypot(o.x - (m.x + 0.5), o.y - (m.y + 0.5)) < 1.6));
        if (!candidates.length) continue;
        const m = candidates[Math.floor(world.random() * candidates.length)];
        const v = {
            id: world.nextId++, kind, layer: net.layer, net, spec, color,
            len: spec.length, half: spec.length / 2, wid: spec.width,
            vmax: spec.speed[0] + world.random() * (spec.speed[1] - spec.speed[0]),
            q: [m.id, 0, 0, 0], s: m.len / 2, v: 0, prev: -1,
            seq: 0, held: [], crossHeld: -1, crossSeq: -1, stillT: 0, ghost: 0, force: false, blocker: null, waitFor: null,
            waitCell: -1, waitMove: null, gateWaitT: 0,
            sx: new Float32Array(LOOK_N), sy: new Float32Array(LOOK_N),
            x: 0, y: 0, tx: 1, ty: 0, dir: 0, moving: false
        };
        for (let i = 1; i < 4; i++) v.q[i] = chooseNext(world, v, world.moves[v.q[i - 1]]).id;
        place(world, v);
        world.vehicles.push(v);
        return v;
    }
    return null;
}

const tmp = { x: 0, y: 0, dx: 0, dy: 0 };
const dirOf = (dx, dy) => (Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 0 : 2) : (dy >= 0 ? 1 : 3));

function place(world, v) {
    evalMove(world.moves[v.q[0]], v.s, tmp);
    v.x = tmp.x; v.y = tmp.y; v.tx = tmp.dx; v.ty = tmp.dy;
    v.dir = dirOf(tmp.dx, tmp.dy);
}

// Punkte auf dem eigenen Weg voraus (LOOK_N Stück im Abstand LOOK_STEP)
function lookAhead(world, v) {
    const { moves } = world;
    let qi = 0, m = moves[v.q[0]], s = v.s;
    for (let k = 0; k < LOOK_N; k++) {
        s += LOOK_STEP;
        while (s > m.len && qi < 3) { s -= m.len; qi++; m = moves[v.q[qi]]; }
        evalMove(m, s, tmp);
        v.sx[k] = tmp.x; v.sy[k] = tmp.y;
    }
}

function segDist(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay;
    const l2 = vx * vx + vy * vy;
    let t = l2 ? ((px - ax) * vx + (py - ay) * vy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = px - ax - vx * t, dy = py - ay - vy * t;
    return Math.sqrt(dx * dx + dy * dy);
}

// Kreuzen sich zwei Bewegungen im selben Tor? (zwischengespeichert) Verglichen wird die gezeichnete Grundfläche:
// das Bild zeigt eine der vier Richtungen, also ein achsparalleles Rechteck (in Kurven ragt das Heck hinaus).
function footprints(m) {
    const spec = m.net.name === "car" ? CAR : BIKE;
    const out = [];
    for (let i = 0; i <= 16; i++) {
        evalMove(m, m.len * i / 16, tmp);
        const along = dirOf(tmp.dx, tmp.dy) % 2 === 0;
        const hx = (along ? spec.length : spec.width) / 2 + 0.02, hy = (along ? spec.width : spec.length) / 2 + 0.02;
        out.push([tmp.x - hx, tmp.y - hy, tmp.x + hx, tmp.y + hy]);
    }
    return out;
}
function conflict(world, a, b) {
    if (a === b) return true;
    const key = a.id < b.id ? a.id * 100003 + b.id : b.id * 100003 + a.id;
    let c = world.conflicts.get(key);
    if (c !== undefined) return c;
    c = false;
    const fa = footprints(a), fb = footprints(b);
    for (const p of fa) {
        for (const q of fb) {
            if (p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3]) { c = true; break; }
        }
        if (c) break;
    }
    world.conflicts.set(key, c);
    return c;
}

// Fahrzeug im Tor, dessen Weg den eigenen kreuzt, oder eines, das schon deutlich länger davor wartet (oder null)
function gateBlocker(world, v, m) {
    const occ = world.gateOcc.get(m.cell);
    if (occ) for (const o of occ) if (o.v !== v && conflict(world, o.move, m)) return o.v;
    for (const o of world.vehicles) {
        if (o !== v && o.waitCell === m.cell && o.gateWaitT > v.gateWaitT + 1 && conflict(world, o.waitMove, m)) return o;
    }
    return null;
}
// Belegung je Fahrt durch das Feld: `seq` zählt die Bewegungen eines Fahrzeugs (q[i] hat seq + i). So gibt ein
// Fahrzeug, das zwischen Sackgassen hin- und herfährt (dieselbe Bewegung kommt wieder), das Tor trotzdem frei.
function holdGate(world, v, m, seq) {
    let occ = world.gateOcc.get(m.cell);
    if (!occ) world.gateOcc.set(m.cell, occ = []);
    const entry = { v, move: m, seq };
    occ.push(entry);
    v.held.push(entry);
}
const passed = (v, seq) => seq < v.seq && (seq < v.seq - 1 || v.s >= v.half);     // Heck hat das Feld verlassen
function releaseGates(world, v) {
    for (let i = v.held.length - 1; i >= 0; i--) {
        const entry = v.held[i];
        if (!passed(v, entry.seq)) continue;
        v.held.splice(i, 1);
        const occ = world.gateOcc.get(entry.move.cell);
        const k = occ ? occ.indexOf(entry) : -1;
        if (k >= 0) occ.splice(k, 1);
    }
}
const holds = (v, seq) => v.held.some(e => e.seq === seq);

// Querung frei für Passanten und Räder auf Wegen: schon jemand darauf (dann stehen die Autos) oder kein Fahrzeug
// darauf und keines, das darauf zufährt. Wer länger wartet, meldet sich an (requestAt): dann halten die Autos davor.
export function crossingFree(world, c) {
    if (c.count > 0) return true;
    for (const v of world.vehicles) {
        if (v.layer !== ROAD) continue;
        const dx = c.x - v.x, dy = c.y - v.y, d = Math.hypot(dx, dy);
        if (d > CROSS_RADIUS + v.half * 0.5) continue;
        const lon = dx * v.tx + dy * v.ty, lat = Math.abs(dx * v.ty - dy * v.tx);
        if (Math.abs(lon) < v.half + 0.18 && lat < 0.5) return false;   // steht oder fährt auf der Querung
        if (!v.moving) continue;                                        // wartet davor
        const ahead = routeDistance(world, v, c.id);                    // fährt gleich darüber (auch nach dem Abbiegen)
        if (ahead > -v.half - 0.18 && ahead < CROSS_RADIUS + 0.4) return false;
    }
    return true;
}
const crossingBusy = (world, c) => c.count > 0 || world.time - c.requestAt < 0.25;

// Weg der Fahrzeugmitte bis zur Querung auf den nächsten Bewegungen (oder Infinity)
function routeDistance(world, v, id) {
    let base = -v.s;
    for (let i = 0; i < 3; i++) {
        const m = world.moves[v.q[i]];
        for (const [cid, at] of m.crossings) if (cid === id) return base + at;
        base += m.len;
    }
    return Infinity;
}

function crossingBusyAfter(world, mid) {
    const m = world.moves[mid];
    return m && m.crossings.some(([id]) => crossingBusy(world, world.crossings[id]));
}

// Auto in derselben Richtung neben, kurz hinter oder bis `ahead` vor dem Rad (nah an seiner Spur). Ein Auto, das
// hinter dem Rad fährt und ihm schon folgt, zählt nicht (es bleibt dahinter).
function carAlongside(world, v, ahead) {
    for (const o of world.vehicles) {
        if (o.kind !== "car") continue;
        if (o.tx * v.tx + o.ty * v.ty < 0.7) continue;
        const dx = o.x - v.x, dy = o.y - v.y;
        const lon = dx * v.tx + dy * v.ty, lat = -dx * v.ty + dy * v.tx;
        if (Math.abs(lat) > 0.35 || lon > ahead || lon < -0.9) continue;
        if (lon < 0 && o.blocker === v) continue;
        return o;
    }
    return null;
}

function plan(world, v, dt) {
    const { moves } = world;
    const spec = v.spec;
    let free = Infinity;
    v.blocker = null;
    v.waitFor = null;
    let waiting = false;
    // 1. Abstand zu anderen Fahrzeugen auf dem eigenen Weg voraus
    if (v.ghost <= 0) {
        const reach = LOOK_N * LOOK_STEP + 0.8;
        for (const o of world.vehicles) {
            if (o === v || o.layer !== v.layer) continue;
            if (Math.abs(o.x - v.x) > reach || Math.abs(o.y - v.y) > reach) continue;
            // wer hinter mir in dieselbe Richtung fährt, hält selbst Abstand
            if ((o.x - v.x) * v.tx + (o.y - v.y) * v.ty < 0 && o.tx * v.tx + o.ty * v.ty > 0.5) continue;
            const base = (v.wid + o.wid) / 2 + 0.01;
            let thr = base;
            // Rad schwenkt gerade um ein geparktes Auto: so behandeln, als führe es schon auf der Autospur
            if (o.kind === "bike" && o.layer === ROAD && v.kind === "car" && world.moves[o.q[0]].ramp) thr += BIKE.lane - BIKE.laneParked;
            // Körper wie gezeichnet: entlang der Bildrichtung (in Kurven ragt das Heck seitlich hinaus)
            const ox = DX[o.dir] * o.half, oy = DY[o.dir] * o.half;
            const ax = o.x - ox, ay = o.y - oy, bx = o.x + ox, by = o.y + oy;
            for (let k = 0; k < LOOK_N; k++) {
                if (segDist(v.sx[k], v.sy[k], ax, ay, bx, by) < thr) {
                    const f = (k + 1) * LOOK_STEP + base - LOOK_STEP - v.half - GAP;
                    if (f < free) { free = f; v.blocker = o; }
                    break;
                }
            }
        }
    }
    // so früh fragen, dass auch vor einem Zebrastreifen vor der Kreuzung noch weich gehalten werden kann
    const ask = Math.max(0.8, v.v * v.v / (2 * DECEL) + 0.65);
    // Rad vor einem geparkten Auto: es schwenkt auf die Autospur, also erst, wenn kein Auto neben oder kurz hinter ihm fährt.
    // Vor den Toren geprüft: wer wartet, belegt keine Kreuzung dahinter (sonst warten Rad und Auto aufeinander).
    if (v.kind === "bike" && v.layer === ROAD) {
        let start = -v.s;
        for (let i = 0; i < 3; i++) {
            const m = moves[v.q[i]];
            if (m.ramp) {
                const front = start - v.half;
                // in einer Kreuzung oder Ecke regelt das Tor, wer zuerst fährt
                if (i > 0 && front < ask + 0.2 && !v.net.gate[m.cell]) {
                    const car = carAlongside(world, v, start + 1.2);
                    if (car) { free = Math.min(free, front - 0.02); v.waitFor = car; }
                }
                break;
            }
            start += m.len;
        }
    }
    // 2. Tore (Kreuzungen, Sackgassen) und Querungen auf den nächsten Bewegungen
    let dist = moves[v.q[0]].len - v.s;       // Mitte bis Anfang von q[1]
    for (let i = 1; i < 4; i++) {
        const m = moves[v.q[i]];
        const front = dist - v.half;          // Abstand der Fahrzeugfront bis zum Feld
        if (front > ask) break;
        if (v.net.gate[m.cell] && !holds(v, v.seq + i)) {
            // aufeinanderfolgende Tore (Kreuzung vor einer Sackgasse, Ecke an Kreuzung) nur zusammen belegen;
            // nicht über ein Feld hinaus, das in der Kette schon vorkommt (Rückweg aus der Sackgasse: eigene Belegung)
            let last = i, chainLen = m.len;
            while (last < 3) {
                const n = moves[v.q[last + 1]];
                if (!v.net.gate[n.cell]) break;
                let again = false;
                for (let j = i; j <= last; j++) if (moves[v.q[j]].cell === n.cell) again = true;
                if (again) break;
                last++;
                chainLen += n.len;
            }
            // nur hinein, wenn dahinter Platz ist (nicht in der Kreuzung stehen bleiben) und kein Passant auf dem
            // Zebrastreifen der Ausfahrt geht (oder auf dem einer Sackgasse in der Kette, in der gewendet wird)
            let zebra = last < 3 && crossingBusyAfter(world, v.q[last + 1]);
            for (let j = i + 1; j <= last && !zebra; j++) zebra = crossingBusyAfter(world, v.q[j]);
            const box = free < dist + chainLen + v.half + GAP;
            let occupant = null;
            if (!zebra && !box) for (let j = i; j <= last && !occupant; j++) if (!holds(v, v.seq + j)) occupant = gateBlocker(world, v, moves[v.q[j]]);
            if (!zebra && !box && !occupant) {
                for (let j = i; j <= last; j++) if (!holds(v, v.seq + j)) holdGate(world, v, moves[v.q[j]], v.seq + j);
            } else {
                v.waitFor = occupant || (box ? v.blocker || v.waitFor : null);
                waiting = true;
                if (v.waitCell !== m.cell) v.gateWaitT = 0;
                v.waitCell = m.cell;
                v.waitMove = m;
                v.gateWaitT += dt;
                if (v.force && !zebra) {
                    for (let j = i; j <= last; j++) if (!holds(v, v.seq + j)) holdGate(world, v, moves[v.q[j]], v.seq + j);
                    world.stats.forcedGates++;
                    v.force = false;
                } else {
                    // Räder halten etwas weiter vorher: ein rechts abbiegendes Auto schwenkt mit dem Heck über den Radstreifen.
                    // Liegt vor der Kreuzung ein Zebrastreifen, wird davor gehalten, nicht darauf.
                    let back = v.kind === "bike" ? 0.14 : 0.04;
                    const before = moves[v.q[i - 1]];
                    for (const [, at] of before.crossings) if (at > before.len - 0.5) back = Math.max(back, before.len - at + 0.17);
                    if (i - 1 === 0 && front - back < -0.02) back = Math.min(back, front);   // schon darüber: nicht zurück
                    free = Math.min(free, front - back);
                    break;
                }
            }
        }
        if (v.layer === PATH && m.crossCell >= 0 && v.crossSeq !== v.seq + i) {
            const c = world.crossings[m.crossCell];
            if (v.crossHeld < 0 && crossingFree(world, c)) {
                c.count++;
                v.crossHeld = c.id;
                v.crossSeq = v.seq + i;
                v.crossWait = 0;
            } else {
                free = Math.min(free, front - 0.04);
                if (v.stillT > 0) v.crossWait = (v.crossWait || 0) + dt;
                if (v.crossWait > CROSS_ASK) c.requestAt = world.time;
                break;
            }
        }
        dist += m.len;
    }
    v.force = false;
    if (!waiting) { v.waitCell = -1; v.waitMove = null; v.gateWaitT = 0; }
    // Zebrastreifen und Wegquerungen mit Passanten: davor halten
    if (v.layer === ROAD) {
        let base = -v.s;
        for (let i = 0; i < 3 && base < 1.6; i++) {
            const m = moves[v.q[i]];
            for (const [id, at] of m.crossings) {
                const c = world.crossings[id];
                if (!crossingBusy(world, c)) continue;
                const stop = base + at - 0.16 - v.half;
                // nur angemeldet (noch niemand darauf): halten, wer noch weich davor halten kann
                if (!c.count && stop < 0.3) continue;
                if (stop > -0.05) free = Math.min(free, stop);
            }
            base += m.len;
        }
    }
    // 3. Tempo: Kurven weich anfahren, vor Hindernissen weich halten
    let vt = v.vmax;
    const cur = moves[v.q[0]];
    if (cur.type !== "S") vt = Math.min(vt, spec.turn[cur.type]);
    let d = cur.len - v.s;
    for (let i = 1; i < 4 && d < 1.6; i++) {
        const m = moves[v.q[i]];
        if (m.type !== "S") vt = Math.min(vt, Math.sqrt(spec.turn[m.type] ** 2 + 2 * CURVE_DECEL * Math.max(0, d)));
        d += m.len;
    }
    if (free < Infinity) vt = Math.min(vt, Math.sqrt(2 * DECEL * Math.max(0, free)));
    v.target = vt;
    v.free = free;
}

function advance(world, v, dt) {
    const { moves } = world;
    if (v.target < v.v) v.v = Math.max(v.target, v.v - BRAKE * dt);
    else v.v = Math.min(v.target, v.v + ACCEL * dt);
    let ds = v.v * dt;
    if (v.free < Infinity) ds = Math.min(ds, Math.max(0, v.free + 0.02));
    v.moving = ds > 0.0005;
    v.stillT = v.moving ? 0 : v.stillT + dt;
    // Verklemmung: Wartekette läuft im Kreis (alle stehen) -> trotzdem fahren
    if (!v.moving && v.stillT > DEADLOCK_CHECK && (v.blocker || v.waitFor)) {
        let o = v.blocker || v.waitFor, cycle = false;
        for (let k = 0; o && !o.moving && k < 12; k++) {
            if (o === v) { cycle = true; break; }
            o = o.blocker || o.waitFor;
        }
        if (cycle || v.stillT > STUCK_LIMIT) {
            if (v.blocker) { v.ghost = GHOST_TIME; world.stats.ghosts++; } else v.force = true;
            v.stillT = 0;
        }
    }
    if (v.ghost > 0) v.ghost -= dt;
    v.s += ds;
    let m = moves[v.q[0]];
    while (v.s > m.len) {
        v.s -= m.len;
        v.prev = v.q[0];
        v.seq++;
        v.q[0] = v.q[1]; v.q[1] = v.q[2]; v.q[2] = v.q[3];
        v.q[3] = chooseNext(world, v, moves[v.q[2]]).id;
        m = moves[v.q[0]];
        if (m.type === "U") world.stats.uturns = (world.stats.uturns || 0) + 1;
    }
    releaseGates(world, v);
    if (v.crossHeld >= 0 && passed(v, v.crossSeq)) {
        world.crossings[v.crossHeld].count--;
        v.crossHeld = -1;
        v.crossSeq = -1;
    }
    place(world, v);
}

// ---------------------------------------------------------------------------
// Passanten
// ---------------------------------------------------------------------------
function spawnPedestrian(world, { color = 0, slow = false, spawn = true } = {}) {
    const { nodes } = world.walk;
    const open = n => walkable(world, n);
    let pool = spawn ? nodes.filter(n => open(n) && world.spawnCells.has(n.cell)) : [];
    // sonst ein Gehwegknoten im Bezirk mit den wenigsten Passanten
    if (!pool.length) {
        const load = {};
        for (const z of world.unlocked) load[z] = 0;
        for (const p of world.pedestrians) { const z = world.areaOf[nodes[p.a].cell]; if (load[z] !== undefined) load[z]++; }
        const zone = [...world.unlocked].sort((a, b) => load[a] - load[b] || a - b).find(z => nodes.some(n => open(n) && world.areaOf[n.cell] === z));
        pool = nodes.filter(n => open(n) && n.edges.length && world.areaOf[n.cell] === zone);
    }
    if (!pool.length) return null;
    const start = pool[Math.floor(world.random() * pool.length)];
    const p = {
        id: world.nextId++, color, a: start.id, b: start.id, e: -1, t: 0, len: 0,
        speed: (WALK.speed[0] + world.random() * (WALK.speed[1] - WALK.speed[0])) * (slow ? WALK.slow : 1),
        pause: 0, wait: 0, cross: -1, jitter: (world.random() - 0.5) * 0.04, phase: world.random() * 6.28,
        x: start.x, y: start.y, moving: false, last: -1
    };
    world.pedestrians.push(p);
    pickEdge(world, p);
    return p;
}

function pickEdge(world, p, avoidCrossing = false) {
    const { nodes, edges } = world.walk;
    const n = nodes[p.b];
    const options = [];
    for (const id of n.edges) {
        const e = edges[id];
        const other = e.a === n.id ? e.b : e.a;
        if (!world.cellOpen[nodes[other].cell]) continue;
        if (avoidCrossing && e.cross >= 0) continue;
        options.push(id);
    }
    let list = options.filter(id => id !== p.last);
    if (!list.length) list = options;
    if (!list.length) { p.e = -1; p.pause = 2; return; }
    // lieber geradeaus weiter
    const from = nodes[p.a];
    const hx = n.x - from.x, hy = n.y - from.y, hl = Math.hypot(hx, hy) || 1;
    let total = 0;
    const weights = list.map(id => {
        const e = edges[id], o = nodes[e.a === n.id ? e.b : e.a];
        const dot = ((o.x - n.x) * hx + (o.y - n.y) * hy) / (hl * (e.len || 1));
        const w = (dot > 0.7 ? 3 : 1) * (e.cross >= 0 ? 0.8 : 1);
        total += w;
        return w;
    });
    let r = world.random() * total, pick = list[list.length - 1];
    for (let i = 0; i < list.length; i++) { r -= weights[i]; if (r <= 0) { pick = list[i]; break; } }
    const e = edges[pick];
    p.e = pick;
    p.a = n.id;
    p.b = e.a === n.id ? e.b : e.a;
    p.t = 0;
    p.len = e.len;
}

function stepPedestrian(world, p, dt) {
    const { nodes, edges } = world.walk;
    p.moving = false;
    if (p.pause > 0) { p.pause -= dt; if (p.pause <= 0 && p.e < 0) pickEdge(world, p); return; }
    if (p.e < 0) return;
    const e = edges[p.e];
    // vor einer Querung: warten, bis sie frei ist; nach CROSS_WAIT einen anderen Weg nehmen
    if (p.t === 0 && e.cross >= 0 && p.cross < 0) {
        const c = world.crossings[e.cross];
        if (!crossingFree(world, c)) {
            p.wait += dt;
            if (p.wait > CROSS_ASK) c.requestAt = world.time;
            if (p.wait > CROSS_WAIT) {
                p.wait = 0;
                world.stats.crossWaitsGivenUp++;
                p.b = p.a;
                pickEdge(world, p, true);
            }
            return;
        }
        p.wait = 0;
        c.count++;
        p.cross = c.id;
    }
    p.t += p.speed * dt;
    p.moving = true;
    p.phase += dt * 7;
    if (p.t >= p.len) {
        if (p.cross >= 0) { world.crossings[p.cross].count--; p.cross = -1; }
        p.last = p.e;
        const a = nodes[p.a], b = nodes[p.b];
        p.x = b.x; p.y = b.y;
        // ab und zu stehen bleiben (nicht auf der Fahrbahn)
        if (world.random() < 0.06) p.pause = WALK.pause[0] + world.random() * (WALK.pause[1] - WALK.pause[0]);
        p.e = -1;
        p.a = a.id;
        pickEdge(world, p);
        if (p.pause > 0) return;
        return;
    }
    const a = nodes[p.a], b = nodes[p.b];
    const k = p.t / p.len;
    const dx = b.x - a.x, dy = b.y - a.y, l = p.len || 1;
    p.x = a.x + dx * k - dy / l * p.jitter;
    p.y = a.y + dy * k + dx / l * p.jitter;
}

// ---------------------------------------------------------------------------
// Zeichentiefe in Feldern (x + y + Zuschlag; die Szene rechnet mal TH / 2)
// - Fahrzeuge und Passanten auf geraden Straßen: die Lage quer zur Straße zählt etwas mehr (LANE_DEPTH, höchstens
//   LANE_DEPTH_MAX). Nebeneinander (Überholen, Gegenverkehr, Rad neben Auto, Passant neben Rad) liegt so das vordere
//   oben; gegen Bäume, Laternen und Gebäude ändert sich kaum etwas. Der Zuschlag gleitet (tie), springt also nicht,
//   wenn ein Fahrzeug in eine Kreuzung fährt.
// - neben einem geparkten Auto (steht immer am hinteren Bordstein, Tiefe x + y + PARKED_BIAS): knapp darüber
// ---------------------------------------------------------------------------
export const VEHICLE_BIAS = 1.5 / 16, WALKER_BIAS = 2 / 16, PARKED_BIAS = 1.2;
const LANE_DEPTH = 1.5, LANE_DEPTH_MAX = 0.4, TIE_TIME = 0.25, PARKED_REACH = 0.75, PARKED_RAMP = 0.2;
const laneTie = lat => Math.max(-LANE_DEPTH_MAX, Math.min(LANE_DEPTH_MAX, LANE_DEPTH * lat));
const glide = (o, target, dt) => (o.tie === undefined || !(dt > 0) ? target : o.tie + (target - o.tie) * Math.min(1, dt / TIE_TIME));

export function vehicleDepth(world, v, dt = 0) {
    const m = world.moves[v.q[0]];
    // nur auf geraden Straßenstücken (wie bei den Passanten), nicht in Kreuzungen und Kurven
    const target = m.type === "S" && (v.layer === PATH || world.alongAt[m.cell]) ? laneTie(m.din % 2 === 0 ? v.y - m.y - 0.5 : v.x - m.x - 0.5) : 0;
    v.tie = glide(v, target, dt);
    let d = v.x + v.y + VEHICLE_BIAS + v.tie;
    if (v.layer === ROAD && world.parkedAt.size) {
        // geparkte Autos in diesem Feld und den Nachbarn entlang der Straße; weich ein- und ausgeblendet
        const alongX = v.dir % 2 === 0, cx = Math.floor(v.x), cy = Math.floor(v.y);
        for (let k = -1; k <= 1; k++) {
            const s = world.parkedAt.get(alongX ? cy * world.W + cx + k : (cy + k) * world.W + cx);
            if (!s || (s.dir === "x") !== alongX) continue;
            const w = Math.min(1, (PARKED_REACH - Math.abs(alongX ? v.x - s.cx : v.y - s.cy)) / PARKED_RAMP);
            const over = s.x + s.y + PARKED_BIAS + 0.5 / 16 - d;
            if (w > 0 && over > 0) d += over * w;
        }
    }
    return d;
}

export function pedestrianDepth(world, p, dt = 0) {
    const fx = Math.floor(p.x), fy = Math.floor(p.y), along = world.alongAt[fy * world.W + fx];
    const target = along === 1 ? laneTie(p.y - fy - 0.5) : along === 2 ? laneTie(p.x - fx - 0.5) : 0;
    p.tie = glide(p, target, dt);
    return p.x + p.y + WALKER_BIAS + p.tie;
}

// ---------------------------------------------------------------------------
// Ein Schritt der ganzen Simulation (dt in Sekunden)
// ---------------------------------------------------------------------------
function step(world, dt) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    world.time += dt;
    const list = world.vehicles;
    for (const v of list) lookAhead(world, v);
    for (const v of list) plan(world, v, dt);
    for (const v of list) advance(world, v, dt);
    for (const p of world.pedestrians) stepPedestrian(world, p, dt);
}
