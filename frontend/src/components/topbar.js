import { setLanguage, getLanguage, t } from "../core/language.js";
import { router } from "../core/router.js";
import { api, logout, forgetLogin, homePage, getToken, setRole } from "../core/api.js";

// Schmale Leiste wie ein Spiel-HUD. `center` nimmt seitenabhängige Werte auf (z. B. Level, Münzen).
export function createTopbar(kind = "auth", center = null) {
    const bar = document.createElement("header");
    bar.className = "hud";
    const language = getLanguage();

    bar.innerHTML = `
        <button class="hud-logo" type="button">CITY<span>_</span>OF<span>_</span>CODE</button>
        <div class="hud-center"></div>
        <div class="hud-right">
            <div class="lang-toggle" role="group" aria-label="Sprache">
                <button type="button" data-lang="de" aria-pressed="${language === "de"}">DE</button>
                <button type="button" data-lang="en" aria-pressed="${language === "en"}">EN</button>
            </div>
        </div>
    `;

    if (center) bar.querySelector(".hud-center").append(center);

    bar.querySelector(".hud-logo").addEventListener("click", () => router.show(homePage()));

    bar.querySelectorAll("[data-lang]").forEach(button => {
        button.addEventListener("click", () => {
            setLanguage(button.dataset.lang);
            window.location.reload();
        });
    });

    if (kind !== "auth" && getToken()) {
        const right = bar.querySelector(".hud-right");
        const user = document.createElement("div");
        user.className = "hud-user";
        const out = document.createElement("button");
        out.type = "button";
        out.className = "btn btn-small btn-ghost";
        out.textContent = t("cc_logout");
        out.addEventListener("click", async () => {
            out.disabled = true;
            await logout();
            router.show("start");
        });
        right.prepend(user);
        right.append(out);

        api("/auth/me")
            .then(me => {
                user.innerHTML = `<span></span><small></small>`;
                user.querySelector("span").textContent = me.username;
                user.querySelector("small").textContent = me.role === "teacher" ? t("cc_role_teacher") : t("cc_role_student");
                setRole(me.role);
            })
            .catch(() => {
                // Token abgelaufen oder ungültig: zurück zur Anmeldung
                forgetLogin();
                sessionStorage.setItem("authTab", "login");
                sessionStorage.setItem("authNotice", t("cc_session_expired"));
                router.show("registration");
            });
    }

    return bar;
}
