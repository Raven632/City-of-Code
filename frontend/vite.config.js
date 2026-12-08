import { defineConfig } from "vite";

export default defineConfig({
    server: {
        watch: null,
        // API-Aufrufe an Flask weiterreichen, damit die Seite auch von anderen PCs funktioniert
        proxy: { "/api": "http://localhost:5000" }
    }
});