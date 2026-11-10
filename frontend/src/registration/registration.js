import { router } from "../core/router.js";
import { createTopbar } from "../components/topbar.js";
import { t } from "../core/language.js";
import "..styles/registration.css";

export function showRegistration(app) {
    app.innerHTML = `
        <div class="auth-page">

            <main class="auth-layout">

                <section class="auth-art">
                    <div class="auth-art-content">
                        <div class="auth-logo-mark">C</div>

                        <span class="auth-eyebrow">
                            ${t("auth_platform")}
                        </span>

                        <h1>${t("city")}</h1>
                        <p>${t("learn")}</p>

                        <div class="auth-feature-list">
                            <div class="auth-feature">
                                <span>01</span>
                                <div>
                                    <strong>${t("auth_feature_one_title")}</strong>
                                    <p>${t("auth_feature_one_desc")}</p>
                                </div>
                            </div>

                            <div class="auth-feature">
                                <span>02</span>
                                <div>
                                    <strong>${t("auth_feature_two_title")}</strong>
                                    <p>${t("auth_feature_two_desc")}</p>
                                </div>
                            </div>

                            <div class="auth-feature">
                                <span>03</span>
                                <div>
                                    <strong>${t("auth_feature_three_title")}</strong>
                                    <p>${t("auth_feature_three_desc")}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                <section class="auth-panel">
                    <div class="auth-box">

                        <div class="auth-header">
                            <span class="auth-eyebrow">
                                ${t("auth_welcome_label")}
                            </span>
                            <h2>${t("welcome")}</h2>
                            <p>${t("auth_account_description")}</p>
                        </div>

                        <div class="auth-tabs">
                            <button class="auth-tab active" data-tab="login" type="button">
                                ${t("login")}
                            </button>

                            <button class="auth-tab" data-tab="register" type="button">
                                ${t("register")}
                            </button>
                        </div>

                        <form class="auth-form login-form">

                            <label>
                                ${t("username")}
                                <input
                                    type="text"
                                    name="name"
                                    placeholder="${t("auth_username_placeholder")}"
                                    autocomplete="username"
                                    required>
                            </label>

                            <label>
                                ${t("password")}
                                <input
                                    type="password"
                                    name="password"
                                    placeholder="${t("auth_password_placeholder")}"
                                    autocomplete="current-password"
                                    required>
                            </label>

                            <button type="submit" class="auth-submit">
                                ${t("login")}
                                <span>→</span>
                            </button>
                        </form>

                        <form class="auth-form register-form" style="display: none;">

                            <label>
                                ${t("username")}
                                <input
                                    type="text"
                                    name="name"
                                    placeholder="${t("auth_username_placeholder")}"
                                    autocomplete="username"
                                    required>
                            </label>

                            <label>
                                ${t("password")}
                                <input
                                    type="password"
                                    name="password"
                                    placeholder="${t("auth_password_placeholder")}"
                                    autocomplete="new-password"
                                    required>
                            </label>

                            <label>
                                ${t("role")}
                                <select name="role" class="role-select">
                                    <option value="student">${t("student")}</option>
                                    <option value="teacher">${t("teacher")}</option>
                                </select>
                            </label>

                            <div class="class-code-field">
                                <label>
                                    ${t("classCode")}
                                    <input
                                        type="text"
                                        name="classCode"
                                        placeholder="${t("auth_class_code_placeholder")}"
                                        required>
                                </label>
                            </div>

                            <div class="access-key-field" style="display: none;">
                                <label>
                                    ${t("accessKey")}
                                    <input
                                        type="text"
                                        name="accessKey"
                                        placeholder="${t("auth_access_key_placeholder")}"
                                        disabled>
                                </label>
                            </div>

                            <button type="submit" class="auth-submit">
                                ${t("register")}
                                <span>→</span>
                            </button>
                        </form>

                        <div class="auth-status" role="status" aria-live="polite"></div>

                        <div class="auth-footer">
                            ${t("auth_footer")}
                        </div>

                    </div>
                </section>

            </main>
        </div>
    `;

    const page = app.querySelector(".auth-page");
    page.prepend(createTopbar("auth"));

    const tabs = app.querySelectorAll(".auth-tab");
    const loginForm = app.querySelector(".login-form");
    const registerForm = app.querySelector(".register-form");
    const roleSelect = app.querySelector(".role-select");
    const classCodeField = app.querySelector(".class-code-field");
    const accessKeyField = app.querySelector(".access-key-field");
    const classCodeInput = registerForm.querySelector('[name="classCode"]');
    const accessKeyInput = registerForm.querySelector('[name="accessKey"]');
    const status = app.querySelector(".auth-status");

    function setStatus(message, type = "info") {
        status.textContent = message;
        status.className = `auth-status ${type}`;
    }

    function switchTab(tabName) {
        tabs.forEach(tab => {
            tab.classList.toggle("active", tab.dataset.tab === tabName);
        });

        loginForm.style.display = tabName === "login" ? "flex" : "none";
        registerForm.style.display = tabName === "register" ? "flex" : "none";

        setStatus("");
    }

    tabs.forEach(tab => {
        tab.addEventListener("click", () => {
            switchTab(tab.dataset.tab);
        });
    });

    function updateRoleFields() {
        const isStudent = roleSelect.value === "student";

        classCodeField.style.display = isStudent ? "block" : "none";
        accessKeyField.style.display = isStudent ? "none" : "block";

        classCodeInput.disabled = !isStudent;
        classCodeInput.required = isStudent;

        accessKeyInput.disabled = isStudent;
        accessKeyInput.required = !isStudent;
    }

    roleSelect.addEventListener("change", updateRoleFields);
    updateRoleFields();

    loginForm.addEventListener("submit", event => {
        event.preventDefault();

        setStatus(t("auth_login_success"), "success");

        // Demo navigation. Connect authentication API here later.
        router.show("student");
    });

    registerForm.addEventListener("submit", event => {
        event.preventDefault();

        const formData = new FormData(registerForm);

        const registration = {
            name: formData.get("name"),
            password: formData.get("password"),
            role: formData.get("role"),
            classCode: formData.get("classCode") || null,
            accessKey: formData.get("accessKey") || null
        };

        // Demo only: do not log passwords in production.
        console.log("Registration data:", {
            ...registration,
            password: "[hidden]"
        });

        setStatus(t("auth_register_success"), "success");

        if (registration.role === "student") {
            router.show("student");
        } else {
            router.show("teacher");
        }
    });
}