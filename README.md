# City of Code

English | [Deutsch](README.de.md) | [Русский](README.ru.md)

A browser game for learning Python at school. You solve tasks in a code editor right in the browser,
and every solved task grows your own small city: houses, a town hall, a fire station, a hospital.
The four chapters follow the usual order of a Python course: variables, conditions, loops, functions.

We're building it as a school project at the Friedrich-Dessauer-Schule in Limburg (class BFI 12),
from August 2026 until the hand-in on 22 March 2027.

## Where we are

Playable prototype with the first **5 missions** (all of chapter I plus mission 5 from chapter II).
Done so far:

- Flask API: sign-up (teachers with a code from our team, students without; class code optional), login (JWT), game state, unlocking and placing buildings,
  teacher overview with CSV export; SQLite in WAL mode
- one persistent city map in Tiled format (`frontend/public/maps/city.tmj`) with four districts;
  Phaser 3 draws it in 2.5D, locked districts are darkened
- Python in the browser: Pyodide in a Web Worker, readable error messages, stop after 5 seconds
- game screen: the city fills the window; mission goals sit top left, the code window on the right
  (run with Ctrl+Enter, stop button, hints on request), the briefing opens before each mission
- one Python validator with hidden tests per mission, checked automatically with `npm run test:levels`
  (log: [docs/testprotokoll-validatoren.md](docs/testprotokoll-validatoren.md))
- interfaces: [docs/prototyp-schnittstellen.md](docs/prototyp-schnittstellen.md), map:
  [docs/karte.md](docs/karte.md), database: [backend/docs/datenbank.md](backend/docs/datenbank.md)

Drafts for later missions are already in `frontend/src/levels/`, but they aren't checked yet and the
game hides them (`PROTOTYPE_LAST_LEVEL` in `levels.js`).

## How the game works

There are 20 levels in 4 chapters. Each level gives you a task. If your code is right, the level
unlocks one or more buildings, and you place them on the map yourself. The next level opens once
everything from the current one is placed. Coins are only for decorations, so you can't buy your way
past a level.

Students sign up without a code. With the class code from their teacher they land in the right class,
either at sign-up or later in the game via the menu at the top right ("Join a class"); without one
they play without a class. Teachers
sign up with a code from our team (`ACCESS_CODE` on the server; if it is empty, teacher sign-up is
closed, students can still sign up and existing accounts can still log in). Teachers get an overview of
how far everyone in the class has got. Locally: start the backend with e.g.
`$env:ACCESS_CODE="dev-code-123"` (PowerShell) and use that code for a teacher account.

## How it's going to work

```
 Browser                                     Server (Docker Compose on a VPS)
 ┌─────────────────────────────────┐         ┌──────────────────────────┐
 │ editor (CodeMirror 6)           │  REST   │ Nginx                    │
 │ city (Phaser 3, Tiled maps)     │  + JWT  │ Gunicorn + Flask API     │
 │ Web Worker: Pyodide runs and    │ ──────► │ SQLite via SQLAlchemy    │
 │ checks the student's code       │         └──────────────────────────┘
 └─────────────────────────────────┘
```

Student code is never sent to the server. It runs in the browser with Pyodide (Python compiled to
WebAssembly) inside a Web Worker, and every level has its own check, also written in Python, that
runs against the solution there. If a solution never stops, like `while True: pass`, the worker is
killed after 5 seconds and the page stays usable. The server only keeps accounts and progress.

One decision we like: the status of a level (locked, available, in progress, waiting for placement,
done) isn't stored anywhere. It's worked out from a few timestamps, so it can't contradict them.

## Running it locally

You need Python 3 and Node.js. Without an installed Node.js you can use the portable zip from
nodejs.org, unpacked into the `nodejs/` folder (it's in `.gitignore`).

Backend (terminal 1):

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
python seed.py                  # creates test accounts (empty database; reset: --force)
python app.py                   # API on http://localhost:5000
```

Frontend (terminal 2):

```bash
cd frontend
npm install
npm run dev                     # copies Pyodide to public/pyodide and starts Vite
```

Then open http://localhost:5173. Test accounts from `seed.py`:

| Role | Username | Password | |
|---|---|---|---|
| Teacher | `herr_mueller` | `lehrer123` | class "HBFI 12", class code `AB12CD` |
| Student | `Khalil` | `schueler123` | in that class |

Tests:

```bash
cd backend && venv\Scripts\python -m pytest       # API (pytest)
cd frontend && npm run test:levels                  # every validator with real Pyodide
```

With Docker (A10): `docker compose up -d --build`, then http://localhost. Demo accounts
on your own machine: `docker compose exec backend python seed.py --demo` (on a public server only with
your own passwords, see step 7 of the guide below). Without `JWT_SECRET_KEY` the server creates a
random key itself. On a server with its own domain, Caddy gets an HTTPS certificate on its own:
set `SITE_ADDRESS` in `.env` (template: `.env.example`). Step by step for a VPS:
[docs/deploy.ru.md](docs/deploy.ru.md) (in Russian).

## Team

Who did what and what to show in the presentation: [docs/praesentation.md](docs/praesentation.md) (German).

- Khalil: backend, API, database, deployment, project lead
- Vladyslav: frontend, game engine
- Leon: level design, learning content, testing

## Not part of the project

More than the four chapters, multiplayer or rankings across classes, a mobile app, and teachers
writing their own tasks. We ruled these out at the start so the rest fits into the time we have.
