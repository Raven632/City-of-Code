// Illustrationen aus Code (SVG), im selben ruhigen Stil wie das Stadtmodell:
//   chapterArt(n)        Bild zum Python-Konzept eines Kapitels (Variablen, Bedingungen, Schleifen, Funktionen)
//   skylineTimeline()    20 Missionen als Skyline über die Python-Wochen 1–6
//   stepIcon(n)          schlichte Linien-Icons für "Ablauf einer Mission"

const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[c]);

const M = {
    top: "#e4e6ea", left: "#b8bdc6", right: "#8f95a0", roof: "#a98d7d", roofBack: "#c7c1ba",
    window: "#5d7fbf", ground: "#1c2129", ground2: "#20262f", road: "#2a3039", roadLine: "#3d4450",
    accent: "#93abd9", plan: "#6f86b5", ok: "#6fae84", muted: "#6e7684", text: "#c9ced6", halo: "#12151b",
    crate: "#9c8268", crateTop: "#b89c7e", crateSide: "#7d6650"
};

const TW = 36;
const TH = 18;
const pts = list => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
const poly = (points, fill, extra = "") => `<polygon points="${pts(points)}" fill="${fill}" ${extra}/>`;

// Iso-Punkt mit Ursprung (ox, oy)
const isoAt = (ox, oy) => (x, y, z = 0) => [ox + (x - y) * TW / 2, oy + (x + y) * TH / 2 - z];

function isoBox(P, x, y, w, h, z, colors = M, base = 0) {
    const top = base + z;
    return poly([P(x, y + h, base), P(x + w, y + h, base), P(x + w, y + h, top), P(x, y + h, top)], colors.left)
        + poly([P(x + w, y + h, base), P(x + w, y, base), P(x + w, y, top), P(x + w, y + h, top)], colors.right)
        + poly([P(x, y, top), P(x + w, y, top), P(x + w, y + h, top), P(x, y + h, top)], colors.top);
}

function isoFloor(P, x, y, w, h, fill, extra = "") {
    return poly([P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h)], fill, extra);
}

function bands(P, x, y, w, h, z) {
    let out = "";
    for (let level = 7; level < z - 4; level += 8) {
        out += poly([P(x + 0.15, y + h, level), P(x + w - 0.15, y + h, level), P(x + w - 0.15, y + h, level + 2.6), P(x + 0.15, y + h, level + 2.6)], M.window, 'opacity=".55"');
        out += poly([P(x + w, y + h - 0.15, level), P(x + w, y + 0.15, level), P(x + w, y + 0.15, level + 2.6), P(x + w, y + h - 0.15, level + 2.6)], M.window, 'opacity=".35"');
    }
    return out;
}

function house(P, x, y, w, h, z, extra = "") {
    const ym = y + h / 2;
    return `<g ${extra}>` + isoBox(P, x, y, w, h, z) + bands(P, x, y, w, h, z)
        + poly([P(x, y, z), P(x + w, y, z), P(x + w, ym, z + 8), P(x, ym, z + 8)], M.roofBack)
        + poly([P(x, y + h, z), P(x + w, y + h, z), P(x + w, ym, z + 8), P(x, ym, z + 8)], M.roof)
        + poly([P(x + w, y, z), P(x + w, y + h, z), P(x + w, ym, z + 8)], M.right) + `</g>`;
}

function codeTag(x, y, text, color = M.accent) {
    const width = text.length * 6.6 + 14;
    return `<g class="il-tag"><rect x="${x}" y="${y}" width="${width}" height="18" rx="3" fill="#0c0e12" stroke="${color}" stroke-opacity=".7"/>`
        + `<text x="${x + 7}" y="${y + 12.5}" font-family="JetBrains Mono, Cascadia Mono, Consolas, monospace" font-size="11" fill="${M.text}">${esc(text)}</text></g>`;
}

const STYLE = `<style>
    .il-rise { transform-box: fill-box; transform-origin: 50% 100%; animation: il-rise .7s cubic-bezier(.25,.75,.3,1) both; }
    .il-blink { animation: il-blink 2s steps(1) infinite; }
    .il-flow { animation: il-flow 1.2s linear infinite; }
    .il-grow { transform-box: fill-box; transform-origin: 0 50%; animation: il-grow .9s cubic-bezier(.2,.8,.2,1) both; }
    .il-spin { transform-box: fill-box; transform-origin: 50% 50%; animation: il-spin 6s linear infinite; }
    .il-ghost { animation: il-pulse 2.4s ease-in-out infinite; }
    .il-cursor { animation: il-nudge 2.4s ease-in-out infinite; }
    @keyframes il-rise { from { transform: scaleY(0); opacity: 0; } }
    @keyframes il-blink { 50% { opacity: .25; } }
    @keyframes il-flow { to { stroke-dashoffset: -12; } }
    @keyframes il-grow { from { transform: scaleX(0); } }
    @keyframes il-spin { to { transform: rotate(360deg); } }
    @keyframes il-pulse { 50% { opacity: .7; } }
    @keyframes il-nudge { 50% { transform: translate(-3px, 2px); } }
    @media (prefers-reduced-motion: reduce) { .il-rise, .il-blink, .il-flow, .il-grow, .il-spin, .il-ghost, .il-cursor { animation: none !important; } }
</style>`;

function svg(viewBox, body, label) {
    return `<svg viewBox="${viewBox}" role="img" aria-label="${esc(label)}">${STYLE}${body}</svg>`;
}

// ---------------------------------------------------------------------------
// Kapitel-Bilder
// ---------------------------------------------------------------------------

export function chapterArt(chapter) {
    const P = isoAt(140, 46);
    let body = "";

    if (chapter === 1) {
        // Variablen: ein Lager, Werte stehen auf Schildern (Name = Wert)
        body += isoFloor(P, 0, 0, 5, 4, M.ground) + isoFloor(P, 0, 4, 5, 1, M.road);
        body += `<g class="il-rise">${isoBox(P, 0.4, 0.4, 2.6, 2.2, 26)}${bands(P, 0.4, 0.4, 2.6, 2.2, 26)}</g>`;
        const crate = (x, y, base = 0, d = 0) => `<g class="il-rise" style="animation-delay:${d}s">`
            + isoBox(P, x, y, 0.8, 0.8, 12, { top: M.crateTop, left: M.crate, right: M.crateSide }, base) + `</g>`;
        body += crate(3.4, 1.0, 0, 0.2) + crate(3.4, 2.0, 0, 0.3) + crate(3.4, 1.5, 12, 0.45);
        const [px, py] = P(4.6, 3.4);
        body += `<line x1="${px}" y1="${py}" x2="${px}" y2="${py - 34}" stroke="#4a3f35" stroke-width="1.6"/>`;
        body += codeTag(px - 40, py - 52, "holz = 150");
        body += codeTag(12, 12, 'stadt = "Nova City"');
        return svg("0 0 280 170", body, "Variablen");
    }

    if (chapter === 2) {
        // Bedingungen: Kreuzung mit Ampel, ein Weg führt zum erleuchteten Ziel (if), der andere ist gesperrt (else)
        body += isoFloor(P, 0, 0, 6, 5, M.ground);
        body += isoFloor(P, 0, 2, 3, 1, M.road) + isoFloor(P, 3, 0, 1, 5, M.road);
        const [ax, ay] = P(0, 2.5);
        const [bx, by] = P(3.5, 2.5);
        body += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${M.roadLine}" stroke-dasharray="4 4"/>`;
        // Ziel oben (if): steht, mit grünem Rahmen
        body += `<g class="il-rise">${isoBox(P, 4.3, 0.3, 1.5, 1.4, 24)}${bands(P, 4.3, 0.3, 1.5, 1.4, 24)}</g>`;
        body += isoFloor(P, 4.2, 0.2, 1.7, 1.6, "none", `stroke="${M.ok}" stroke-width="1.2"`);
        // Ziel unten (else): nur geplant
        body += isoFloor(P, 4.3, 3.3, 1.5, 1.4, M.plan, `fill-opacity=".08" stroke="${M.plan}" stroke-dasharray="3 3"`);
        // Pfeile auf der Straße
        const [u1x, u1y] = P(3.5, 1.6);
        const [u2x, u2y] = P(3.5, 0.4);
        body += `<line x1="${u1x}" y1="${u1y}" x2="${u2x}" y2="${u2y}" stroke="${M.ok}" stroke-width="2" stroke-dasharray="4 4" class="il-flow"/>`;
        const [d1x, d1y] = P(3.5, 3.4);
        const [d2x, d2y] = P(3.5, 4.6);
        body += `<line x1="${d1x}" y1="${d1y}" x2="${d2x}" y2="${d2y}" stroke="${M.muted}" stroke-width="2" stroke-dasharray="2 5"/>`;
        // Ampel
        const [sx, sy] = P(2.8, 1.8);
        body += `<line x1="${sx}" y1="${sy}" x2="${sx}" y2="${sy - 28}" stroke="#3a3f47" stroke-width="1.6"/>`
            + `<rect x="${sx - 4}" y="${sy - 44}" width="8" height="18" rx="2" fill="#20242b"/>`
            + `<circle cx="${sx}" cy="${sy - 39}" r="2.2" fill="#3a2e2e"/>`
            + `<circle cx="${sx}" cy="${sy - 31}" r="2.2" fill="${M.ok}" class="il-blink"/>`;
        body += codeTag(134, 8, "if einwohner >= 10:", M.ok);
        body += codeTag(214, 146, "else:", M.muted);
        return svg("0 0 280 170", body, "Bedingungen");
    }

    if (chapter === 3) {
        // Schleifen: dieselbe Anweisung baut fünf gleiche Häuser
        const Q = isoAt(96, 44);
        body += isoFloor(Q, 0, 0, 7, 2, M.ground) + isoFloor(Q, 0, 2, 7, 1, M.road);
        for (let i = 0; i < 5; i++) {
            body += house(Q, 0.3 + i * 1.35, 0.5, 1.0, 1.1, 14, `class="il-rise" style="animation-delay:${0.15 * i}s"`);
            const [nx, ny] = Q(0.8 + i * 1.35, 2.5);
            body += `<text x="${nx}" y="${ny + 4}" text-anchor="middle" font-family="JetBrains Mono, Consolas, monospace" font-size="10" fill="${M.muted}">${i}</text>`;
        }
        // Kreislauf-Pfeil
        body += `<g opacity=".9"><path d="M 34 120 a 16 16 0 1 1 11 15" fill="none" stroke="${M.accent}" stroke-width="1.6"/>`
            + `<path d="M 41 130 l 5 6 l -7 2" fill="none" stroke="${M.accent}" stroke-width="1.6"/></g>`;
        body += codeTag(62, 142, "for haus in range(5):");
        return svg("0 0 280 170", body, "Schleifen");
    }

    // Funktionen: Eingabe -> Fabrik (Funktion) -> Ergebnis
    const Q = isoAt(140, 40);
    body += isoFloor(Q, 0, 0, 7, 4, M.ground);
    body += isoFloor(Q, 0, 2.2, 7, 0.6, "#262b33", `stroke="${M.roadLine}" stroke-width=".8"`);
    const [c1x, c1y] = Q(0.2, 2.5);
    const [c2x, c2y] = Q(6.8, 2.5);
    body += `<line x1="${c1x}" y1="${c1y}" x2="${c2x}" y2="${c2y}" stroke="${M.accent}" stroke-width="1.4" stroke-dasharray="5 7" class="il-flow"/>`;
    body += isoBox(Q, 0.4, 2.25, 0.5, 0.5, 8, { top: M.crateTop, left: M.crate, right: M.crateSide });
    body += `<g class="il-rise">${isoBox(Q, 2.4, 0.4, 2.2, 2.0, 30)}${bands(Q, 2.4, 0.4, 2.2, 2.0, 30)}</g>`;
    const [chx, chy] = Q(2.9, 0.9, 30);
    body += `<rect x="${chx - 4}" y="${chy - 22}" width="8" height="22" fill="${M.right}"/>`
        + `<circle cx="${chx + 4}" cy="${chy - 28}" r="5" fill="#9aa0aa" opacity=".35" class="il-blink"/>`;
    body += house(Q, 5.8, 2.1, 0.8, 0.8, 10, 'class="il-rise" style="animation-delay:.4s"');
    body += codeTag(8, 10, "def bauen(plan):");
    body += codeTag(190, 140, "return haus", M.ok);
    return svg("0 0 280 170", body, "Funktionen");
}

// ---------------------------------------------------------------------------
// Skyline: 20 Missionen über die Python-Wochen
// ---------------------------------------------------------------------------

// [Mission, Titel, Gebäude, Höhe 0..1, Woche, Kapitel, Python-Thema]
const MISSIONS = [
    [1, "Systemstart", "Bauamt", 0.34, 1, 1, "print(), Strings, Fehler"], [2, "Der Name der Stadt", "Ortsschild", 0.12, 1, 1, "Variablen, Strings"],
    [3, "Die ersten Bewohner", "Wohnhaus", 0.24, 1, 1, "Zahlen, Addition"], [4, "Das Materialdepot", "Lagerhaus", 0.3, 1, 1, "Zuweisung, +="],
    [5, "Energieversorgung", "Stromstation", 0.32, 2, 2, "input(), int(), f-String"], [6, "Bürgerregistrierung", "Bürgerbüro", 0.4, 2, 2, "mehrere Eingaben"],
    [7, "Das Stadtbudget", "Bank", 0.5, 2, 2, "float(), Rechnen"], [8, "Das Rathaus", "Rathaus", 0.62, 3, 2, "Vergleich, if/else"],
    [9, "Feueralarm", "Feuerwehr", 0.36, 3, 2, "and, not"], [10, "Verkehrssteuerung", "Verkehrszentrale", 0.55, 3, 2, "if/elif/else, or"],
    [11, "Wohnungsnot", "Wohnkomplex", 0.82, 4, 3, "for, range()"], [12, "Holzversorgung", "Forstbetrieb", 0.3, 4, 3, "Schleife + Summe"],
    [13, "Die Nachtschicht", "Straßenmeisterei", 0.26, 4, 3, "while"], [14, "Der Müllkreislauf", "Recyclingzentrum", 0.38, 4, 3, "Schleife + if"],
    [15, "Die Produktionsroutine", "Fabrik", 0.5, 5, 4, "def"], [16, "Das grüne Herz", "Stadtpark", 0.14, 5, 4, "Parameter"],
    [17, "Die Notrufzentrale", "Notrufzentrale", 0.56, 5, 4, "return"], [18, "Krankenhausbetrieb", "Krankenhaus", 0.74, 6, 4, "Listen, len()"],
    [19, "Das Bildungszentrum", "Schule", 0.5, 6, 4, "Dictionary + Funktion"], [20, "Der Systemcheck", "Universität", 1, 6, 4, "alles zusammen"]
];

// Englische Fassung von Titel, Gebäude und Python-Thema (Titel wie in levels/, Gebäude wie in game/buildings.js)
const MISSIONS_EN = {
    1: ["System Start", "Building Authority", "print(), strings, errors"], 2: ["The Name of the City", "Town Sign", "variables, strings"],
    3: ["The First Residents", "House", "numbers, addition"], 4: ["The Material Depot", "Warehouse", "assignment, +="],
    5: ["Power Supply", "Power Station", "input(), int(), f-strings"], 6: ["Citizen Registration", "Citizens' Office", "multiple inputs"],
    7: ["The City Budget", "Bank", "float(), calculations"], 8: ["The Town Hall", "Town Hall", "comparisons, if/else"],
    9: ["Fire Alarm", "Fire Station", "and, not"], 10: ["Traffic Control", "Traffic Control", "if/elif/else, or"],
    11: ["Housing Shortage", "Apartment Complex", "for, range()"], 12: ["Wood Supply", "Forestry", "loop + sum"],
    13: ["The Night Shift", "Road Depot", "while"], 14: ["The Waste Cycle", "Recycling Center", "loop + if"],
    15: ["The Production Routine", "Factory", "def"], 16: ["The Green Heart", "City Park", "parameters"],
    17: ["The Emergency Center", "Emergency Center", "return"], 18: ["Running the Hospital", "Hospital", "lists, len()"],
    19: ["The Education Center", "School", "dictionary + function"], 20: ["The System Check", "University", "everything together"]
};

export function skylineTimeline({ playable = 5, labels = {}, language = "de" } = {}) {
    const width = 1056;
    const base = 196;
    const maxH = 150;
    const slot = width / 20;
    const bw = 26;
    const depth = 8;
    // Beschriftung in der Oberflächenschrift (kommt per CSS), Grau mit mind. 4,5:1 auf dem Hintergrund
    const textMuted = "#7f8795";
    let bars = "";
    let ticks = "";
    MISSIONS.forEach(([n, title, building, h, week, chapter, concept], i) => {
        const x = i * slot + (slot - bw) / 2 - depth / 2;
        const height = Math.max(14, h * maxH);
        const top = base - height;
        const isPlayable = n <= playable;
        let shape;
        if (isPlayable) {
            let win = "";
            for (let y = top + 8; y < base - 6; y += 9) win += `<rect x="${x + 4}" y="${y}" width="${bw - 8}" height="2.6" fill="${M.window}" opacity=".55"/>`;
            shape = `<polygon points="${pts([[x + bw, top], [x + bw + depth, top - depth / 2], [x + bw + depth, base - depth / 2], [x + bw, base]])}" fill="${M.right}"/>`
                + `<polygon class="sk-top" points="${pts([[x, top], [x + depth, top - depth / 2], [x + bw + depth, top - depth / 2], [x + bw, top]])}" fill="${M.top}"/>`
                + `<rect class="sk-front" x="${x}" y="${top}" width="${bw}" height="${height}" fill="${M.left}"/>${win}`;
        } else {
            shape = `<rect class="sk-outline" x="${x}" y="${top}" width="${bw}" height="${height}" fill="${M.plan}" fill-opacity=".06" stroke="${M.plan}" stroke-dasharray="3 3"/>`
                + `<polyline class="sk-outline" points="${pts([[x, top], [x + depth, top - depth / 2], [x + bw + depth, top - depth / 2], [x + bw + depth, base - depth / 2], [x + bw, base]])}" fill="none" stroke="${M.plan}" stroke-dasharray="3 3" stroke-opacity=".7"/>`;
        }
        const [titleEn, buildingEn, conceptEn] = MISSIONS_EN[n];
        const en = language === "en";
        const info = {
            n, week, chapter,
            title: en ? titleEn : title, building: en ? buildingEn : building, concept: en ? conceptEn : concept,
            status: isPlayable ? (labels.playable || "Spielbar") : (labels.planned || "Geplant"), playable: isPlayable
        };
        bars += `<g class="sk-item ${isPlayable ? "is-playable" : "is-planned"}" tabindex="0" data-info="${esc(JSON.stringify(info))}" data-anchor-x="${i * slot + slot / 2}" data-anchor-y="${top - 10}">`
            + `<rect x="${i * slot}" y="${top - 14}" width="${slot}" height="${base - top + 40}" fill="transparent"/>`
            + `<g class="sk-shape"><g class="il-rise" style="animation-delay:${(i * 0.06).toFixed(2)}s">${shape}</g></g></g>`;
        ticks += `<text class="sk-num" data-n="${n}" x="${i * slot + slot / 2}" y="${base + 18}" text-anchor="middle" font-size="11.5" fill="${isPlayable ? M.text : textMuted}">${n}</text>`;
    });

    // Wochen-Klammern
    let weeks = "";
    for (let w = 1; w <= 6; w++) {
        const idx = MISSIONS.map((m, i) => (m[4] === w ? i : -1)).filter(i => i >= 0);
        const x1 = idx[0] * slot + 6;
        const x2 = (idx[idx.length - 1] + 1) * slot - 6;
        weeks += `<g class="sk-week" data-week="${w}"><path d="M ${x1} ${base + 28} v 5 H ${x2} v -5" fill="none" stroke="#333a46"/>`
            + `<text x="${(x1 + x2) / 2}" y="${base + 50}" text-anchor="middle" font-size="12" fill="${textMuted}">${esc(labels.week || "Woche")} ${w}</text></g>`;
    }
    // Prototyp-Bereich: gestrichelter Rahmen um die spielbaren Missionen, Beschriftung in Satzschreibung
    const px2 = playable * slot;
    const proto = `<rect x="0" y="10" width="${px2}" height="${base - 4}" fill="${M.accent}" fill-opacity=".04" stroke="${M.accent}" stroke-opacity=".35" stroke-dasharray="2 4" rx="4"/>`
        + `<text x="10" y="28" font-size="12" font-weight="500" fill="${M.accent}">${esc(labels.prototype || "Prototyp")}</text>`;

    const root = document.createElement("figure");
    root.className = "skyline";
    root.innerHTML = svg(`-4 0 ${width + 12} ${base + 60}`,
        `${proto}<line x1="0" y1="${base}" x2="${width}" y2="${base}" stroke="#333a46"/>${bars}${ticks}${weeks}`,
        labels.title || "Missionen")
        + `<div class="skyline-card" aria-hidden="true"></div>`;

    // Hover: Gebäude hebt sich, die anderen treten zurück, darüber eine Infokarte
    const card = root.querySelector(".skyline-card");
    const svgEl = root.querySelector("svg");
    let hideTimer = null;
    const show = item => {
        clearTimeout(hideTimer);
        const info = JSON.parse(item.dataset.info);
        root.classList.add("has-focus");
        root.querySelectorAll(".sk-item.is-focus").forEach(el => el.classList.remove("is-focus"));
        item.classList.add("is-focus");
        root.querySelectorAll(".sk-num").forEach(el => el.classList.toggle("is-focus", Number(el.dataset.n) === Number(info.n)));
        root.querySelectorAll(".sk-week").forEach(el => el.classList.toggle("is-focus", Number(el.dataset.week) === info.week));
        card.innerHTML = `
            <strong>${esc(labels.mission || "Mission")} ${info.n}: ${esc(info.title)}</strong>
            <span class="sc-meta">${esc(labels.chapter || "Kapitel")} ${info.chapter}, ${esc(labels.week || "Woche")} ${info.week}</span>
            <span class="sc-row"><span>${esc(labels.building || "Gebäude")}</span>${esc(info.building)}</span>
            <span class="sc-row"><span>Python</span>${esc(info.concept)}</span>
            <span class="sc-status ${info.playable ? "ok" : ""}">${esc(info.status)}</span>`;
        // Position über dem Gebäude (SVG-Koordinaten -> Pixel)
        const scale = svgEl.getBoundingClientRect().width / (width + 12);
        const left = (Number(item.dataset.anchorX) + 4) * scale;
        const top = Number(item.dataset.anchorY) * scale;
        const half = Math.max(120, card.offsetWidth / 2);
        card.style.left = `${Math.min(Math.max(left, half), root.clientWidth - half)}px`;
        card.style.top = `${top}px`;
        card.classList.add("is-shown");
    };
    const hide = () => {
        hideTimer = setTimeout(() => {
            root.classList.remove("has-focus");
            root.querySelectorAll(".is-focus").forEach(el => el.classList.remove("is-focus"));
            card.classList.remove("is-shown");
        }, 80);
    };
    root.querySelectorAll(".sk-item").forEach(item => {
        item.addEventListener("mouseenter", () => show(item));
        item.addEventListener("focus", () => show(item));
        item.addEventListener("mouseleave", hide);
        item.addEventListener("blur", hide);
    });
    return root;
}

// Ablauf einer Mission, Schritt 3: Gebäude wird auf das Grundstück gesetzt
export function placeArt() {
    const P = isoAt(132, 34);
    let body = isoFloor(P, 0, 0, 5, 4, M.ground) + isoFloor(P, 0, 4, 5, 0.8, M.road);
    // Raster des Baumodus
    for (let x = 0; x < 5; x++) {
        for (let y = 0; y < 4; y++) body += isoFloor(P, x, y, 1, 1, "none", 'stroke="#2b313b" stroke-width=".8"');
    }
    body += house(P, 0.3, 0.4, 1.4, 1.4, 16);
    // Ghost: grüne Felder und halbtransparentes Haus
    let cells = "";
    for (let x = 2; x < 4; x++) for (let y = 1; y < 3; y++) cells += isoFloor(P, x, y, 1, 1, M.ok, `fill-opacity=".3" stroke="${M.ok}" stroke-opacity=".8"`);
    const ghost = `<g class="il-ghost">${cells}<g opacity=".55">${house(P, 2.2, 1.2, 1.6, 1.6, 18)}</g></g>`;
    const [mx, my] = P(3.6, 2.2, 6);
    const cursor = `<path class="il-cursor" d="M ${mx} ${my} l 0 15 l 4 -4 l 3 7 l 2.6 -1.2 l -3 -6.8 l 5.6 0 Z" fill="#e6e8ec" stroke="#0c0e12" stroke-width="1"/>`;
    return svg("0 0 264 150", body + ghost + cursor, "Gebäude platzieren");
}

// ---------------------------------------------------------------------------
// Linien-Icons (24 × 24)
// ---------------------------------------------------------------------------

export function stepIcon(n) {
    const paths = {
        1: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
        2: '<path d="M9 5H8C6.6 5 6 5.8 6 7.2v3c0 1.1-.6 1.6-1.6 1.8 1 .2 1.6.7 1.6 1.8v3c0 1.4.6 2.2 2 2.2h1"/><path d="M15 5h1c1.4 0 2 .8 2 2.2v3c0 1.1.6 1.6 1.6 1.8-1 .2-1.6.7-1.6 1.8v3c0 1.4-.6 2.2-2 2.2h-1"/>',
        3: '<circle cx="12" cy="12" r="8.5"/><path d="M8.3 12.3l2.5 2.5 4.9-5.2"/>',
        4: '<path d="M12 3.5l7.5 4.2v8.6L12 20.5l-7.5-4.2V7.7z"/><path d="M4.5 7.7L12 12l7.5-4.3M12 12v8.5"/>'
    };
    return `<svg class="step-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[n] || ""}</svg>`;
}
