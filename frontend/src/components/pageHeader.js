// Kopfzeile der Seiten neben Startseite und Spiel (Anmeldung, Video, Impressum, Datenschutz):
// Logo und "Zur Startseite" führen zur Startseite, dazwischen der Sprachumschalter.
// Die Stile stehen in auth.css (.ui-auth .au-header), die Seite braucht also die Klasse "ui-auth".
import { router } from "../core/router.js";
import { t, getLanguage, setLanguage } from "../core/language.js";
import { brandHTML } from "./logo.js";
import { ICONS } from "./icons.js";
import "../styles/auth.css";

export function pageHeaderHTML() {
    const language = getLanguage();
    return `
        <header class="au-header">
            <div class="au-header-inner">
                ${brandHTML("button")}
                <div class="au-header-right">
                    <div class="lang-switch" role="group" aria-label="${t("ui_language")}">
                        <button type="button" data-lang="de" aria-pressed="${language === "de"}">DE</button>
                        <button type="button" data-lang="en" aria-pressed="${language === "en"}">EN</button>
                    </div>
                    <button type="button" class="btn btn-sm au-back" data-start aria-label="${t("ui_home")}">${ICONS.arrowLeft}<span>${t("ui_home")}</span></button>
                </div>
            </div>
        </header>`;
}

export function bindPageHeader(container) {
    container.querySelectorAll("[data-start], [data-brand]").forEach(button => {
        button.addEventListener("click", () => router.show("start"));
    });
    container.querySelectorAll("[data-lang]").forEach(button => {
        button.addEventListener("click", () => {
            setLanguage(button.dataset.lang);
            location.reload();
        });
    });
}
