// Shared topbar: logo, language selector and account menu.
// Used by every screen. The account menu is shown only for a signed-in user.
import "./topbar.css";

import { setLanguage, getLanguage, t } from "../../core/language/language.js";
import { escapeHTML } from "../../core/utilities/html.js";
import { formatDate } from "../../core/utilities/format.js";
import { getSession } from "../../app/auth.js";
import { signOut } from "../authentication/sign-out.js";
import { getSessionProfile, loadAccountProfile } from "./topbar.api.js";

const ICONS = {
    student: "🎓",
    teacher: "👩‍🏫",
    admin: "🛡️"
};

const ROLE_LABEL_KEYS = {
    student: "account_student",
    teacher: "account_teacher",
    admin: "account_admin"
};

function detail(labelKey, value) {
    return `
        <div class="account-detail">
            <span>${t(labelKey)}</span>
            <strong>${value}</strong>
        </div>
    `;
}

function renderRoleDetails(profile) {
    if (profile.isLoading) return detail("account_title", escapeHTML(t("loading")));

    if (profile.role === "student") {
        return [
            detail("account_city", escapeHTML(profile.city_name || t("account_not_set"))),
            detail("account_class", escapeHTML(profile.class_name || t("account_no_class"))),
            detail("account_coins", `🪙 ${escapeHTML(profile.coin_balance)}`)
        ].join("");
    }

    if (profile.role === "teacher") {
        return [
            detail("account_classes", escapeHTML(profile.managed_classes)),
            detail("account_students", escapeHTML(profile.total_students))
        ].join("");
    }

    return "";
}

function renderAccountMenu(profile) {
    if (!profile) return "";

    const roleLabel = t(ROLE_LABEL_KEYS[profile.role]);
    const icon = ICONS[profile.role];
    const name = escapeHTML(profile.username);

    return `
        <div class="account-menu">
            <button
                class="account-button"
                type="button"
                aria-label="${t("account_open")}"
                aria-expanded="false"
            >
                <span class="account-avatar">${icon}</span>

                <span class="account-button-text">
                    <strong>${name}</strong>
                    <small>${roleLabel}</small>
                </span>

                <span class="account-chevron">▼</span>
            </button>

            <section class="account-card" aria-label="${t("account_title")}">
                <div class="account-card-header">
                    <span class="account-avatar account-avatar-large">${icon}</span>

                    <div>
                        <strong>${name}</strong>
                        <small>${roleLabel}</small>
                    </div>
                </div>

                <div class="account-card-details">
                    ${renderRoleDetails(profile)}
                    ${detail("account_created", formatDate(profile.created_at))}
                    ${detail("account_last_active", formatDate(profile.last_active_at))}
                </div>

                <button type="button" class="account-logout" data-logout>
                    ${t("logout")}
                </button>
            </section>
        </div>
    `;
}

function closeMenus(topbar) {
    topbar.querySelectorAll(".language-menu, .account-card").forEach(menu => {
        menu.classList.remove("open");
    });
    topbar.querySelectorAll(".language-button, .account-button").forEach(button => {
        button.setAttribute("aria-expanded", "false");
    });
}

// Document-level listeners are registered once for all topbars,
// instead of once per rendered page.
let globalListenersReady = false;

function ensureGlobalListeners() {
    if (globalListenersReady) return;
    globalListenersReady = true;

    document.addEventListener("click", event => {
        document.querySelectorAll(".topbar").forEach(topbar => {
            if (!topbar.contains(event.target)) closeMenus(topbar);
        });
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            document.querySelectorAll(".topbar").forEach(closeMenus);
        }
    });
}

function toggleMenu(topbar, button, menu) {
    const wasOpen = menu.classList.contains("open");
    closeMenus(topbar);

    if (!wasOpen) {
        menu.classList.add("open");
        button.setAttribute("aria-expanded", "true");
    }
}

export function createTopbar() {
    const topbar = document.createElement("header");
    topbar.className = "topbar";

    const language = getLanguage();
    const session = getSession();
    const profile = getSessionProfile(session);

    topbar.innerHTML = `
        <div class="topbar-left">
            <div class="topbar-logo">
                <img
                    class="logo-icon"
                    src="/assets/registration/logo.png"
                    alt="City of Code logo"
                >

                <span class="logo-text">
                    CITY OF <b>CODE.</b>
                    <span class="logo-de">de</span>
                </span>

                <span class="logo-code">{ }</span>
            </div>
        </div>

        <div class="topbar-right">
            <div class="language-selector">
                <button class="language-button" type="button" aria-expanded="false">
                    ${language === "de" ? "🇩🇪 Deutsch" : "🇬🇧 English"}
                    <span>▼</span>
                </button>

                <div class="language-menu">
                    <button class="language-option" type="button" data-language="de">
                        🇩🇪 Deutsch
                    </button>

                    <button class="language-option" type="button" data-language="en">
                        🇬🇧 English
                    </button>
                </div>
            </div>

            ${renderAccountMenu(profile)}
        </div>
    `;

    ensureGlobalListeners();

    const languageButton = topbar.querySelector(".language-button");
    const languageMenu = topbar.querySelector(".language-menu");

    languageButton.addEventListener("click", () => {
        toggleMenu(topbar, languageButton, languageMenu);
    });

    // Changing the language reloads the page so every screen re-renders its texts.
    topbar.querySelectorAll(".language-option").forEach(option => {
        option.addEventListener("click", () => {
            setLanguage(option.dataset.language);
            window.location.reload();
        });
    });

    // Delegated: the account menu is re-rendered when the profile arrives.
    topbar.addEventListener("click", event => {
        const accountButton = event.target.closest(".account-button");
        if (accountButton) {
            toggleMenu(topbar, accountButton, topbar.querySelector(".account-card"));
            return;
        }

        if (event.target.closest("[data-logout]")) signOut();
    });

    if (session?.token) {
        loadAccountProfile()
            .then(loaded => {
                const menu = topbar.querySelector(".account-menu");
                if (!menu?.isConnected) return;
                const wasOpen = menu.querySelector(".account-card")?.classList.contains("open");
                menu.outerHTML = renderAccountMenu(loaded);
                if (wasOpen) {
                    topbar.querySelector(".account-card").classList.add("open");
                    topbar.querySelector(".account-button").setAttribute("aria-expanded", "true");
                }
            })
            .catch(error => {
                // 401 is handled globally (back to login); otherwise keep the basic card.
                console.warn("Account profile could not be loaded:", error);
            });
    }

    return topbar;
}
