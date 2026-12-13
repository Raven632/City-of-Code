// Application entry point: global styles, routes and startup.
import "../shared/styles/base.css";

import { STORAGE_KEYS } from "../core/configuration/config.js";
import { router } from "./router.js";
import { getRole, getSession, saveSession } from "./auth.js";
import { SESSION_ENDED_EVENT } from "./api-client.js";
import { canAccessRoute, homeRouteFor } from "./permissions.js";
import { loadCurrentUser } from "../shared/authentication/authentication.api.js";

import { showStart } from "../modules/landing/landing.js";
import { showAuthentication } from "../shared/authentication/authentication.js";
import { showStudent } from "../modules/student/student.js";
import { showManagement } from "../modules/management/management.js";

const routes = {
    start: showStart,
    registration: showAuthentication,
    student: showStudent,
    management: showManagement
};

// Any request answered with 401 (token expired, account deleted, invalid token)
// ends the session: back to the login screen with a short explanation.
window.addEventListener(SESSION_ENDED_EVENT, event => {
    sessionStorage.setItem(STORAGE_KEYS.authNotice, event.detail?.code || "session_invalid");
    router.show("registration");
});

// Ask the backend who is signed in. The role from the server replaces the
// stored one, so a role edited in localStorage is corrected at once.
// Network errors keep the session (the next request will try again).
async function verifySession() {
    const session = getSession();
    if (!session?.token) return;

    try {
        const user = await loadCurrentUser();
        const current = getSession();
        if (current?.token !== session.token) return;

        saveSession({
            ...current,
            role: user.role,
            user: { id: user.id, username: user.username, role: user.role, class: user.class ?? null }
        });

        if (user.role !== session.role) router.show(homeRouteFor(user.role));
    } catch {
        // 401 -> SESSION_ENDED_EVENT already handled; other errors: keep the session
    }
}

function startApp() {
    router.setRoutes(routes);

    const role = getRole();
    const savedRoute = router.getSavedRoute();

    // Restore a saved screen the user may still open; otherwise begin at
    // the user's home screen (signed in) or the landing page.
    if (savedRoute && router.has(savedRoute) && canAccessRoute(savedRoute, role)) {
        router.show(savedRoute);
    } else {
        router.show(homeRouteFor(role));
    }

    verifySession();
}

startApp();

