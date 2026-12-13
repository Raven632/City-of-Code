import { defineConfig } from "vite";

export default defineConfig({
    server: {
        // ohne Dateibeobachtung (Schulrechner); für die Entwicklung: CC_WATCH=1 npm run dev
        watch: process.env.CC_WATCH ? {} : null,
        // CC_NO_HMR=1: Änderungen werden erst beim manuellen Neuladen sichtbar
        hmr: process.env.CC_NO_HMR ? false : undefined,
        // API-Aufrufe an Flask weiterreichen, damit die Seite auch von anderen PCs funktioniert
        // (anderer Port: API_URL=http://localhost:5055 npm run dev)
        proxy: { "/api": process.env.API_URL || "http://localhost:5000" }
    },
    // Der Python-Worker lädt Pyodide per import() -> Worker als ES-Modul bauen
    worker: { format: "es" },
    // Pyodide wird aus public/pyodide geladen, nicht gebündelt
    optimizeDeps: { exclude: ["pyodide"] },
    // Phaser ist groß; die Warnung ab 500 kB ist hier erwartet
    build: { chunkSizeWarningLimit: 2500 }
});
