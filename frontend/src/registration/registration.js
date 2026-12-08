import { router } from "../core/router.js";
import { createTopbar } from "../components/topbar.js";
import { createIsoCity, BUILD_SITE } from "../components/isoCity.js";
import { t } from "../core/language.js";
import { api, homePage } from "../core/api.js";

function enter(result) {
    localStorage.setItem("token", result.access_token);
    localStorage.setItem("role", result.role);
    router.show(homePage());
}

export function showRegistration(app) {
    app.innerHTML = `
        <main class="auth">
            <div class="auth-wrap panel">
            <section class="auth-card">
                <h1 data-title></h1>

                <div class="tabs" role="tablist">
                    <button type="button" role="tab" data-tab="login">${t("login")}</button>
                    <button type="button" role="tab" data-tab="register">${t("register")}</button>
                </div>

                <form class="login-form">
                    <label class="field">${t("username")}
                        <input name="name" autocomplete="username" required>
                    </label>
                    <label class="field">${t("password")}
                        <input name="password" type="password" autocomplete="current-password" required>
                    </label>
                    <button type="submit" class="btn btn-primary">${t("login")}</button>
                </form>

                <form class="register-form">
                    <div class="segmented" role="radiogroup" aria-label="${t("cc_role")}">
                        <label><input type="radio" name="role" value="student" checked>${t("cc_role_student")}</label>
                        <label><input type="radio" name="role" value="teacher">${t("cc_role_teacher")}</label>
                    </div>
                    <label class="field">${t("username")}
                        <input name="name" autocomplete="username" required>
                        <span class="hint">${t("cc_username_hint")}</span>
                    </label>
                    <label class="field">${t("password")}
                        <input name="password" type="password" autocomplete="new-password" required>
                    </label>
                    <label class="field class-code-field">${t("classCode")}
                        <input name="classCode" class="mono" autocomplete="off" placeholder="z. B. K7M2QX">
                        <span class="hint">${t("cc_class_code_hint")}</span>
                    </label>
                    <button type="submit" class="btn btn-primary">${t("cc_create_account")}</button>
                </form>

                <p class="status" role="status" aria-live="polite"></p>
            </section>
            <div class="auth-art"></div>
            </div>
        </main>
    `;

    app.querySelector(".auth-art").append(createIsoCity(BUILD_SITE));
    app.prepend(createTopbar("auth"));

    const forms = { login: app.querySelector(".login-form"), register: app.querySelector(".register-form") };
    const status = app.querySelector(".status");
    const classCodeField = app.querySelector(".class-code-field");
    const classCodeInput = classCodeField.querySelector("input");

    const showTab = name => {
        app.querySelectorAll("[data-tab]").forEach(tab => tab.setAttribute("aria-selected", String(tab.dataset.tab === name)));
        forms.login.hidden = name !== "login";
        forms.register.hidden = name !== "register";
        app.querySelector("[data-title]").textContent = name === "login" ? t("cc_login_title") : t("cc_register_title");
        status.textContent = "";
    };

    const updateRole = () => {
        const isStudent = forms.register.role.value === "student";
        classCodeField.hidden = !isStudent;
        classCodeInput.required = isStudent;
    };

    app.querySelectorAll("[data-tab]").forEach(tab => tab.addEventListener("click", () => showTab(tab.dataset.tab)));
    forms.register.addEventListener("change", updateRole);
    showTab(sessionStorage.getItem("authTab") || "register");
    updateRole();
    status.textContent = sessionStorage.getItem("authNotice") || "";
    sessionStorage.removeItem("authNotice");

    const submit = (form, request) => form.addEventListener("submit", async event => {
        event.preventDefault();
        const button = form.querySelector("[type=submit]");
        button.disabled = true;
        status.className = "status";
        status.textContent = "";
        try {
            enter(await request(new FormData(form)));
        } catch (error) {
            status.className = "status error";
            status.textContent = error.message;
        } finally {
            button.disabled = false;
        }
    });

    submit(forms.login, data => api("/auth/login", {
        method: "POST",
        body: { name: data.get("name"), password: data.get("password") }
    }));

    submit(forms.register, data => api("/auth/register", {
        method: "POST",
        body: {
            name: data.get("name"),
            password: data.get("password"),
            role: data.get("role"),
            class_code: data.get("role") === "student" ? data.get("classCode").trim().toUpperCase() : null
        }
    }));
}
