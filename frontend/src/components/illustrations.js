// Illustrationen aus Code (SVG), im selben ruhigen Stil wie das Stadtmodell:
//   chapterArt(n)        Bild zum Python-Konzept eines Kapitels (Variablen, Bedingungen, Schleifen, Funktionen)
//   skylineTimeline()    20 Missionen als Skyline über die Python-Wochen 1–6 (passt sich der Breite an)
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
    .il-rise { transform-box: fill-box; transform-origin: 50% 100%; animation: il-rise .45s cubic-bezier(0.22, 1, 0.36, 1) both; }
    .il-blink { animation: il-blink 2s steps(1) infinite; }
    .il-flow { animation: il-flow 1.2s linear infinite; }
    .il-grow { transform-box: fill-box; transform-origin: 0 50%; animation: il-grow .5s cubic-bezier(0.22, 1, 0.36, 1) both; }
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
    1: ["System start", "Building authority", "print(), strings, errors"], 2: ["The name of the city", "Town sign", "variables, strings"],
    3: ["The first residents", "House", "numbers, addition"], 4: ["The material depot", "Warehouse", "assignment, +="],
    5: ["Power supply", "Power station", "input(), int(), f-strings"], 6: ["Citizen registration", "Citizens' office", "multiple inputs"],
    7: ["The city budget", "Bank", "float(), calculations"], 8: ["The town hall", "Town hall", "comparisons, if/else"],
    9: ["Fire alarm", "Fire station", "and, not"], 10: ["Traffic control", "Traffic control", "if/elif/else, or"],
    11: ["Housing shortage", "Apartment complex", "for, range()"], 12: ["Wood supply", "Forestry", "loop + sum"],
    13: ["The night shift", "Road depot", "while"], 14: ["The waste cycle", "Recycling center", "loop + if"],
    15: ["The production routine", "Factory", "def"], 16: ["The green heart", "City park", "parameters"],
    17: ["The emergency center", "Emergency center", "return"], 18: ["Running the Hospital", "Hospital", "lists, len()"],
    19: ["The education center", "School", "dictionary + function"], 20: ["The system check", "University", "everything together"]
};

// Die Skyline wird im Maßstab 1:1 zur tatsächlichen Breite gezeichnet (1 SVG-Einheit = 1 CSS-Pixel), damit
// die Beschriftung auf jedem Bildschirm gleich groß bleibt. Auf dem Desktop (rund 1056 px) sieht sie aus wie
// bisher; auf dem Handy werden die Gebäude schmaler, nur einige Nummern stehen unter der Achse, die Wochen heißen
// kurz "W1" ... "W6", und die Infokarte steht als feste Fläche unter der Grafik (.is-compact).
// Bedienung: Maus darüber zeigt die Karte; Tippen oder Klicken wählt ein Gebäude, Tippen daneben hebt die Wahl auf.
export function skylineTimeline({ playable = 5, labels = {}, language = "de", signal } = {}) {
    const root = document.createElement("figure");
    root.className = "skyline";
    root.innerHTML = `<svg role="img" aria-label="${esc(labels.title || "Missionen")}"></svg><div class="skyline-card" aria-hidden="true"></div>`;
    const svgEl = root.querySelector("svg");
    const card = root.querySelector(".skyline-card");
    const en = language === "en";
    const infos = MISSIONS.map(([n, title, building, , week, chapter, concept]) => {
        const [titleEn, buildingEn, conceptEn] = MISSIONS_EN[n];
        const isPlayable = n <= playable;
        return {
            n, week, chapter,
            title: en ? titleEn : title, building: en ? buildingEn : building, concept: en ? conceptEn : concept,
            status: isPlayable ? (labels.playable || "Spielbar") : (labels.planned || "Geplant"), playable: isPlayable
        };
    });

    let drawnWidth = 0;
    let compact = false;
    // Die Aufbau-Animation läuft einmal; wird danach neu gezeichnet, stehen die Gebäude sofort
    let animated = false;
    root.addEventListener("animationend", event => { if (event.animationName === "il-rise") animated = true; });

    function render(boxWidth) {
        drawnWidth = boxWidth;
        const padL = 4;
        const padR = 8;
        const chart = Math.max(280, boxWidth - padL - padR);
        const slot = chart / 20;
        const bw = Math.min(25.7, slot * 0.6);
        const depth = bw * 8 / 26;
        const inset = Math.min(4, bw * 0.2);
        const maxH = Math.round(Math.min(150, Math.max(110, chart * 0.3)));
        const base = maxH + 46;
        // Unter rund 22 px pro Mission passen zweistellige Nummern nicht mehr nebeneinander
        const allNumbers = slot >= 22;
        const weekWord = labels.week || "Woche";
        const shortWeeks = slot * 3 - 12 < (weekWord.length + 2) * 6.6 + 8;
        compact = boxWidth < 640;
        root.classList.toggle("is-compact", compact);
        // Beschriftung in der Oberflächenschrift (kommt per CSS), Grau mit mind. 4,5:1 auf dem Hintergrund
        const textMuted = "#7f8795";
        const rise = !animated;
        let bars = "";
        let ticks = "";
        MISSIONS.forEach(([n, , , h], i) => {
            const x = i * slot + (slot - bw) / 2 - depth / 2;
            const height = Math.max(14, h * maxH);
            const top = base - height;
            const isPlayable = n <= playable;
            let shape;
            if (isPlayable) {
                let win = "";
                for (let y = top + 8; y < base - 6; y += 9) win += `<rect x="${(x + inset).toFixed(1)}" y="${y.toFixed(1)}" width="${(bw - inset * 2).toFixed(1)}" height="2.6" fill="${M.window}" opacity=".55"/>`;
                shape = `<polygon points="${pts([[x + bw, top], [x + bw + depth, top - depth / 2], [x + bw + depth, base - depth / 2], [x + bw, base]])}" fill="${M.right}"/>`
                    + `<polygon class="sk-top" points="${pts([[x, top], [x + depth, top - depth / 2], [x + bw + depth, top - depth / 2], [x + bw, top]])}" fill="${M.top}"/>`
                    + `<rect class="sk-front" x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${height.toFixed(1)}" fill="${M.left}"/>${win}`;
            } else {
                shape = `<rect class="sk-outline" x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${bw.toFixed(1)}" height="${height.toFixed(1)}" fill="${M.plan}" fill-opacity=".06" stroke="${M.plan}" stroke-dasharray="3 3"/>`
                    + `<polyline class="sk-outline" points="${pts([[x, top], [x + depth, top - depth / 2], [x + bw + depth, top - depth / 2], [x + bw + depth, base - depth / 2], [x + bw, base]])}" fill="none" stroke="${M.plan}" stroke-dasharray="3 3" stroke-opacity=".7"/>`;
            }
            const motion = rise ? ` class="il-rise" style="animation-delay:${(i * 0.06).toFixed(2)}s"` : "";
            bars += `<g class="sk-item ${isPlayable ? "is-playable" : "is-planned"}" tabindex="0" data-n="${n}" data-anchor-x="${(i * slot + slot / 2).toFixed(1)}" data-anchor-y="${(top - depth / 2 - 14).toFixed(1)}">`
                + `<rect x="${(i * slot).toFixed(1)}" y="${(top - 14).toFixed(1)}" width="${slot.toFixed(1)}" height="${(base - top + 40).toFixed(1)}" fill="transparent"/>`
                + `<g class="sk-shape"><g${motion}>${shape}</g></g></g>`;
            // Schmal: Nummern nur für den spielbaren Bereich und 10, 15, 20; die gewählte kommt dazu
            const minor = !allNumbers && n > playable && n % 5 !== 0;
            ticks += `<text class="sk-num${minor ? " is-minor" : ""}" data-n="${n}" x="${(i * slot + slot / 2).toFixed(1)}" y="${base + 18}" text-anchor="middle" font-size="11.5" fill="${isPlayable ? M.text : textMuted}">${n}</text>`;
        });

        // Wochen-Klammern
        let weeks = "";
        for (let w = 1; w <= 6; w++) {
            const idx = MISSIONS.map((m, i) => (m[4] === w ? i : -1)).filter(i => i >= 0);
            const x1 = idx[0] * slot + 6;
            const x2 = (idx[idx.length - 1] + 1) * slot - 6;
            const text = shortWeeks ? `${labels.weekShort || "W"}${w}` : `${weekWord} ${w}`;
            weeks += `<g class="sk-week" data-week="${w}"><path d="M ${x1.toFixed(1)} ${base + 28} v 5 H ${x2.toFixed(1)} v -5" fill="none" stroke="#333a46"/>`
                + `<text x="${((x1 + x2) / 2).toFixed(1)}" y="${base + 50}" text-anchor="middle" font-size="12" fill="${textMuted}">${esc(text)}</text></g>`;
        }
        // Prototyp-Bereich: durchgezogener, leiser Rahmen um die spielbaren Missionen (gestrichelt heißt in der
        // ganzen Seite "noch nicht gebaut"), Beschriftung in Satzschreibung;
        // passt der lange Text nicht in den Rahmen, steht dort die kurze Fassung
        const px2 = playable * slot;
        const protoText = (labels.prototype || "Prototyp").length * 6.6 + 20 > px2 ? (labels.prototypeShort || labels.prototype || "Prototyp") : (labels.prototype || "Prototyp");
        const proto = `<rect x="0" y="10" width="${px2.toFixed(1)}" height="${base - 4}" fill="${M.accent}" fill-opacity=".03" stroke="${M.accent}" stroke-opacity=".25" rx="4"/>`
            + `<text x="10" y="28" font-size="12" font-weight="500" fill="${M.accent}">${esc(protoText)}</text>`;

        svgEl.setAttribute("viewBox", `${-padL} 0 ${chart + padL + padR} ${base + 60}`);
        svgEl.innerHTML = `${STYLE}${proto}<line x1="0" y1="${base}" x2="${chart.toFixed(1)}" y2="${base}" stroke="#333a46"/>${bars}${ticks}${weeks}`;
        svgEl.querySelectorAll(".sk-item").forEach(item => {
            item.addEventListener("pointerenter", event => { if (event.pointerType !== "touch") show(item); });
            item.addEventListener("pointerleave", event => { if (event.pointerType !== "touch") release(); });
            item.addEventListener("focus", () => show(item));
            item.addEventListener("blur", release);
        });
        const current = selected ?? shown;
        if (current) show(itemFor(current), false);
    }

    const itemFor = n => svgEl.querySelector(`.sk-item[data-n="${n}"]`);
    let selected = null;   // per Tippen/Klick gewählte Mission
    let shown = null;      // Mission, deren Karte gerade offen ist
    let hideTimer = null;

    // Infokarte zur Mission: auf dem Desktop schwebend über dem Gebäude (seitlich in der Grafik gehalten),
    // im schmalen Layout als feste Fläche darunter
    function show(item, animate = true) {
        if (!item) return;
        clearTimeout(hideTimer);
        const info = infos[Number(item.dataset.n) - 1];
        shown = info.n;
        root.classList.add("has-focus");
        svgEl.querySelectorAll(".sk-item").forEach(el => el.classList.toggle("is-focus", el === item));
        // Schmal: die Nummer der gewählten Mission erscheint; zweistellige direkte Nachbarn treten dafür zurück
        const extra = svgEl.querySelector(`.sk-num[data-n="${info.n}"]`).classList.contains("is-minor");
        svgEl.querySelectorAll(".sk-num").forEach(el => {
            const n = Number(el.dataset.n);
            el.classList.toggle("is-focus", n === info.n);
            el.classList.toggle("is-crowded", extra && Math.abs(n - info.n) === 1 && Math.max(n, info.n) >= 10);
        });
        svgEl.querySelectorAll(".sk-week").forEach(el => el.classList.toggle("is-focus", Number(el.dataset.week) === info.week));
        card.innerHTML = `
            <strong>${esc(labels.mission || "Mission")} ${info.n}: ${esc(info.title)}</strong>
            <span class="sc-meta">${esc(labels.chapter || "Kapitel")} ${info.chapter}, ${esc(labels.week || "Woche")} ${info.week}</span>
            <span class="sc-row"><span>${esc(labels.building || "Gebäude")}</span>${esc(info.building)}</span>
            <span class="sc-row"><span>Python</span>${esc(info.concept)}</span>
            <span class="sc-status ${info.playable ? "ok" : ""}">${esc(info.status)}</span>`;
        if (compact) {
            card.style.removeProperty("--x");
            card.style.removeProperty("--y");
        } else {
            // Position über dem Gebäude (SVG-Koordinaten -> Pixel), seitlich innerhalb der Grafik
            const scale = svgEl.getBoundingClientRect().width / svgEl.viewBox.baseVal.width;
            const left = (Number(item.dataset.anchorX) - svgEl.viewBox.baseVal.x) * scale;
            const top = Number(item.dataset.anchorY) * scale;
            const half = card.offsetWidth / 2;
            // Erstes Zeigen: die Karte springt ohne Übergang an das Gebäude und hebt sich nur dort,
            // statt aus der Ecke (--x/--y noch 0) herüberzugleiten
            const first = !card.classList.contains("is-shown");
            card.style.transition = animate && !first ? "" : "none";
            // Position über transform (start.css), damit nur Deckkraft und transform animiert werden
            card.style.setProperty("--x", `${Math.min(Math.max(left, half), root.clientWidth - half)}px`);
            card.style.setProperty("--y", `${top}px`);
            if (!animate) requestAnimationFrame(() => { card.style.transition = ""; });
            else if (first) {
                void card.offsetWidth;   // Ausgangslage am Gebäude übernehmen, dann den Übergang wieder zulassen
                card.style.transition = "";
            }
        }
        card.classList.add("is-shown");
    }

    function hide() {
        shown = null;
        root.classList.remove("has-focus");
        root.querySelectorAll(".is-focus, .is-crowded").forEach(el => el.classList.remove("is-focus", "is-crowded"));
        card.classList.remove("is-shown");
    }

    // Maus weg oder Fokus verloren: zurück zur gewählten Mission, sonst Karte schließen
    function release() {
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
            if (!selected) hide();
            else if (shown !== selected) show(itemFor(selected));
        }, 80);
    }

    // Tippen/Klicken: ein kurzer Druck ohne Bewegung. Wischen zum Scrollen bricht ab (pointercancel)
    // und lässt die Auswahl stehen, damit die Karte beim Lesen nicht verschwindet.
    let press = null;
    const options = { capture: true, signal };
    document.addEventListener("pointerdown", event => {
        if (!root.isConnected) return;
        press = event.isPrimary ? { id: event.pointerId, x: event.clientX, y: event.clientY, target: event.target } : null;
    }, options);
    document.addEventListener("pointercancel", () => { press = null; }, options);
    document.addEventListener("pointerup", event => {
        if (!press || press.id !== event.pointerId || !root.isConnected) return;
        const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
        const target = press.target;
        press = null;
        if (moved > 10 || !(target instanceof Element)) return;
        const item = target.closest(".sk-item");
        if (item && root.contains(item)) {
            selected = Number(item.dataset.n);
            show(item);
        } else if (!card.contains(target)) {
            selected = null;
            hide();
        }
    }, options);
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && shown) { selected = null; hide(); }
    }, options);

    // Neu zeichnen, wenn sich die Breite ändert (Drehen des Handys, Fenstergröße)
    if ("ResizeObserver" in window) {
        const resize = new ResizeObserver(entries => {
            const width = Math.round(entries[0].contentRect.width);
            if (width > 0 && Math.abs(width - drawnWidth) >= 1) render(width);
        });
        resize.observe(root);
        signal?.addEventListener("abort", () => resize.disconnect());
    } else {
        render(1056);
    }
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
