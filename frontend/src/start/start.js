import { createTopbar } from "../components/topbar.js";
import { createIsoCity } from "../components/isoCity.js";
import { t } from "../core/language.js";
import { router } from "../core/router.js";
import { homePage } from "../core/api.js";

export function showStart(app) {
    app.innerHTML = `
        <main class="start">
            <section>
                <span class="start-kicker">${t("cc_start_kicker")}</span>
                <h1>${t("cc_start_title_1")}<br><span>${t("cc_start_title_2")}</span></h1>
                <p class="start-lead">${t("cc_start_lead")}</p>

                <div class="start-actions">
                    ${homePage() === "start"
                        ? `<button type="button" class="btn btn-primary" data-go="register">${t("register")}</button>
                           <button type="button" class="btn" data-go="login">${t("login")}</button>`
                        : `<button type="button" class="btn btn-primary" data-home>${t("cc_continue")} →</button>`}
                </div>

                <ol class="start-steps">
                    <li><b>01</b>${t("cc_step_1")}</li>
                    <li><b>02</b>${t("cc_step_2")}</li>
                    <li><b>03</b>${t("cc_step_3")}</li>
                    <li><b>04</b>${t("cc_step_4")}</li>
                </ol>
            </section>

            <figure class="hero" aria-label="${t("cc_preview")}">
                <div class="hero-art"></div>
                <div class="panel preview-code"><span class="muted"># Mission 05 · Energieversorgung</span>
<span class="k">for</span> haus <span class="k">in</span> <span class="f">range</span>(<span class="s">4</span>):
    <span class="f">print</span>(<span class="s">"Strom an"</span>, haus)

<span class="muted">$ python main.py</span>
<span class="ok">Strom an 0</span>
<span class="ok">Strom an 1</span>
<span class="ok">…</span>
<span class="ok">✓ Stromstation gebaut</span></div>
            </figure>
        </main>
    `;

    app.querySelector(".hero-art").replaceWith(createIsoCity());
    app.prepend(createTopbar("auth"));

    app.querySelector("[data-home]")?.addEventListener("click", () => router.show(homePage()));

    app.querySelectorAll("[data-go]").forEach(button => {
        button.addEventListener("click", () => {
            sessionStorage.setItem("authTab", button.dataset.go);
            router.show("registration");
        });
    });
}
