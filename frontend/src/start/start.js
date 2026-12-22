// Startseite als kurze Produkterklärung: oben Text und Stadtmodell nebeneinander, dann das echte Spiel
// (Screenshot), der Lernweg als Skyline, drei Gründe für den Unterricht, der Lehrerbereich und ein Abschluss.
// Alle Abschnitte sind linksbündig.
import { t, getLanguage, setLanguage } from "../core/language.js";
import { router } from "../core/router.js";
import { homePage } from "../core/api.js";
import { brandHTML } from "../components/logo.js";
import { createCityModel } from "../components/cityModel.js";
import { skylineTimeline } from "../components/illustrations.js";
import { ICONS } from "../components/icons.js";
import { legalLinksHTML } from "../legal/legal.js";
import "../styles/start.css";

// Projektakte des Teams (Ablauf, Pflichtenheft, Netzplan, Protokolle), von Leon gepflegt, öffnet in neuem Tab
const PROJECT_URL = "https://city-of-code-codequest.leonbach1.chatgpt.site/";
const projectLink = cls =>
    `<a class="${cls}" href="${PROJECT_URL}" target="_blank" rel="noopener">${t("ui_lp_about")}${ICONS.external}</a>`;
// Rundgang als Video auf einer eigenen Seite (video/video.js)
const videoLink = (cls, textKey = "ui_lp_video") => `<a class="${cls}" href="#/video">${t(textKey)}</a>`;

// Aufnahmen in public/assets/screens mit ihrer Größe in Pixeln (Breite, Höhe). Jede liegt auf Deutsch
// (name.webp) und Englisch (name.en.webp), dazu als Handy-Aufnahme (name-mobil.webp, name-mobil.en.webp)
const SCREENS = {
    spiel: { desktop: [2160, 1350], phone: [780, 1080] },
    lehrer: { desktop: [2400, 1606], phone: [780, 1080] }
};

// Screenshot in der Sprache der Seite, auf dem Handy (bis 600 px) die Handy-Aufnahme
function screenshot(name, alt, language) {
    const suffix = language === "en" ? ".en" : "";
    const { desktop: [width, height], phone: [phoneWidth, phoneHeight] } = SCREENS[name];
    return `<picture>`
        + `<source media="(max-width: 600px)" srcset="assets/screens/${name}-mobil${suffix}.webp" width="${phoneWidth}" height="${phoneHeight}">`
        + `<img src="assets/screens/${name}${suffix}.webp" alt="${alt}" width="${width}" height="${height}" loading="lazy">`
        + `</picture>`;
}

export function showStart(app) {
    const loggedIn = homePage() !== "start";
    const language = getLanguage();
    // leer, solange Impressum und Datenschutz ausgeblendet sind
    const legalLinks = legalLinksHTML("lp-footer-link");

    // Kopfzeile: Anmelden als Ghost, Registrieren sekundär; der einzige Primärknopf steht im Einstieg
    const navActions = loggedIn
        ? `<button type="button" class="btn btn-sm" data-home>${t("ui_continue")}</button>`
        : `<button type="button" class="btn btn-ghost btn-sm" data-go="login">${t("ui_login")}</button>
           <button type="button" class="btn btn-sm" data-go="register">${t("ui_register")}</button>`;

    const playButton = loggedIn
        ? `<button type="button" class="btn btn-primary btn-lg" data-home>${t("ui_continue")}</button>`
        : `<button type="button" class="btn btn-primary btn-lg" data-go="register">${t("ui_lp_play")}</button>`;

    const heroActions = loggedIn
        ? playButton
        : `${playButton}<button type="button" class="btn btn-lg" data-go="login">${t("ui_login")}</button>`;

    app.innerHTML = `
        <div class="ui-start">
            <header class="lp-nav">
                <div class="lp-wrap lp-nav-inner">
                    ${brandHTML("button")}
                    <div class="lp-nav-right">
                        ${videoLink("lp-nav-link")}
                        ${projectLink("lp-nav-link lp-nav-project")}
                        <div class="lang-switch" role="group" aria-label="${t("ui_language")}">
                            <button type="button" data-lang="de" aria-pressed="${language === "de"}">DE</button>
                            <button type="button" data-lang="en" aria-pressed="${language === "en"}">EN</button>
                        </div>
                        ${navActions}
                    </div>
                </div>
            </header>

            <main>
                <section class="lp-hero">
                    <div class="lp-wrap lp-hero-inner">
                        <div class="lp-hero-text">
                            <h1>${t("ui_lp_title")}</h1>
                            <p class="lp-lead">${t("ui_lp_lead")}</p>
                            <div class="lp-actions">${heroActions}</div>
                            <p class="lp-access">${t("ui_lp_access")}</p>
                        </div>
                        <div class="lp-hero-model" data-model></div>
                    </div>
                </section>

                <section class="lp-section lp-game" aria-labelledby="lp-game-title">
                    <div class="lp-wrap">
                        <div class="lp-intro lp-reveal">
                            <div>
                                <h2 id="lp-game-title">${t("ui_lp_game_title")}</h2>
                                <p class="lp-lead">${t("ui_lp_game_lead")}</p>
                            </div>
                            <ol class="lp-steps">
                                ${[1, 2, 3].map(n => `
                                    <li>
                                        <span class="lp-step-n" aria-hidden="true">${n}</span>
                                        <div>
                                            <strong>${t(`ui_lp_step_${n}`)}</strong>
                                            <p>${t(`ui_lp_step_${n}_text`)}</p>
                                        </div>
                                    </li>`).join("")}
                            </ol>
                        </div>
                        <figure class="lp-shot lp-reveal">
                            ${screenshot("spiel", t("ui_lp_game_alt"), language)}
                        </figure>
                        <p class="lp-caption">${videoLink("lp-video-link", "ui_lp_video_link")}</p>
                    </div>
                </section>

                <section class="lp-section lp-path" aria-labelledby="lp-path-title">
                    <div class="lp-wrap">
                        <div class="lp-reveal">
                            <h2 id="lp-path-title">${t("ui_lp_path_title")}</h2>
                            <p class="lp-lead">${t("ui_lp_path_lead")}</p>
                        </div>
                        <div class="lp-skyline lp-reveal" data-skyline></div>
                        <p class="lp-caption" data-skyline-caption>${t("ui_lp_path_caption")}</p>
                    </div>
                </section>

                <section class="lp-section lp-why" aria-labelledby="lp-why-title">
                    <div class="lp-wrap lp-split lp-reveal">
                        <h2 id="lp-why-title">${t("ui_lp_why_title")}</h2>
                        <ul class="lp-points">
                            ${[1, 2, 3].map(n => `
                                <li>
                                    <h3>${t(`ui_lp_why_${n}`)}</h3>
                                    <p>${t(`ui_lp_why_${n}_text`)}</p>
                                </li>`).join("")}
                        </ul>
                    </div>
                </section>

                <section class="lp-section lp-teacher" aria-labelledby="lp-teacher-title">
                    <div class="lp-wrap lp-split">
                        <div class="lp-reveal">
                            <h2 id="lp-teacher-title">${t("ui_lp_teacher_title")}</h2>
                            <p class="lp-lead">${t("ui_lp_teacher_lead")}</p>
                            ${loggedIn ? "" : `
                                <div class="lp-actions">
                                    <button type="button" class="btn btn-lg" data-go="register" data-role="teacher">${t("ui_lp_teacher_link")}</button>
                                </div>
                                <p class="lp-access lp-teacher-note">${t("ui_lp_teacher_note")}</p>`}
                        </div>
                        <figure class="lp-shot lp-reveal">
                            ${screenshot("lehrer", t("ui_lp_teacher_alt"), language)}
                        </figure>
                    </div>
                </section>

                <section class="lp-section lp-final" aria-labelledby="lp-final-title">
                    <div class="lp-wrap lp-final-inner lp-reveal">
                        <div>
                            <h2 id="lp-final-title">${t("ui_lp_final_title")}</h2>
                            <p class="lp-lead">${t("ui_lp_final_lead")}</p>
                        </div>
                        <div class="lp-actions">${playButton}</div>
                    </div>
                </section>
            </main>

            <footer class="lp-footer">
                <div class="lp-wrap lp-footer-inner">
                    <span>${t("ui_start_footer")}</span>
                    <nav class="lp-footer-links" aria-label="${t("ui_lp_footer_links")}">${videoLink("lp-footer-link")}${projectLink("lp-footer-link")}${legalLinks && `<span class="lp-legal">${legalLinks}</span>`}</nav>
                </div>
            </footer>
        </div>
    `;

    // Beim Verlassen der Seite: Listener der Skyline und der Bildunterschrift entfernen
    const teardown = new AbortController();

    // Stadtmodell: Gebäude werden wie Bausteine aufgesetzt. Das Lagerhaus wird links oben beschriftet,
    // im freien Raum über der Kante der Grundplatte (links unten läge der Text an der Hauswand)
    // Die letzten drei Gebäude (Wohnkomplex, kleines Haus, Universität) stehen als gestrichelte Umrisse:
    // so sieht man schon im Einstieg, dass die Stadt mit jeder Mission wächst
    app.querySelector("[data-model]").append(createCityModel({
        variant: "city",
        built: 11,
        labels: [[6, t("ui_model_townhall"), 70, -70], [0, t("ui_model_office"), -70, -30], [8, t("ui_model_depot"), -36, -26]]
    }));

    app.querySelector("[data-skyline]").append(skylineTimeline({
        playable: 5,
        language,
        signal: teardown.signal,
        labels: {
            mission: t("g_mission"), week: t("ui_week"), weekShort: t("ui_lp_path_week_short"),
            chapter: t("ui_start_col_chapter"), building: t("ui_building"),
            playable: t("ui_lp_path_playable"), planned: t("ui_lp_path_planned"),
            prototype: t("ui_lp_path_playable"), prototypeShort: t("ui_lp_path_playable_short"),
            title: t("ui_lp_path_title")
        }
    }));

    // Bildunterschrift: ohne Maus (Handy, Tablet) heißt es "Tippe auf ein Gebäude"
    const caption = app.querySelector("[data-skyline-caption]");
    const touchOnly = window.matchMedia("(hover: none)");
    const updateCaption = () => {
        caption.textContent = t(touchOnly.matches ? "ui_lp_path_caption_touch" : "ui_lp_path_caption");
    };
    updateCaption();
    touchOnly.addEventListener?.("change", updateCaption, { signal: teardown.signal });

    // Abschnitte blenden beim Scrollen ruhig ein
    const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
        }
    }, { threshold: 0.15 });
    app.querySelectorAll(".lp-reveal").forEach(element => observer.observe(element));

    // Logo auf der Startseite: nach oben
    app.querySelector("[data-brand]").addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
    });

    app.querySelectorAll("[data-lang]").forEach(button => {
        button.addEventListener("click", () => {
            setLanguage(button.dataset.lang);
            location.reload();
        });
    });

    app.querySelectorAll("[data-home]").forEach(button => {
        button.addEventListener("click", () => router.show(homePage()));
    });

    // Anmelden/Registrieren öffnet die Anmeldeseite im passenden Modus (bei Lehrkräften mit gewählter Rolle)
    app.querySelectorAll("[data-go]").forEach(button => {
        button.addEventListener("click", () => {
            sessionStorage.setItem("authTab", button.dataset.go);
            if (button.dataset.role) sessionStorage.setItem("authRole", button.dataset.role);
            else sessionStorage.removeItem("authRole");
            router.show("registration");
        });
    });

    return () => {
        observer.disconnect();
        teardown.abort();
    };
}
