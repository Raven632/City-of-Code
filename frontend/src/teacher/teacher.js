import { t, getLanguage, setLanguage } from "../core/language.js";
import { router } from "../core/router.js";
import { api, logout } from "../core/api.js";
import { brandHTML } from "../components/logo.js";
import { userMenuHTML, bindUserMenu } from "../components/userMenu.js";
import { teacherApi } from "./teacherApi.js";
import { barChart, columnChart } from "../components/charts.js";
import { ICONS } from "../components/icons.js";
import "../styles/teacher.css";

// 16-px-Linien-Icons im selben Strichstil wie components/icons.js
const icon = body => `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICON = {
    copy: icon('<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5"/>'),
    download: icon('<path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M2.5 13.5h11"/>'),
    refresh: icon('<path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9"/><path d="M12.5 1.8v2.7H9.8"/>'),
    check: ICONS.check
};

// Kapitel 1–4 mit ihrer Missionsanzahl (Variablen, Bedingungen, Schleifen, Funktionen)
const CHAPTER_SIZES = { 1: 4, 2: 6, 3: 4, 4: 6 };
const CHAPTERS = [1, 2, 3, 4];

const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
})[char]);

// Platzhalter in Texten füllen: fill("ui_teacher_class_students", { n: 3 }) -> "3 Schüler"
const fill = (key, values) => t(key).replace(/\{(\w+)\}/g, (match, name) => values[name] ?? "");

// Text für 0, 1 oder mehrere: byCount("ui_teacher_deleted", 14) -> "ui_teacher_deleted_many"
const byCount = (key, n) => `${key}_${n === 0 ? "none" : n === 1 ? "one" : "many"}`;

// Klassenname zur Bestätigung: Leerzeichen am Rand und Groß-/Kleinschreibung zählen nicht
const sameName = (a, b) => {
    const norm = value => String(value).trim().replace(/\s+/g, " ").toLocaleLowerCase();
    return norm(a) === norm(b);
};

// ---------- Datum und Zeit ----------

const locale = () => getLanguage() === "en" ? "en-GB" : "de-DE";

function toDate(value) {
    const date = value ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime()) ? date : null;
}

function daysAgo(date) {
    const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    return Math.round((startOfDay(new Date()) - startOfDay(date)) / 86400000);
}

// "Heute", "Gestern" oder das Datum (Jahr nur, wenn es nicht das aktuelle ist)
function dayLabel(date) {
    const days = daysAgo(date);
    if (days === 0) return t("ui_teacher_today");
    if (days === 1) return t("ui_teacher_yesterday");
    const options = { day: "2-digit", month: "2-digit" };
    if (date.getFullYear() !== new Date().getFullYear()) options.year = "numeric";
    return date.toLocaleDateString(locale(), options);
}

// "09:42 Uhr"
const timeLabel = date => fill("ui_teacher_time", {
    time: date.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })
});

// Modul eines Schülers; fehlt es, zählt es als 0 gelöst
function moduleOf(student, chapter) {
    const module = (student.modules || []).find(m => Number(m.chapter) === chapter) || {};
    return {
        solved: Number(module.solved) || 0,
        total: Number(module.total) || CHAPTER_SIZES[chapter]
    };
}

const percent = value => Math.max(0, Math.min(100, Math.round(Number(value) || 0)));

// Prozentzeichen wie in der jeweiligen Sprache üblich: "12 %" (geschütztes Leerzeichen) bzw. "12%"
const percentUnit = () => getLanguage() === "en" ? "%" : "\u00a0%";

// Kopieren geht über navigator.clipboard nur mit https/localhost, sonst (oder bei Fehler) der alte Weg
function copyText(text) {
    const fallback = () => {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.append(area);
        area.select();
        document.execCommand("copy");
        area.remove();
    };
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).catch(fallback);
    fallback();
    return Promise.resolve();
}

// ---------- Gemeinsame Teile ----------

function headerHTML(withUser) {
    const language = getLanguage();
    return `
        <header class="tc-header">
            <div class="tc-header-left">
                ${brandHTML("button")}
                <span class="tc-area">${t("ui_teacher_area")}</span>
            </div>
            <div class="tc-header-right">
                ${withUser ? userMenuHTML() : `
                <div class="lang-switch" role="group" aria-label="${t("ui_language")}">
                    <button type="button" data-lang="de" aria-pressed="${language === "de"}">DE</button>
                    <button type="button" data-lang="en" aria-pressed="${language === "en"}">EN</button>
                </div>`}
            </div>
        </header>
    `;
}

function bindHeader(app) {
    app.querySelectorAll(".tc-header-right > .lang-switch [data-lang]").forEach(button => {
        button.addEventListener("click", () => {
            setLanguage(button.dataset.lang);
            location.reload();
        });
    });
    app.querySelector("[data-brand]")?.addEventListener("click", () => router.show("start"));
}

function sessionExpired() {
    logout();
    sessionStorage.setItem("authTab", "login");
    sessionStorage.setItem("authNotice", t("ui_session_expired"));
    router.show("registration");
}

// A11: Schüler (oder nicht angemeldet) sehen statt des Dashboards diese Karte
function showNoAccess(app) {
    const loggedIn = Boolean(localStorage.getItem("token"));

    app.innerHTML = `
        <div class="ui-teacher">
            ${headerHTML(false)}
            <main class="tc-noaccess">
                <section class="tc-noaccess-card" role="alert">
                    <h1>${t("ui_noaccess_title")}</h1>
                    <p>${t("ui_noaccess_text")}</p>
                    <button type="button" class="btn btn-primary" data-back>
                        ${loggedIn ? t("ui_noaccess_back") : t("ui_noaccess_login")}
                    </button>
                </section>
            </main>
        </div>
    `;

    bindHeader(app);
    app.querySelector("[data-back]").addEventListener("click", () => {
        if (loggedIn) {
            router.show("student");
            return;
        }
        sessionStorage.setItem("authTab", "login");
        router.show("registration");
    });
}

// ---------- Dashboard ----------

export function showTeacher(app) {
    window.scrollTo(0, 0);

    if (localStorage.getItem("role") !== "teacher") {
        showNoAccess(app);
        return;
    }

    const state = { classes: [], students: [], selectedId: null, error: "", loading: true };

    app.innerHTML = `
        <div class="ui-teacher">
            ${headerHTML(true)}
            <div class="tc-layout">
                <aside class="tc-side">
                    <h2 class="tc-label">${t("ui_teacher_classes")}</h2>
                    <ul class="tc-class-list" data-class-list></ul>

                    <form class="tc-new-class" data-new-class>
                        <label class="field">
                            <span>${t("ui_teacher_new_class")}</span>
                            <input id="tc-new-class-name" maxlength="80" placeholder="${t("ui_teacher_new_class_placeholder")}" required>
                        </label>
                        <button type="submit" class="btn" data-create>${t("ui_teacher_create")}</button>
                    </form>
                </aside>

                <main class="tc-main">
                    <p class="tc-error" role="alert" data-error hidden></p>

                    <section class="tc-class" data-class></section>

                    <dl class="tc-stats" data-stats></dl>

                    <section class="tc-charts" data-charts hidden>
                        <figure class="tc-chart">
                            <figcaption><strong>${t("ui_teacher_chart_modules")}</strong><span>${t("ui_teacher_chart_modules_sub")}</span></figcaption>
                            <div data-chart-modules></div>
                        </figure>
                        <figure class="tc-chart">
                            <figcaption><strong>${t("ui_teacher_chart_missions")}</strong><span>${t("ui_teacher_chart_missions_sub")}</span></figcaption>
                            <div data-chart-missions></div>
                        </figure>
                    </section>

                    <section class="tc-students">
                        <div class="tc-section-head">
                            <h2>${t("ui_teacher_students")}</h2>
                            <div class="tc-actions">
                                <button type="button" class="btn btn-sm" data-refresh>${ICON.refresh}<span>${t("ui_teacher_refresh")}</span></button>
                                <button type="button" class="btn btn-sm" data-export>${ICON.download}<span>${t("ui_teacher_export")}</span></button>
                            </div>
                        </div>
                        <div class="tc-table-wrap" data-students></div>
                        <p class="tc-footnote">${t("ui_teacher_footnote")}</p>
                    </section>

                    <footer class="tc-class-foot" data-class-foot hidden>
                        <button type="button" class="tc-delete" data-delete>${t("ui_teacher_delete")}</button>
                    </footer>
                </main>
            </div>
            <p class="tc-toast" role="status" data-toast></p>
            <div data-modal></div>
        </div>
    `;

    const root = app.querySelector(".ui-teacher");
    const $ = selector => root.querySelector(selector);
    const newClassInput = $("#tc-new-class-name");
    // unter 900px: Tabelle mit nur einer Kopfzeile (die Modulnamen reichen dann)
    const compactTable = window.matchMedia("(max-width: 900px)");

    const selected = () => state.classes.find(c => c.id === state.selectedId);
    // Für die gewählte Klasse zählt die frisch geladene Liste, sonst student_count vom Server
    const countOf = item => item.id === state.selectedId ? state.students.length : item.student_count ?? null;
    const waiting = () => state.loading ? "…" : "–";

    function renderClassList() {
        // ohne Klassen steht der erste Schritt (Name eingeben, anlegen) im Hauptbereich, die Seitenleiste fällt weg
        $(".tc-layout").classList.toggle("is-empty", !state.loading && !state.classes.length);
        $("[data-class-list]").innerHTML = state.classes.length
            ? state.classes.map(c => {
                const count = countOf(c);
                const label = count === null ? "" : fill("ui_teacher_class_students", { n: count });
                return `
                    <li><button type="button" data-id="${c.id}" aria-current="${c.id === state.selectedId}">
                        <span class="tc-class-name">${escapeHTML(c.name)}</span>
                        ${count === null ? "" : `<span class="tc-class-count" title="${escapeHTML(label)}">${count}</span>`}
                    </button></li>`;
            }).join("")
            : "";
    }

    function renderClass() {
        const item = selected();

        if (!item) {
            $("[data-class]").innerHTML = state.loading ? "" : `
                <div class="tc-start">
                    <h1>${t("ui_teacher_no_class_title")}</h1>
                    <p class="tc-hint">${t("ui_teacher_no_class_selected")}</p>
                    <form class="tc-start-form" data-new-class>
                        <label class="field">
                            <span>${t("ui_teacher_class_name")}</span>
                            <input maxlength="80" placeholder="${t("ui_teacher_new_class_placeholder")}" required>
                        </label>
                        <button type="submit" class="btn btn-primary">${t("ui_teacher_create")}</button>
                    </form>
                </div>`;
            return;
        }

        // ohne Schüler steht der Code groß im leeren Tabellenkasten (renderStudents), oben nur der Name
        if (!state.students.length) {
            $("[data-class]").innerHTML = `
                <div class="tc-class-head">
                    <div class="tc-class-title"><h1>${escapeHTML(item.name)}</h1></div>
                </div>`;
            return;
        }

        $("[data-class]").innerHTML = `
            <div class="tc-class-head">
                <div class="tc-class-title">
                    <h1>${escapeHTML(item.name)}</h1>
                    <p class="tc-hint">${t("ui_teacher_code_hint")}</p>
                </div>
                <div class="tc-code">
                    <p class="tc-code-label" id="tc-code-label">${t("ui_teacher_class_code")}</p>
                    <div class="tc-code-row">
                        <code aria-labelledby="tc-code-label">${escapeHTML(item.class_code)}</code>
                        <button type="button" class="btn btn-sm" data-copy>${ICON.copy}<span>${t("ui_teacher_copy")}</span></button>
                    </div>
                </div>
            </div>`;
    }

    function renderStats() {
        const item = selected();
        const students = state.students;
        const average = students.length
            ? Math.round(students.reduce((sum, s) => sum + percent(s.progress), 0) / students.length)
            : null;
        const newest = students.map(s => toDate(s.last_active_at)).filter(Boolean).sort((a, b) => b - a)[0];

        // Kennzahlen erst, wenn es Schüler gibt (sonst nur "0", "–" und "noch keine")
        const stats = $("[data-stats]");
        stats.hidden = !item || !students.length;
        if (stats.hidden) return;

        // Wert groß, Erklärung darunter; ohne Rahmen (dt steht im HTML vorn, wird per CSS unter den Wert gesetzt)
        const stat = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
        stats.innerHTML = [
            stat(t("ui_teacher_stat_students"), students.length),
            stat(t("ui_teacher_stat_progress"), average === null ? waiting() : `${average}${percentUnit()}`),
            stat(t("ui_teacher_stat_activity"), newest
                ? escapeHTML(`${dayLabel(newest)}, ${timeLabel(newest)}`)
                : t("ui_teacher_stat_activity_none"))
        ].join("");
    }

    // Diagramme: Anteil gelöster Missionen je Modul und wo die Klasse gerade steht
    const PROTOTYPE_LAST_LEVEL = 5;
    function renderCharts() {
        const box = $("[data-charts]");
        const students = state.students;
        box.hidden = !selected() || !students.length;
        if (box.hidden) return;

        const modules = CHAPTERS.map(chapter => {
            const total = students.reduce((sum, s) => sum + moduleOf(s, chapter).total, 0);
            const solved = students.reduce((sum, s) => sum + moduleOf(s, chapter).solved, 0);
            const value = total ? Math.round(solved / total * 100) : 0;
            return {
                label: t(`ui_teacher_module_${chapter}_name`),
                value,
                tip: fill("ui_teacher_chart_modules_tip", { module: t(`ui_teacher_module_${chapter}_name`), solved, total, value }),
                note: chapter > 2 ? t("ui_teacher_chart_not_in_prototype") : ""
            };
        });
        const bars = barChart(modules, { title: t("ui_teacher_chart_modules"), unit: percentUnit() });
        // Akzent nur auf dem Modul, an dem die Klasse gerade arbeitet (das erste unter 100 %), die übrigen neutral;
        // Zeilen mit Hinweis decken das Raster ab, damit es nicht durch den Text läuft
        const current = modules.findIndex(m => !m.note && m.value < 100);
        bars.querySelectorAll(".chart-row").forEach((row, index) => {
            row.classList.toggle("is-focus", index === current);
            row.classList.toggle("has-note", Boolean(modules[index].note));
        });
        $("[data-chart-modules]").replaceChildren(bars);

        const columns = [];
        for (let n = 1; n <= PROTOTYPE_LAST_LEVEL + 1; n++) {
            const here = students.filter(s => n > PROTOTYPE_LAST_LEVEL ? Number(s.level) > PROTOTYPE_LAST_LEVEL : Number(s.level) === n);
            const names = here.slice(0, 6).map(s => escapeHTML(s.name)).join(", ") + (here.length > 6 ? ", …" : "");
            const label = n > PROTOTYPE_LAST_LEVEL ? t("ui_teacher_chart_done") : String(n);
            columns.push({
                label,
                value: here.length,
                tip: `${n > PROTOTYPE_LAST_LEVEL ? t("ui_teacher_chart_done_long") : fill("ui_teacher_chart_mission", { n })}: ${here.length}${names ? `<br>${names}` : ""}`
            });
        }
        const chart = columnChart(columns, { title: t("ui_teacher_chart_missions"), height: 120 });
        // Akzent nur auf der Mission mit den meisten Schülern (bei Gleichstand auf allen mit dieser Zahl)
        const most = Math.max(...columns.map(column => column.value));
        chart.querySelectorAll(".chart-col").forEach((col, index) => col.classList.toggle("is-focus", columns[index].value === most));
        $("[data-chart-missions]").replaceChildren(chart);
    }

    function studentRow(s) {
        const progress = percent(s.progress);
        const seen = toDate(s.last_active_at);
        const recent = seen && daysAgo(seen) <= 1;

        // A11: gelöst / gesamt je Modul
        const modules = CHAPTERS.map(chapter => {
            const { solved, total } = moduleOf(s, chapter);
            const name = t(`ui_teacher_module_${chapter}`);
            const tone = solved >= total ? "is-done" : solved > 0 ? "is-part" : "is-none";
            const tip = escapeHTML(fill("ui_teacher_module_tip", { name, solved, total }));
            return `<td class="tc-num tc-mod ${tone}" title="${tip}">${solved}/${total}</td>`;
        }).join("");

        return `
            <tr>
                <td class="tc-name" title="${escapeHTML(s.name)}">${escapeHTML(s.name)}</td>
                <td class="tc-num">${!s.level ? "–" : Number(s.level) > PROTOTYPE_LAST_LEVEL ? t("ui_teacher_chart_done") : escapeHTML(s.level)}</td>
                <td>
                    <div class="tc-progress">
                        <span class="tc-bar"><span style="width:${progress}%"></span></span>
                        <span class="tc-num">${progress}${percentUnit()}</span>
                    </div>
                </td>
                ${modules}
                <td class="tc-num">${s.week ? escapeHTML(s.week) : "–"}</td>
                <td class="tc-nowrap ${recent ? "" : "tc-dim"}">${seen ? escapeHTML(`${dayLabel(seen)}, ${timeLabel(seen)}`) : t("ui_teacher_never")}</td>
            </tr>`;
    }

    function renderStudents() {
        const item = selected();
        $("[data-refresh]").disabled = !item;
        $("[data-refresh]").removeAttribute("aria-busy");
        $("[data-export]").disabled = !item;
        $(".tc-footnote").hidden = !item || !state.students.length;
        // ohne Klasse gibt es keine Tabelle; der Hinweis steht dann oben
        $(".tc-students").hidden = !item;
        $("[data-class-foot]").hidden = !item;

        const compact = compactTable.matches;
        const span = compact ? "" : ' rowspan="2"';
        let html;
        if (!item) html = "";
        else if (!state.students.length) html = `
            <div class="tc-empty">
                <p class="tc-empty-title">${t("ui_teacher_no_students")}</p>
                <p class="tc-empty-text">${t("ui_teacher_share_code")}</p>
                <div class="tc-code-row">
                    <code aria-label="${escapeHTML(t("ui_teacher_class_code"))}">${escapeHTML(item.class_code)}</code>
                    <button type="button" class="btn btn-sm" data-copy>${ICON.copy}<span>${t("ui_teacher_copy")}</span></button>
                </div>
            </div>`;
        else html = `
            <table>
                <thead>
                    <tr>
                        <th scope="col"${span} class="tc-col-name">${t("ui_teacher_col_student")}</th>
                        <th scope="col"${span} class="tc-num">${t("ui_teacher_col_level")}</th>
                        <th scope="col"${span}>${t("ui_teacher_col_progress")}</th>
                        ${compact ? moduleHeads : `<th scope="colgroup" colspan="4" class="tc-group">${t("ui_teacher_col_modules")}</th>`}
                        <th scope="col"${span} class="tc-num">${t("ui_teacher_col_week")}</th>
                        <th scope="col"${span}>${t("ui_teacher_col_activity")}</th>
                    </tr>
                    ${compact ? "" : `<tr>${moduleHeads}</tr>`}
                </thead>
                <tbody>${state.students.map(studentRow).join("")}</tbody>
            </table>`;

        $("[data-students]").innerHTML = html;
        updateTableScroll();
    }

    const moduleHeads = CHAPTERS.map(chapter => {
        const name = t(`ui_teacher_module_${chapter}`);
        return `<th scope="col" class="tc-num" title="${escapeHTML(`${name}: ${t("ui_teacher_col_modules")}`)}">${name}</th>`;
    }).join("");

    // Tabelle breiter als der Platz: rechts ausblenden, solange es weitergeht; Namensspalte bleibt stehen
    function updateTableScroll() {
        const wrap = $("[data-students]");
        wrap.classList.toggle("is-scrolled", wrap.scrollLeft > 0);
        wrap.classList.toggle("can-scroll", wrap.scrollLeft + wrap.clientWidth < wrap.scrollWidth - 1);
    }

    function render() {
        renderClassList();
        renderClass();
        renderStats();
        renderCharts();
        renderStudents();
        const error = $("[data-error]");
        error.textContent = state.error;
        error.hidden = !state.error;
        state.error = "";
    }

    // Jede Server-Aktion: Fehler anzeigen, 403 -> Kein Zugriff, 401/422 -> neu anmelden
    async function run(task) {
        try {
            await task();
        } catch (error) {
            if (!root.isConnected) return;
            if (error.status === 403) {
                showNoAccess(app);
                return;
            }
            if (error.status === 401 || error.status === 422) {
                sessionExpired();
                return;
            }
            state.error = error.message;
        }
        state.loading = false;
        if (root.isConnected) render();
    }

    async function selectClass(id) {
        const students = await teacherApi.getStudents(id);
        state.selectedId = id;
        state.students = students;
        sessionStorage.setItem("teacherClassId", String(id));
    }

    // ---------- Ereignisse ----------

    bindHeader(app);

    const userMenu = bindUserMenu(app, {
        onHome: () => router.show("start"),
        onLogout: () => {
            logout();
            router.show("start");
        }
    });

    $("[data-students]").addEventListener("scroll", updateTableScroll, { passive: true });
    const onResize = () => {
        if (!root.isConnected) {
            window.removeEventListener("resize", onResize);
            compactTable.removeEventListener?.("change", onCompactChange);
            return;
        }
        updateTableScroll();
    };
    const onCompactChange = () => {
        if (root.isConnected) renderStudents();
        else onResize();
    };
    window.addEventListener("resize", onResize, { passive: true });
    compactTable.addEventListener?.("change", onCompactChange);

    $(".tc-layout").addEventListener("click", event => {
        const classButton = event.target.closest("[data-id]");
        if (classButton) run(() => selectClass(Number(classButton.dataset.id)));

        const refreshButton = event.target.closest("[data-refresh]");
        if (refreshButton) {
            // während des Ladens gesperrt; render() gibt den Knopf wieder frei
            refreshButton.disabled = true;
            refreshButton.setAttribute("aria-busy", "true");
            run(async () => {
                state.classes = await teacherApi.getClasses();
                await selectClass(state.selectedId);
            });
        }

        const exportButton = event.target.closest("[data-export]");
        if (exportButton) {
            exportButton.disabled = true;
            run(() => teacherApi.exportCsv(state.selectedId));
        }

        const deleteButton = event.target.closest("[data-delete]");
        if (deleteButton) openDelete(deleteButton);

        const copyButton = event.target.closest("[data-copy]");
        if (copyButton) {
            copyText(selected().class_code).then(() => {
                copyButton.innerHTML = `${ICON.check}<span>${t("ui_teacher_copied")}</span>`;
                setTimeout(() => {
                    if (copyButton.isConnected) copyButton.innerHTML = `${ICON.copy}<span>${t("ui_teacher_copy")}</span>`;
                }, 2000);
            });
        }
    });

    // ---------- Klasse löschen ----------

    function toast(text) {
        const box = $("[data-toast]");
        box.textContent = text;
        box.classList.add("is-shown");
        clearTimeout(box.timer);
        box.timer = setTimeout(() => box.classList.remove("is-shown"), 6000);
    }

    // Klasse aus der Liste nehmen, die nächste wählen (sonst die vorige oder den leeren Zustand), Zahlen neu laden.
    // notice: Hinweis, der danach oben steht (z. B. "gibt es nicht mehr")
    function removeClass(id, notice = "") {
        const index = state.classes.findIndex(c => c.id === id);
        state.classes = state.classes.filter(c => c.id !== id);
        const next = state.classes[Math.max(0, Math.min(index, state.classes.length - 1))];
        state.selectedId = null;
        state.students = [];
        sessionStorage.removeItem("teacherClassId");
        return run(async () => {
            state.classes = await teacherApi.getClasses();
            const keep = next && state.classes.find(c => c.id === next.id);
            const target = keep || state.classes[0];
            if (target) await selectClass(target.id);
            state.error = notice;
        }).then(() => {
            const focus = $("[data-class-list] [aria-current='true']") || $(".tc-start-form input") || newClassInput;
            focus?.focus();
        });
    }

    async function openDelete(opener) {
        const item = selected();
        if (!item) return;
        userMenu.close();

        // frische Liste und Schülerzahl: vielleicht hat sich gerade noch jemand registriert,
        // oder die Klasse wurde in einem anderen Tab gelöscht (ihre ID kann schon eine neue Klasse haben)
        opener.disabled = true;
        const [classes, fresh] = await Promise.allSettled([teacherApi.getClasses(), teacherApi.getStudents(item.id)]);
        opener.disabled = false;
        // inzwischen eine andere Klasse gewählt: deren Ansicht nicht überschreiben
        if (!root.isConnected || selected() !== item) return;
        if (classes.status === "fulfilled"
            && !classes.value.some(c => c.id === item.id && c.class_code === item.class_code)) {
            removeClass(item.id, t("ui_teacher_delete_gone"));
            return;
        }
        // schlägt das Laden fehl, gilt die zuletzt geladene Zahl; ein echter Fehler zeigt sich beim Löschen
        if (fresh.status === "fulfilled") {
            state.students = fresh.value;
            render();
        }

        const students = state.students.length;
        const needsName = students > 0;
        const textHTML = escapeHTML(fill(byCount("ui_teacher_delete_text", students), { name: item.name, n: students }));
        const modalRoot = $("[data-modal]");
        modalRoot.innerHTML = `
            <div class="tc-modal-backdrop">
                <form class="tc-modal" role="alertdialog" aria-modal="true" aria-labelledby="tc-delete-title" aria-describedby="tc-delete-text" novalidate>
                    <h2 id="tc-delete-title">${t("ui_teacher_delete_title")}</h2>
                    <p class="tc-modal-text" id="tc-delete-text">${textHTML}</p>
                    ${needsName ? `
                    <label class="field tc-modal-field">
                        <span>${t("ui_teacher_delete_type_name")}</span>
                        <input data-confirm-name maxlength="80" autocomplete="off" autocapitalize="off" spellcheck="false">
                    </label>` : ""}
                    <p class="tc-modal-error" role="alert" data-delete-error hidden></p>
                    <div class="tc-modal-actions">
                        <button type="button" class="btn" data-cancel>${t("ui_teacher_delete_cancel")}</button>
                        <button type="submit" class="btn btn-danger" data-confirm${needsName ? " disabled" : ""}>${t("ui_teacher_delete")}</button>
                    </div>
                </form>
            </div>`;

        const form = modalRoot.querySelector("form");
        const nameInput = form.querySelector("[data-confirm-name]");
        const confirmButton = form.querySelector("[data-confirm]");
        const cancelButton = form.querySelector("[data-cancel]");
        const errorBox = form.querySelector("[data-delete-error]");
        let busy = false;

        const close = () => {
            modalRoot.innerHTML = "";
            document.removeEventListener("keydown", onKey, true);
        };
        const cancel = () => {
            if (busy) return;
            close();
            if (opener.isConnected) opener.focus();
        };
        const showError = text => {
            errorBox.textContent = text;
            errorBox.hidden = !text;
        };

        nameInput?.addEventListener("input", () => {
            confirmButton.disabled = !sameName(nameInput.value, item.name);
            showError("");
        });
        cancelButton.addEventListener("click", cancel);

        // Esc bricht ab, Tab bleibt im Dialog (auch nach einem Klick neben den Dialog)
        function onKey(event) {
            if (!form.isConnected) {
                document.removeEventListener("keydown", onKey, true);
                return;
            }
            if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                cancel();
                return;
            }
            if (event.key !== "Tab") return;
            const focusable = [...form.querySelectorAll("input, button:not(:disabled)")];
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (!form.contains(document.activeElement)) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
            } else if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }
        document.addEventListener("keydown", onKey, true);

        form.addEventListener("submit", async event => {
            event.preventDefault();
            if (busy || confirmButton.disabled) return;
            busy = true;
            confirmButton.disabled = true;
            cancelButton.disabled = true;
            confirmButton.setAttribute("aria-busy", "true");
            showError("");
            try {
                const result = await teacherApi.deleteClass(item.id, item.class_code);
                const n = Number(result.unlinked_students) || 0;
                close();
                toast(fill(byCount("ui_teacher_deleted", n), { name: item.name, n }));
                removeClass(item.id);
            } catch (error) {
                busy = false;
                if (error.status === 404) {
                    // schon gelöscht (anderer Tab) oder nicht mehr vorhanden: Liste neu laden
                    close();
                    removeClass(item.id, t("ui_teacher_delete_gone"));
                    return;
                }
                if ([401, 403, 422].includes(error.status)) {
                    close();
                    run(() => Promise.reject(error));
                    return;
                }
                cancelButton.disabled = false;
                confirmButton.removeAttribute("aria-busy");
                confirmButton.disabled = Boolean(nameInput) && !sameName(nameInput.value, item.name);
                showError(t("ui_teacher_delete_failed"));
            }
        });

        cancelButton.focus();
    }

    // zwei Formulare: in der Seitenleiste und, solange es keine Klasse gibt, im Hauptbereich
    $(".tc-layout").addEventListener("submit", event => {
        const form = event.target.closest("[data-new-class]");
        if (!form) return;
        event.preventDefault();
        const name = form.querySelector("input").value.trim();
        if (!name) return;
        run(async () => {
            const created = await teacherApi.createClass(name);
            form.reset();
            state.classes = await teacherApi.getClasses();
            await selectClass(created.id);
        });
    });

    // ---------- Laden ----------

    render();

    api("/auth/me")
        .then(me => {
            if (!root.isConnected) return;
            if (me.role !== "teacher") {
                localStorage.setItem("role", me.role);
                showNoAccess(app);
                return;
            }
            userMenu.setName(me.username);
        })
        .catch(() => {
            // ungültiges Token meldet auch das Laden der Klassen; der Name bleibt dann einfach weg
        });

    run(async () => {
        state.classes = await teacherApi.getClasses();
        const remembered = Number(sessionStorage.getItem("teacherClassId"));
        const first = state.classes.find(c => c.id === remembered) || state.classes[0];
        if (first) await selectClass(first.id);
    });
}
