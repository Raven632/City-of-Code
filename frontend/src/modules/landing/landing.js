// Public landing page: introduction, learning topics and the way to registration.
import "./landing.css";

import { router } from "../../app/router.js";
import { t } from "../../core/language/language.js";
import { createTopbar } from "../../shared/topbar/topbar.js";

export function showStart(app) {
    app.innerHTML = `
        <div class="start-page">

            <section class="start-section start-hero">

                <div class="start-hero-content">

                    <div class="start-hero-text">
                        <span class="start-eyebrow">
                            ${t("startEyebrow")}
                        </span>

                        <h1>${t("startTitle")}</h1>
                        <h2>${t("startSubtitle")}</h2>

                        <p class="start-description">
                            ${t("startDescription")}
                        </p>

                        <button class="start-button" data-next>
                            ${t("startExplore")}
                            <span>↓</span>
                        </button>
                    </div>

                    <div class="start-hero-image">
                        <img
                            class="start-city-image"
                            src="/assets/start/city.png"
                            alt="City of Code"
                        >
                    </div>

                    <div class="start-hero-scroll">
                        <span></span>
                        ${t("startScroll")}
                    </div>

                </div>

            </section>


            <!-- HOW IT WORKS -->

            <section class="start-section how-section" id="how-it-works">

                <div class="start-card">

                    <div class="start-section-heading">
                        <span class="start-eyebrow">
                            01 / ${t("startProcess")}
                        </span>

                        <h2>${t("howItWorks")}</h2>

                        <p class="section-description">
                            ${t("howItWorksDescription")}
                        </p>
                    </div>

                    <div class="steps">

                        <div class="step">
                            <span class="step-number">01</span>
                            <span class="step-icon">📖</span>
                            <strong>${t("stepUnderstand")}</strong>
                        </div>

                        <div class="step">
                            <span class="step-number">02</span>
                            <span class="step-icon">💻</span>
                            <strong>${t("stepCode")}</strong>
                        </div>

                        <div class="step">
                            <span class="step-number">03</span>
                            <span class="step-icon">⭐</span>
                            <strong>${t("stepUnlock")}</strong>
                        </div>

                        <div class="step">
                            <span class="step-number">04</span>
                            <span class="step-icon">🏙️</span>
                            <strong>${t("stepBuild")}</strong>
                        </div>

                    </div>

                    <p class="start-slogan">
                        ${t("startSlogan")}
                    </p>

                    <button class="start-next-button" data-next>
                        ${t("startContinue")} →
                    </button>

                </div>

            </section>


            <!-- WHAT YOU LEARN -->

            <section class="start-section learn-section">

                <div class="start-card learn-card">

                    <div class="start-section-heading">
                        <span class="start-eyebrow">
                            02 / ${t("startKnowledge")}
                        </span>

                        <h2>${t("whatYouLearn")}</h2>

                        <p class="section-description">
                            ${t("whatYouLearnSubtitle")}
                        </p>
                    </div>

                    <div class="topics">
                        <span>${t("variables")}</span>
                        <span>${t("input")}</span>
                        <span>${t("conditions")}</span>
                        <span>${t("loops")}</span>
                        <span>${t("return")}</span>
                        <span>${t("functions")}</span>
                        <span>${t("lists")}</span>
                        <span>${t("dictionaries")}</span>
                    </div>

                    <div class="learning-blocks">

                        <div class="learning-block">
                            <div class="learning-icon">🐍</div>
                            <h3>${t("pythonBasics")}</h3>
                            <p>${t("pythonBasicsDescription")}</p>
                        </div>

                        <div class="learning-block">
                            <div class="learning-icon">🔄</div>
                            <h3>${t("logicLoops")}</h3>
                            <p>${t("logicLoopsDescription")}</p>
                        </div>

                        <div class="learning-block">
                            <div class="learning-icon">🏙️</div>
                            <h3>${t("buildCity")}</h3>
                            <p>${t("buildCityDescription")}</p>
                        </div>

                    </div>

                    <button class="start-next-button" data-next>
                        ${t("startContinue")} →
                    </button>

                </div>

            </section>


            <!-- REGISTRATION -->

            <section class="start-section registration-transition">

                <div class="registration-card">

                    <span class="start-eyebrow">
                        03 / ${t("startYourJourney")}
                    </span>

                    <h2>${t("readyTitle")}</h2>

                    <p class="section-description">
                        ${t("readyDescription")}
                    </p>

                    <div class="registration-hint">
                        ${t("registrationHint")}
                    </div>

                    <button class="start-register-button">
                        ${t("startGetStarted")} →
                    </button>

                </div>

            </section>

        </div>
    `;

    const page = app.querySelector(".start-page");

    page.prepend(createTopbar());

    return setupStartInteraction(app);
}


function setupStartInteraction(app) {
    const sections = [
        ...app.querySelectorAll(".start-section")
    ];

    const nextButtons = app.querySelectorAll("[data-next]");
    const registerButton = app.querySelector(".start-register-button");

    let currentSection = 0;

    function goNext() {
        if (currentSection < sections.length - 1) {
            currentSection++;

            sections[currentSection].scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        }
    }

    nextButtons.forEach(button => {
        button.addEventListener("click", goNext);
    });

    registerButton.addEventListener("click", () => {
        router.show("registration");
    });

    const handleKey = event => {
        if (
            event.target.closest(".topbar") ||
            ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(event.target.tagName)
        ) {
            return;
        }

        if (event.key === "ArrowDown") {
            event.preventDefault();
            goNext();
        }
    };

    app.addEventListener("keydown", handleKey);

    // The router calls this when leaving the landing page.
    return () => app.removeEventListener("keydown", handleKey);
}