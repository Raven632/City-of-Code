// Prüft Verkehr und Passanten (src/game/traffic.js) auf der echten Stadtkarte.
// Aufruf: node scripts/test-traffic.mjs   (aus frontend/); SEED=n für andere Zufallsläufe
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { parseCityMap, nearestZoneGrid } from "../src/game/cityMap.js";
import { describeGround } from "../src/game/groundSpec.js";
import { createTraffic, lifeFor, LIFE, evalMove, nextOptions, pickRoute, rng, CAR, BIKE, ROAD, PATH, PARK_OFFSET, PARKED_BIAS, vehicleDepth } from "../src/game/traffic.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const map = parseCityMap(JSON.parse(readFileSync(join(root, "public/maps/city.tmj"), "utf8")));
const ground = describeGround(map);
const areaOf = nearestZoneGrid(map);
const W = map.width;
const SEED = Number(process.env.SEED || 0);

let passed = 0, failed = 0;
const check = (name, cond, info = "") => {
    if (cond) passed++;
    else { failed++; console.log(`FEHLER  ${name}${info ? `  (${info})` : ""}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const p = { x: 0, y: 0, dx: 0, dy: 0 }, q = { x: 0, y: 0, dx: 0, dy: 0 };

// 1. Tabelle: wächst nur, Werte wie im Entwurf
{
    let prev = { cars: 0, bikes: 0, citizens: 0 };
    for (let m = 0; m <= 20; m++) {
        const l = lifeFor(m, 1);
        check(`Tabelle wächst (Mission ${m})`, l.cars >= prev.cars && l.bikes >= prev.bikes && l.citizens >= prev.citizens);
        prev = l;
    }
    check("Mission 1: ein Auto, ein paar Bürger", lifeFor(1, 1).cars === 1 && lifeFor(1, 1).citizens >= 2 && lifeFor(1, 1).bikes === 0);
    const five = lifeFor(5, 2);
    check("Mission 5 (2 Bezirke): 6 bis 8 Autos, 2 bis 4 Räder", five.cars >= 6 && five.cars <= 8 && five.bikes >= 2 && five.bikes <= 4, JSON.stringify(five));
    check("Bürger wie bisher (+2 ab Mission 1)", lifeFor(3).citizens === 6 && lifeFor(4).citizens === 8 && lifeFor(20).citizens === 54);
    check("Nichts vor Mission 1", JSON.stringify(lifeFor(0, 1)) === JSON.stringify({ cars: 0, bikes: 0, citizens: 0 }));
    check("Tabelle sortiert", LIFE.every((r, i) => !i || r.missions > LIFE[i - 1].missions));
}

const world = createTraffic(map, { areaOf, ground, seed: 3 });
world.setUnlocked([1, 2, 3, 4]);
const kind = (x, y) => ground.kind(x, y);
const isRoad = (x, y) => ["road", "bridge"].includes(kind(x, y));

// 2. Geometrie: Spuren schließen lückenlos aneinander, Rechtsverkehr, geparkte Autos neben der Spur
{
    let gaps = 0, wrongSide = 0, outside = 0;
    for (const net of [world.carNet, world.bikeNet, world.pathNet]) {
        for (const m of net.moves) {
            evalMove(m, m.len, p);
            for (const n of m.next) {
                evalMove(n, 0, q);
                if (!near(p.x, q.x, 1e-6) || !near(p.y, q.y, 1e-6)) gaps++;
            }
            for (let i = 0; i <= 20; i++) {
                evalMove(m, m.len * i / 20, q);
                if (Math.floor(q.x) !== m.x || Math.floor(q.y) !== m.y) { if (i > 0 && i < 20) outside++; }
            }
            if (m.type === "S") {
                evalMove(m, 0.5, q);
                const lat = (q.x - (m.x + 0.5)) * -q.dy + (q.y - (m.y + 0.5)) * q.dx;   // > 0: rechts der Mitte
                if (!(lat > 0.05)) wrongSide++;
            }
        }
    }
    check("Spuren schließen lückenlos an", gaps === 0, `${gaps} Lücken`);
    check("Bewegungen bleiben in ihrem Feld", outside === 0, `${outside}`);
    check("Rechtsverkehr: jede Spur rechts der Mitte", wrongSide === 0, `${wrongSide}`);
    // geparkte Autos: Abstand zur vorbeifahrenden Spur (Autos und Räder), nie darauf
    let tight = 0, spots = 0;
    for (const z of [1, 2, 3, 4]) {
        for (const s of world.parked[z]) {
            spots++;
            check(`Parkplatz ${s.x},${s.y} am Bordstein`, near(s.dir === "x" ? s.cy - s.y : s.cx - s.x, 0.5 - PARK_OFFSET));
            for (const net of [world.carNet, world.bikeNet]) {
                const width = net === world.carNet ? CAR.width : BIKE.width;
                for (const m of net.moves) {
                    if (Math.abs(m.x - s.x) > 1 || Math.abs(m.y - s.y) > 1) continue;
                    if (m.type === "U" && net.openNb[m.cell] > 1) continue;      // Wenden nur in Sackgassen
                    for (let i = 0; i <= 40; i++) {
                        evalMove(m, m.len * i / 40, q);
                        // Rechteck des geparkten Autos gegen den Streifen der Spur
                        const along = s.dir === "x" ? Math.abs(q.x - s.cx) : Math.abs(q.y - s.cy);
                        const across = s.dir === "x" ? Math.abs(q.y - s.cy) : Math.abs(q.x - s.cx);
                        const lenHalf = (m.type === "S" && (m.din % 2 === (s.dir === "x" ? 0 : 1))) ? (net === world.carNet ? CAR.length : BIKE.length) / 2 : width / 2;
                        if (along < CAR.length / 2 + lenHalf - 0.01 && across < (CAR.width + width) / 2 - 0.004) tight++;
                    }
                }
            }
        }
    }
    check("Geparkte Autos stehen neben den Spuren", tight === 0, `${tight} Berührungen bei ${spots} Plätzen`);
}

// 3. Je Menge offener Bezirke: Spurfelder, Zusammenhang, Simulation
const SETS = [[1], [1, 2], [1, 2, 3, 4]];
for (const zones of SETS) {
    const tag = `Bezirke ${zones.join("+")}`;
    const w = createTraffic(map, { areaOf, ground, seed: 7 + zones.length + SEED * 31 });
    w.setUnlocked(zones);
    const openZone = ci => zones.includes(areaOf[ci]);

    // Spurfelder: Straße oder Brücke in einem offenen Bezirk
    for (const net of [w.carNet, w.bikeNet]) {
        let bad = 0, cells = 0;
        for (let ci = 0; ci < net.open.length; ci++) {
            if (!net.open[ci]) continue;
            cells++;
            const x = ci % W, y = (ci - x) / W;
            if (!isRoad(x, y) || !openZone(ci)) bad++;
        }
        check(`${tag}: ${net.name}-Spuren nur auf Straßen offener Bezirke`, bad === 0 && cells > 0, `${bad} von ${cells}`);
    }
    {
        let bad = 0;
        for (let ci = 0; ci < w.pathNet.open.length; ci++) {
            if (!w.pathNet.open[ci]) continue;
            const x = ci % W, y = (ci - x) / W;
            if (!openZone(ci) || !(["path", "pier", "plaza"].includes(kind(x, y)) || w.pathCrossing[ci])) bad++;
        }
        check(`${tag}: Radwege nur auf Wegen, Platz, Steg und Wegquerungen`, bad === 0);
    }

    // Zusammenhang: jede offene Bewegung hat einen Nachfolger; jede schwache Komponente ist stark zusammenhängend
    for (const net of [w.carNet, w.pathNet]) {
        const active = net.moves.filter(m => net.open[m.cell] && net.open[m.cell + [1, 0, -1, 0][m.dout] + [0, 1, 0, -1][m.dout] * W]
            && net.open[m.cell - [1, 0, -1, 0][m.din] - [0, 1, 0, -1][m.din] * W] && (m.type !== "U" || net.openNb[m.cell] <= 1));
        const succ = new Map(active.map(m => [m.id, nextOptions(w, net, m).map(n => n.id)]));
        const dead = active.filter(m => !succ.get(m.id).length);
        check(`${tag}: ${net.name}: keine Spur ohne Ausfahrt`, dead.length === 0, dead.slice(0, 3).map(m => `${m.x},${m.y},${m.type}`).join(" "));
        // erreichbare Mengen (vorwärts) – jede Bewegung erreicht jede andere ihrer Komponente
        const ids = active.map(m => m.id);
        const reach = start => { const seen = new Set([start]); const st = [start]; while (st.length) { const c = st.pop(); for (const n of succ.get(c) || []) if (!seen.has(n)) { seen.add(n); st.push(n); } } return seen; };
        const comps = [];
        const assigned = new Set();
        for (const id of ids) {
            if (assigned.has(id)) continue;
            const r = reach(id);
            // starke Komponente: alle aus r, die id wieder erreichen
            const comp = [...r].filter(o => reach(o).has(id));
            comp.forEach(o => assigned.add(o));
            comps.push({ id, size: comp.length, reach: r.size });
        }
        const sinks = comps.filter(c => c.reach !== c.size);
        check(`${tag}: ${net.name}: keine Schleife ohne Ausgang`, sinks.length === 0, `${sinks.length} Komponenten mit Einbahn-Ausgang`);
        if (net === w.carNet) check(`${tag}: Straßennetz zusammenhängend`, comps.length === 1, `${comps.length} Komponenten`);
        // Wenden nur in Sackgassen
        const uturnsNotDead = active.filter(m => succ.get(m.id).some(n => w.moves[n].type === "U" && net.openNb[w.moves[n].cell] > 1));
        check(`${tag}: ${net.name}: Wenden nur in Sackgassen`, uturnsNotDead.length === 0);
    }

    // Routen bleiben im offenen Netz
    {
        const r = rng(5);
        let bad = 0;
        const starts = w.carNet.moves.filter(m => m.type === "S" && [m.cell, m.cell + [1, 0, -1, 0][m.dout] + [0, 1, 0, -1][m.dout] * W].every(c => w.carNet.open[c]));
        for (let i = 0; i < 40; i++) {
            const route = pickRoute(w, w.carNet, starts[Math.floor(r() * starts.length)], r, 60);
            for (const m of route) if (!w.carNet.open[m.cell]) bad++;
        }
        check(`${tag}: Routen nur durch offene Bezirke`, bad === 0);
    }

    // Simulation: viele Fahrzeuge, ungleichmäßige Schritte
    // mehr als im Spiel (dort höchstens etwa 10 Autos und 4 Räder für die ganze Stadt)
    const cars = [5, 9, 14][zones.length > 2 ? 2 : zones.length - 1], roadBikes = zones.length === 1 ? 2 : 3, pathBikes = 2, peds = [12, 24, 40][zones.length > 2 ? 2 : zones.length - 1];
    for (let i = 0; i < cars; i++) w.spawnVehicle("car", { color: i % 4 });
    for (let i = 0; i < roadBikes; i++) w.spawnVehicle("bike", { layer: ROAD });
    for (let i = 0; i < pathBikes; i++) w.spawnVehicle("bike", { layer: PATH });
    for (let i = 0; i < peds; i++) w.spawnPedestrian({ spawn: i % 3 === 0 });
    check(`${tag}: alle Fahrzeuge gesetzt`, w.vehicles.length >= cars + roadBikes, `${w.vehicles.length}`);

    const r = rng(11 + SEED);
    const SECONDS = 900;
    let t = 0, offRoad = 0, locked = 0, uBad = 0, overlaps = 0, overlapInfo = "", pedBad = 0, pedInfo = "", bikeBad = 0, negative = 0, onZebra = 0, stoppedSteps = 0;
    const lastMove = new Map(w.vehicles.map(v => [v.id, v.q[0]]));
    const stopped = new Map(w.vehicles.map(v => [v.id, 0]));
    let maxStop = 0, maxStopInfo = "", pedMaxStill = 0;
    const pedStill = new Map();
    // Grundfläche wie gezeichnet: das Bild zeigt eine der vier Richtungen (v.dir), also ein achsparalleles Rechteck
    const box = v => {
        const hx = v.dir % 2 === 0 ? v.half : v.wid / 2, hy = v.dir % 2 === 0 ? v.wid / 2 : v.half;
        return [v.x - hx, v.y - hy, v.x + hx, v.y + hy];
    };
    const sat = (a, b) => a[0] < b[2] - 0.01 && b[0] < a[2] - 0.01 && a[1] < b[3] - 0.01 && b[1] < a[3] - 0.01;
    const onSidewalk = (x, y) => {
        const cx = Math.floor(x), cy = Math.floor(y);
        if (!zones.includes(areaOf[cy * W + cx])) return false;
        const k = kind(cx, cy);
        if (["path", "pier", "plaza"].includes(k)) return true;
        if (k !== "road" && k !== "bridge") return false;
        const spec = ground.specs.get(ground.tiles.find(tl => tl.x === cx && tl.y === cy).key);
        const u = x - cx, v = y - cy, s = (k === "bridge" ? 0.1 : 0.15) + 0.03;
        const e = spec.edge, n = spec.nub;
        return (e.n && v < s) || (e.s && v > 1 - s) || (e.w && u < s) || (e.e && u > 1 - s)
            || (n.nw && u < s && v < s) || (n.ne && u > 1 - s && v < s) || (n.sw && u < s && v > 1 - s) || (n.se && u > 1 - s && v > 1 - s);
    };
    while (t < SECONDS) {
        const dt = 1 / 60 + r() * (1 / 15 - 1 / 60);
        w.step(dt);
        t += dt;
        for (const v of w.vehicles) {
            const m = w.moves[v.q[0]];
            const cx = Math.floor(v.x), cy = Math.floor(v.y), ci = cy * W + cx;
            if (v.layer === ROAD) {
                if (!isRoad(cx, cy)) offRoad++;
            } else if (!w.pathNet.member[ci]) bikeBad++;
            if (!zones.includes(areaOf[ci])) locked++;
            // Front und Heck ebenfalls nie im gesperrten Bezirk
            for (const sgn of [1, -1]) {
                const fx = Math.floor(v.x + sgn * v.tx * v.half), fy = Math.floor(v.y + sgn * v.ty * v.half);
                if (!zones.includes(areaOf[fy * W + fx])) locked++;
            }
            if (lastMove.get(v.id) !== v.q[0]) {
                if (m.type === "U" && v.net.openNb[m.cell] > 1) uBad++;
                lastMove.set(v.id, v.q[0]);
            }
            if (!v.moving && v.layer === ROAD && v.stillT > 0.5) {
                stoppedSteps++;
                for (const c of w.crossings) {
                    const dx = c.x - v.x, dy = c.y - v.y;
                    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) continue;
                    const lon = dx * v.tx + dy * v.ty, lat = Math.abs(dx * v.ty - dy * v.tx);
                    if (Math.abs(lon) < v.half + 0.12 && lat < 0.4) { onZebra++; break; }
                }
            }
            if (v.moving) stopped.set(v.id, 0);
            else {
                const s = stopped.get(v.id) + dt;
                stopped.set(v.id, s);
                if (s > maxStop) { maxStop = s; maxStopInfo = `${v.kind}${v.layer} bei ${v.x.toFixed(2)},${v.y.toFixed(2)}`; }
            }
        }
        for (let i = 0; i < w.vehicles.length; i++) {
            for (let j = i + 1; j < w.vehicles.length; j++) {
                const a = w.vehicles[i], b = w.vehicles[j];
                if (a.layer !== b.layer || Math.abs(a.x - b.x) > 0.6 || Math.abs(a.y - b.y) > 0.6) continue;
                if (a.ghost > 0 || b.ghost > 0) continue;
                if (sat(box(a), box(b))) {
                    overlaps++;
                    const d = o => { const m = w.moves[o.q[0]]; return `${o.kind} ${o.x.toFixed(2)},${o.y.toFixed(2)} ${m.type}${m.din}${m.dout} s=${o.s.toFixed(2)} v=${o.v.toFixed(2)} gates=${o.held.map(h => h.move.x + "," + h.move.y).join("/")}`; };
                    if (!overlapInfo) overlapInfo = `${d(a)} | ${d(b)} t=${t.toFixed(1)} erzwungen=${w.stats.forcedGates}`;
                }
            }
        }
        for (const ped of w.pedestrians) {
            if (!onSidewalk(ped.x, ped.y) && ped.cross < 0) { pedBad++; if (!pedInfo) pedInfo = `${ped.x.toFixed(3)},${ped.y.toFixed(3)}`; }
            const still = ped.moving ? 0 : (pedStill.get(ped.id) || 0) + dt;
            pedStill.set(ped.id, still);
            pedMaxStill = Math.max(pedMaxStill, still);
        }
        for (const c of w.crossings) if (c.count < 0) negative++;
    }
    check(`${tag}: Fahrzeuge nur auf Straßen`, offRoad === 0, `${offRoad}`);
    check(`${tag}: Räder auf Wegen bleiben auf Wegen`, bikeBad === 0, `${bikeBad}`);
    check(`${tag}: nie in gesperrten Bezirken`, locked === 0, `${locked}`);
    check(`${tag}: Wenden nur in Sackgassen (Simulation)`, uBad === 0, `${uBad}`);
    check(`${tag}: Abstand gehalten (keine Überlappung)`, overlaps === 0, `${overlaps} ${overlapInfo}`);
    check(`${tag}: keine Verklemmung (jedes Fahrzeug fährt binnen 20 s wieder)`, maxStop < 20, `${maxStop.toFixed(1)} s ${maxStopInfo}`);
    check(`${tag}: Passanten auf Gehwegen, Wegen, Platz, Steg und Brücken, über die Straße nur an Querungen`, pedBad === 0, `${pedBad} ${pedInfo}`);
    check(`${tag}: kein Passant steht länger als 20 s`, pedMaxStill < 20, `${pedMaxStill.toFixed(1)} s`);
    check(`${tag}: Querungen zählen richtig`, negative === 0);
    // Ausnahme: ein Passant betritt den Streifen, während ein Auto schon in der Kreuzung abbiegt (es wartet dann knapp davor)
    check(`${tag}: wartende Fahrzeuge stehen fast nie auf Zebrastreifen und Wegquerungen`, onZebra <= stoppedSteps * 0.03, `${onZebra} von ${stoppedSteps} Warteschritten`);
    const ghosts = w.stats.ghosts, forced = w.stats.forcedGates;
    check(`${tag}: Notlösungen selten (Abstandspause, erzwungene Kreuzung)`, ghosts <= 2 && forced <= SECONDS / 30, `Pausen ${ghosts}, erzwungen ${forced}`);
    console.log(`  ${tag}: ${w.vehicles.length} Fahrzeuge, ${w.pedestrians.length} Passanten, ${SECONDS} s; Wenden ${w.stats.uturns || 0}, erzwungene Kreuzungen ${forced}, Abstandspausen ${ghosts}, längster Halt ${maxStop.toFixed(1)} s, aufgegebene Querungen ${w.stats.crossWaitsGivenUp}`);
}

// 4. Bezirk öffnet während der Fahrt: Fahrzeuge fahren weiter, neue kommen im neuen Bezirk dazu
{
    const w = createTraffic(map, { areaOf, ground, seed: 21 });
    w.setUnlocked([1]);
    for (let i = 0; i < 4; i++) w.spawnVehicle("car");
    for (let i = 0; i < 600; i++) w.step(1 / 30);
    w.setUnlocked([1, 2]);
    const v = w.spawnVehicle("car");
    check("Neues Auto startet im neuen Bezirk", v && areaOf[w.moves[v.q[0]].cell] === 2);
    let bad = 0;
    for (let i = 0; i < 1800; i++) {
        w.step(1 / 30);
        for (const o of w.vehicles) if (![1, 2].includes(areaOf[Math.floor(o.y) * W + Math.floor(o.x)])) bad++;
    }
    check("Nach dem Öffnen: nur in offenen Bezirken", bad === 0);
}

// 5. Aufbau auf Abruf (lazy): Parkplätze sofort, Netze erst mit build(); Bezirke gelten auch, wenn sie vorher kamen
{
    const eager = createTraffic(map, { areaOf, ground, seed: 5 });
    const w = createTraffic(map, { areaOf, ground, seed: 5, lazy: true });
    check("Lazy: Parkplätze sofort und gleich", JSON.stringify(w.parked) === JSON.stringify(eager.parked));
    w.setUnlocked([1, 2]);
    check("Lazy: vor build() keine Netze, keine Fahrzeuge", !w.ready && !w.carNet && w.spawnVehicle("car") === null && w.spawnPedestrian() === null);
    w.step(0.1);
    w.build();
    eager.setUnlocked([1, 2]);
    check("Lazy: build() übernimmt die offenen Bezirke", w.ready && w.carNet.moves.length === eager.carNet.moves.length
        && w.carNet.open.every((o, i) => o === eager.carNet.open[i]) && w.pathNet.gate.every((g, i) => g === eager.pathNet.gate[i]));
    check("Lazy: danach fahren Autos", !!w.spawnVehicle("car") && !!w.spawnPedestrian());
}

// 6. Wenden in der Sackgasse: das Fahrzeug (wie gezeichnet) bleibt vor einem Zebrastreifen an der hinteren Kante;
// liegt einer davor, hält es dort wie auf geraden Stücken (Querung zweimal auf dem Weg)
{
    let reach = 0, missing = 0, uturns = 0;
    for (const net of [world.carNet, world.bikeNet]) {
        const spec = net === world.carNet ? CAR : BIKE;
        for (const m of net.moves) {
            if (m.type !== "U") continue;
            uturns++;
            for (let i = 0; i <= 60; i++) {
                evalMove(m, m.len * i / 60, q);
                const alongAxis = (Math.abs(q.dx) >= Math.abs(q.dy)) === (m.din % 2 === 0);
                const ext = alongAxis ? spec.length / 2 : spec.width / 2;
                const along = (m.din === 0 ? q.x - m.x : m.din === 2 ? m.x + 1 - q.x : m.din === 1 ? q.y - m.y : m.y + 1 - q.y) + ext;
                reach = Math.max(reach, along);
            }
            const zebras = world.crossings.filter(c => c.cell === m.cell && c.kind === "zebra");
            for (const c of zebras) {
                const at = m.din === 0 ? c.x - m.x : m.din === 2 ? m.x + 1 - c.x : m.din === 1 ? c.y - m.y : m.y + 1 - c.y;
                if (at < 0.5 && m.crossings.filter(([id]) => id === c.id).length !== 2) missing++;
            }
        }
    }
    check("Wenden: Front und Bogen bleiben vor dem hinteren Zebrastreifen (0.64)", uturns > 0 && reach < 0.64, `bis ${reach.toFixed(3)}`);
    check("Wenden: vorderer Zebrastreifen liegt zweimal auf dem Weg", missing === 0, `${missing}`);
    // Simulation nur Bezirk 1 (vier Sackgassen mit Zebrastreifen): nie ein Fahrzeug auf einem Passanten auf der Querung
    const w = createTraffic(map, { areaOf, ground, seed: 2 + SEED * 7 });
    w.setUnlocked([1]);
    for (let i = 0; i < 4; i++) w.spawnVehicle("car", { color: i });
    for (let i = 0; i < 2; i++) w.spawnVehicle("bike", { layer: ROAD });
    for (let i = 0; i < 16; i++) w.spawnPedestrian({ spawn: i % 2 === 0 });
    let hits = 0, info = "";
    for (let k = 0; k < 60 * 600; k++) {
        w.step(1 / 60);
        for (const v of w.vehicles) {
            if (v.layer !== ROAD) continue;
            const hx = v.dir % 2 === 0 ? v.half : v.wid / 2, hy = v.dir % 2 === 0 ? v.wid / 2 : v.half;
            for (const ped of w.pedestrians) {
                if (ped.cross < 0 || w.crossings[ped.cross].kind !== "zebra") continue;
                if (Math.abs(ped.x - v.x) < hx + 0.02 && Math.abs(ped.y - v.y) < hy + 0.02) { hits++; info ||= `${v.kind} ${w.moves[v.q[0]].type} ${v.x.toFixed(2)},${v.y.toFixed(2)}`; }
            }
        }
    }
    check("Bezirk 1: kein Fahrzeug fährt auf einen Passanten auf dem Zebrastreifen", hits === 0, `${hits} Bilder ${info}`);
}

// 7. Passanten entstehen nie auf einem Gehwegknoten ohne offenen Weg (sonst stehen sie für immer)
for (const zones of [[1], [1, 2], [1, 2, 3], [1, 2, 3, 4]]) {
    const w = createTraffic(map, { areaOf, ground, seed: 9 + SEED });
    w.setUnlocked(zones);
    let stuck = 0;
    for (let i = 0; i < 1500; i++) { const ped = w.spawnPedestrian({ spawn: i % 2 === 0 }); if (!ped || ped.e < 0) stuck++; }
    check(`Bezirke ${zones.join("+")}: jeder neue Passant hat einen Weg`, stuck === 0, `${stuck} von 1500`);
}

// 8. Zeichentiefe: wer neben einem geparkten Auto fährt (immer davor), liegt im Bild darüber; nebeneinander fahrende
// Fahrzeuge meist in der richtigen Reihenfolge
{
    const w = createTraffic(map, { areaOf, ground, seed: 1 + SEED });
    w.setUnlocked([1, 2]);
    const life = lifeFor(5, 2);
    for (let i = 0; i < life.cars; i++) w.spawnVehicle("car", { color: i % 4 });
    for (let i = 0; i < life.bikes; i++) w.spawnVehicle("bike", { layer: i % 2 ? PATH : ROAD });
    const spots = [1, 2].flatMap(z => w.parked[z]);
    let beside = 0, wrongParked = 0, pairs = 0, wrongPairs = 0;
    for (let k = 0; k < 60 * 600; k++) {
        w.step(1 / 60);
        const vs = w.vehicles.filter(v => v.layer === ROAD).map(v => ({ v, d: vehicleDepth(w, v, 1 / 60) }));
        for (const { v, d } of vs) {
            for (const s of spots) {
                const ax = s.dir === "x" ? 0 : 1;
                if (v.dir % 2 !== ax) continue;
                const along = ax ? Math.abs(v.y - s.cy) : Math.abs(v.x - s.cx), lat = ax ? v.x - s.cx : v.y - s.cy;
                if (along > v.half + 0.23 - 0.02 || lat < 0.1 || lat > 0.5) continue;
                beside++;
                if (d < s.x + s.y + PARKED_BIAS) wrongParked++;
            }
        }
        for (let i = 0; i < vs.length; i++) {
            for (let j = i + 1; j < vs.length; j++) {
                const a = vs[i], b = vs[j];
                if (a.v.dir % 2 !== b.v.dir % 2) continue;
                const ax = a.v.dir % 2;
                if (Math.floor(ax ? a.v.x : a.v.y) !== Math.floor(ax ? b.v.x : b.v.y)) continue;
                const along = ax ? Math.abs(a.v.y - b.v.y) : Math.abs(a.v.x - b.v.x), lat = ax ? b.v.x - a.v.x : b.v.y - a.v.y;
                if (along > a.v.half + b.v.half - 0.02 || Math.abs(lat) < (a.v.wid + b.v.wid) / 2 - 0.01) continue;
                pairs++;
                if ((lat > 0 ? b.d < a.d : a.d < b.d)) wrongPairs++;
            }
        }
    }
    check("Neben geparkten Autos: Fahrzeug liegt im Bild darüber", beside > 600 && wrongParked === 0, `${wrongParked} von ${beside} Bildern`);
    check("Nebeneinander fahrend: höchstens 5 % in falscher Reihenfolge", pairs > 300 && wrongPairs <= pairs * 0.05, `${wrongPairs} von ${pairs} Bildern`);
}

// 9. Reduzierte Bewegung: weitere geparkte Autos (Abstand zwei Felder) schon in Bezirk 1
{
    const taken = Object.values(world.parked).flat();
    const extra = world.parkingSpotsFor(1, 3, taken, 2);
    check("Reduzierte Bewegung: Bezirk 1 hat Plätze für weitere Autos", extra.length >= 2, `${extra.length}`);
    check("Weitere Plätze mit Abstand zu allen anderen", extra.every((s, i) => taken.concat(extra.filter((_, j) => j !== i)).every(o => Math.max(Math.abs(o.x - s.x), Math.abs(o.y - s.y)) >= 2)));
}

console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
process.exit(failed ? 1 : 0);
