// Anmeldung nur in sessionStorage: sie gilt in diesem Tab, bis er geschlossen wird (überlebt das Neuladen
// der Seite). Ein neuer Tab muss sich neu anmelden. Aber: Stellt der Browser einen geschlossenen Tab wieder
// her (Strg+Umschalt+T, Sitzung wiederherstellen), kommt sessionStorage mit, und das Token gilt bis zu
// 8 Stunden weiter. An gemeinsam genutzten Schulrechnern deshalb immer abmelden (so steht es auch
// in der Datenschutzerklärung, Abschnitt 7).
// Entwürfe und Einstellungen (Sprache, Ton) bleiben in localStorage.
import { t } from "./language.js";
const TOKEN_KEY = "token";
const ROLE_KEY = "role";
const ROUTE_KEY = "cityOfCode_route";

export const getToken = () => sessionStorage.getItem(TOKEN_KEY);
export const getRole = () => sessionStorage.getItem(ROLE_KEY);
export const setRole = role => sessionStorage.setItem(ROLE_KEY, role);

export function saveLogin({ access_token, role }) {
    sessionStorage.setItem(TOKEN_KEY, access_token);
    sessionStorage.setItem(ROLE_KEY, role);
}

// Ältere Versionen haben Token und Rolle in localStorage gelegt (überlebt das Schließen des Browsers).
// Beim Start einmal entfernen, damit auf Schulrechnern keine alte Anmeldung liegen bleibt.
export function dropLegacyLogin() {
    try {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(ROLE_KEY);
        localStorage.removeItem(ROUTE_KEY);
    } catch { /* Speicher gesperrt: nichts zu entfernen */ }
}

// Fehler ohne JSON vom Server (nginx selbst: Backend startet gerade neu, Anfrage zu groß): ein Kürzel wie
// bei den JSON-Fehlern und ein lesbarer Text statt "HTTP 502"
const STATUS_CODES = { 413: "too_large", 429: "too_many", 500: "server_error", 502: "server_error", 503: "server_error", 504: "server_error" };

// Ein Weg zum Backend: Token mitsenden, Fehlertext des Servers als Error werfen.
export async function api(path, { method = "GET", body, signal } = {}) {
    const token = getToken();

    const response = await fetch(`/api${path}`, {
        method,
        headers: {
            ...(body ? { "Content-Type": "application/json" } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: body ? JSON.stringify(body) : undefined,
        signal
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const fallbackCode = STATUS_CODES[response.status];
        const fallback = fallbackCode ? t(`ui_auth_err_${fallbackCode}`) : `HTTP ${response.status}`;
        const error = new Error(data.error || data.msg || fallback);
        error.status = response.status;
        // festes Kürzel für übersetzbare Fehler (z. B. access_code_wrong), falls der Server eins schickt
        if (typeof data.code === "string") error.code = data.code;
        else if (fallbackCode && !data.error && !data.msg) error.code = fallbackCode;
        throw error;
    }
    return data;
}

// Nur im Browser vergessen (z. B. wenn der Server das Token schon abgelehnt hat)
export function forgetLogin() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(ROLE_KEY);
    sessionStorage.removeItem(ROUTE_KEY);
}

// Abmelden: der Server beendet alle Sitzungen des Kontos (POST /api/auth/logout), danach vergisst der
// Browser das Token. Antwortet der Server nicht innerhalb von 2 Sekunden oder mit einem Fehler,
// wird trotzdem lokal abgemeldet.
export async function logout() {
    if (getToken()) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2000);
        try {
            await api("/auth/logout", { method: "POST", signal: controller.signal });
        } catch { /* offline, abgelaufen oder zu langsam: lokal abmelden reicht dann */ }
        clearTimeout(timer);
    }
    forgetLogin();
}

// Startseite des angemeldeten Kontos, sonst die Landingpage
export function homePage() {
    if (!getToken()) return "start";
    return { teacher: "teacher", student: "student", admin: "admin" }[getRole()] || "start";
}
