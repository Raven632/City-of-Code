import { createMonitor } from "../components/monitor.js";
import { createTopbar } from "../components/topbar.js";
import { t } from "../core/language.js";
import "..styles/student.css";

export function showStudent(app) {
    const tr = (key) => t(key) || key;
    app._studentCleanup?.();

    app.innerHTML = `
        <div class="student-page">

            <main class="student-layout">

                <section class="student-city-section">

                    <header class="student-section-header">
                        <div>
                            <span class="student-eyebrow">
                                ${tr("student_world")}
                            </span>
                            <h1>${tr("student_my_city")}</h1>
                            <p>${tr("student_city_description")}</p>
                        </div>

                        <div class="student-level">
                            <span>${tr("student_level")}</span>
                            <strong>01</strong>
                        </div>
                    </header>

                    <div class="student-progress-card">
                        <div class="student-progress-info">
                            <div>
                                <span>${tr("student_city_progress")}</span>
                                <strong>0%</strong>
                            </div>
                            <span>${tr("student_next_level")}</span>
                        </div>

                        <div class="student-progress-track">
                            <div class="student-progress-fill"></div>
                        </div>
                    </div>

                    <div class="student-city-card">

                        <div class="student-city-toolbar">
                            <div class="student-city-status">
                                <span class="student-status-dot"></span>
                                ${tr("student_city_online")}
                            </div>

                            <span class="student-city-name">
                                City of Code
                            </span>
                        </div>

                        <div
                            class="student-city-map"
                            id="student-game-container"
                        >
                            <div class="student-city-placeholder">
                                <div class="student-city-icon">⌂</div>
                                <h2>City of Code</h2>
                                <p>${tr("student_phaser_placeholder")}</p>
                            </div>
                        </div>

                        <div class="student-city-footer">
                            <span>${tr("student_city_hint")}</span>
                            <span>● ${tr("student_connection_ready")}</span>
                        </div>

                    </div>

                    <section class="student-quests">
                        <div class="student-quests-header">
                            <div>
                                <span class="student-eyebrow">
                                    ${tr("student_learning")}
                                </span>
                                <h2>${tr("student_quests")}</h2>
                            </div>

                            <span class="student-quest-count">0 / 3</span>
                        </div>

                        <div class="student-quest-list">

                            <article class="student-quest-card">
                                <div class="student-quest-number">01</div>
                                <div>
                                    <h3>${tr("student_quest_first_title")}</h3>
                                    <p>${tr("student_quest_first_desc")}</p>
                                </div>
                                <span class="student-quest-status">
                                    ${tr("student_quest_locked")}
                                </span>
                            </article>

                            <article class="student-quest-card">
                                <div class="student-quest-number">02</div>
                                <div>
                                    <h3>${tr("student_quest_second_title")}</h3>
                                    <p>${tr("student_quest_second_desc")}</p>
                                </div>
                                <span class="student-quest-status">
                                    ${tr("student_quest_locked")}
                                </span>
                            </article>

                            <article class="student-quest-card">
                                <div class="student-quest-number">03</div>
                                <div>
                                    <h3>${tr("student_quest_third_title")}</h3>
                                    <p>${tr("student_quest_third_desc")}</p>
                                </div>
                                <span class="student-quest-status">
                                    ${tr("student_quest_locked")}
                                </span>
                            </article>

                        </div>
                    </section>

                </section>

                <aside class="student-monitor-section">
                    <div class="student-monitor-heading">
                        <div>
                            <span class="student-eyebrow">
                                ${tr("student_workspace")}
                            </span>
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

    page.prepend(createTopbar("student"));

    const monitorContainer = page.querySelector(
        ".student-monitor-container"
    );

    monitorContainer.appendChild(createMonitor());

    // Update translated text when the language changes.
    const updateLanguage = () => showStudent(app);

    window.addEventListener("languagechange", updateLanguage);

    const cleanup = () => {
        window.removeEventListener("languagechange", updateLanguage);
    };

    app._studentCleanup = cleanup;

    return cleanup;
}   