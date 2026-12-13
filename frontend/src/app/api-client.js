// The ONE place that sends requests to the backend (Flask, /api).
// Module-specific requests live next to their module (…/api/*.api.js) and call apiRequest().
//
// - Sends the JWT as "Authorization: Bearer <token>".
// - Never simulates success: every failure becomes an ApiError with a `code`
//   (backend codes such as "forbidden", or local ones: "network", "timeout",
//   "offline"). apiErrorText() turns it into a translated message.
// - 401 on an authenticated request = session is over (expired, account deleted):
//   the session is cleared and SESSION_ENDED_EVENT is fired (app.js shows the login).

import { API_BASE_URL } from "../core/configuration/config.js";
import { isNotConnected } from "../core/configuration/api-placeholder.js";
import { t } from "../core/language/language.js";
import { getSession, clearSession } from "./auth.js";

export const SESSION_ENDED_EVENT = "cityofcode:session-ended";
const TIMEOUT_MS = 15000;

export class ApiError extends Error {
    constructor(message, { status = 0, code = "request_failed", retryAfter = null } = {}) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.code = code;
        this.retryAfter = retryAfter;
    }
}

export async function apiRequest(path, { method = "GET", body, auth = true, timeoutMs = TIMEOUT_MS } = {}) {
    const session = auth ? getSession() : null;

    if (navigator.onLine === false) {
        throw new ApiError("Browser is offline.", { code: "offline" });
    }

    const headers = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (session?.token) headers.Authorization = `Bearer ${session.token}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response;
    try {
        response = await fetch(`${API_BASE_URL}${path}`, {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: controller.signal
        });
    } catch (error) {
        const code = error?.name === "AbortError" ? "timeout" : "network";
        throw new ApiError(`Request ${method} ${path} failed: ${code}`, { code });
    } finally {
        clearTimeout(timer);
    }

    const data = await response.json().catch(() => null);
    if (response.ok) return data;

    // Flask always answers errors with JSON. A 5xx without JSON comes from the
    // dev proxy / web server when Flask is not reachable.
    let code = data?.code;
    if (!code) code = response.status >= 500 ? "network" : "request_failed";

    if (response.status === 401 && session?.token) {
        clearSession();
        window.dispatchEvent(new CustomEvent(SESSION_ENDED_EVENT, { detail: { code } }));
    }

    throw new ApiError(data?.error || `HTTP ${response.status}`, {
        status: response.status,
        code,
        retryAfter: data?.retry_after ?? null
    });
}

// Translated message for any error thrown by apiRequest() or notConnected().
export function apiErrorText(error, fallbackKey = "requestFailed") {
    if (isNotConnected(error)) return t("backend_not_connected");

    if (error instanceof ApiError) {
        const key = `api_error_${error.code}`;
        const text = t(key);
        if (text !== key) {
            const minutes = Math.max(1, Math.ceil((error.retryAfter ?? 60) / 60));
            return text.replace("{minutes}", minutes);
        }
        if (error.status) return error.message;
    }

    return t(fallbackKey);
}
