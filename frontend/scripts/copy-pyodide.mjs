// Kopiert die Pyodide-Laufzeit aus node_modules nach public/pyodide, damit Vite sie unter /pyodide/ ausliefert.
// So läuft Python auch ohne Internetverbindung zu einem CDN (wichtig für die Präsentation im Schulnetz).
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "..", "node_modules", "pyodide");
const target = join(here, "..", "public", "pyodide");
const files = ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"];

mkdirSync(target, { recursive: true });
let copied = 0;
for (const file of files) {
    const from = join(source, file);
    const to = join(target, file);
    if (!existsSync(from)) {
        console.error(`Pyodide-Datei fehlt: ${from} (npm install ausführen)`);
        process.exit(1);
    }
    if (existsSync(to) && statSync(to).size === statSync(from).size) continue;
    copyFileSync(from, to);
    copied++;
}
console.log(`Pyodide bereit in public/pyodide (${copied} Datei(en) kopiert).`);
