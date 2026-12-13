// Kleine, ruhige Diagramme ohne Bibliothek: eine Datenreihe, eine Farbe (Akzent), dünne Balken,
// Werte an der Balkenspitze, Tooltip beim Überfahren und eine Tabelle für Screenreader.
import "../styles/charts.css";

const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[c]);

function attachTooltip(root) {
    const tip = document.createElement("div");
    tip.className = "chart-tip";
    tip.hidden = true;
    root.append(tip);
    const show = target => {
        tip.innerHTML = target.dataset.tip;
        tip.hidden = false;
        const box = root.getBoundingClientRect();
        const mark = target.getBoundingClientRect();
        const left = Math.min(Math.max(mark.left + mark.width / 2 - box.left, 70), box.width - 70);
        tip.style.left = `${left}px`;
        tip.style.top = `${mark.top - box.top}px`;
    };
    root.querySelectorAll("[data-tip]").forEach(el => {
        el.addEventListener("mouseenter", () => show(el));
        el.addEventListener("focus", () => show(el));
        el.addEventListener("mouseleave", () => { tip.hidden = true; });
        el.addEventListener("blur", () => { tip.hidden = true; });
    });
}

function srTable(caption, head, rows) {
    return `<table class="sr-only"><caption>${esc(caption)}</caption>
        <thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead>
        <tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

// Horizontale Balken, z. B. Anteil gelöster Missionen je Modul.
// rows: [{ label, value (0..max), display, tip, note }]
export function barChart(rows, { title = "", max = 100, ticks = [0, 25, 50, 75, 100], unit = "%" } = {}) {
    const root = document.createElement("figure");
    root.className = "chart chart-bars";
    root.innerHTML = `
        <div class="chart-grid" aria-hidden="true">
            ${ticks.map(t => `<span style="left:${t / max * 100}%"><i>${t}${unit}</i></span>`).join("")}
        </div>
        ${rows.map(row => `
            <div class="chart-row">
                <span class="chart-label">${esc(row.label)}</span>
                <span class="chart-track">
                    <span class="chart-hit" tabindex="0" data-tip="${esc(row.tip || `${row.label}: ${row.display ?? row.value}`)}">
                        <span class="chart-bar" style="width:${Math.max(0, Math.min(1, row.value / max)) * 100}%"></span>
                        <span class="chart-value">${esc(row.display ?? `${row.value}${unit}`)}</span>
                    </span>
                    ${row.note ? `<span class="chart-note">${esc(row.note)}</span>` : ""}
                </span>
            </div>`).join("")}
        ${srTable(title, ["", ""], rows.map(r => [r.label, r.display ?? `${r.value}${unit}`]))}`;
    attachTooltip(root);
    return root;
}

// Säulen, z. B. Anzahl Schüler je Mission oder Versuche je Mission.
// items: [{ label, value, tip }]
export function columnChart(items, { title = "", height = 150 } = {}) {
    const top = Math.max(1, ...items.map(i => i.value));
    // runde Achsenteilung: 1, 2, 5, 10 …
    const steps = [1, 2, 5, 10, 20, 50, 100];
    const step = steps.find(s => top / s <= 4) || 100;
    const max = Math.ceil(top / step) * step;
    const ticks = [];
    for (let v = 0; v <= max; v += step) ticks.push(v);

    const root = document.createElement("figure");
    root.className = "chart chart-columns";
    root.style.setProperty("--h", `${height}px`);
    root.innerHTML = `
        <div class="chart-plot">
            <div class="chart-yaxis" aria-hidden="true">
                ${ticks.map(t => `<span style="bottom:${t / max * 100}%">${t}</span>`).join("")}
            </div>
            <div class="chart-area">
                ${ticks.map(t => `<span class="chart-hline" style="bottom:${t / max * 100}%" aria-hidden="true"></span>`).join("")}
                ${items.map(item => `
                    <div class="chart-col" tabindex="0" data-tip="${esc(item.tip || `${item.label}: ${item.value}`)}">
                        <span class="chart-cap" style="bottom:${item.value / max * 100}%">${item.value || ""}</span>
                        <span class="chart-column" style="height:${item.value / max * 100}%"></span>
                    </div>`).join("")}
            </div>
        </div>
        <div class="chart-xaxis" aria-hidden="true">${items.map(item => `<span>${esc(item.label)}</span>`).join("")}</div>
        ${srTable(title, ["", ""], items.map(i => [i.label, i.value]))}`;
    attachTooltip(root);
    return root;
}
