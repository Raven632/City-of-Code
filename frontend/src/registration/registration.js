import { router } from "../core/router.js";
import { t, getLanguage, setLanguage } from "../core/language.js";
import { api, homePage } from "../core/api.js";
import { brandHTML } from "../components/logo.js";
import { createCityModel } from "../components/cityModel.js";
import "../styles/auth.css";

// Kürzel aus der Antwort des Servers -> Text in der eingestellten Sprache
const AUTH_ERRORS = {
    access_code_missing: "ui_auth_err_access_code_missing",
    access_code_wrong: "ui_auth_err_access_code_wrong",
    registration_closed: "ui_auth_err_registration_closed",
    student_registration_closed: "ui_auth_err_student_registration_closed",
    class_code_wrong: "ui_auth_err_class_code_wrong",
    name_taken: "ui_auth_err_name_taken",
    name_reserved: "ui_auth_err_name_reserved"
};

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
                        <!-- Rolle zuerst: sie bestimmt, ob es das Feld für den Code der Lehrkräfte oder den Klassencode gibt -->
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
                            <input name="name" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="${t("ui_auth_username_placeholder")}" required>
                        </label>

                        <label class="field">
                            <span>${t("ui_auth_password")}</span>
                            <input name="password" type="password" required>
                        </label>

                        <!-- Lehrkräfte: Code vom City-of-Code-Team (Groß- und Kleinschreibung zählt); Schüler brauchen
                             keinen. Er ist geheim, deshalb verdeckt (per CSS, kein type=password: sonst speichert der
                             Passwortmanager ihn als Passwort des Kontos); "Anzeigen" schaltet um. -->
                        <div class="au-code au-code-access" data-access-code>
                            <div class="field">
                                <label class="au-label" for="au-access-code">${t("ui_auth_access_code")}</label>
                                <div class="au-secret">
                                    <input id="au-access-code" name="accessCode" class="is-masked" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" aria-describedby="au-access-code-hint">
                                    <button type="button" class="link au-reveal" data-reveal aria-controls="au-access-code" aria-pressed="false">${t("ui_auth_code_show")}</button>
                                </div>
                            </div>
                            <p class="au-hint" id="au-access-code-hint">${t("ui_auth_access_code_hint")}</p>
                        </div>

                        <!-- Schüler: Klassencode freiwillig; ohne Code spielt man ohne Klasse -->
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
    const accessCodeField = app.querySelector("[data-access-code]");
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

    // Registrierung: Lehrkräfte brauchen den Code vom Team, Schüler keinen (Klassencode freiwillig)
    function updateRole() {
        const register = mode === "register";
        const student = form.role.value === "student";
        accessCodeField.hidden = !(register && !student);
        form.accessCode.required = register && !student;
        classCodeField.hidden = !(register && student);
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

    // Code für Lehrkräfte anzeigen oder wieder verdecken
    const reveal = app.querySelector("[data-reveal]");
    reveal.addEventListener("click", () => {
        const shown = form.accessCode.classList.toggle("is-masked") === false;
        reveal.setAttribute("aria-pressed", String(shown));
        reveal.textContent = t(shown ? "ui_auth_code_hide" : "ui_auth_code_show");
    });

    app.querySelector("[data-switch]").addEventListener("click", () => showMode(mode === "register" ? "login" : "register"));
    form.addEventListener("change", updateRole);
    // Rollenwechsel: eine Meldung zur anderen Rolle (z. B. Code für Lehrkräfte) passt nicht mehr
    form.querySelectorAll("input[name=role]").forEach(radio => radio.addEventListener("change", () => {
        status.className = "au-status";
        status.textContent = "";
    }));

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
                const role = data.get("role");
                const classCode = data.get("classCode").trim().toUpperCase();
                const body = { name: data.get("name"), password: data.get("password"), role };
                // Lehrkräfte schicken den Code vom Team mit, Schüler den Klassencode, wenn sie einen eingetragen haben
                if (role === "teacher") body.access_code = data.get("accessCode").trim();
                if (role === "student" && classCode) body.class_code = classCode;
                enter(await api("/auth/register", { method: "POST", body }));
            }
        } catch (error) {
            // Fehler mit Kürzel (Code für Lehrkräfte, Klassencode, vergebener Name) gibt es übersetzt,
            // sonst der Text des Servers (z. B. "Das Passwort braucht mindestens 6 Zeichen").
            status.className = "au-status error";
            status.textContent = (error.code && AUTH_ERRORS[error.code] && t(AUTH_ERRORS[error.code])) || error.message;
        } finally {
            button.disabled = false;
            button.removeAttribute("aria-busy");
        }
    });
}
