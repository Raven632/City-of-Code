import { setLanguage, getLanguage, t } from "../core/language.js";

/*
 * TODO: Replace MOCK_PROFILES with real API data.
 *
 * Proposed backend endpoints (not confirmed):
 *
 * GET /api/auth/me
 * Returns:
 * {
 *   id, username, role, city_name, coin_balance,
 *   created_at, last_active_at,
 *   class: { id, name, class_code } | null
 * }
 *
 * GET /api/teacher/classes
 * Returns:
 * [{ id, name, class_code, student_count }]
 *
 * TODO: Read the JWT token from the same place used by login
 * and send it using:
 * Authorization: Bearer <token>
 */

const MOCK_PROFILES = {
    student: {
        username: "Max Mustermann",
        role: "student",
        city_name: "Nova City",
        class_name: "12HBFI",
        coin_balance: 250,
        created_at: "2026-09-14T09:30:00",
        last_active_at: "2026-11-24T10:15:00"
    },

    teacher: {
        username: "Anna Schneider",
        role: "teacher",
        managed_classes: 3,
        total_students: 24,
        created_at: "2026-08-20T08:00:00",
        last_active_at: "2026-11-24T09:45:00"
    }
};

const ICONS = {
    student: "🎓",
    teacher: "👩‍🏫"
};

function tr(key, fallback) {
    try {
        return typeof t === "function" ? t(key) : fallback;
    } catch {
        return fallback;
    }
}

function formatDate(value, language) {
    if (!value) return tr("account_never", "Never");

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return value;
    }

    return new Intl.DateTimeFormat(
        language === "de" ? "de-DE" : "en-GB",
        { dateStyle: "medium" }
    ).format(date);
}

function getMockProfile() {
    // TODO: Replace with the authenticated user's API role.
    const role =
        document.body.dataset.role ||
        localStorage.getItem("userRole") ||
        "student";

    return role === "teacher"
        ? { ...MOCK_PROFILES.teacher }
        : { ...MOCK_PROFILES.student };
}

export function createTopbar() {
    const topbar = document.createElement("header");
    topbar.className = "topbar";

    const language = getLanguage();
    const profile = getMockProfile();

    const isTeacher = profile.role === "teacher";

    const roleLabel = isTeacher
        ? tr("account_teacher", "Teacher")
        : tr("account_student", "Student");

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

            <!-- LANGUAGE SELECTOR -->
            <div class="language-selector">
                <button
                    class="language-button"
                    type="button"
                    aria-expanded="false"
                >
                    ${language === "de" ? "🇩🇪 Deutsch" : "🇬🇧 English"}
                    <span>▼</span>
                </button>

                <div class="language-menu">
                    <button
                        class="language-option"
                        type="button"
                        data-language="de"
                    >
                        🇩🇪 Deutsch
                    </button>

                    <button
                        class="language-option"
                        type="button"
                        data-language="en"
                    >
                        🇬🇧 English
                    </button>
                </div>
            </div>

            <!-- ACCOUNT BUTTON -->
            <div class="account-menu">
                <button
                    class="account-button"
                    type="button"
                    aria-label="${tr("account_open", "Open account card")}"
                    aria-expanded="false"
                >
                    <span class="account-avatar">
                        ${ICONS[profile.role]}
                    </span>

                    <span class="account-button-text">
                        <strong>${profile.username}</strong>
                        <small>${roleLabel}</small>
                    </span>

                    <span class="account-chevron">▼</span>
                </button>

                <!-- ACCOUNT CARD -->
                <section
                    class="account-card"
                    aria-label="${tr("account_title", "Account information")}"
                >
                    <div class="account-card-header">
                        <span class="account-avatar account-avatar-large">
                            ${ICONS[profile.role]}
                        </span>

                        <div>
                            <strong>${profile.username}</strong>
                            <small>${roleLabel}</small>
                        </div>
                    </div>

                    <div class="account-card-details">

                        ${
                            isTeacher
                                ? `
                                    <div class="account-detail">
                                        <span>${tr("account_classes", "Managed classes")}</span>
                                        <strong>${profile.managed_classes}</strong>
                                    </div>

                                    <div class="account-detail">
                                        <span>${tr("account_students", "Students")}</span>
                                        <strong>${profile.total_students}</strong>
                                    </div>
                                `
                                : `
                                    <div class="account-detail">
                                        <span>${tr("account_city", "City")}</span>
                                        <strong>
                                            ${profile.city_name || tr("account_not_set", "Not set yet")}
                                        </strong>
                                    </div>

                                    <div class="account-detail">
                                        <span>${tr("account_class", "Class")}</span>
                                        <strong>
                                            ${profile.class_name || tr("account_no_class", "No class assigned")}
                                        </strong>
                                    </div>

                                    <div class="account-detail">
                                        <span>${tr("account_coins", "City Coins")}</span>
                                        <strong>🪙 ${profile.coin_balance}</strong>
                                    </div>
                                `
                        }

                        <div class="account-detail">
                            <span>${tr("account_created", "Member since")}</span>
                            <strong>${formatDate(profile.created_at, language)}</strong>
                        </div>

                        <div class="account-detail">
                            <span>${tr("account_last_active", "Last active")}</span>
                            <strong>${formatDate(profile.last_active_at, language)}</strong>
                        </div>

                    </div>

                    <!-- API TODO -->
                    <div class="account-api-note">
                        <strong>TODO — API integration</strong>

                        <code>GET /api/auth/me</code>

                        ${
                            isTeacher
                                ? `<code>GET /api/teacher/classes</code>`
                                : ""
                        }

                        <small>
                            ${tr(
                                "account_mock_notice",
                                "Demo profile data — not loaded from the server yet."
                            )}
                        </small>
                    </div>
                </section>
            </div>
        </div>
    `;

    const languageButton = topbar.querySelector(".language-button");
    const languageMenu = topbar.querySelector(".language-menu");

    const accountButton = topbar.querySelector(".account-button");
    const accountCard = topbar.querySelector(".account-card");

    // LANGUAGE MENU
    languageButton.addEventListener("click", () => {
        const isOpen = languageMenu.classList.toggle("open");

        languageButton.setAttribute("aria-expanded", String(isOpen));

        accountCard.classList.remove("open");
        accountButton.setAttribute("aria-expanded", "false");
    });

    // LANGUAGE CHANGE
    topbar.querySelectorAll(".language-option").forEach(option => {
        option.addEventListener("click", () => {
            setLanguage(option.dataset.language);
            window.location.reload();
        });
    });

    // ACCOUNT CARD
    accountButton.addEventListener("click", () => {
        const isOpen = accountCard.classList.toggle("open");

        accountButton.setAttribute("aria-expanded", String(isOpen));

        languageMenu.classList.remove("open");
        languageButton.setAttribute("aria-expanded", "false");
    });

    // CLOSE MENUS WHEN CLICKING OUTSIDE
    document.addEventListener("click", event => {
        if (!topbar.contains(event.target)) {
            languageMenu.classList.remove("open");
            accountCard.classList.remove("open");

            languageButton.setAttribute("aria-expanded", "false");
            accountButton.setAttribute("aria-expanded", "false");
        }
    });

    // CLOSE MENUS WITH ESCAPE
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            languageMenu.classList.remove("open");
            accountCard.classList.remove("open");

            languageButton.setAttribute("aria-expanded", "false");
            accountButton.setAttribute("aria-expanded", "false");
        }
    });

    return topbar;
}