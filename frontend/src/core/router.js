// Einfacher Router mit Hash-Adressen (#/student, #/teacher, ...), damit Seiten direkt aufrufbar sind
// (A11: ein Schülerkonto ruft #/teacher auf und sieht "Kein Zugriff").
// Zuletzt gezeigte Seite nur für diesen Tab (wie die Anmeldung, core/api.js): ein neuer Browser beginnt
// auf der Startseite oder bei der Adresse aus dem Link
const ROUTE_KEY = "cityOfCode_route";

let routes = {};
let guard = name => name;
let current = null;
let cleanup = null;

const app = document.getElementById("app");

function routeFromHash() {
    const name = location.hash.replace(/^#\/?/, "").split("?")[0];
    return name && routes[name] ? name : null;
}

export const router = {
    setRoutes(newRoutes) {
        routes = newRoutes;
        window.addEventListener("hashchange", () => {
            const name = routeFromHash();
            if (name && name !== current) this.show(name);
        });
    },

    // guard(name) -> Name der Seite, die wirklich gezeigt wird (z. B. Anmeldung statt Spiel ohne Login)
    setGuard(fn) {
        guard = fn;
    },

    show(requested) {
        const name = guard(requested);
        if (!routes[name]) {
            console.error(`Route "${name}" not found.`);
            return;
        }

        // Seite verlassen: z. B. Phaser und Python-Worker beenden
        try {
            cleanup?.();
        } catch (error) {
            console.error(error);
        }
        cleanup = null;

        current = name;
        sessionStorage.setItem(ROUTE_KEY, name);
        // Seiten mit eigenem Titel (Anmeldung, Impressum) setzen ihn selbst
        document.title = "City of Code";
        // pushState: der Zurück-Knopf des Browsers bleibt in der App
        if (location.hash !== `#/${name}`) history.pushState(null, "", `#/${name}`);
        app.innerHTML = "";
        const result = routes[name](app);
        Promise.resolve(result).then(fn => {
            if (typeof fn !== "function") return;
            // Seite inzwischen verlassen (z. B. langsam geladenes Spiel): sofort aufräumen
            if (current === name && !cleanup) cleanup = fn;
            else fn();
        });
    },

    getSavedRoute() {
        return routeFromHash() || sessionStorage.getItem(ROUTE_KEY);
    },

    get current() {
        return current;
    }
};
