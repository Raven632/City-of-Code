import de from "../locales/de.js";
import en from "../locales/en.js";
import gameDe from "../locales/game.de.js";
import gameEn from "../locales/game.en.js";
import uiDe from "../locales/ui.de.js";
import uiEn from "../locales/ui.en.js";

// Mehrere Wörterbücher je Sprache: Grundtexte, Spieltexte (Schülerseite), Seiten-Texte (Anmeldung, Lehrkraft)
const languages = {
    de: { ...de, ...gameDe, ...uiDe },
    en: { ...en, ...gameEn, ...uiEn }
};

let currentLanguage =
    localStorage.getItem("language") || "de";

if (!languages[currentLanguage]) currentLanguage = "de";

// Sprache des Dokuments (Vorlesen, Silbentrennung) folgt der gewählten Sprache
document.documentElement.lang = currentLanguage;

export function getLanguage() {
    return currentLanguage;
}

export function setLanguage(language) {
    if (!languages[language]) {
        return;
    }

    currentLanguage = language;
    document.documentElement.lang = language;

    localStorage.setItem(
        "language",
        language
    );

    window.dispatchEvent(
        new CustomEvent("languagechange")
    );
}

export function t(key) {

    return languages[currentLanguage][key]
        ?? languages.de[key]
        ?? key;
}

// Zweisprachige Inhalte aus den Leveldaten: { de: "...", en: "..." } -> Text der aktuellen Sprache
export function tr(value) {
    if (value == null) return "";
    if (typeof value === "string") return value;
    return value[currentLanguage] ?? value.de ?? "";
}
