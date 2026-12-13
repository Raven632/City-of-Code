// Student profile summary: city name, level, progress, residents, coins, missions.
// Rendered as the info bar above the city.
//
// Data: GET /api/student/city. Until it answers (or if the network is down)
// the bar shows the last cached values of THIS user (cache is cleared on
// logout/login) or the starting values of a new city below.
import "./profile.css";

import { STORAGE_KEYS } from "../../../core/configuration/config.js";
import { isNotConnected } from "../../../core/configuration/api-placeholder.js";
import { t } from "../../../core/language/language.js";
import { loadStudentProfile } from "../api/student.api.js";

const DEFAULT_PROFILE = {
    name: "City of Code",
    level: 1,
    progress: 0,
    residents: 0,
    coins: 0,
    completedMissions: 0,
    totalMissions: 3
};

function readCachedProfile() {
    try {
        const saved = localStorage.getItem(STORAGE_KEYS.studentCityCache);
        return saved ? { ...DEFAULT_PROFILE, ...JSON.parse(saved) } : { ...DEFAULT_PROFILE };
    } catch {
        return { ...DEFAULT_PROFILE };
    }
}

function cacheProfile(profile) {
    try {
        localStorage.setItem(STORAGE_KEYS.studentCityCache, JSON.stringify(profile));
    } catch (error) {
        console.warn("Could not cache student profile:", error);
    }
}

export function renderProfileBar() {
    return `
        <div class="student-city-info-bar" aria-label="City information">
            <div class="student-city-info-name">
                <span class="student-city-info-kicker">${t("student_world")}</span>
                <strong data-city-name>City of Code</strong>
            </div>
            <div class="student-city-info-item">
                <span>${t("student_level")}</span>
                <strong data-city-level>01</strong>
            </div>
            <div class="student-city-info-item">
                <span>${t("student_city_progress")}</span>
                <strong data-city-progress>0%</strong>
            </div>
            <div class="student-city-info-item">
                <span>${t("student_residents")}</span>
                <strong data-city-residents>0</strong>
            </div>
            <div class="student-city-info-item">
                <span>${t("student_coins")}</span>
                <strong data-city-coins>0</strong>
            </div>
            <div class="student-city-info-item">
                <span>${t("student_missions")}</span>
                <strong data-city-missions>0/3</strong>
            </div>
        </div>

        <div class="student-city-progress-line">
            <div data-city-progress-fill></div>
        </div>
    `;
}

function fillProfileBar(root, profile) {
    const level = String(profile.level ?? 1).padStart(2, "0");
    const progress = Math.max(0, Math.min(100, Number(profile.progress) || 0));

    root.querySelector("[data-city-name]").textContent = profile.name || "City of Code";
    root.querySelector("[data-city-level]").textContent = level;
    root.querySelector("[data-city-progress]").textContent = `${progress}%`;
    root.querySelector("[data-city-progress-fill]").style.width = `${progress}%`;
    root.querySelector("[data-city-residents]").textContent = profile.residents ?? 0;
    root.querySelector("[data-city-coins]").textContent = profile.coins ?? 0;
    root.querySelector("[data-city-missions]").textContent =
        `${profile.completedMissions ?? 0}/${profile.totalMissions ?? 3}`;
}

// Fill the bar from cache immediately, then from the backend once connected.
// Returns { reload(), destroy() }; after destroy() late responses are ignored.
// onLoad(profile) gets only values from the server, never cached ones.
export function initProfileBar(root, { onLoad, onError } = {}) {
    fillProfileBar(root, readCachedProfile());

    let disposed = false;

    const reload = () => loadStudentProfile()
        .then(data => {
            const profile = { ...DEFAULT_PROFILE, ...data };
            cacheProfile(profile);
            if (disposed) return;
            fillProfileBar(root, profile);
            onLoad?.(profile);
        })
        .catch(error => {
            if (!isNotConnected(error)) {
                console.warn("Student profile could not be loaded; using cached data.", error);
            }
            if (!disposed) onError?.(error);
        });

    reload();

    return {
        reload,
        destroy() {
            disposed = true;
        }
    };
}
