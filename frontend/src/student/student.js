// Spielansicht der Schüler*innen: links die persistente Stadt (Phaser), rechts die Mission.
// Ablauf je Mission (Production Master §14): HOOK → ENTSCHEIDUNG → LERNEN → CODE → PRÜFEN → BAUEN → REAKTION → TEASER
import "../styles/game.css";
import { createCodeMirror } from "../components/codemirror.js";
import { brandHTML } from "../components/logo.js";
import { userMenuHTML, bindUserMenu, closeUserMenu } from "../components/userMenu.js";
import { openJoinClass } from "./joinClass.js";
import { ICONS } from "../components/icons.js";
import { columnChart } from "../components/charts.js";
import { t, tr, getLanguage } from "../core/language.js";
import { api, logout, forgetLogin, getRole } from "../core/api.js";
import { router } from "../core/router.js";
import { CHAPTERS, LEVELS, PLAYABLE_CHAPTERS, PROTOTYPE_LAST_LEVEL, getLevel } from "../levels/levels.js";
import { personalize } from "../levels/params.js";
import { createRunner } from "../python/runner.js";
import { createCityGame } from "../game/cityGame.js";
import { loadCityMap, findPlacement, occupiedCells } from "../game/cityMap.js";
import { BUILDINGS } from "../game/buildings.js";
import { describeReason } from "../game/placementRules.js";
import { NPCS } from "../game/npcs.js";
import { sound } from "../game/sound.js";

const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[c]);
// Python-Themen einer Mission ("input(), int(), Rechnen, f-String"): Zeilenumbruch nur zwischen den Themen,
// sonst bricht "f-String" auf dem Handy am Bindestrich um
const conceptHTML = text => String(text ?? "").split(", ").map(part => `<span class="g-nowrap">${esc(part)}</span>`).join(", ");
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// Inline-Code in Lerntexten: `print()` -> <code>
const rich = text => esc(text).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\n/g, "<br>");

const avatar = npc => `<span class="g-avatar" aria-hidden="true">${npc.name[0]}</span>`;

// Tastenhinweis aus dem Sprachtext: "[Enter] platzieren · [Esc] abbrechen" -> Gruppen mit .kbd-Tasten
const keysHTML = text => String(text ?? "").split(" · ")
    .map(part => `<span class="g-keys-item">${esc(part).replace(/\[([^\]]+)\]/g, '<span class="kbd">$1</span>')}</span>`).join("");

// Antwort im Quiz, die nur aus Python besteht (print("Hallo"), stadtname = "Nova City", float()):
// sie beginnt mit Name und = oder Klammer, oder ohne Texte in Anführungszeichen stehen nie zwei Wörter
// nebeneinander. Sätze wie "Die Eingabe mit int() umwandeln" bleiben in der Oberflächenschrift.
// Python-Schlüsselwörter zählen dabei nicht als Wörter ("feuer and not zufahrt_blockiert", "while lampen < 5:"),
// und Code hat keine Großbuchstaben außer True, False und None.
const PY_KEYWORD = /(?<![\p{L}\p{N}_])(and|or|not|in|is|if|elif|else|while|for|return)(?![\p{L}\p{N}_])/gu;
const isCodeAnswer = text => {
    const plain = String(text).replace(/"[^"]*"|'[^']*'/g, "");
    return /^[\p{L}_][\p{L}\p{N}_]*\s*(=|\+=|\()/u.test(String(text))
        || (!/\p{L}{2,}\s+\p{L}{2,}/u.test(plain.replace(PY_KEYWORD, "·"))
            && !/\p{Lu}/u.test(plain.replace(/\b(True|False|None)\b/g, "")));
};

export function showStudent(app) {
    if (getRole() === "teacher") {
        router.show("teacher");
        return;
    }

    const lang = getLanguage();
    const ui = {
        tab: "learn",
        state: null,
        map: null,
        level: null,
        running: false,
        hintIndex: 0,
        placingLevel: null,
        editMode: false,
        moves: [],              // Verschiebungen im Bearbeiten-Modus (für Rückgängig), neueste zuletzt
        completed: new Set(),   // Missionen, deren Abschluss schon gezeigt wurde
        disposed: false
    };

    // Timer, die nach dem Verlassen der Seite nichts mehr anfassen
    const later = (fn, ms) => setTimeout(() => {
        if (!ui.disposed) fn();
    }, ms);

    // Sitzung ungültig (abgelaufen, Benutzer gelöscht): zurück zur Anmeldung
    function sessionLost() {
        forgetLogin();
        sessionStorage.setItem("authTab", "login");
        sessionStorage.setItem("authNotice", t("cc_session_expired"));
        router.show("registration");
    }
    const isAuthError = error => error?.status === 401 || error?.status === 422;

    app.innerHTML = `
        <div class="g-root" data-tab="learn">
            <header class="g-hud">
                ${brandHTML("button")}
                <nav class="g-tabs" role="tablist">
                    <button type="button" role="tab" data-tab="learn">${t("g_tab_learn")}</button>
                    <button type="button" role="tab" data-tab="city">${t("g_tab_city")}</button>
                    <button type="button" role="tab" data-tab="progress">${t("g_tab_progress")}</button>
                </nav>
                <div class="g-actions">
                    <span class="g-coins" title="${t("g_coins")}">${ICONS.coin}<b data-hud-coins>0</b></span>
                    <button type="button" class="btn btn-ghost btn-sm btn-icon" data-sound></button>
                    ${userMenuHTML({ joinClass: true })}
                </div>
            </header>

            <main class="g-main">
                <section class="g-world">
                    <div class="g-canvas" data-canvas></div>
                    <div class="g-goalcard" data-goalcard></div>
                    <aside class="g-window" data-panel></aside>
                    <button type="button" class="g-window-pill" data-restore hidden>${ICONS.expand}<span>main.py</span></button>
                    <div class="g-banner" data-banner hidden></div>
                    <div class="g-maptools">
                        <button type="button" class="btn btn-sm btn-icon" data-edit title="${t("g_edit_city")}" aria-label="${t("g_edit_city")}">${ICONS.hammer}</button>
                        <div class="g-zoom">
                            <button type="button" data-zoom="in" title="${t("g_zoom_in")}" aria-label="${t("g_zoom_in")}">${ICONS.plus}</button>
                            <button type="button" data-zoom="out" title="${t("g_zoom_out")}" aria-label="${t("g_zoom_out")}">${ICONS.minus}</button>
                            <button type="button" data-zoom="fit" title="${t("g_zoom_fit")}" aria-label="${t("g_zoom_fit")}">${ICONS.fit}</button>
                        </div>
                    </div>
                    <div class="g-toast" data-toast role="status"></div>
                    <div class="g-loading" data-loading><span class="g-spinner"></span>${t("g_loading_city")}</div>
                </section>

                <section class="g-progress" data-progress hidden></section>
            </main>
            <div class="g-modal-root" data-modal></div>
        </div>
    `;

    const root = app.querySelector(".g-root");
    const $ = selector => root.querySelector(selector);
    const panel = $("[data-panel]");
    const goalCard = $("[data-goalcard]");
    const banner = $("[data-banner]");
    const toastEl = $("[data-toast]");
    const modalRoot = $("[data-modal]");

    // ------------------------------------------------------------------
    // Python-Laufzeit und Stadt starten
    // ------------------------------------------------------------------

    let pythonStatus = "loading";
    const runner = createRunner({
        onStatus: status => {
            pythonStatus = status;
            const el = panel.querySelector("[data-python]");
            if (el) renderPythonStatus(el);
        }
    });

    const city = createCityGame($("[data-canvas]"));
    let scene = null;

    city.scene.on("placement-hint", result => updatePlacementHint(result));
    city.scene.on("pick-building", building => {
        if (ui.editMode) moveBuilding(building);
    });
    // Bearbeiten: Gebäude mit gedrückter Taste (oder Finger) an einen neuen Platz ziehen
    city.scene.on("drag-building", (building, grab) => {
        if (ui.editMode) moveBuilding(building, { drag: true, grab });
    });

    Promise.all([city.ready, loadCityMap().catch(error => ({ error })), api("/student/state")])
        .then(([readyScene, map, state]) => {
            if (ui.disposed) return;
            scene = readyScene;
            // Bezirksschilder weichen den Flächen über der Karte aus
            const hud = [banner, goalCard, panel, $("[data-restore]"), $(".g-maptools")];
            scene.setHudRects(() => hud.filter(el => !el.hidden && el.offsetParent).map(el => el.getBoundingClientRect()));
            // Entwicklerzugriff auf die Szene (nur mit ?dev in der Adresse, z. B. für Screenshots)
            if (new URLSearchParams(location.search).has("dev")) window.cityScene = scene;
            $("[data-loading]").remove();
            if (map.error) {
                toast(t("g_map_missing"), "error", 8000);
                applyState(state, { first: true });
                openLevel(currentPlayable());
                return;
            }
            ui.map = map;
            scene.setMap(map);
            updateViewInset();
            applyState(state, { first: true });
            const pending = playableLevels().find(l => l.status === "placement_pending");
            if (pending) {
                openLevel(pending.number);
                toast(t("g_waiting_buildings"), "info", 4000);
                later(() => startPlacementFlow(pending.number), 600);
            } else {
                openLevel(currentPlayable());
                scene.focusZone(Math.max(...(state.unlocked_zones || [1])), 0);
            }
        })
        .catch(error => {
            if (ui.disposed) return;
            const loading = $("[data-loading]");
            if (loading) loading.textContent = error.message;
            if (isAuthError(error) || error.status === 404 || error.status === 403) sessionLost();
        });

    // ------------------------------------------------------------------
    // Spielstand und Kopfzeile
    // ------------------------------------------------------------------

    // Im Prototyp zählen nur die spielbaren Missionen 1–5
    function playableLevels() {
        return (ui.state?.levels || []).filter(l => l.number <= PROTOTYPE_LAST_LEVEL);
    }

    function currentPlayable() {
        const open = playableLevels().find(l => l.status !== "completed");
        return open ? open.number : PROTOTYPE_LAST_LEVEL;
    }

    function prototypeTotals() {
        const levels = playableLevels();
        const numbers = new Set(levels.map(l => l.number));
        const objects = levels.reduce((sum, l) => sum + l.unlocks.reduce((s, u) => s + u.count, 0), 0);
        const placed = ui.state.buildings.filter(b => numbers.has(b.level) && b.x != null).length;
        return {
            completed: levels.filter(l => l.status === "completed").length,
            total: levels.length,
            objects,
            placed
        };
    }

    function applyState(state, { first = false, animate = false } = {}) {
        const before = ui.state;
        ui.state = state;
        if (scene) scene.setState(state, { animateNew: animate, lang });

        const coins = $("[data-hud-coins]");
        if (before && state.user.coins > before.user.coins) countUp(coins, before.user.coins, state.user.coins);
        else coins.textContent = state.user.coins;
        userMenu.setName(state.user.username);
        // ohne Klasse registriert: "Klasse beitreten" im Menü anbieten
        userMenu.setJoinClass(state.user.class_id === null);

        if (!first && before) {
            const newZones = (state.unlocked_zones || []).filter(z => !(before.unlocked_zones || []).includes(z));
            for (const z of newZones) {
                const name = ui.map?.zoneName(z, lang) || `${t("g_chapter")} ${z}`;
                later(() => {
                    sound.unlock();
                    toast(`${t("g_new_zone")}: ${name}`, "success", 5000);
                    scene?.focusZone(z);
                }, 2500);
            }
        }
        if (ui.tab === "progress") renderProgress();
    }

    // Münzen zählen sichtbar hoch (Belohnung)
    function countUp(el, from, to) {
        const started = performance.now();
        const step = now => {
            if (ui.disposed) return;
            const k = Math.min(1, (now - started) / 700);
            el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
            if (k < 1) requestAnimationFrame(step);
        };
        el.parentElement.classList.add("gain");
        later(() => el.parentElement.classList.remove("gain"), 900);
        requestAnimationFrame(step);
    }

    function renderSoundButton() {
        const button = $("[data-sound]");
        button.innerHTML = sound.muted ? ICONS.soundOff : ICONS.soundOn;
        const label = sound.muted ? t("g_sound_on") : t("g_sound_off");
        button.title = label;
        button.setAttribute("aria-label", label);
    }
    renderSoundButton();

    $("[data-sound]").addEventListener("click", () => {
        sound.muted = !sound.muted;
        renderSoundButton();
        sound.click();
    });

    // Menü oben rechts: Sprache, Klasse beitreten (ohne Klasse), Startseite, Abmelden.
    // Das Logo führt ebenfalls zur Startseite.
    const userMenu = bindUserMenu(root, {
        onHome: () => router.show("start"),
        onLogout: async () => {
            await logout();
            router.show("start");
        },
        onJoinClass: () => openJoinClass({
            modal,
            onJoined: result => {
                if (ui.disposed) return;
                if (ui.state) ui.state.user.class_id = result.class_id;
                userMenu.setJoinClass(false);
                toast(t("ui_join_class_done").replace("{name}", () => result.class_name), "success", 5000);
            },
            onAlready: () => userMenu.setJoinClass(false),
            onSessionLost: sessionLost,
            onClosed: () => userMenu.focus()
        })
    });
    $("[data-brand]").addEventListener("click", () => router.show("start"));

    root.querySelectorAll(".g-tabs [data-tab]").forEach(button => button.addEventListener("click", () => setTab(button.dataset.tab)));

    $("[data-edit]").addEventListener("click", () => setEditMode(!ui.editMode));

    root.querySelectorAll("[data-zoom]").forEach(button => button.addEventListener("click", () => {
        if (!scene) return;
        if (button.dataset.zoom === "in") scene.zoomBy(1.25);
        else if (button.dataset.zoom === "out") scene.zoomBy(0.8);
        else scene.fitCamera();
    }));

    // Handy: das Codefenster liegt als Blatt unten über der ganzen Breite (game.css, max-width 640px)
    const phoneLayout = () => window.matchMedia?.("(max-width: 640px)").matches;

    // wie viel der Karte rechts vom Codefenster verdeckt ist (auf dem Handy nichts: das Blatt liegt unten)
    // und auf dem Handy oben von der Bauleiste (sie nimmt dort die ganze Breite ein)
    function updateViewInset() {
        const phone = phoneLayout();
        const covered = ui.tab === "learn" && !root.classList.contains("window-closed") && !phone;
        const width = covered ? panel.getBoundingClientRect().width + 24 : 0;
        let top = 0;
        if (phone && !banner.hidden && banner.offsetParent) {
            const canvasTop = $("[data-canvas]").getBoundingClientRect().top;
            top = Math.max(0, Math.round(banner.getBoundingClientRect().bottom - canvasTop));
        }
        scene?.setViewInset(width, top);
    }

    function setTab(tab) {
        ui.tab = tab;
        root.dataset.tab = tab;
        later(updateViewInset, 0);
        root.querySelectorAll(".g-tabs [data-tab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
        $("[data-progress]").hidden = tab !== "progress";
        if (tab === "progress") renderProgress();
        // Phaser passt sich der neuen Breite an
        later(() => city.game.scale?.refresh(), 30);
    }
    setTab("learn");

    // Unterkante der Zielkarte für das Codefenster auf dem Handy (es beginnt darunter, die Stadt bleibt dazwischen sichtbar)
    const goalCardObserver = new ResizeObserver(() => {
        root.style.setProperty("--gc-bottom", `${goalCard.offsetTop + goalCard.offsetHeight}px`);
    });
    goalCardObserver.observe(goalCard);

    function hideToast() {
        clearTimeout(toastEl.timer);
        toastEl.classList.remove("show");
    }

    // Meldungen, die kommen, während ein Dialog offen ist (z. B. neuer Bezirk), erscheinen erst nach dem Schließen
    let pendingToast = null;
    function toast(text, kind = "info", ms = 3200) {
        if (modalRoot.firstElementChild) {
            pendingToast = [text, kind, ms];
            return;
        }
        toastEl.textContent = text;
        toastEl.className = `g-toast show ${kind}`;
        clearTimeout(toastEl.timer);
        toastEl.timer = setTimeout(() => toastEl.classList.remove("show"), ms);
    }

    // ------------------------------------------------------------------
    // Mission-Panel
    // ------------------------------------------------------------------

    let editor = null;

    const storageKey = (what, number) => `cc_${what}_${ui.state?.user.id ?? "x"}_${number}`;

    function levelStatus(number) {
        return ui.state?.levels.find(l => l.number === number)?.status || "locked";
    }

    // Mission öffnen. Beim ersten Öffnen einer offenen Mission kommt zuerst der Auftrag (Briefing).
    function openLevel(number, { briefing = "auto" } = {}) {
        // [Missionen] eigene Zahlen dieser Person in Texte, Startcode, Hinweise und Musterlösung (levels/params.js)
        const level = personalize(getLevel(number), ui.state?.user.id);
        if (!level) return;
        ui.level = level;
        ui.hintIndex = -1;
        renderPanel();
        setTab("learn");
        const status = levelStatus(number);
        const fresh = !isDecided(level) && status !== "completed" && status !== "placement_pending";
        if (briefing === true || (briefing === "auto" && fresh)) openBriefing(level);
    }

    function isDecided(level) {
        const status = levelStatus(level.number);
        return !level.decision || status === "completed" || status === "placement_pending"
            || localStorage.getItem(storageKey("decision", level.number)) === "1";
    }

    function unlockLabel(level) {
        return level.unlock.map(u => {
            const size = ui.state?.catalog[u.code];
            const name = BUILDINGS[u.code] ? tr(BUILDINGS[u.code].name) : u.code;
            return `${u.count > 1 ? `${u.count} × ` : ""}${esc(name)}${size ? ` <span class="g-dim">${size.width} × ${size.height} ${t("g_fields")}</span>` : ""}`;
        }).join(", ");
    }

    // Tastenkürzel so, wie es auf der eigenen Tastatur steht
    const RUN_KEYS = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ ↵" : `${t("g_key_ctrl")} ↵`;
    const runLabel = (text, kbd = true) => `${ICONS.play}<span>${text}</span>${kbd ? `<span class="kbd">${RUN_KEYS}</span>` : ""}`;
    const stopLabel = () => `${ICONS.stop}<span>${t("g_stop")}</span>`;

    // Ziele als Karte über der Karte (wie in CodeCombat), Code in einem Fenster rechts (wie in TFWR)
    function renderPanel() {
        const level = ui.level;
        const index = LEVELS.findIndex(l => l.number === level.number);
        const prev = LEVELS[index - 1];
        const next = LEVELS[index + 1];
        const open = l => l && levelStatus(l.number) !== "locked";
        // [Missionen] wie beim Entwurf: Missionen mit eigenen Zahlen speichern die Eingaben unter "inputs2",
        // damit alte Eingaben mit festen Zahlen (z. B. 8 Stunden) nicht mehr erscheinen
        const inputsKey = storageKey(Object.keys(level.params || {}).length ? "inputs2" : "inputs", level.number);
        const savedInputs = JSON.parse(localStorage.getItem(inputsKey) || "null");
        const inputs = level.inputs ? (Array.isArray(savedInputs) && savedInputs.length === level.inputs.length ? savedInputs : level.inputs) : null;

        goalCard.innerHTML = `
            <header class="gc-head">
                <button type="button" class="gc-arrow" data-nav="${prev?.number ?? ""}" ${open(prev) ? "" : "disabled"} aria-label="${t("g_prev_mission")}">${ICONS.chevronLeft}</button>
                <div class="gc-title">
                    <span>${t("g_mission")} ${level.number} ${t("g_of")} ${LEVELS.length}</span>
                    <h2>${esc(tr(level.title))}</h2>
                </div>
                <button type="button" class="gc-arrow" data-nav="${next?.number ?? ""}" ${open(next) ? "" : "disabled"} aria-label="${t("g_next_mission")}">${ICONS.chevronRight}</button>
            </header>
            <ul class="gc-goals" data-goals></ul>
            <button type="button" class="btn btn-sm gc-brief" data-briefing>${ICONS.book}<span>${t("g_briefing")}</span></button>`;

        panel.innerHTML = `
            <header class="w-bar">
                <span class="w-tab">main.py</span>
                <span class="g-python" data-python></span>
                <button type="button" class="btn btn-ghost btn-sm w-hintbtn" data-hint title="${t("g_hint")}">${ICONS.bulb}<span data-hint-count>0/${level.hints.length}</span></button>
                <button type="button" class="btn btn-ghost btn-sm btn-icon" data-reset title="${t("g_reset_code")}" aria-label="${t("g_reset_code")}">${ICONS.undo}</button>
                <button type="button" class="btn btn-ghost btn-sm btn-icon" data-minimize title="${t("g_minimize")}" aria-label="${t("g_minimize")}">${ICONS.minimize}</button>
            </header>

            <div class="w-editor">
                <div class="g-editor" data-editor></div>
                <p class="w-keyhint" id="w-keyhint" data-keyhint hidden>${t("g_editor_keys")}</p>
                <div class="m-hint" data-hint-box hidden></div>
            </div>

            ${inputs ? `
            <div class="m-inputs">
                <span>${t("g_inputs_label")}</span>
                ${inputs.map((value, i) => `<input data-input="${i}" value="${esc(value)}" spellcheck="false" aria-label="${t("g_inputs")} ${i + 1}">`).join("")}
            </div>` : ""}

            <div class="w-run">
                <button type="button" class="btn btn-go btn-lg" data-run>${runLabel(t("g_run"))}</button>
            </div>

            <div class="w-out">
                <div class="w-out-head">${t("g_output")}</div>
                <div class="g-terminal" data-terminal role="log" aria-live="polite"><span class="g-dim">${t("g_no_output")}</span></div>
            </div>
        `;

        // Editor mit gespeichertem Entwurf (Code bleibt im Browser)
        // [Missionen] Missionen mit eigenen Zahlen speichern unter "draft2", damit alte Entwürfe mit festen Zahlen nicht stören
        editor?.destroy();
        const draftKey = storageKey(Object.keys(level.params || {}).length ? "draft2" : "draft", level.number);
        const draft = localStorage.getItem(draftKey);
        editor = createCodeMirror(panel.querySelector("[data-editor]"), draft ?? tr(level.starter), {
            onChange: code => localStorage.setItem(draftKey, code),
            onRun: () => runCode(),   // Strg+Enter
            label: `main.py, ${t("g_editor_label")}`,
            describedBy: "w-keyhint"
        });
        bindEditorKeyHint();

        renderGoals(null, true);
        renderPythonStatus(panel.querySelector("[data-python]"));

        goalCard.querySelectorAll("[data-nav]").forEach(button => button.addEventListener("click", () => {
            if (button.dataset.nav) openLevel(Number(button.dataset.nav));
        }));
        goalCard.querySelector("[data-briefing]").addEventListener("click", () => openBriefing(level));
        panel.querySelector("[data-run]").addEventListener("click", () => (ui.running ? stopRun() : runCode()));
        panel.querySelector("[data-hint]").addEventListener("click", nextHint);
        panel.querySelector("[data-reset]").addEventListener("click", resetCode);
        panel.querySelector("[data-minimize]").addEventListener("click", () => setWindowOpen(false));
        panel.querySelectorAll("[data-input]").forEach(input => input.addEventListener("input", () => {
            localStorage.setItem(inputsKey, JSON.stringify(readInputs()));
        }));
    }

    // Codefenster einklappen, damit die ganze Stadt sichtbar ist
    function setWindowOpen(open) {
        root.classList.toggle("window-closed", !open);
        updateViewInset();
        $("[data-restore]").hidden = open;
        if (open) editor?.focus();
    }
    $("[data-restore]").addEventListener("click", () => setWindowOpen(true));
    // Handy: zuerst Ziele und Stadt, das Codefenster öffnet "Los geht's" im Auftrag oder der Knopf main.py
    if (phoneLayout()) setWindowOpen(false);

    // Tab rückt im Editor ein. Wer mit der Tastatur hineinkommt (oder dort Esc drückt), sieht einen Rahmen
    // und den Hinweis "Esc, dann Tab: Editor verlassen" (CodeMirror: Esc gibt Tab für 2 Sekunden frei)
    let keyboardUsed = false;
    const onAnyKey = () => { keyboardUsed = true; };
    const onAnyPointer = () => { keyboardUsed = false; };
    window.addEventListener("keydown", onAnyKey, true);
    window.addEventListener("pointerdown", onAnyPointer, true);
    function bindEditorKeyHint() {
        const box = panel.querySelector(".w-editor");
        const hint = panel.querySelector("[data-keyhint]");
        const show = on => {
            box.classList.toggle("is-kbd", on);
            hint.hidden = !on;
        };
        editor.contentDOM.addEventListener("focus", () => show(keyboardUsed));
        editor.contentDOM.addEventListener("blur", () => show(false));
        editor.contentDOM.addEventListener("keydown", event => { if (event.key === "Escape") show(true); });
    }

    // Startcode wiederherstellen, mit "Rückgängig" statt Rückfrage
    function resetCode() {
        const level = ui.level;
        const before = editor.getCode();
        editor.setCode(tr(level.starter));
        showPopover(`
            <p>${t("g_reset_done")}</p>
            <div class="m-hint-actions">
                <button type="button" class="btn btn-ghost btn-sm" data-hint-close>${t("g_close")}</button>
                <button type="button" class="btn btn-sm" data-undo>${ICONS.undo}<span>${t("g_undo")}</span></button>
            </div>`, box => {
            box.querySelector("[data-undo]").addEventListener("click", () => {
                editor.setCode(before);
                box.hidden = true;
                editor.focus();
            });
        });
    }

    function stopRun() {
        ui.stopped = true;
        runner.stop();
    }

    function showPopover(html, bind) {
        const box = panel.querySelector("[data-hint-box]");
        box.innerHTML = html;
        box.hidden = false;
        box.querySelector("[data-hint-close]")?.addEventListener("click", () => {
            box.hidden = true;
            panel.querySelector("[data-hint]")?.focus();
        });
        bind?.(box);
        // Tastatur: gleich in das Fenster (sonst läge der Editor dazwischen, in dem Tab einrückt);
        // Schließen bringt den Fokus zurück zum Hinweis-Knopf
        box.querySelector(".m-hint-actions .btn:last-child")?.focus();
        return box;
    }

    function readInputs() {
        return [...panel.querySelectorAll("[data-input]")].map(input => input.value);
    }

    function renderPythonStatus(el) {
        if (!el) return;
        el.className = `g-python ${pythonStatus}`;
        // nur sichtbar, solange Python lädt oder fehlt
        el.textContent = pythonStatus === "ready" ? "" : pythonStatus === "failed" ? t("g_python_failed") : t("g_loading_python");
    }

    // ------------------------------------------------------------------
    // Auftrag (Briefing): Lage → kurze Frage → So geht's. Wie ein Level-Start in CodeCombat.
    // ------------------------------------------------------------------

    function openBriefing(level, startAt = 0) {
        const npc = NPCS[level.npc] || NPCS.barbara;
        const steps = ["story", ...(level.decision ? ["question"] : []), "learn"];
        let step = Math.min(startAt, steps.length - 1);
        let answered = isDecided(level);

        const { el, close } = modal("", { onEscape: () => close() });
        el.classList.add("b-modal");

        const render = () => {
            const kind = steps[step];
            const dots = steps.map((_, i) => `<i class="${i === step ? "on" : i < step ? "done" : ""}"></i>`).join("");
            let body = "";
            if (kind === "story") {
                body = `
                    <div class="b-npc">${avatar(npc)}<div><b>${npc.name}</b><span>${esc(tr(npc.role))}</span></div></div>
                    <p class="b-text">${rich(tr(level.hook))}</p>
                    <p class="b-unlock">${t("g_unlock")}: ${unlockLabel(level)}</p>`;
            } else if (kind === "question") {
                body = `
                    <p class="b-text">${rich(tr(level.decision.question))}</p>
                    <div class="b-options">
                        ${level.decision.options.map((o, i) => `<button type="button" class="b-option" data-option="${i}"><span>${"ABC"[i]}</span>${isCodeAnswer(tr(o.text)) ? `<code class="b-option-code">${esc(tr(o.text))}</code>` : rich(tr(o.text))}<i class="b-mark" aria-hidden="true"></i></button>`).join("")}
                    </div>
                    <p class="b-feedback" data-feedback aria-live="polite">${answered ? "" : t("g_decision_hint")}</p>`;
            } else {
                body = `
                    <p class="b-text">${rich(tr(level.learn.text))}</p>
                    ${level.learn.example ? `<pre class="b-code">${esc(level.learn.example)}</pre>` : ""}`;
            }
            const titles = { story: t("g_brief_story"), question: t("g_brief_question"), learn: tr(level.learn.title) };
            const last = step === steps.length - 1;
            el.innerHTML = `
                <header class="b-head">
                    <h2>${esc(titles[kind])}</h2>
                    <button type="button" class="b-close" data-close aria-label="${t("g_close")}">×</button>
                </header>
                ${body}
                <footer class="b-foot">
                    <span class="b-mission">${t("g_mission")} ${level.number} ${t("g_of")} ${LEVELS.length}</span>
                    <span class="b-dots">${dots}</span>
                    ${step > 0 ? `<button type="button" class="btn btn-ghost" data-back>${t("g_back")}</button>` : ""}
                    <button type="button" class="btn btn-primary" data-next ${kind === "question" && !answered ? "disabled" : ""}>${last ? t("g_start_mission") : t("g_next")}</button>
                </footer>`;

            el.querySelector("[data-close]").addEventListener("click", close);
            el.querySelector("[data-back]")?.addEventListener("click", () => { step--; render(); });
            el.querySelector("[data-next]").addEventListener("click", () => {
                if (last) {
                    close();
                    if (root.classList.contains("window-closed")) setWindowOpen(true);
                    else editor?.focus();
                } else {
                    step++;
                    render();
                }
            });
            el.querySelectorAll("[data-option]").forEach(button => button.addEventListener("click", () => {
                const option = level.decision.options[Number(button.dataset.option)];
                const feedback = el.querySelector("[data-feedback]");
                feedback.innerHTML = rich(tr(option.feedback));
                feedback.className = `b-feedback ${option.correct ? "ok" : "bad"}`;
                el.querySelectorAll("[data-option]").forEach(b => {
                    b.classList.remove("wrong");
                    b.querySelector(".b-mark").innerHTML = "";
                });
                // nicht nur Farbe: Kreuz oder Haken am Ende der Antwort
                button.querySelector(".b-mark").innerHTML = option.correct ? ICONS.check : ICONS.cross;
                if (!option.correct) {
                    button.classList.add("wrong");
                    sound.error();
                    return;
                }
                sound.click();
                button.classList.add("right");
                answered = true;
                localStorage.setItem(storageKey("decision", level.number), "1");
                el.querySelector("[data-next]").disabled = false;
                // Tastatur: gleich weiter zum nächsten Schritt
                el.querySelector("[data-next]").focus();
            }));
            // Fokus auf "Weiter"; bei der Frage, solange noch keine Antwort stimmt, auf die erste Antwort
            (el.querySelector("[data-next]:not(:disabled)") || el.querySelector("[data-option]"))?.focus();
        };
        render();
    }

    // goals: null = noch nicht geprüft, sonst Array von true/false/null (null = noch offen)
    // solvedView: beim Öffnen einer schon gelösten Mission alle Ziele abgehakt zeigen
    // (sonst sähe z. B. das Demo-Konto mit allen fünf Missionen leere Kreise)
    function renderGoals(goals = null, solvedView = false) {
        const level = ui.level;
        const box = goalCard.querySelector("[data-goals]");
        const solved = solvedView && ["completed", "placement_pending"].includes(levelStatus(level.number));
        const stateOf = i => {
            const v = goals ? goals[i] : solved ? true : null;
            return v === true ? "ok" : v === false ? "bad" : "open";
        };
        // nicht nur Farbe: Haken (erfüllt), Kreuz (nicht erfüllt), leerer Kreis (offen), dazu Text für Screenreader
        const marks = { ok: ICONS.check, bad: ICONS.cross, open: "" };
        box.innerHTML = level.goals.map((goal, i) => {
            const state = stateOf(i);
            return `<li class="${state}"><span class="g-check">${marks[state]}</span><span><span class="sr-only">${t(`g_goal_${state}`)}: </span>${rich(tr(goal))}</span></li>`;
        }).join("");
    }

    // Ziele nacheinander abhaken (Belohnung nach einem Lauf)
    async function revealGoals(goals) {
        for (let i = 1; i <= goals.length; i++) {
            if (ui.disposed) return;
            renderGoals(goals.map((g, j) => (j < i ? g : null)));
            if (goals[i - 1]) sound.lamp();
            await wait(160);
        }
    }

    // Hinweise liegen über dem Editor, bis man sie schließt
    function nextHint() {
        const level = ui.level;
        const hints = level.hints;
        ui.hintIndex = Math.min(ui.hintIndex + 1, hints.length);
        const count = panel.querySelector("[data-hint-count]");
        if (ui.hintIndex < hints.length) {
            const hint = hints[ui.hintIndex];
            const label = { idea: t("g_hint_idea"), concept: t("g_hint_concept"), scaffold: t("g_hint_scaffold") }[hint.kind] || t("g_hint");
            count.textContent = `${ui.hintIndex + 1}/${hints.length}`;
            showPopover(`
                <div class="m-hint-head"><b>${label}</b><span>${ui.hintIndex + 1} ${t("g_of")} ${hints.length}</span></div>
                <p>${rich(tr(hint.text))}</p>
                ${hint.code ? `<pre>${esc(hint.code)}</pre>` : ""}
                <div class="m-hint-actions">
                    <button type="button" class="btn btn-ghost btn-sm" data-hint-close>${t("g_close")}</button>
                    <button type="button" class="btn btn-sm" data-hint-more>${ui.hintIndex === hints.length - 1 ? t("g_show_solution") : t("g_hint_next")}</button>
                </div>`, box => box.querySelector("[data-hint-more]").addEventListener("click", nextHint));
        } else if (level.solution) {
            ui.hintIndex = hints.length - 1;
            // erst fragen, dann zeigen – im selben Fenster
            showPopover(`
                <div class="m-hint-head"><b>${t("g_hint_solution")}</b></div>
                <p>${t("g_solution_confirm")}</p>
                <div class="m-hint-actions">
                    <button type="button" class="btn btn-ghost btn-sm" data-hint-close>${t("g_try_again")}</button>
                    <button type="button" class="btn btn-sm" data-show-solution>${t("g_show_solution")}</button>
                </div>`, box => box.querySelector("[data-show-solution]").addEventListener("click", () => {
                showPopover(`
                    <div class="m-hint-head"><b>${t("g_hint_solution")}</b></div>
                    <pre>${esc(level.solution)}</pre>
                    <div class="m-hint-actions">
                        <button type="button" class="btn btn-ghost btn-sm" data-hint-close>${t("g_close")}</button>
                        <button type="button" class="btn btn-sm" data-copy-solution>${t("g_copy_to_editor")}</button>
                    </div>`, inner => inner.querySelector("[data-copy-solution]").addEventListener("click", () => {
                    editor.setCode(level.solution);
                    inner.hidden = true;
                    editor.focus();
                }));
            }));
        }
    }

    // ------------------------------------------------------------------
    // Code ausführen und prüfen
    // ------------------------------------------------------------------

    function terminal() {
        return panel.querySelector("[data-terminal]");
    }

    // Ausgabe nach unten mitlaufen lassen. Gibt es eine Fehlermeldung, scrollt sie nie über den oberen Rand hinaus:
    // ihre Oberkante (mit dem Abstand davor) steht dann oben, statt einer halb abgeschnittenen Zeile
    function scrollTerminal() {
        const box = terminal();
        const bottom = box.scrollHeight - box.clientHeight;
        const error = box.querySelector(".g-error");
        box.scrollTop = error ? Math.min(bottom, error.offsetTop - 8) : bottom;
    }

    function termLine(text, cls = "") {
        const el = document.createElement("div");
        if (cls) el.className = cls;
        el.textContent = text;
        terminal().appendChild(el);
        scrollTerminal();
        return el;
    }

    async function runCode() {
        if (ui.running || !ui.level) return;
        const level = ui.level;
        if (!isDecided(level)) {
            openBriefing(level, 1);
            return;
        }
        ui.running = true;
        ui.stopped = false;
        const runButton = panel.querySelector("[data-run]");
        runButton.innerHTML = stopLabel();
        runButton.classList.replace("btn-go", "btn-danger");
        panel.querySelector("[data-hint-box]").hidden = true;
        terminal().replaceChildren();
        termLine("$ python main.py", "cmd");
        renderGoals();

        const inputs = level.inputs ? readInputs() : [];
        const code = editor.getCode();

        const out = terminal();
        // Lauf gehört nicht mehr zur angezeigten Mission (gewechselt oder Seite verlassen)
        const stale = () => ui.disposed || ui.level !== level || !out.isConnected;

        let result;
        try {
            // [Missionen] level.params: eigene Zahlen für den Validator
            result = await runner.run({ code, key: level.key, inputs, lang, params: level.params });
        } catch (error) {
            result = { error: { title: t("g_python_failed"), text: error.message }, terminal: "" };
        }
        if (ui.stopped && !stale()) {
            termLine(t("g_stopped"), "warn");
            return finishRun();
        }
        if (result.cancelled || stale()) return finishRun();

        // Ausgabe wie ein echtes Terminal: wenige Zeilen nacheinander, viele auf einmal (gekürzt)
        const lines = (result.terminal || "").replace(/\n$/, "").split("\n").filter((line, i, all) => line !== "" || i < all.length - 1);
        if (lines.length <= 30) {
            const step = Math.min(60, 800 / Math.max(1, lines.length));
            for (const line of lines) {
                termLine(line);
                if (lines.length > 1) await wait(step);
                if (stale()) return finishRun();
            }
        } else {
            const shown = lines.slice(-300);
            if (lines.length > shown.length) termLine(t("g_lines_skipped").replace("{n}", lines.length - shown.length), "cmd");
            termLine(shown.join("\n"));
        }

        if (result.timeout) {
            showError({ title: t("g_timeout_title"), text: t("g_timeout_text") });
        } else if (result.error) {
            showError(result.error);
            if (result.error.line) editor.selectLine(result.error.line);
        }

        if (result.goals) await revealGoals(result.goals);

        // ruhige Zusammenfassung unter der Ausgabe: erfüllte Ziele, dazu die versteckten Tests, wenn sie liefen
        const summary = runSummary(result);
        if (summary) termLine(summary, "g-run-summary");

        if (result.passed) {
            if (result.message) showFeedback(result.message, "ok");
            await handlePass(level, result);
        } else {
            if (!summary && !result.error && !result.timeout) termLine(t("g_not_yet"), "warn");
            if (result.message) showFeedback(result.message, "bad");
            sound.error();
            // Versuche nur zählen, solange die Mission noch nicht gelöst ist
            if (["available", "in_progress"].includes(levelStatus(level.number))) {
                api(`/student/levels/${level.number}/attempt`, { method: "POST" }).catch(() => {});
            }
        }
        finishRun();
    }

    // "Ziele erfüllt: 3 von 3 · Versteckte Tests bestanden" (hidden_tests = Anzahl der versteckten Testläufe, siehe engine.py).
    // Bei einem Fehlversuch mit Zielen ist das Ergebnis der versteckten Tests nicht bekannt (passed = alle Ziele),
    // deshalb erscheint es dann nicht. Ohne Ziele (goals === null) ist ein versteckter Test gescheitert.
    function runSummary(result) {
        const parts = [];
        if (Array.isArray(result.goals) && result.goals.length) {
            parts.push(t("g_goals_summary").replace("{n}", result.goals.filter(Boolean).length).replace("{total}", result.goals.length));
        }
        if (result.hidden_tests > 0 && (result.passed || !Array.isArray(result.goals))) {
            const one = result.hidden_tests === 1;
            parts.push(t(result.passed ? (one ? "g_hidden_passed_one" : "g_hidden_passed") : (one ? "g_hidden_open_one" : "g_hidden_open")));
        }
        return parts.join(" · ");
    }

    function finishRun() {
        ui.running = false;
        if (ui.disposed) return;
        const runButton = panel.querySelector("[data-run]");
        if (runButton) {
            runButton.disabled = false;
            runButton.classList.replace("btn-danger", "btn-go");
            runButton.innerHTML = runLabel(t("g_run"));
        }
    }

    function showError(error) {
        const box = document.createElement("div");
        box.className = "g-error";
        box.innerHTML = `<b>${esc(error.title)}</b><p>${rich(error.text || "")}</p>`;
        if (error.line) {
            const jump = document.createElement("button");
            jump.type = "button";
            jump.className = "link";
            jump.textContent = `${t("g_go_to_line")} ${error.line}`;
            jump.addEventListener("click", () => editor.selectLine(error.line));
            box.append(jump);
        }
        if (error.detail) {
            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.className = "link";
            toggle.textContent = t("g_details_show");
            const pre = document.createElement("pre");
            pre.textContent = error.detail;
            pre.hidden = true;
            toggle.addEventListener("click", () => {
                pre.hidden = !pre.hidden;
                toggle.textContent = pre.hidden ? t("g_details_show") : t("g_details_hide");
            });
            box.append(toggle, pre);
        }
        terminal().appendChild(box);
        scrollTerminal();
    }

    function showFeedback(message, kind) {
        const box = document.createElement("div");
        box.className = `g-feedback-line ${kind}`;
        box.innerHTML = rich(message);
        terminal().appendChild(box);
        scrollTerminal();
    }

    // ------------------------------------------------------------------
    // Bestanden → freischalten → platzieren
    // ------------------------------------------------------------------

    async function handlePass(level, result) {
        const status = levelStatus(level.number);
        if (status === "completed") {
            sound.success();
            toast(t("g_already_done"), "success");
            return;
        }

        let body;
        if (level.number === 2 && result.data?.city_name) {
            const accepted = await confirmCityName(result.data.city_name);
            if (!accepted) {
                // Zeile mit der Variable, die das Programm als Stadtnamen ausgibt (meist stadtname)
                const variable = /^[\p{L}_][\p{L}\p{N}_]*$/u.test(result.data.city_var || "") ? result.data.city_var : "stadtname";
                showFeedback(t("g_change_name_hint").replace("{var}", "`" + variable + "`"), "bad");
                renderGoals();
                return;
            }
            body = { city_name: result.data.city_name };
        }

        let state;
        try {
            state = await api(`/student/levels/${level.number}/pass`, { method: "POST", body });
        } catch (error) {
            if (isAuthError(error)) return sessionLost();
            toast(error.message, "error", 5000);
            return;
        }
        if (ui.disposed) return;
        const firstTime = status !== "placement_pending";
        applyState(state);
        sound.success();
        if (firstTime) await victory(level);
        startPlacementFlow(level.number);
    }

    // Dialog über dem Spiel. Tastatur: der Fokus kommt in den Dialog (Hauptknopf, sonst erster Knopf), der Rest
    // der Seite ist solange inert (Tab bleibt im Dialog), nach dem Schließen geht der Fokus zurück.
    // onEscape: Esc schließt (nur Dialoge, die man ohne Entscheidung schließen darf)
    function modal(html, { onEscape = null } = {}) {
        // ein offenes Kontomenü läge sonst neben dem Dialog, eine Meldung darunter
        closeUserMenu();
        hideToast();
        const before = document.activeElement;
        modalRoot.innerHTML = `<div class="g-modal-backdrop"><div class="g-modal" role="dialog" aria-modal="true">${html}</div></div>`;
        const el = modalRoot.querySelector(".g-modal");
        const page = [root.querySelector(".g-hud"), root.querySelector(".g-main")];
        page.forEach(part => { part.inert = true; });
        // Tab am letzten Element springt zum ersten (Shift+Tab umgekehrt), auch wenn der Fokus gerade draußen liegt
        const keepFocusInside = event => {
            const items = [...el.querySelectorAll("button, input, select, textarea, a[href], [tabindex]:not([tabindex='-1'])")]
                .filter(item => !item.disabled && item.offsetParent !== null);
            if (!items.length) return;
            const first = items[0];
            const last = items[items.length - 1];
            const active = document.activeElement;
            if (el.contains(active) && active !== (event.shiftKey ? first : last)) return;
            event.preventDefault();
            (event.shiftKey ? last : first).focus();
        };
        const onKey = event => {
            if (!el.isConnected) return document.removeEventListener("keydown", onKey);
            if (event.key === "Tab") return keepFocusInside(event);
            if (event.key !== "Escape" || !onEscape) return;
            event.preventDefault();
            event.stopPropagation();
            onEscape();
        };
        document.addEventListener("keydown", onKey);
        const close = () => {
            document.removeEventListener("keydown", onKey);
            // nur den eigenen Dialog schließen, nicht einen, der ihn inzwischen ersetzt hat
            if (!el.isConnected) return;
            modalRoot.innerHTML = "";
            if (pendingToast) {
                const next = pendingToast;
                pendingToast = null;
                toast(...next);
            }
            page.forEach(part => { part.inert = false; });
            if (before && before !== document.body && before.isConnected) before.focus();
        };
        // ohne Scrollen: ein langer Dialog (Finale am Handy) beginnt oben beim Titel, nicht beim Knopf
        (el.querySelector(".btn-primary:not(:disabled)") || el.querySelector("button:not(:disabled), input"))?.focus({ preventScroll: true });
        return { el, close };
    }

    function confirmCityName(name) {
        return new Promise(resolve => {
            const { el, close } = modal(`
                <h2>${t("g_city_name_q")}</h2>
                <div class="g-city-sign">${esc(name)}</div>
                <div class="g-modal-actions">
                    <button type="button" class="btn" data-no>${t("g_change")}</button>
                    <button type="button" class="btn btn-primary" data-yes>${t("g_accept")}</button>
                </div>`);
            el.querySelector("[data-yes]").addEventListener("click", () => { close(); resolve(true); });
            el.querySelector("[data-no]").addEventListener("click", () => { close(); resolve(false); editor.focus(); });
        });
    }

    function victory(level) {
        const reward = ui.state.levels.find(l => l.number === level.number)?.coin_reward ?? 25;
        return new Promise(resolve => {
            const { el, close } = modal(`
                <h2>${t("g_victory").replace("{n}", level.number)}</h2>
                <dl class="g-facts">
                    <dt>${t("g_unlocked")}</dt><dd>${unlockLabel(level)}</dd>
                    <dt>${t("g_coins")}</dt><dd>+${reward}</dd>
                </dl>
                <div class="g-modal-actions">
                    <button type="button" class="btn btn-primary" data-place>${t("g_place_now")}</button>
                </div>`);
            el.querySelector("[data-place]").addEventListener("click", () => { close(); resolve(); });
        });
    }

    function pendingFor(levelNumber) {
        return ui.state.buildings
            .filter(b => b.level === levelNumber && b.x == null)
            .sort((a, b) => a.code.localeCompare(b.code) || a.instance_number - b.instance_number)
            .sort((a, b) => (a.code === "wohnkomplex") - (b.code === "wohnkomplex"));
    }

    function futureNeedFor(levelNumber, excludeId) {
        // größter Footprint, der in diesem Kapitel noch kommt (muss in die offenen Bezirke passen)
        const level = getLevel(levelNumber);
        let need = 0;
        for (const b of ui.state.buildings) {
            if (b.x == null && b.id !== excludeId) {
                const size = ui.state.catalog[b.code];
                need = Math.max(need, size.width, size.height);
            }
        }
        for (const l of playableLevels()) {
            if (l.number <= levelNumber || l.chapter !== level.chapter || l.status === "completed" || l.status === "placement_pending") continue;
            for (const u of l.unlocks) {
                const size = ui.state.catalog[u.code];
                if (size) need = Math.max(need, size.width, size.height);
            }
        }
        return need;
    }

    function legendHTML() {
        return `<span class="g-legend"><i class="ok"></i>${t("g_legend_ok")}<i class="warn"></i>${t("g_legend_warn")}<i class="bad"></i>${t("g_legend_bad")}</span>`;
    }

    // Bewertung des Platzes unter dem Ghost (füllt updatePlacementHint) und die Bedienung
    const coarsePointer = () => window.matchMedia?.("(pointer: coarse)").matches;
    // mode: "place" (neues Gebäude), "move" (Klick legt ab) oder "drag" (Loslassen legt ab)
    function spotHTML(mode = "place") {
        const touch = coarsePointer();
        const key = touch ? (mode === "place" ? "g_place_touch" : "g_move_touch")
            : ({ place: "g_place_keys", move: "g_move_keys", drag: "g_drag_keys" })[mode];
        return `<div class="g-spot" data-spot aria-live="polite"></div>
            <div class="g-banner-foot">${legendHTML()}<span class="g-banner-keys${touch ? " is-touch" : ""}">${keysHTML(t(key))}</span></div>`;
    }

    // kurze Rückmeldung nach dem Platzieren: "Bauamt steht · Standort gut" (die Gründe standen schon in der Leiste)
    function placedToast(name, rating) {
        if (!rating?.ok) return;
        const text = t("g_placed_spot").replace("{name}", name).replace("{rating}", t(`g_spot_${rating.level}`));
        toast(text, rating.level === "poor" ? "warn" : "info", 4500);
    }

    // Fokus aus dem (dann verborgenen) Codefenster nehmen, damit Pfeile und Enter nicht im Editor landen
    function releaseEditorFocus() {
        if (document.activeElement && panel.contains(document.activeElement)) document.activeElement.blur();
    }

    function startPlacementFlow(levelNumber) {
        if (!scene || !ui.map) return;
        const pending = pendingFor(levelNumber);
        if (!pending.length) {
            completeLevel(levelNumber);
            return;
        }
        setEditMode(false, { keepBanner: true });
        setTab("city");
        // gleich die neue Breite der Ansicht melden (setTab macht das erst später), damit focusZone
        // den Bezirk wirklich in die Mitte stellt
        updateViewInset();
        ui.placingLevel = levelNumber;
        const chapter = getLevel(levelNumber)?.chapter || 1;
        const zone = ui.state.unlocked_zones.includes(chapter) ? chapter : Math.max(...ui.state.unlocked_zones);
        const next = pending[0];
        const size = ui.state.catalog[next.code];
        const sameType = ui.state.buildings.filter(b => b.level === levelNumber && b.code === next.code);
        const index = sameType.length - pending.filter(b => b.code === next.code).length + 1;
        const name = tr(BUILDINGS[next.code]?.name || next.code);
        const label = sameType.length > 1 ? `${name} ${index}/${sameType.length}` : name;

        // Schutz vor verbauten Städten (§8): gibt es überhaupt noch eine gültige Position?
        const occupied = occupiedCells(ui.state.buildings, ui.state.catalog, next.id);
        const item = { w: size.width, h: size.height, requiresAccess: size.requires_access };
        const possible = findPlacement(ui.map, item, ui.state.unlocked_zones, occupied);
        if (!possible) {
            toast(t("g_no_space"), "warn", 7000);
            setEditMode(true);
            return;
        }

        scene.setFutureNeed(futureNeedFor(levelNumber, next.id));
        releaseEditorFocus();
        showBanner(`
            <b>${t("g_build_mode")}</b>
            <span>${t("g_place").replace("{name}", () => esc(label))} <span class="g-dim">${size.width} × ${size.height}</span></span>
            <span class="g-banner-actions">
                <button type="button" class="btn btn-small" data-auto>${t("g_auto_place")}</button>
                <button type="button" class="btn btn-small btn-ghost" data-cancel>${t("g_cancel")}</button>
            </span>
            ${spotHTML()}`, "placing");
        // Kamera einmal pro Mission auf den passenden offenen Bezirk richten (nach der Leiste: auf dem Handy
        // zählt ihre Höhe, damit der Bezirk unter ihr in der Mitte steht)
        if (ui.focusedFor !== levelNumber) {
            ui.focusedFor = levelNumber;
            scene.focusZone(zone, 700);
        }

        let busy = false;
        const place = async (x, y) => {
            if (busy) return false;
            busy = true;
            // Bewertung des Platzes, auf dem der Ghost gerade steht (auch bei "Automatisch platzieren")
            const rating = scene.placing?.valid;
            try {
                const state = await api(`/student/buildings/${next.id}/position`, { method: "PUT", body: { x, y } });
                if (ui.disposed) return true;
                applyState(state, { animate: true });
                sound.build();
                placedToast(name, rating);
                later(() => startPlacementFlow(levelNumber), 450);
                return true;
            } catch (error) {
                busy = false;
                if (isAuthError(error)) {
                    sessionLost();
                    return false;
                }
                toast(error.message, "error", 4000);
                sound.error();
                return false;
            }
        };

        scene.startPlacement({
            building: next, ...item, preferZone: zone,
            confirm: place,
            cancel: () => {
                ui.placingLevel = null;
                showBanner(`<b>${t("g_waiting_buildings")}</b>
                    <button type="button" class="btn btn-small btn-primary" data-resume>${t("g_resume_place")}</button>`);
                banner.querySelector("[data-resume]").addEventListener("click", () => startPlacementFlow(levelNumber));
            }
        });

        // bester bewerteter Platz nahe der Kameramitte, im Bezirk des Kapitels, wenn er offen ist
        banner.querySelector("[data-auto]").addEventListener("click", async event => {
            if (busy) return;
            const button = event.currentTarget;
            button.disabled = true;
            const spot = await scene.autoPlace(zone);
            if (!spot) {
                button.disabled = false;
                toast(t("g_no_space"), "warn");
            } else if (button.isConnected) {
                button.disabled = false;
            }
        });
        banner.querySelector("[data-cancel]").addEventListener("click", () => scene.cancelPlacement());
    }

    // Standort unter dem Ghost: "Standort: gut" mit den Gründen (+ / −), bei Rot der Grund
    const buildingLabel = code => tr(BUILDINGS[code]?.name || code);
    function updatePlacementHint(result) {
        const spot = banner.querySelector("[data-spot]");
        if (!spot) return;
        if (!result) {
            spot.className = "g-spot";
            spot.innerHTML = "";
            return;
        }
        if (!result.ok) {
            spot.className = "g-spot bad";
            spot.innerHTML = `<span class="g-spot-label">${t("g_spot_bad")}</span><span class="g-spot-why">${esc(result.reason)}</span>`;
            return;
        }
        // höchstens drei Gründe (die Leiste hat dafür feste Höhe, siehe .g-spot in game.css)
        const items = result.reasons.slice(0, 3).map(r => {
            const pro = r.w > 0;
            return `<li class="${pro ? "pro" : "con"}"><span class="g-spot-sign" aria-hidden="true">${pro ? "+" : "−"}</span>${esc(describeReason(r, t, buildingLabel))}</li>`;
        }).join("");
        spot.className = `g-spot ${result.level}`;
        spot.innerHTML = `<span class="g-spot-label">${t("g_spot")}: ${t(`g_spot_${result.level}`)}</span>
            <ul>${items || `<li class="neutral">${t("g_spot_neutral")}</li>`}</ul>`;
    }

    function showBanner(html, mode = "") {
        banner.innerHTML = html;
        banner.hidden = false;
        banner.classList.toggle("is-placing", mode === "placing");
        updateViewInset();
    }

    function hideBanner() {
        banner.hidden = true;
        banner.innerHTML = "";
        banner.classList.remove("is-placing");
        updateViewInset();
    }

    function completeLevel(levelNumber) {
        ui.placingLevel = null;
        hideBanner();
        // mit den eigenen Zahlen der Person, damit {{…}} in Abschluss- und Teasertext ersetzt sind
        const level = personalize(getLevel(levelNumber), ui.state?.user.id);
        // Abschluss nur einmal zeigen (z. B. bei doppeltem Klick)
        if (!level || ui.completed.has(levelNumber)) return;
        ui.completed.add(levelNumber);
        scene.reaction(level.reaction, levelNumber);
        const npc = NPCS[level.npc] || NPCS.barbara;
        const last = levelNumber >= PROTOTYPE_LAST_LEVEL;
        const nextNumber = currentPlayable();
        const next = !last && levelStatus(nextNumber) !== "completed" ? getLevel(nextNumber) : null;

        later(() => {
            if (last) return prototypeFinale(level);
            const { el, close } = modal(`
                <h2>${t("g_mission")} ${level.number} ${t("g_status_completed")}</h2>
                <div class="g-npc g-npc-modal">
                    ${avatar(npc)}
                    <div><div class="g-npc-name">${npc.name}</div><p>${rich(tr(level.payoff))}</p></div>
                </div>
                ${next ? `<div class="g-tease"><span class="g-label">${t("g_next_mission")}</span><b>${esc(tr(next.title))}</b><p>${rich(tr(level.tease))}</p></div>` : ""}
                <div class="g-modal-actions">
                    <button type="button" class="btn" data-stay>${t("g_back_to_city")}</button>
                    ${next ? `<button type="button" class="btn btn-primary" data-next>${t("g_next_mission")}</button>` : ""}
                </div>`, { onEscape: () => close() });
            el.querySelector("[data-stay]").addEventListener("click", close);
            el.querySelector("[data-next]")?.addEventListener("click", () => {
                close();
                openLevel(next.number);
            });
        }, 1600);
    }

    // Ende des Prototyps nach Mission 5: Flug über die Stadt, dann die eigenen Zahlen,
    // je Gebäude das Python-Thema der Mission (aus den Leveldaten) und was im fertigen Spiel folgt
    // Den Flug überspringt Esc, ein Klick oder Tippen auf die Karte oder der Knopf in der Leiste.
    // level: die personalisierte Mission 5, damit Karims Abschlusssatz mit der eigenen Wattzahl erscheint
    function prototypeFinale(level) {
        const city = (ui.state.user.city_name || "").trim();
        showBanner(`<b>${city ? t("g_flyover").replace("{city}", () => esc(city)) : t("g_flyover_neutral")}</b>
            <span class="g-banner-actions">
                <button type="button" class="btn btn-small" data-skip>${t("g_skip")}<span class="kbd">Esc</span></button>
            </span>`);
        const world = $(".g-world");
        const onSkipKey = event => {
            if (ui.disposed) return window.removeEventListener("keydown", onSkipKey, true);
            if (event.key !== "Escape") return;
            event.preventDefault();
            event.stopPropagation();
            flight.skip();
        };
        // Klick auf die Karte: nur überspringen, nicht zusätzlich die Karte ziehen
        const onSkipPointer = event => {
            if (banner.contains(event.target)) return;
            event.stopPropagation();
            flight.skip();
        };
        const flight = scene.flyover(() => {
            window.removeEventListener("keydown", onSkipKey, true);
            world.removeEventListener("pointerdown", onSkipPointer, true);
            hideBanner();
            if (ui.disposed) return;
            const totals = prototypeTotals();
            const planned = CHAPTERS[CHAPTERS.length - 1].levels[1];
            const title = city ? t("g_proto_title").replace("{city}", () => esc(city)) : t("g_proto_title_neutral");
            const barbara = NPCS.barbara;
            const npc = NPCS[level?.npc];
            const learned = LEVELS.map(l => `<tr><td>${l.unlock.map(u => esc(tr(BUILDINGS[u.code]?.name) || u.code)).join(", ")}</td>
                <td>${conceptHTML(tr(l.concept))}</td></tr>`).join("");
            const { el, close } = modal(`
                <h2>${title}</h2>
                ${npc && level.payoff ? `<div class="g-npc g-npc-modal">
                    ${avatar(npc)}
                    <div><div class="g-npc-name">${npc.name}</div><p>${rich(tr(level.payoff))}</p></div>
                </div>` : ""}
                <div class="g-npc g-npc-modal">
                    ${avatar(barbara)}
                    <div><div class="g-npc-name">${barbara.name}</div><p>${t("g_proto_barbara").replace("{n}", totals.placed)}</p></div>
                </div>
                <dl class="g-facts g-finale-facts">
                    <dt>${t("g_finale_missions")}</dt><dd>${totals.completed} ${t("g_of")} ${planned}</dd>
                    <dt>${t("g_proto_placed")}</dt><dd>${totals.placed}</dd>
                    <dt>${t("g_coins")}</dt><dd>${ui.state.user.coins}</dd>
                </dl>
                <h3 class="g-finale-head">${t("g_proto_learned")}</h3>
                <table class="g-table g-finale-table">
                    <thead><tr><th>${t("g_proto_building")}</th><th>${t("g_proto_python")}</th></tr></thead>
                    <tbody>${learned}</tbody>
                </table>
                <p>${t("g_proto_text")}</p>
                <div class="g-modal-actions"><button type="button" class="btn btn-primary" data-close>${t("g_back_to_city")}</button></div>`,
                { onEscape: () => close() });
            el.classList.add("g-finale");
            el.querySelector("[data-close]").addEventListener("click", close);
            sound.unlock();
        });
        window.addEventListener("keydown", onSkipKey, true);
        world.addEventListener("pointerdown", onSkipPointer, true);
        const skipButton = banner.querySelector("[data-skip]");
        skipButton.addEventListener("click", () => flight.skip());
        skipButton.focus();
    }

    // ------------------------------------------------------------------
    // Stadt bearbeiten: Gebäude kostenlos verschieben (§9)
    // ------------------------------------------------------------------

    // note: { text, kind } – z. B. warum ein gezogenes Gebäude zurück an seinen Platz gesprungen ist
    function editBanner(note = null) {
        const last = ui.moves[ui.moves.length - 1];
        showBanner(`<b>${t("g_edit_city")}</b>
            <span class="g-banner-actions">
                ${ui.placingLevel ? `<button type="button" class="btn btn-small btn-primary" data-resume>${t("g_resume_place")}</button>` : ""}
                <button type="button" class="btn btn-small" data-undo-move ${last ? "" : "disabled"}
                    title="${esc(last ? `${t("g_undo_move_of")} ${buildingLabel(last.code)} (${t("g_key_ctrl")}+Z)` : t("g_undo_none"))}">${ICONS.undo}<span>${t("g_undo")}</span></button>
                <button type="button" class="btn btn-small" data-edit-done>${t("g_edit_done")}</button>
            </span>
            <span class="g-banner-help">${t("g_edit_banner")}</span>
            ${note ? `<span class="g-edit-note ${note.kind || "bad"}" role="status">${esc(note.text)}</span>` : ""}`, "placing");
        banner.querySelector("[data-edit-done]").addEventListener("click", () => setEditMode(false));
        banner.querySelector("[data-undo-move]").addEventListener("click", () => undoMove());
        const level = ui.placingLevel;
        banner.querySelector("[data-resume]")?.addEventListener("click", () => {
            setEditMode(false, { keepBanner: true });
            startPlacementFlow(level);
        });
    }

    function setEditMode(on, { keepBanner = false } = {}) {
        if (!on) ui.moves = [];
        ui.editMode = on;
        const button = $("[data-edit]");
        button.classList.toggle("active", on);
        button.setAttribute("aria-pressed", String(on));
        if (on && scene?.placing) scene.cancelPlacement(false);   // offenes Gebäude wartet weiter
        scene?.setEditMode(on);
        if (on) {
            setTab("city");
            releaseEditorFocus();
            editBanner();
        } else if (!keepBanner && ui.placingLevel) {
            // Bearbeiten beendet: das wartende Gebäude wieder zum Platzieren anbieten
            startPlacementFlow(ui.placingLevel);
        } else if (!keepBanner) {
            hideBanner();
        }
    }

    // Gebäude verschieben: per Klick (Ghost folgt dem Zeiger, Klick legt ab) oder per Ziehen (drag).
    // Der Server prüft jede neue Position; Rückgängig setzt über denselben Weg die alte Position.
    function moveBuilding(building, { drag = false, grab = null } = {}) {
        const size = ui.state.catalog[building.code];
        const name = buildingLabel(building.code);
        const from = { x: building.x, y: building.y };
        scene.setFutureNeed(0);
        showBanner(`<b>${t("g_edit_city")}</b><span>${t(drag ? "g_drag_hint" : "g_move_hint").replace("{name}", esc(name))}</span>
            <span class="g-banner-actions">
                <button type="button" class="btn btn-small btn-ghost" data-cancel>${t("g_cancel")}</button>
            </span>
            ${spotHTML(drag ? "drag" : "move")}`, "placing");
        banner.querySelector("[data-cancel]").addEventListener("click", () => scene.cancelPlacement());
        let failure = null;
        scene.startPlacement({
            building, w: size.width, h: size.height, requiresAccess: size.requires_access, drag, grab,
            confirm: async (x, y) => {
                failure = null;
                // am alten Platz abgelegt: nichts zu tun
                if (x === from.x && y === from.y) {
                    if (ui.editMode) editBanner();
                    return true;
                }
                try {
                    const state = await api(`/student/buildings/${building.id}/position`, { method: "PUT", body: { x, y } });
                    if (ui.disposed) return true;
                    if (ui.editMode && from.x != null) {
                        ui.moves.push({ id: building.id, code: building.code, from, to: { x, y } });
                        if (ui.moves.length > 20) ui.moves.shift();
                    }
                    applyState(state, { animate: true });
                    sound.build();
                    toast(t("g_moved"), "success");
                    if (ui.editMode) editBanner();
                    return true;
                } catch (error) {
                    // abgelaufene Anmeldung: wie überall zur Anmeldung, statt nur eine Meldung
                    if (isAuthError(error)) {
                        sessionLost();
                        return false;
                    }
                    failure = error.message;
                    sound.error();
                    if (!drag) toast(error.message, "error", 4000);
                    return false;
                }
            },
            // abgebrochen oder ungültig abgelegt (reason = Grund für das Zurückspringen)
            cancel: reason => {
                if (!ui.editMode) return;
                const why = reason || failure;
                editBanner(why ? { text: `${t("g_snap_back")}: ${why}`, kind: "bad" } : null);
                if (why) sound.error();
            }
        });
    }

    // Letzte Verschiebung zurücknehmen (Knopf oder Strg+Z), der Server prüft die alte Position erneut
    let undoing = false;
    async function undoMove() {
        if (undoing || !ui.editMode) return;
        const move = ui.moves[ui.moves.length - 1];
        if (!move) return;
        if (scene?.placing) scene.cancelPlacement(false);
        undoing = true;
        try {
            const state = await api(`/student/buildings/${move.id}/position`, { method: "PUT", body: move.from });
            if (ui.disposed) return;
            ui.moves.pop();
            applyState(state, { animate: true });
            sound.build();
            toast(t("g_undone"), "success");
            if (ui.editMode) editBanner();
        } catch (error) {
            if (isAuthError(error)) return sessionLost();
            // alter Platz ist inzwischen belegt o. ä.: Eintrag verwerfen, Grund zeigen
            ui.moves.pop();
            if (ui.editMode) editBanner({ text: `${t("g_undo_failed")}: ${error.message}`, kind: "bad" });
            sound.error();
        } finally {
            undoing = false;
        }
    }

    // ------------------------------------------------------------------
    // Fortschritt (A09): gelöste Aufgaben je Modul
    // ------------------------------------------------------------------

    function renderProgress() {
        const view = $("[data-progress]");
        const state = ui.state;
        if (!state) return;
        const totals = prototypeTotals();
        const rows = PLAYABLE_CHAPTERS.map(chapter => {
            const levels = playableLevels().filter(l => l.chapter === chapter.number);
            const solved = levels.filter(l => l.status === "placement_pending" || l.status === "completed").length;
            const items = levels.map(l => {
                const level = getLevel(l.number);
                const openable = l.status !== "locked";
                return `<tr class="${l.status} ${openable ? "is-open" : ""}" ${openable ? `tabindex="0" data-open-level="${l.number}"` : ""}>
                    <td class="g-mono">${l.number}</td>
                    <td>${esc(level ? tr(level.title) : l.title)}</td>
                    <td class="g-dim g-col-python">${level ? conceptHTML(tr(level.concept)) : ""}</td>
                    <td><span class="g-status ${l.status}">${t(`g_status_${l.status}`)}</span></td>
                    <td class="g-num">${l.attempts || 0}</td>
                </tr>`;
            }).join("");
            const planned = chapter.levels[1] - chapter.levels[0] + 1;
            return `
                <section class="g-module">
                    <header>
                        <h3><span class="g-mono">${chapter.roman}</span> ${esc(tr(chapter.title))}</h3>
                        <span class="g-dim">${esc(tr(chapter.topic))}</span>
                        <b class="g-module-count">${solved} ${t("g_solved_of")} ${levels.length} ${t("g_solved")}</b>
                    </header>
                    <div class="g-bar"><div style="width:${levels.length ? Math.round(solved / levels.length * 100) : 0}%"></div></div>
                    <!-- eigener Scrollbereich: auf schmalen Bildschirmen wird nur die Tabelle verschoben, nicht die Seite -->
                    <div class="g-table-wrap">
                        <table class="g-table">
                            <thead><tr><th class="g-c-num">#</th><th class="g-c-mission">${t("g_mission")}</th><th class="g-col-python">Python</th><th class="g-c-status">Status</th><th class="g-num g-c-attempts">${t("g_attempts_head")}</th></tr></thead>
                            <tbody>${items}</tbody>
                        </table>
                    </div>
                    ${levels.length < planned ? `<p class="g-dim g-planned">${t("g_planned").replace("{n}", planned - levels.length)}</p>` : ""}
                </section>`;
        }).join("");

        view.innerHTML = `
            <div class="g-progress-inner">
                <header class="g-progress-head">
                    <div>
                        <h2>${t("g_progress_title")}</h2>
                        <p class="g-dim">${t("g_progress_sub")}</p>
                    </div>
                    <dl class="g-facts g-facts-row">
                        <dt>${t("g_finale_missions")}</dt><dd>${totals.completed} ${t("g_of")} ${totals.total}</dd>
                        <dt>${t("g_objects_short")}</dt><dd>${totals.placed} ${t("g_of")} ${totals.objects}</dd>
                        <dt>${t("g_coins")}</dt><dd>${state.user.coins}</dd>
                    </dl>
                </header>
                <section class="g-module g-chart-card">
                    <header><h3>${t("g_chart_attempts")}</h3><span class="g-dim">${t("g_chart_attempts_sub")}</span></header>
                    <div data-attempts-chart></div>
                </section>
                ${rows}
                <p class="g-dim g-planned">${t("g_proto_note")}</p>
            </div>`;
        const attempts = playableLevels().map(l => {
            const level = getLevel(l.number);
            const n = l.attempts || 0;
            return {
                number: l.number,
                label: String(l.number),
                value: n,
                tip: `${t("g_mission")} ${l.number} · ${esc(level ? tr(level.title) : l.title)}<br>${n} ${t(n === 1 ? "g_attempt" : "g_attempts")} · ${t(`g_status_${l.status}`)}`
            };
        });
        const chart = columnChart(attempts, { title: t("g_chart_attempts"), height: 130 });
        // Akzent nur für die aktuelle Mission (ohne Versuche: die letzte mit Versuchen), die anderen Säulen neutral
        const current = attempts.findIndex(a => a.number === currentPlayable());
        const lead = attempts[current]?.value ? current : attempts.map(a => a.value > 0).lastIndexOf(true);
        chart.querySelectorAll(".chart-col")[lead]?.classList.add("is-lead");
        view.querySelector("[data-attempts-chart]").append(chart);
        // ganze Zeile öffnet die Mission (Maus oder Enter)
        view.querySelectorAll("[data-open-level]").forEach(row => {
            const go = () => {
                const n = Number(row.dataset.openLevel);
                openLevel(n);
                if (levelStatus(n) === "placement_pending") startPlacementFlow(n);
            };
            row.addEventListener("click", go);
            row.addEventListener("keydown", event => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                go();
            });
        });
    }

    // Tastatur beim Platzieren: Pfeiltasten bewegen den Ghost, Enter platziert, Esc bricht ab.
    // Im Bearbeiten-Modus nimmt Strg+Z die letzte Verschiebung zurück.
    // Editor, Eingabefelder und offene Dialoge behalten ihre Tasten; was hier behandelt wird, geht nicht weiter.
    const STEPS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    const onKey = event => {
        if (!scene || event.defaultPrevented || event.altKey) return;
        const target = event.target;
        if (target?.closest?.(".cm-editor, input, textarea, select, [contenteditable]")) return;
        if (modalRoot.firstElementChild) return;
        const handled = () => {
            event.preventDefault();
            event.stopPropagation();
        };
        if (scene.placing) {
            if (event.ctrlKey || event.metaKey) return;
            const step = STEPS[event.key];
            if (step) {
                handled();
                scene.nudgeGhost(step[0], step[1]);
            } else if (event.key === "Enter") {
                // Enter auf einem Knopf der Leiste löst den Knopf aus, nicht das Platzieren
                if (target?.closest?.("button, a, [role=tab], [tabindex]")) return;
                handled();
                scene.confirmPlacement();
            } else if (event.key === "Escape") {
                handled();
                scene.cancelPlacement();
            }
            return;
        }
        if (ui.editMode && (event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === "z") {
            handled();
            undoMove();
        }
    };
    window.addEventListener("keydown", onKey);

    // Aufräumen beim Verlassen der Seite (Router)
    return () => {
        ui.disposed = true;
        window.removeEventListener("keydown", onKey);
        window.removeEventListener("keydown", onAnyKey, true);
        window.removeEventListener("pointerdown", onAnyPointer, true);
        clearTimeout(toastEl.timer);
        goalCardObserver.disconnect();
        editor?.destroy();
        runner.dispose();
        city.destroy();
    };
}
