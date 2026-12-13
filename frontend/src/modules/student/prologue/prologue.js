// The prologue: Barbara stands on the city map and introduces the game in five
// steps. Map, editor and terminal stay visible and usable. It opens by itself
// on a new student's first visit and can be watched again with the terminal command "prologue".
import "./prologue.css";

import { getSession } from "../../../app/auth.js";
import { escapeHTML } from "../../../core/utilities/html.js";
import { t } from "../../../core/language/language.js";
import { buildingImageUrl } from "../game/building-images.js";

const images = import.meta.glob("./images/*.webp", { eager: true, query: "?url", import: "default" });
const image = name => images[`./images/${name}.webp`];

const STEPS = 5; // barbara-N.webp and prologue_N in the locales

const EXAMPLE = `menge = 8
if menge >= 5:
    gebaeude = "Wohnhaus"
else:
    gebaeude = "Lagerhaus"`;

// Shown above the speech bubble on some screens.
const EXTRAS = {
    4: () => `<pre class="prologue-code">${escapeHTML(EXAMPLE)}</pre>`,
    5: () => `
        <ol class="prologue-way" aria-label="${t("prologue_way")}">
            <li><span aria-hidden="true">💻</span>${t("prologue_way_1")}</li>
            <li><img src="${buildingImageUrl("buergerbuero")}" alt="">${t("prologue_way_2")}</li>
            <li><span aria-hidden="true">📍</span>${t("prologue_way_3")}</li>
        </ol>
    `
};

// Remembered per user in this browser only; the server does not store it.
const seenKey = () => `cityOfCode.prologueSeen.${getSession()?.user?.id ?? "unknown"}`;

export function isPrologueSeen() {
    return localStorage.getItem(seenKey()) !== null;
}

// `page`: the student page; Barbara appears inside its city map.
export function showPrologue(page) {
    const map = page.querySelector("#student-game-container");
    if (!map || map.querySelector(".prologue")) return;

    const element = document.createElement("section");
    element.className = "prologue";
    element.setAttribute("aria-label", t("prologue"));
    let step = 1;

    function render() {
        const last = step === STEPS;
        const name = getSession()?.user?.username ?? "";

        element.innerHTML = `
            <img class="prologue-barbara" src="${image(`barbara-${step}`)}" alt="">
            <div class="prologue-content">
                ${EXTRAS[step]?.() ?? ""}
                <div class="prologue-speech">
                    <p class="prologue-name"><strong>Barbara</strong> ${t("prologue_role")}</p>
                    <p class="prologue-text" aria-live="polite">${escapeHTML(t(`prologue_${step}`).replace("{name}", () => name))}</p>
                    <div class="prologue-buttons">
                        <span class="prologue-step">${step}/${STEPS}</span>
                        ${last ? "" : `<button type="button" data-close>${t("prologue_skip")}</button>`}
                        ${step > 1 ? `<button type="button" data-step="-1">‹ ${t("prologue_back")}</button>` : ""}
                        ${last
                            ? `<button type="button" class="prologue-next" data-close>▶ ${t("prologue_start")}</button>`
                            : `<button type="button" class="prologue-next" data-step="1">${t("prologue_next")} ›</button>`}
                    </div>
                </div>
            </div>
        `;
        element.querySelector(".prologue-next").focus({ preventScroll: true });
    }

    function close() {
        localStorage.setItem(seenKey(), "1");
        element.remove();
    }

    element.addEventListener("click", event => {
        const button = event.target.closest("button");
        if (!button) return;
        if ("close" in button.dataset) return close();
        step += Number(button.dataset.step);
        render();
    });
    element.addEventListener("keydown", event => {
        if (event.key === "Escape") close();
    });

    map.appendChild(element);
    render();
}
