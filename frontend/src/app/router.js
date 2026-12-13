import { STORAGE_KEYS } from "../core/configuration/config.js";
import { getRole } from "./auth.js";
import { canAccessRoute } from "./permissions.js";

// Routes saved by older versions of the app.
const LEGACY_ROUTES = { teacher: "management", admin: "management" };

const app = document.getElementById("app");

let routes = {};
let cleanupCurrent = null;

export const router = {
    setRoutes(newRoutes) {
        routes = newRoutes;
    },

    // Render a route. Each route renderer receives the #app element and may
    // return a cleanup function that runs before the next route is shown.
    show(requested) {
        const name = LEGACY_ROUTES[requested] ?? requested;

        if (!routes[name]) {
            console.error(`Route "${name}" not found.`);
            return;
        }

        if (!canAccessRoute(name, getRole())) {
            console.warn(`Route "${name}" requires a signed-in user with the right role.`);
            if (name !== "start") this.show("start");
            return;
        }

        cleanupCurrent?.();
        cleanupCurrent = null;

        localStorage.setItem(STORAGE_KEYS.route, name);
        app.innerHTML = "";

        const cleanup = routes[name](app);
        if (typeof cleanup === "function") cleanupCurrent = cleanup;

        // Small City of Code mark is present on every screen.
        const pageLogo = document.createElement("img");
        pageLogo.className = "page-corner-logo";
        pageLogo.src = "/assets/registration/logo.png";
        pageLogo.alt = "City of Code";
        app.appendChild(pageLogo);
    },

    getSavedRoute() {
        const saved = localStorage.getItem(STORAGE_KEYS.route);
        return LEGACY_ROUTES[saved] ?? saved;
    },

    has(name) {
        return Object.hasOwn(routes, name);
    }
};
