import { router } from "../core/router.js";
import { t, getLanguage, setLanguage } from "../core/language.js";
import { api, homePage } from "../core/api.js";
import { brandHTML } from "../components/logo.js";
import { ICONS } from "../components/icons.js";
import { createCityModel } from "../components/cityModel.js";
import "../styles/auth.css";

// Kürzel aus der Antwort des Servers (und aus der eigenen Prüfung) -> Text in der eingestellten Sprache
const AUTH_ERRORS = {
    access_code_missing: "ui_auth_err_access_code_missing",
    access_code_wrong: "ui_auth_err_access_code_wrong",
    registration_closed: "ui_auth_err_registration_closed",
    student_registration_closed: "ui_auth_err_student_registration_closed",
    class_code_wrong: "ui_auth_err_class_code_wrong",
    name_taken: "ui_auth_err_name_taken",
    name_reserved: "ui_auth_err_name_reserved",
    name_missing: "ui_auth_err_name_missing",
    name_too_long: "ui_auth_err_name_too_long",
    password_missing: "ui_auth_err_password_missing",
    password_too_short: "ui_auth_err_password_too_short",
    invalid_chars: "ui_auth_err_invalid_chars",
    fields_missing: "ui_auth_err_fields_missing",
    credentials_wrong: "ui_auth_err_credentials_wrong"
};

// Fehler, die zu genau einem Feld gehören: die Meldung steht direkt unter diesem Feld.
// Alle anderen (falsches Passwort beim Anmelden, Registrierung geschlossen, keine Verbindung) unter dem Knopf.
const ERROR_FIELDS = {
    access_code_missing: "accessCode",
    access_code_wrong: "accessCode",
    class_code_wrong: "classCode",
    name_taken: "name",
    name_reserved: "name",
    name_missing: "name",
    name_too_long: "name",
    password_missing: "password",
    password_too_short: "password"
};

// Aufnahme des Lehrerbereichs in public/assets/screens mit ihrer Größe in Pixeln, wie auf der Startseite
// (start.js): Deutsch (lehrer.webp) und Englisch (lehrer.en.webp), auf dem Handy (bis 560 px) die
// Handy-Aufnahme (lehrer-mobil.webp, lehrer-mobil.en.webp), damit die Schrift lesbar bleibt
const TEACHER_SHOT = { desktop: [2400, 1606], phone: [780, 1080] };

function teacherShot() {
    const suffix = getLanguage() === "en" ? ".en" : "";
    const picture = document.createElement("picture");
    const source = document.createElement("source");
    source.media = "(max-width: 560px)";
    source.srcset = `assets/screens/lehrer-mobil${suffix}.webp`;
    [source.width, source.height] = TEACHER_SHOT.phone;
    const img = document.createElement("img");
    img.src = `assets/screens/lehrer${suffix}.webp`;
    img.alt = "";
    [img.width, img.height] = TEACHER_SHOT.desktop;
    picture.append(source, img);
    return picture;
}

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
                        <button type="button" class="btn btn-sm au-back" data-start aria-label="${t("ui_home")}">${ICONS.arrowLeft}<span>${t("ui_home")}</span></button>
                    </div>
                </div>
            </header>

            <main class="au-main">
                <section class="au-panel">
                    <h1 data-title></h1>
                    <p class="au-sub" data-sub></p>

                    <form class="au-form" novalidate>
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

                        <div class="field">
                            <label class="au-label" for="au-name">${t("ui_auth_username")}</label>
                            <input id="au-name" name="name" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="${t("ui_auth_username_placeholder")}" aria-describedby="au-name-error">
                            <p class="au-error" id="au-name-error" data-error-for="name" hidden></p>
                        </div>

                        <div class="field">
                            <label class="au-label" for="au-password">${t("ui_auth_password")}</label>
                            <input id="au-password" name="password" type="password" aria-describedby="au-password-error">
                            <p class="au-error" id="au-password-error" data-error-for="password" hidden></p>
                        </div>

                        <!-- Lehrkräfte: Code vom City-of-Code-Team (Groß- und Kleinschreibung zählt); Schüler brauchen
                             keinen. Er ist geheim, deshalb verdeckt (per CSS, kein type=password: sonst speichert der
                             Passwortmanager ihn als Passwort des Kontos); "Anzeigen" schaltet um. -->
                        <div class="au-code au-code-access" data-access-code>
                            <div class="field">
                                <label class="au-label" for="au-access-code">${t("ui_auth_access_code")}</label>
                                <div class="au-secret">
                                    <input id="au-access-code" name="accessCode" class="is-masked" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" aria-describedby="au-access-code-error au-access-code-hint">
                                    <button type="button" class="link au-reveal" data-reveal aria-controls="au-access-code" aria-pressed="false">${t("ui_auth_code_show")}</button>
                                </div>
                                <p class="au-error" id="au-access-code-error" data-error-for="accessCode" hidden></p>
                            </div>
                            <p class="au-hint" id="au-access-code-hint">${t("ui_auth_access_code_hint")}</p>
                        </div>

                        <!-- Schüler: Klassencode freiwillig; ohne Code spielt man ohne Klasse -->
                        <div class="au-code" data-class-code>
                            <div class="field">
                                <label class="au-label" for="au-class-code">${t("ui_auth_class_code")}</label>
                                <input id="au-class-code" name="classCode" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${t("ui_auth_class_code_placeholder")}" aria-describedby="au-class-code-error au-code-hint">
                                <p class="au-error" id="au-class-code-error" data-error-for="classCode" hidden></p>
                            </div>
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

    // Bild rechts: Anmelden = Stadt bei Tag, ein Teil steht, der Rest ist als gestrichelter Umriss geplant;
    // Schüler = Baustelle mit Baumodus; Lehrkraft = echter Lehrerbereich (Screenshot in der eingestellten Sprache)
    let visualKey = null;
    function updateVisual() {
        const role = form.role.value;
        const key = mode === "login" ? "login" : role === "teacher" ? "teacher" : "student";
        if (key === visualKey) return;
        visualKey = key;
        const art = app.querySelector("[data-visual]");
        let element;
        if (key === "login") {
            element = createCityModel({ variant: "city", built: 9, animate: false });
        } else if (key === "student") {
            element = createCityModel({ variant: "plan", ghost: { x: 10, y: 7, w: 3, h: 3, z: 28, text: t("ui_auth_ghost") } });
        } else {
            element = document.createElement("figure");
            element.className = "au-shot";
            element.append(teacherShot());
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

    // Meldungen: unter dem Feld (mit aria-invalid) oder unter dem Knopf; das Formular bleibt oben fest stehen
    function clearErrors() {
        status.className = "au-status";
        status.textContent = "";
        form.querySelectorAll("[aria-invalid]").forEach(input => input.removeAttribute("aria-invalid"));
        form.querySelectorAll("[data-error-for]").forEach(element => { element.hidden = true; element.textContent = ""; });
    }

    function showError(code, fallback) {
        const text = (code && AUTH_ERRORS[code] && t(AUTH_ERRORS[code])) || fallback;
        const name = ERROR_FIELDS[code];
        const input = name && form.elements.namedItem(name);
        if (input && !input.closest("[hidden]")) {
            const message = form.querySelector(`[data-error-for="${name}"]`);
            input.setAttribute("aria-invalid", "true");
            message.textContent = text;
            message.hidden = false;
            input.focus();
            return;
        }
        status.className = "au-status error";
        status.textContent = text;
    }

    // eigene Prüfung statt der Blase des Browsers (die käme in der Sprache des Systems)
    function missingField() {
        if (!form.elements.namedItem("name").value.trim()) return "name_missing";
        if (!form.password.value) return "password_missing";
        if (mode === "register" && form.role.value === "teacher" && !form.accessCode.value.trim()) return "access_code_missing";
        return null;
    }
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
        clearErrors();
        sessionStorage.setItem("authTab", mode);
    }

    // Registrierung: Lehrkräfte brauchen den Code vom Team, Schüler keinen (Klassencode freiwillig)
    function updateRole() {
        const register = mode === "register";
        const student = form.role.value === "student";
        accessCodeField.hidden = !(register && !student);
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
    form.querySelectorAll("input[name=role]").forEach(radio => radio.addEventListener("change", clearErrors));
    // Wer ein Feld ändert, sieht dessen Meldung nicht mehr (und die Meldung unter dem Knopf auch nicht)
    form.addEventListener("input", event => {
        const input = event.target;
        if (input.name === "role") return;
        if (input.hasAttribute("aria-invalid")) {
            input.removeAttribute("aria-invalid");
            const message = form.querySelector(`[data-error-for="${input.name}"]`);
            if (message) { message.hidden = true; message.textContent = ""; }
        }
        if (status.classList.contains("error")) {
            status.className = "au-status";
            status.textContent = "";
        }
    });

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
        clearErrors();
        const missing = missingField();
        if (missing) {
            showError(missing);
            return;
        }
        button.disabled = true;
        button.setAttribute("aria-busy", "true");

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
            // Fehler mit Kürzel gibt es übersetzt; ohne Antwort des Servers (offline) eine eigene Meldung,
            // sonst der Text des Servers
            showError(error.code, error.status ? error.message : t("ui_auth_err_network"));
        } finally {
            button.disabled = false;
            button.removeAttribute("aria-busy");
        }
    });
}
