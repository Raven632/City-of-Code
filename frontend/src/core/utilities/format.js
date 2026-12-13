import { getLanguage, t } from "../language/language.js";

// Format an ISO date string for display in the current language.
export function formatDate(value) {
    if (!value) return t("account_never");

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;

    return new Intl.DateTimeFormat(
        getLanguage() === "de" ? "de-DE" : "en-GB",
        { dateStyle: "medium" }
    ).format(date);
}
