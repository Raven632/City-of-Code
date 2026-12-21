import { router } from "../core/router.js";
import { t, getLanguage, setLanguage } from "../core/language.js";
import { api, homePage, saveLogin } from "../core/api.js";
import { brandHTML } from "../components/logo.js";
import { ICONS } from "../components/icons.js";
import { createCityModel } from "../components/cityModel.js";
import { legalLinksHTML } from "../legal/legal.js";
import { contactEmail } from "../legal/angaben.js";
import "../styles/auth.css";

// Kürzel aus der Antwort des Servers (und aus der eigenen Prüfung) -> Text in der eingestellten Sprache
// (Schlüssel ui_auth_err_<kürzel> in ui.de.js / ui.en.js)
const AUTH_ERRORS = new Set([
    "access_code_missing", "access_code_wrong", "registration_closed", "student_registration_closed",
    "class_code_wrong", "class_code_required",
    "name_taken", "name_reserved", "name_missing", "name_invalid", "name_too_short", "name_too_long",
    "password_missing", "password_too_short", "password_too_long", "password_common", "password_contains_name",
    "invalid_chars", "fields_missing", "credentials_wrong",
    "too_many", "too_large", "method_not_allowed", "not_found", "server_error"
]);

// Fehler, die zu genau einem Feld gehören: die Meldung steht direkt unter diesem Feld.
// Alle anderen (falsches Passwort beim Anmelden, Registrierung geschlossen, keine Verbindung) unter dem Knopf.
const ERROR_FIELDS = {
    access_code_missing: "accessCode",
    access_code_wrong: "accessCode",
    class_code_wrong: "classCode",
    class_code_required: "classCode",
    name_taken: "name",
    name_reserved: "name",
    name_missing: "name",
    name_invalid: "name",
    name_too_short: "name",
    name_too_long: "name",
    password_missing: "password",
    password_too_short: "password",
    password_too_long: "password",
    password_common: "password",
    password_contains_name: "password"
};

// Regeln für neue Konten wie im Backend (backend/accounts.py); der Server prüft sie ohnehin noch einmal.
// Beim Anmelden gelten sie nicht: ältere Konten haben teils kürzere Namen und Passwörter.
const NAME_MIN = 3;
const NAME_MAX = 32;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;
// Wie name_problem im Backend (backend/accounts.py): Steuer- und Formatzeichen (Kategorie C*), unsichtbare
// Zeichen (Default_Ignorable_Code_Point, z. B. Hangul-Füllzeichen U+3164), Braille-Leerzeichen, andere
// Leerzeichen als das normale, Sonderformen von Buchstaben (Vollbreite: NFKC ändert sie) und gemischte
// Schriften ("Lеna" mit kyrillischem е). Der Server prüft das ohnehin noch einmal.
const INVISIBLE = /[\p{C}\p{Default_Ignorable_Code_Point}\u2800]|[^\S ]/u;
const LOOKALIKE_SCRIPTS = [/\p{Script=Latin}/u, /\p{Script=Cyrillic}/u, /\p{Script=Greek}/u, /\p{Script=Armenian}/u, /\p{Script=Cherokee}/u];
function nameInvalid(name) {
    const nfkc = name.normalize("NFKC");
    return INVISIBLE.test(name)
        || nfkc !== name.normalize("NFC")
        || LOOKALIKE_SCRIPTS.filter(script => script.test(nfkc)).length > 1;
}
const length = text => [...text].length;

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

const escapeHTML = text => String(text).replace(/[&<>"']/g, ch => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]
));

// Kontaktzeile aus legal/angaben.js: mit E-Mail-Adresse, oder (solange sie fehlt) mit Link zum Impressum
function contactHTML(key) {
    const email = contactEmail();
    if (email) {
        const link = `<a href="mailto:${escapeHTML(email)}">${escapeHTML(email)}</a>`;
        return escapeHTML(t(key)).replace("{contact}", link);
    }
    return escapeHTML(t(`${key}_fallback`)).replace("{link}", `<a href="#/impressum">${t("ui_legal_impressum")}</a>`);
}

function enter(result) {
    saveLogin(result);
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
                    <h1 data-title tabindex="-1"></h1>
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

                        <!-- Schüler-Registrierung auf dem Server geschlossen (STUDENT_REGISTRATION=closed) -->
                        <p class="au-note" data-student-closed tabindex="-1" hidden>${t("ui_auth_student_closed")}</p>

                        <div class="field" data-credentials>
                            <label class="au-label" for="au-name">${t("ui_auth_username")}</label>
                            <input id="au-name" name="name" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false">
                            <p class="au-error" id="au-name-error" data-error-for="name" hidden></p>
                            <!-- nur für Schüler bei der Registrierung: Datensparsamkeit, kein echter Name -->
                            <p class="au-hint au-field-hint" id="au-name-hint" data-name-hint>${t("ui_auth_username_hint")}</p>
                        </div>

                        <div class="field" data-credentials>
                            <label class="au-label" for="au-password">${t("ui_auth_password")}</label>
                            <div class="au-secret">
                                <input id="au-password" name="password" type="password">
                                <button type="button" class="link au-reveal" data-reveal-password aria-controls="au-password" aria-pressed="false">${t("ui_auth_code_show")}</button>
                            </div>
                            <p class="au-error" id="au-password-error" data-error-for="password" hidden></p>
                            <p class="au-hint au-field-hint" id="au-password-hint" data-register-only>${t("ui_auth_password_hint")}</p>
                            <!-- Anmelden: leiser Hinweis, wie man an ein neues Passwort kommt (Zurücksetzen macht das Team) -->
                            <div class="au-forgot" data-login-only>
                                <button type="button" class="link au-forgot-toggle" data-forgot aria-expanded="false" aria-controls="au-forgot-text">${t("ui_auth_forgot")}</button>
                                <div class="au-forgot-text" id="au-forgot-text" hidden>
                                    <p>${escapeHTML(t("ui_auth_forgot_student"))}</p>
                                    <p>${contactHTML("ui_auth_forgot_teacher")}</p>
                                </div>
                            </div>
                        </div>

                        <!-- Lehrkräfte: Code vom City-of-Code-Team (Groß- und Kleinschreibung zählt); Schüler brauchen
                             keinen. Er ist geheim, deshalb verdeckt (per CSS, kein type=password: sonst speichert der
                             Passwortmanager ihn als Passwort des Kontos); "Anzeigen" schaltet um. Verdeckt bleibt er
                             mit Absicht: im Unterricht läuft der Bildschirm oft über den Beamer. -->
                        <div class="au-code au-code-access" data-access-code>
                            <div class="field">
                                <label class="au-label" for="au-access-code">${t("ui_auth_access_code")}</label>
                                <div class="au-secret">
                                    <input id="au-access-code" name="accessCode" class="is-masked" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" aria-describedby="au-access-code-error au-access-code-hint au-access-code-where">
                                    <button type="button" class="link au-reveal" data-reveal aria-controls="au-access-code" aria-pressed="false">${t("ui_auth_code_show")}</button>
                                </div>
                                <p class="au-error" id="au-access-code-error" data-error-for="accessCode" hidden></p>
                            </div>
                            <p class="au-hint" id="au-access-code-hint">${t("ui_auth_access_code_hint")}</p>
                            <p class="au-hint au-hint-tight" id="au-access-code-where">${contactHTML("ui_auth_access_code_where")}</p>
                        </div>

                        <!-- Schüler: Klassencode freiwillig (ohne Code spielt man ohne Klasse), außer der Server
                             verlangt ihn (STUDENT_REGISTRATION=class_code, GET /api/auth/config) -->
                        <div class="au-code" data-class-code>
                            <div class="field">
                                <label class="au-label" for="au-class-code" data-class-code-label>${t("ui_auth_class_code")}</label>
                                <input id="au-class-code" name="classCode" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${t("ui_auth_class_code_placeholder")}" aria-describedby="au-class-code-error au-code-hint">
                                <p class="au-error" id="au-class-code-error" data-error-for="classCode" hidden></p>
                            </div>
                            <p class="au-hint" id="au-code-hint" data-class-code-hint>${t("ui_auth_class_code_hint")}</p>
                        </div>

                        <button type="submit" class="btn btn-primary btn-lg au-submit" data-submit></button>
                        <p class="au-status" role="status" aria-live="polite" tabindex="-1"></p>
                    </form>

                    <p class="au-switch"><span data-switch-text></span> <button type="button" class="link" data-switch></button></p>
                    <nav class="au-legal" aria-label="${t("ui_legal_links")}">${legalLinksHTML()}</nav>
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
    const title = app.querySelector("[data-title]");
    const closedNote = app.querySelector("[data-student-closed]");
    const classCodeField = app.querySelector("[data-class-code]");
    const accessCodeField = app.querySelector("[data-access-code]");
    const nameHint = app.querySelector("[data-name-hint]");
    const passwordHint = app.querySelector("#au-password-hint");
    let mode = sessionStorage.getItem("authTab") === "login" ? "login" : "register";
    // Registrierung für Schüler: "open" (Klassencode freiwillig), "class_code" (Pflicht) oder "closed";
    // bis die Antwort von GET /api/auth/config da ist, gilt "open" (der Server prüft ohnehin selbst)
    let studentRegistration = "open";

    // Meldungen: unter dem Feld (mit aria-invalid) oder unter dem Knopf; das Formular bleibt oben fest stehen
    function clearErrors() {
        status.className = "au-status";
        status.textContent = "";
        form.querySelectorAll("[aria-invalid]").forEach(input => input.removeAttribute("aria-invalid"));
        form.querySelectorAll("[data-error-for]").forEach(element => { element.hidden = true; element.textContent = ""; });
    }

    function errorText(code, fallback) {
        // falscher Klassencode, wenn er Pflicht ist: kein "Feld einfach leer lassen"
        if (code === "class_code_wrong" && studentRegistration === "class_code") return t("ui_auth_err_class_code_wrong_required");
        return (code && AUTH_ERRORS.has(code) && t(`ui_auth_err_${code}`)) || fallback;
    }

    // Meldung unter dem passenden Feld; gibt das Feld zurück oder null, wenn die Meldung unter den Knopf gehört
    function showFieldError(code, text) {
        const name = ERROR_FIELDS[code];
        const input = name && form.elements.namedItem(name);
        if (!input || input.closest("[hidden]")) return null;
        const message = form.querySelector(`[data-error-for="${name}"]`);
        input.setAttribute("aria-invalid", "true");
        message.textContent = text;
        message.hidden = false;
        return input;
    }

    function showStatusError(text) {
        status.className = "au-status error";
        status.textContent = text;
    }

    // Alle Meldungen auf einmal; der Fokus geht auf das erste Feld mit Fehler, sonst auf die Meldung unter dem Knopf
    function showErrors(codes, fallback) {
        let first = null;
        for (const code of codes) {
            const text = errorText(code, fallback);
            const input = showFieldError(code, text);
            if (input) first ??= input;
            else showStatusError(text);
        }
        (first || status).focus();
    }

    // eigene Prüfung statt der Blase des Browsers (die käme in der Sprache des Systems); alle Fehler auf einmal
    function missingFields() {
        const codes = [];
        const name = form.elements.namedItem("name").value.trim();
        const password = form.password.value;
        const register = mode === "register";
        const student = form.role.value === "student";

        if (!name) codes.push("name_missing");
        else if (register && nameInvalid(name)) codes.push("name_invalid");
        else if (register && length(name) < NAME_MIN) codes.push("name_too_short");
        else if (register && length(name) > NAME_MAX) codes.push("name_too_long");

        if (!password) codes.push("password_missing");
        else if (register && length(password) < PASSWORD_MIN) codes.push("password_too_short");
        else if (register && length(password) > PASSWORD_MAX) codes.push("password_too_long");
        else if (register && length(name) >= NAME_MIN && password.toLowerCase().includes(name.toLowerCase())) codes.push("password_contains_name");

        if (register && !student && !form.accessCode.value.trim()) codes.push("access_code_missing");
        if (register && student && studentRegistration === "class_code" && !form.classCode.value.trim()) codes.push("class_code_required");
        return codes;
    }

    // ein angezeigtes Passwort wieder verdecken (beim Absenden und beim Wechsel Anmelden/Registrieren)
    function hidePasswordText() {
        if (form.password.type === "text") revealPassword.click();
    }

    // aria-describedby: die Fehlermeldung immer (leer und versteckt trägt sie nichts zur Beschreibung bei,
    // sobald showFieldError sie füllt, liest der Screenreader sie mit), dazu nur die gerade sichtbaren Hinweise
    function describe(input, errorId, hintIds) {
        const hints = hintIds.filter(id => {
            const element = app.querySelector(`#${id}`);
            return element && !element.closest("[hidden]");
        });
        input.setAttribute("aria-describedby", [errorId, ...hints].join(" "));
    }

    // Anmelden und Registrieren teilen sich ein Formular; nur die Zusatzfelder wechseln
    function showMode(name, { focus = false } = {}) {
        mode = name;
        const register = mode === "register";
        title.textContent = t(register ? "ui_auth_title_register" : "ui_auth_title_login");
        document.title = `${t(register ? "ui_auth_title_register" : "ui_auth_title_login")} – City of Code`;
        app.querySelector("[data-sub]").textContent = t(register ? "ui_auth_sub_register" : "ui_auth_sub_login");
        app.querySelector("[data-submit]").textContent = t(register ? "ui_auth_submit_register" : "ui_auth_submit_login");
        app.querySelector("[data-switch-text]").textContent = t(register ? "ui_auth_have_account" : "ui_auth_no_account");
        app.querySelector("[data-switch]").textContent = t(register ? "ui_login" : "ui_register");
        app.querySelectorAll("[data-register-only]").forEach(element => { element.hidden = !register; });
        app.querySelectorAll("[data-login-only]").forEach(element => { element.hidden = register; });
        form.password.autocomplete = register ? "new-password" : "current-password";
        hidePasswordText();
        setForgotOpen(false);
        updateRole();
        clearErrors();
        sessionStorage.setItem("authTab", mode);
        // Wechsel über den Link darunter: Fokus auf die neue Überschrift, damit Screenreader den Wechsel ansagen
        if (focus) title.focus();
    }

    // Registrierung: Lehrkräfte brauchen den Code vom Team, Schüler keinen (Klassencode freiwillig oder Pflicht)
    function updateRole() {
        const register = mode === "register";
        const student = form.role.value === "student";
        const closed = register && student && studentRegistration === "closed";
        const classCodeRequired = studentRegistration === "class_code";

        accessCodeField.hidden = !(register && !student);
        classCodeField.hidden = !(register && student) || closed;
        closedNote.hidden = !closed;
        app.querySelectorAll("[data-credentials]").forEach(element => { element.hidden = closed; });
        app.querySelector("[data-submit]").hidden = closed;

        // Benutzername: Beispiel und Hinweis passend zur Rolle; beim Anmelden ohne Beispiel
        form.elements.namedItem("name").placeholder = !register ? "" : t(student ? "ui_auth_username_placeholder" : "ui_auth_username_placeholder_teacher");
        nameHint.hidden = !(register && student);

        // Klassencode: Pflicht nur, wenn der Server es so eingestellt hat
        app.querySelector("[data-class-code-label]").textContent = t(classCodeRequired ? "ui_auth_class_code_required" : "ui_auth_class_code");
        app.querySelector("[data-class-code-hint]").textContent = t(classCodeRequired ? "ui_auth_class_code_hint_required" : "ui_auth_class_code_hint");
        if (classCodeRequired) form.classCode.setAttribute("aria-required", "true");
        else form.classCode.removeAttribute("aria-required");

        describe(form.elements.namedItem("name"), "au-name-error", ["au-name-hint"]);
        describe(form.password, "au-password-error", [passwordHint.id]);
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

    // Passwort anzeigen oder verdecken (gleiches Muster wie beim Code, hier über den Typ des Feldes)
    const revealPassword = app.querySelector("[data-reveal-password]");
    revealPassword.addEventListener("click", () => {
        const shown = form.password.type === "password";
        form.password.type = shown ? "text" : "password";
        revealPassword.setAttribute("aria-pressed", String(shown));
        revealPassword.textContent = t(shown ? "ui_auth_code_hide" : "ui_auth_code_show");
    });

    // "Passwort vergessen?" klappt den Hinweis direkt darunter auf
    const forgot = app.querySelector("[data-forgot]");
    const forgotText = app.querySelector("#au-forgot-text");
    function setForgotOpen(open) {
        forgotText.hidden = !open;
        forgot.setAttribute("aria-expanded", String(open));
    }
    forgot.addEventListener("click", () => setForgotOpen(forgotText.hidden));

    app.querySelector("[data-switch]").addEventListener("click", () => showMode(mode === "register" ? "login" : "register", { focus: true }));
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

    // "Als Lehrkraft registrieren" auf der Startseite wählt die Rolle schon vor
    if (sessionStorage.getItem("authRole") === "teacher") form.role.value = "teacher";
    sessionStorage.removeItem("authRole");

    showMode(mode);

    // Einstellung des Servers für die Registrierung von Schülern (Klassencode Pflicht, geschlossen)
    function setStudentRegistration(value) {
        if (!["open", "class_code", "closed"].includes(value) || value === studentRegistration) return;
        studentRegistration = value;
        updateRole();
    }
    api("/auth/config")
        .then(config => {
            if (app.contains(form)) setStudentRegistration(config?.student_registration);
        })
        .catch(() => { /* ohne Antwort bleibt das Formular offen; der Server meldet sich bei der Registrierung */ });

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
        // verdecken vor dem Absenden, damit das Passwort nicht offen auf dem Bildschirm stehen bleibt
        hidePasswordText();
        const data = new FormData(form);
        clearErrors();
        const missing = missingFields();
        if (missing.length) {
            showErrors(missing);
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
            // Server hat die Einstellung geändert, seit die Seite geladen wurde: Formular anpassen
            if (error.code === "class_code_required") setStudentRegistration("class_code");
            if (error.code === "student_registration_closed") {
                setStudentRegistration("closed");
                closedNote.focus();
                return;
            }
            // falsches Passwort: Feld leeren und Fokus dorthin, die Meldung steht unter dem Knopf
            if (error.code === "credentials_wrong") {
                showStatusError(errorText(error.code));
                form.password.value = "";
                form.password.focus();
                return;
            }
            // Fehler mit Kürzel gibt es übersetzt; ohne Antwort des Servers (offline) eine eigene Meldung,
            // sonst der Text des Servers
            showErrors([error.code], error.status ? error.message : t("ui_auth_err_network"));
        } finally {
            button.disabled = false;
            button.removeAttribute("aria-busy");
        }
    });
}
