// Login and registration screens, plus the welcome screen shown after registration.
import "./authentication.css";

import { router } from "../../app/router.js";
import { startSession, sessionFromAuthResponse } from "../../app/auth.js";
import { apiErrorText } from "../../app/api-client.js";
import { homeRouteFor } from "../../app/permissions.js";
import { STORAGE_KEYS } from "../../core/configuration/config.js";
import { t } from "../../core/language/language.js";
import { createTopbar } from "../topbar/topbar.js";
import * as authApi from "./authentication.api.js";

const ASSETS = "/assets/registration/";

// Same rules as the backend (backend/api/auth.py); checked here first so the
// user gets an answer without a request. The backend checks again.
const USERNAME_PATTERN = /^[\p{L}\p{N}_.\-]{3,30}$/u;
const PASSWORD_MIN = 6;
const PASSWORD_MAX = 128;

function validateCredentials(name, password) {
    if (!USERNAME_PATTERN.test(name)) return t("api_error_invalid_username");
    if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) return t("api_error_invalid_password");
    return "";
}

// Why the previous session ended (set by app.js after a 401), shown once.
function takeSessionNotice() {
    const code = sessionStorage.getItem(STORAGE_KEYS.authNotice);
    sessionStorage.removeItem(STORAGE_KEYS.authNotice);
    if (!code) return "";
    const key = `api_error_${code}`;
    return t(key) === key ? t("api_error_session_invalid") : t(key);
}

export function showAuthentication(app) {

    app.innerHTML = `
        <div class="auth-page">
            <div class="auth-screen auth-screen-form">
                <main class="auth-layout">
                    <section class="auth-panel">
                        <div class="auth-box">
                            <div class="auth-header">
                                <span class="auth-eyebrow">${t("auth_welcome_label")}</span>
                                <h1 data-auth-title>${t("register")}</h1>
                                <p data-auth-description>${t("auth_account_description")}</p>
                            </div>

                            <div class="auth-tabs" role="tablist">
                                <button class="auth-tab" data-tab="login" type="button">${t("login")}</button>
                                <button class="auth-tab active" data-tab="register" type="button">${t("register")}</button>
                            </div>

                            <form class="auth-form login-form" style="display:none;">
                                <label>
                                    ${t("username")}
                                    <input type="text" name="name"
                                        placeholder="${t("auth_username_placeholder")}"
                                        autocomplete="username" required>
                                </label>
                                <label>
                                    ${t("password")}
                                    <input type="password" name="password"
                                        placeholder="${t("auth_password_placeholder")}"
                                        autocomplete="current-password" required>
                                </label>
                                <button type="submit" class="auth-submit">
                                    ${t("login")} <span aria-hidden="true">→</span>
                                </button>
                            </form>

                            <form class="auth-form register-form">
                                <label>
                                    ${t("username")}
                                    <input type="text" name="name"
                                        placeholder="${t("auth_username_placeholder")}"
                                        autocomplete="username" required>
                                </label>
                                <p class="auth-field-hint">${t("auth_username_hint")}</p>

                                <label>
                                    ${t("password")}
                                    <input type="password" name="password"
                                        placeholder="${t("auth_password_placeholder")}"
                                        autocomplete="new-password" required>
                                </label>

                                <fieldset class="role-picker">
                                    <legend class="sr-only">${t("role")}</legend>

                                    <label class="role-card selected" data-role-card="student">
                                        <img
                                            class="role-illustration"
                                            src="/assets/registration/student_logo.png"
                                            alt="${t("student")}"
                                        >
                                        <strong>${t("student")}</strong>
                                        <span class="role-description">
                                            <input type="radio" name="role" value="student" checked>
                                            <span>${t("auth_student_role_desc")}</span>
                                        </span>
                                    </label>

                                    <label class="role-card" data-role-card="teacher">
                                        <img
                                            class="role-illustration"
                                            src="/assets/registration/lehrer_logo.png"
                                            alt="${t("teacher")}"
                                        >
                                        <strong>${t("teacher")}</strong>
                                        <span class="role-description">
                                            <input type="radio" name="role" value="teacher">
                                            <span>${t("auth_teacher_role_desc")}</span>
                                        </span>
                                    </label>
                                </fieldset>

                                <div class="class-code-field">
                                    <label>
                                        ${t("classCode")}
                                        <input type="text" name="classCode"
                                            placeholder="${t("auth_class_code_placeholder")}" required>
                                    </label>
                                    <p class="auth-field-hint">${t("auth_class_code_hint")}</p>
                                </div>

                                <div class="access-key-field" hidden>
                                    <label>
                                        ${t("accessKey")}
                                        <input type="password" name="accessKey"
                                            placeholder="${t("auth_access_key_placeholder")}"
                                        autocomplete="off" disabled>
                                    </label>
                                </div>

                                <button type="submit" class="auth-submit">
                                    ${t("register")} <span aria-hidden="true">→</span>
                                </button>
                            </form>

                            <div class="auth-status" role="status" aria-live="polite"></div>
                            <div class="auth-footer">
                                <button class="auth-switch-link" type="button" data-switch-tab="login">
                                    ${t("auth_have_account")}
                                </button>
                            </div>
                        </div>
                    </section>

                    <section class="auth-art" aria-label="${t("city")}">
                        <img class="auth-art-image" src="${ASSETS}reg_picture.png" alt="${t("auth_registration_art_alt")}">
                    </section>
                </main>
            </div>

            <section class="welcome-screen" hidden>
                <div class="welcome-background" role="img" aria-label="${t("auth_welcome_art_alt")}"></div>
                <div class="welcome-shade"></div>

                <div class="welcome-content">
                    <div class="welcome-character">
                        <img src="${ASSETS}Barbara.png" alt="${t("auth_barbara_alt")}">
                        <div class="welcome-character-caption">
                            <strong>${t("auth_barbara_name")}</strong>
                            <span>${t("auth_barbara_role")}</span>
                        </div>
                    </div>

                    <div class="welcome-main">
                        <img class="welcome-big-logo" src="${ASSETS}big_logo.png" alt="City of Code">
                        <p class="welcome-tagline">${t("auth_welcome_tagline")}</p>
                        <h1>${t("auth_welcome_title")}</h1>
                        <p class="welcome-description">${t("auth_welcome_description")}</p>
                        <button type="button" class="welcome-start-button">
                            <span aria-hidden="true">▶</span>
                            ${t("auth_start_game")}
                        </button>
                        <button type="button" class="welcome-tutorial-button">
                            ${t("auth_tutorial")}
                        </button>
                    </div>

                    <div class="welcome-note welcome-note-one">${t("auth_welcome_note")}</div>
                    <div class="welcome-note welcome-note-two">${t("auth_welcome_note_two")}</div>
                </div>

                <div class="welcome-features">
                    <article>
                        <span class="welcome-feature-icon">◆</span>
                        <div><strong>${t("auth_feature_one_title")}</strong><p>${t("auth_feature_one_desc")}</p></div>
                    </article>
                    <article>
                        <span class="welcome-feature-icon">▦</span>
                        <div><strong>${t("auth_feature_two_title")}</strong><p>${t("auth_feature_two_desc")}</p></div>
                    </article>
                    <article>
                        <span class="welcome-feature-icon">★</span>
                        <div><strong>${t("auth_feature_three_title")}</strong><p>${t("auth_feature_three_desc")}</p></div>
                    </article>
                </div>

                <footer class="welcome-footer">
                    <img src="${ASSETS}logo.png" alt="City of Code">
                    <span>${t("auth_project_footer")}</span>
                    <nav aria-label="${t("auth_footer_navigation")}">
                        <a href="#" data-static-link>${t("auth_imprint")}</a>
                        <a href="#" data-static-link>${t("auth_privacy")}</a>
                        <a href="#" data-static-link>${t("auth_help")}</a>
                    </nav>
                    <span class="welcome-powered">${t("auth_powered_by")}</span>
                </footer>
            </section>
        </div>
    `;

    const page = app.querySelector(".auth-page");
    page.prepend(createTopbar());

    const formScreen = app.querySelector(".auth-screen-form");
    const welcomeScreen = app.querySelector(".welcome-screen");
    const tabs = app.querySelectorAll(".auth-tab");
    const loginForm = app.querySelector(".login-form");
    const registerForm = app.querySelector(".register-form");
    const roleInputs = registerForm.querySelectorAll('input[name="role"]');
    const classCodeField = registerForm.querySelector(".class-code-field");
    const accessKeyField = registerForm.querySelector(".access-key-field");
    const classCodeInput = registerForm.querySelector('[name="classCode"]');
    const accessKeyInput = registerForm.querySelector('[name="accessKey"]');
    const status = app.querySelector(".auth-status");

    function setStatus(message, type = "") {
        status.textContent = message;
        status.className = `auth-status ${type}`.trim();
    }

    function switchTab(tabName) {
        tabs.forEach(tab => {
            const active = tab.dataset.tab === tabName;
            tab.classList.toggle("active", active);
            tab.setAttribute("aria-selected", String(active));
        });

        loginForm.style.display = tabName === "login" ? "flex" : "none";
        registerForm.style.display = tabName === "register" ? "flex" : "none";
        app.querySelector("[data-auth-title]").textContent =
            tabName === "login" ? t("login") : t("register");
        app.querySelector("[data-auth-description]").textContent =
            tabName === "login" ? t("auth_login_description") : t("auth_register_description");
        setStatus("");
    }

    tabs.forEach(tab => tab.addEventListener("click", () => switchTab(tab.dataset.tab)));
    app.querySelector("[data-switch-tab]").addEventListener("click", () => switchTab("login"));

    function updateRoleFields() {
        const selectedRole = registerForm.querySelector('input[name="role"]:checked').value;
        const isStudent = selectedRole === "student";

        app.querySelectorAll("[data-role-card]").forEach(card => {
            card.classList.toggle("selected", card.dataset.roleCard === selectedRole);
        });

        classCodeField.hidden = !isStudent;
        accessKeyField.hidden = isStudent;
        classCodeInput.disabled = !isStudent;
        classCodeInput.required = isStudent;
        accessKeyInput.disabled = isStudent;
        accessKeyInput.required = !isStudent;
    }

    roleInputs.forEach(input => input.addEventListener("change", updateRoleFields));
    updateRoleFields();

    const notice = takeSessionNotice();
    if (notice) {
        switchTab("login");
        setStatus(notice, "error");
    }

    // Only one login/registration request at a time (double click, Enter + click).
    let busy = false;
    const submitButtons = app.querySelectorAll('.auth-form button[type="submit"]');

    function setBusy(value) {
        busy = value;
        submitButtons.forEach(button => { button.disabled = value; });
        tabs.forEach(tab => { tab.disabled = value; });
    }

    loginForm.addEventListener("submit", async event => {
        event.preventDefault();
        if (busy) return;

        const formData = new FormData(loginForm);
        const name = String(formData.get("name") ?? "").trim();
        const password = String(formData.get("password") ?? "");
        if (!name || !password) {
            setStatus(t("api_error_missing_fields"), "error");
            return;
        }

        setBusy(true);
        setStatus(t("loading"));

        try {
            const result = await authApi.login({ name, password });
            const session = sessionFromAuthResponse(result);
            startSession(session);
            router.show(homeRouteFor(session.role));
        } catch (error) {
            setStatus(apiErrorText(error, "auth_login_error"), "error");
            setBusy(false);
        }
    });

    registerForm.addEventListener("submit", async event => {
        event.preventDefault();
        if (busy) return;

        const formData = new FormData(registerForm);
        const role = formData.get("role");
        const name = String(formData.get("name") ?? "").trim();
        const password = String(formData.get("password") ?? "");
        const classCode = String(formData.get("classCode") ?? "").trim();
        const accessKey = String(formData.get("accessKey") ?? "").trim();

        const invalid = validateCredentials(name, password)
            || (role === "student" && !classCode ? t("api_error_class_code_invalid") : "")
            || (role === "teacher" && !accessKey ? t("api_error_teacher_key_invalid") : "");
        if (invalid) {
            setStatus(invalid, "error");
            return;
        }

        setBusy(true);
        setStatus(t("loading"));

        try {
            const result = await authApi.register({
                name,
                password,
                role,
                class_code: role === "student" ? classCode : null,
                access_key: role === "teacher" ? accessKey : null
            });

            const session = sessionFromAuthResponse(result);
            startSession(session);
            setStatus("");

            // The welcome page is shown only after the backend accepts registration.
            formScreen.hidden = true;
            welcomeScreen.hidden = false;
            page.classList.add("is-welcome");

            const goHome = () => router.show(homeRouteFor(session.role));
            app.querySelector(".welcome-start-button").addEventListener("click", goHome, { once: true });
            app.querySelector(".welcome-tutorial-button").addEventListener("click", goHome, { once: true });
        } catch (error) {
            setStatus(apiErrorText(error, "auth_register_error"), "error");
            setBusy(false);
        }
    });

    app.querySelectorAll("[data-static-link]").forEach(link => {
        link.addEventListener("click", event => event.preventDefault());
    });
}
