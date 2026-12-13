// Vite plugin: `npm run dev` also starts the Flask backend (backend/venv).
// - Skipped if something already answers on :5000 (backend started by hand).
// - Skipped with `npm run dev:front` (mode "frontend").
// - Flask stops together with Vite (scripts/flask_dev.py watches the Vite process).
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const BACKEND = path.join(ROOT, "backend");
const HEALTH_URL = "http://127.0.0.1:5000/api/health";

const tag = "\x1b[35m[flask]\x1b[0m";
const say = message => console.log(`${tag} ${message}`);

function findPython() {
    const candidates = process.platform === "win32"
        ? [path.join(BACKEND, "venv", "Scripts", "python.exe")]
        : [path.join(BACKEND, "venv", "bin", "python3"), path.join(BACKEND, "venv", "bin", "python")];
    return candidates.find(existsSync) ?? null;
}

async function backendRunning() {
    try {
        const response = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(800) });
        return response.ok;
    } catch {
        return false;
    }
}

function pipeWithPrefix(stream, write) {
    let rest = "";
    stream.setEncoding("utf8");
    stream.on("data", chunk => {
        const lines = (rest + chunk).split(/\r?\n/);
        rest = lines.pop();
        lines.forEach(line => line && write(`${tag} ${line}\n`));
    });
}

export function flaskDevBackend() {
    return {
        name: "city-of-code-flask",
        apply: "serve",

        async configureServer(server) {
            if (server.config.mode === "frontend") return;

            if (await backendRunning()) {
                say("Backend läuft bereits auf Port 5000 – wird nicht erneut gestartet.");
                return;
            }

            const python = findPython();
            if (!python) {
                say("backend/venv fehlt – Backend wird NICHT gestartet. Einmalig im Ordner backend:");
                say("  python -m venv venv");
                say(process.platform === "win32"
                    ? "  venv\\Scripts\\python -m pip install -r requirements.txt"
                    : "  venv/bin/python -m pip install -r requirements.txt");
                return;
            }
            if (!existsSync(path.join(BACKEND, ".env"))) {
                say("Hinweis: backend/.env fehlt (Vorlage: backend/.env.example).");
            }

            const child = spawn(python, [path.join(ROOT, "frontend", "scripts", "flask_dev.py")], {
                cwd: BACKEND,
                stdio: ["ignore", "pipe", "pipe"],
                env: { ...process.env, PYTHONUNBUFFERED: "1", PYTHONIOENCODING: "utf-8", COC_VITE_PID: String(process.pid) },
                windowsHide: true
            });

            pipeWithPrefix(child.stdout, text => process.stdout.write(text));
            pipeWithPrefix(child.stderr, text => process.stdout.write(text));
            child.on("exit", code => {
                if (code) say(`Backend wurde beendet (Code ${code}). Fehler oben prüfen, dann npm run dev neu starten.`);
            });

            // Normal end of Vite: stop at once. Any other end (crash, closed
            // terminal): flask_dev.py notices within a second that Vite is gone.
            // Not on a Vite restart ("r"): the backend keeps running and the new
            // server finds it on :5000.
            process.once("exit", () => child.kill());
            say("Backend startet auf http://localhost:5000 …");
        }
    };
}
