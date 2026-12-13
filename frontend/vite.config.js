import { defineConfig } from "vite";
import { flaskDevBackend } from "./scripts/flask-dev-plugin.js";

export default defineConfig({
    // `npm run dev` startet auch das Flask-Backend (scripts/flask-dev-plugin.js)
    plugins: [flaskDevBackend()],
    server: {
        watch: null,
        // API-Aufrufe an Flask weiterreichen (gleiche Adresse wie die Seite, kein CORS nötig)
        proxy: { "/api": "http://localhost:5000" }
    },
    preview: {
        proxy: { "/api": "http://localhost:5000" }
    }
});
