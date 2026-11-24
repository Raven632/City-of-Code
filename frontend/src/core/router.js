const ROUTE_KEY = "cityOfCode_route";

let routes = {};

const app = document.getElementById("app");

export const router = {
    setRoutes(newRoutes) {
        routes = newRoutes;
    },

    show(name) {
        if (!routes[name]) {
            console.error(`Route "${name}" not found.`);
            return;
        }

        localStorage.setItem(ROUTE_KEY, name);
        app.innerHTML = "";
        routes[name](app);

        // Small City of Code mark is present on every screen.
        const pageLogo = document.createElement("img");
        pageLogo.className = "page-corner-logo";
        pageLogo.src = "/assets/registration/logo.png";
        pageLogo.alt = "City of Code";
        app.appendChild(pageLogo);
    },

    getSavedRoute() {
        return localStorage.getItem(ROUTE_KEY);
    }
};