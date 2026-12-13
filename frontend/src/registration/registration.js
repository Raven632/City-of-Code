import { router } from "../core/router.js";
import { t, getLanguage, setLanguage } from "../core/language.js";
import { api, homePage } from "../core/api.js";
import { brandHTML } from "../components/logo.js";
import { createCityModel } from "../components/cityModel.js";
import "../styles/auth.css";

function enter(result) {
    localStorage.setItem("token", result.access_token);
    localStorage.setItem("role", result.role);
    router.show(homePage());
}

export function showRegistration(app) {
    const language = getLanguage();
    window.scrollTo(0, 0);

    app.innerHTML = `
        <div class="ui-auth">
            <header class="au-header">
                <div class="au-header-inner">
                    ${brandHTML("button")}
                    <div class="au-header-right">
                        <div class="lang-switch" role="group" aria-label="${t("ui_language")}">
                            <button type="button" data-lang="de" aria-pressed="${language === "de"}">DE</button>
                            <button type="button" data-lang="en" aria-pressed="${language === "en"}">EN</button>
                        </div>
                        <button type="button" class="btn btn-ghost btn-sm" data-start>${t("ui_home")}</button>
                    </div>
                </div>
            </header>

            <main class="au-main">
                <section class="au-panel">
                    <h1 data-title></h1>
                    <p class="au-sub" data-sub></p>

                    <form class="au-form">
                        <!-- Rolle zuerst: sie bestimmt, ob ein Klassencode gebraucht wird -->
                        <fieldset class="au-role" data-register-only>
                            <legend>${t("ui_auth_role")}</legend>
                            <div class="au-segment">
                                <label>
                                    <input type="radio" name="role" value="student" checked>
                                    <span>${t("ui_auth_role_student")}</span>
                                </label>
                                <label>
                                    <input type="radio" name="role" value="teacher">
                                    <span>${t("ui_auth_role_teacher")}</span>
                                </label>
                            </div>
                        </fieldset>

                        <label class="field">
                            <span>${t("ui_auth_username")}</span>
                            <input name="name" autocomplete="username" placeholder="${t("ui_auth_username_placeholder")}" required>
                        </label>

                        <label class="field">
                            <span>${t("ui_auth_password")}</span>
                            <input name="password" type="password" required>
                        </label>

                        <div class="au-code" data-class-code>
                            <label class="field">
                                <span>${t("ui_auth_class_code")}</span>
                                <input name="classCode" autocomplete="off" spellcheck="false" placeholder="${t("ui_auth_class_code_placeholder")}" aria-describedby="au-code-hint">
                            </label>
                            <p class="au-hint" id="au-code-hint">${t("ui_auth_class_code_hint")}</p>
                        </div>

                        <button type="submit" class="btn btn-primary btn-lg au-submit" data-submit></button>
                        <p class="au-status" role="status" aria-live="polite"></p>
                    </form>

                    <p class="au-switch"><span data-switch-text></span> <button type="button" class="link" data-switch></button></p>
                </section>

                <aside class="au-visual" aria-hidden="true">
                    <div class="au-visual-art" data-visual></div>
                    <p class="au-visual-label" data-visual-label></p>
                    <p class="au-visual-text" data-visual-text></p>
                </aside>
            </main>
        </div>
    `;

    // Bild rechts: Anmelden = Stadt am Abend, Schüler = Baustelle mit Baumodus, Lehrkraft = echter Lehrerbereich (Screenshot)
    let visualKey = null;
    function updateVisual() {
        const role = form.role.value;
        const key = mode === "login" ? "login" : role === "teacher" ? "teacher" : "student";
        if (key === visualKey) return;
        visualKey = key;
        const art = app.querySelector("[data-visual]");
        let element;
        if (key === "login") {
            element = createCityModel({ variant: "night", animate: false });
        } else if (key === "student") {
            element = createCityModel({ variant: "plan", ghost: { x: 10, y: 7, w: 3, h: 3, z: 28, text: t("ui_auth_ghost") } });
        } else {
            element = document.createElement("figure");
            element.className = "au-shot";
            element.innerHTML = `<img src="assets/screens/lehrer.webp" alt="" width="2160" height="780">`;
        }
        art.replaceChildren(element);
        art.classList.remove("au-swap");
        void art.offsetWidth;
        art.classList.add("au-swap");
        app.querySelector("[data-visual-label]").textContent = t(`ui_auth_visual_${key}_label`);
        app.querySelector("[data-visual-text]").textContent = t(`ui_auth_visual_${key}_text`);
    }

    const form = app.querySelector(".au-form");
    const status = app.querySelector(".au-status");
    const classCodeField = app.querySelector("[data-class-code]");
    let mode = sessionStorage.getItem("authTab") === "login" ? "login" : "register";

    // "Als Lehrkraft registrieren" auf der Startseite wählt die Rolle schon vor
    if (sessionStorage.getItem("authRole") === "teacher") form.role.value = "teacher";
    sessionStorage.removeItem("authRole");

    // Anmelden und Registrieren teilen sich ein Formular; nur die Zusatzfelder wechseln
    function showMode(name) {
        mode = name;
        const register = mode === "register";
        app.querySelector("[data-title]").textContent = t(register ? "ui_auth_title_register" : "ui_auth_title_login");
        app.querySelector("[data-sub]").textContent = t(register ? "ui_auth_sub_register" : "ui_auth_sub_login");
        app.querySelector("[data-submit]").textContent = t(register ? "ui_auth_submit_register" : "ui_auth_submit_login");
        app.querySelector("[data-switch-text]").textContent = t(register ? "ui_auth_have_account" : "ui_auth_no_account");
        app.querySelector("[data-switch]").textContent = t(register ? "ui_login" : "ui_register");
        app.querySelectorAll("[data-register-only]").forEach(element => { element.hidden = !register; });
        form.password.autocomplete = register ? "new-password" : "current-password";
        updateRole();
        status.className = "au-status";
        status.textContent = "";
        sessionStorage.setItem("authTab", mode);
    }

    // Klassencode nur für Schüler bei der Registrierung, dann aber Pflicht
    function updateRole() {
        const needsCode = mode === "register" && form.role.value === "student";
        classCodeField.hidden = !needsCode;
        form.classCode.required = needsCode;
        updateVisual();
    }

    app.querySelectorAll("[data-start], [data-brand]").forEach(button => button.addEventListener("click", () => {
        router.show("start");
    }));

    app.querySelectorAll("[data-lang]").forEach(button => {
        button.addEventListener("click", () => {
            setLanguage(button.dataset.lang);
            location.reload();
        });
    });

    app.querySelector("[data-switch]").addEventListener("click", () => showMode(mode === "register" ? "login" : "register"));
    form.addEventListener("change", updateRole);

    showMode(mode);

    // Hinweis (z. B. "Sitzung abgelaufen") nur einmal anzeigen
    const notice = sessionStorage.getItem("authNotice");
    if (notice) {
        status.className = "au-status notice";
        status.textContent = notice;
        sessionStorage.removeItem("authNotice");
    }

    form.addEventListener("submit", async event => {
        event.preventDefault();

        const button = form.querySelector("[type=submit]");
        const data = new FormData(form);
        button.disabled = true;
        button.setAttribute("aria-busy", "true");
        status.className = "au-status";
        status.textContent = "";

        try {
            if (mode === "login") {
                enter(await api("/auth/login", {
                    method: "POST",
                    body: { name: data.get("name"), password: data.get("password") }
                }));
            } else {
                enter(await api("/auth/register", {
                    method: "POST",
                    body: {
                        name: data.get("name"),
                        password: data.get("password"),
                        role: data.get("role"),
                        class_code: data.get("role") === "student" ? data.get("classCode").trim().toUpperCase() : null
                    }
                }));
            }
        } catch (error) {
            // Fehlertext des Servers, z. B. "Klassencode ungültig" (A01)
            status.className = "au-status error";
            status.textContent = error.message;
        } finally {
            button.disabled = false;
            button.removeAttribute("aria-busy");
        }
    });
}
