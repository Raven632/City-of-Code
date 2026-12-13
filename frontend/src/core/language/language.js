import { STORAGE_KEYS } from "../configuration/config.js";
import de from "./locales/de.js";
import en from "./locales/en.js";

const languages = { de, en };

let currentLanguage = languages[localStorage.getItem(STORAGE_KEYS.language)]
    ? localStorage.getItem(STORAGE_KEYS.language)
    : "de";

document.documentElement.lang = currentLanguage;

export function getLanguage() {
    return currentLanguage;
}

export function setLanguage(language) {
    if (!languages[language]) return;

    currentLanguage = language;
    localStorage.setItem(STORAGE_KEYS.language, language);
    document.documentElement.lang = language;

    window.dispatchEvent(new CustomEvent("languagechange"));
}

// Translate a key. Falls back to the key itself so missing translations are visible.
export function t(key) {
    return languages[currentLanguage][key] ?? key;
}
