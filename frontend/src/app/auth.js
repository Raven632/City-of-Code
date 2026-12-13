// Authentication state of the current browser session.
//
// The session is stored in localStorage:
//   { token: string, role: "student"|"teacher"|"admin", user: object|null }
//
// The role stored here only decides what the frontend SHOWS. The backend reads
// the role from its database on every request, so editing localStorage gives
// no access to data (see API_INTEGRATION.md, "Authentication").
// A session without a token is not a login and is ignored.

import { STORAGE_KEYS } from "../core/configuration/config.js";

export const ROLES = ["student", "teacher", "admin"];

export function getSession() {
    try {
        const data = localStorage.getItem(STORAGE_KEYS.session);
        const session = data ? JSON.parse(data) : null;
        return session?.token && ROLES.includes(session.role) ? session : null;
    } catch {
        return null;
    }
}

export function saveSession(session) {
    localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(session));
}

// Also forgets cached data of the previous user (school PCs are shared).
export function clearSession() {
    localStorage.removeItem(STORAGE_KEYS.session);
    localStorage.removeItem(STORAGE_KEYS.studentCityCache);
}

// Start a new session after login/registration.
export function startSession(session) {
    clearSession();
    saveSession(session);
}

export function getRole() {
    return getSession()?.role ?? null;
}

export function getToken() {
    return getSession()?.token ?? null;
}

// Build a session from the backend's login/registration response:
//   { access_token, role, user: { id, username, role, class? } }
export function sessionFromAuthResponse(data) {
    const role = data?.user?.role ?? data?.role;
    if (!data?.access_token || !ROLES.includes(role)) {
        throw new Error("Unexpected login response from the server.");
    }
    return { token: data.access_token, role, user: data.user ?? null };
}
