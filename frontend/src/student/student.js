import { createMonitor } from "../components/monitor.js";
import { createTopbar } from "../components/topbar.js";
import { t } from "../core/language.js";
import "../styles/student.css";

const STUDENT_API_URL = "/api/student";
const CITY_CACHE_KEY = "cityOfCode.studentCity.v1";

const DEFAULT_CITY = {
    name: "City of Code",
    level: 1,
    progress: 0,
    residents: 0,
    coins: 0,
    completedMissions: 0,
    totalMissions: 3
};

function readCityCache() {
    try {
        const saved = localStorage.getItem(CITY_CACHE_KEY);
        return saved ? { ...DEFAULT_CITY, ...JSON.parse(saved) } : { ...DEFAULT_CITY };
    } catch {
        return { ...DEFAULT_CITY };
    }
}

function saveCityCache(city) {
    try {
        localStorage.setItem(CITY_CACHE_KEY, JSON.stringify(city));
    } catch (error) {
        console.warn("Could not cache city data:", error);
    }
}

function authHeaders() {
    const token = localStorage.getItem("token");
    return token ? { Authorization: `Bearer ${token}` } : {};
}

async function loadCityFromBackend() {
    try {
        const response = await fetch(`${STUDENT_API_URL}/city`, {
            method: "GET",
            headers: { "Accept": "application/json", ...authHeaders() }
        });

        if (!response.ok) throw new Error(`City API: ${response.status}`);

        const data = await response.json();
        const city = { ...DEFAULT_CITY, ...data };
        saveCityCache(city);
        return city;
    } catch (error) {
        console.warn("City data could not be loaded; using cached data.", error);
        return null;
    }
}

function renderCityInfo(page, city, tr) {
    const level = String(city.level ?? 1).padStart(2, "0");
    const progress = Math.max(0, Math.min(100, Number(city.progress) || 0));

    page.querySelector("[data-city-name]").textContent = city.name || "City of Code";
    page.querySelector("[data-city-level]").textContent = level;
    page.querySelector("[data-city-progress]").textContent = `${progress}%`;
    page.querySelector("[data-city-progress-fill]").style.width = `${progress}%`;
    page.querySelector("[data-city-residents]").textContent = city.residents ?? 0;
    page.querySelector("[data-city-coins]").textContent = city.coins ?? 0;
    page.querySelector("[data-city-missions]").textContent =
        `${city.completedMissions ?? 0}/${city.totalMissions ?? 3}`;
}

export function showStudent(app) {
    const tr = (key) => t(key) || key;
    app._studentCleanup?.();

    app.innerHTML = `
        <div class="student-page">
            <main class="student-layout">

                <section class="student-city-section">
                    <div class="student-city-info-bar" aria-label="City information">
                        <div class="student-city-info-name">
                            <span class="student-city-info-kicker">${tr("student_world")}</span>
                            <strong data-city-name>City of Code</strong>
                        </div>
                        <div class="student-city-info-item">
                            <span>${tr("student_level")}</span>
                            <strong data-city-level>01</strong>
                        </div>
                        <div class="student-city-info-item">
                            <span>${tr("student_city_progress")}</span>
                            <strong data-city-progress>0%</strong>
                        </div>
                        <div class="student-city-info-item">
                            <span>${tr("student_residents")}</span>
                            <strong data-city-residents>0</strong>
                        </div>
                        <div class="student-city-info-item">
                            <span>${tr("student_coins")}</span>
                            <strong data-city-coins>0</strong>
                        </div>
                        <div class="student-city-info-item">
                            <span>${tr("student_missions")}</span>
                            <strong data-city-missions>0/3</strong>
                        </div>
                    </div>

                    <div class="student-city-progress-line">
                        <div data-city-progress-fill></div>
                    </div>

                    <div class="student-system-message" role="status" aria-live="polite">
                        <span class="student-system-message-icon">i</span>
                        <div>
                            <strong>${tr("student_system_message")}</strong>
                            <p>${tr("student_system_ready")}</p>
                        </div>
                    </div>

                    <div class="student-city-map" id="student-game-container">
                        <div class="student-city-placeholder">
                            <div class="student-city-icon">⌂</div>
                            <h2>City of Code</h2>
                            <p>${tr("student_phaser_placeholder")}</p>
                        </div>
                    </div>
                </section>

                <aside class="student-monitor-section">
                    <div class="student-monitor-heading">
                        <div>
                            <span class="student-eyebrow">${tr("student_workspace")}</span>
                            <h2>${tr("student_computer")}</h2>
                        </div>
                        <span class="student-monitor-indicator"></span>
                    </div>
                    <div class="student-monitor-container"></div>
                </aside>

            </main>
        </div>
    `;

    const page = app.querySelector(".student-page");

    // Keep the existing topbar component unchanged.
    page.prepend(createTopbar("student"));

    let disposed = false;
    let currentLevel = readCityCache().level;

    const refreshCity = () => loadCityFromBackend().then((serverCity) => {
        if (disposed || !serverCity) return;
        currentLevel = serverCity.level;
        renderCityInfo(page, serverCity, tr);
    });

    // shortcut: "Ausführen" schließt das aktuelle Level ab, solange der Server den Code noch nicht prüft
    const completeLevel = async () => {
        const response = await fetch(`${STUDENT_API_URL}/levels/${currentLevel}/complete`, {
            method: "POST",
            headers: authHeaders()
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
        await refreshCity();
        return `Level ${data.level} geschafft! Münzen: ${data.coins}`;
    };

    page.querySelector(".student-monitor-container").appendChild(createMonitor(completeLevel));

    renderCityInfo(page, readCityCache(), tr);
    refreshCity();

    const updateLanguage = () => showStudent(app);
    window.addEventListener("languagechange", updateLanguage);

    const cleanup = () => {
        disposed = true;
        window.removeEventListener("languagechange", updateLanguage);
    };

    app._studentCleanup = cleanup;
    return cleanup;
}
