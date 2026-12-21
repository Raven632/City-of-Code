# City of Code

[English](README.md) | Deutsch | [Русский](README.ru.md)

Ein Browserspiel, mit dem man in der Schule Python lernt. Man löst Aufgaben in einem Code-Editor
direkt im Browser, und mit jeder gelösten Aufgabe wächst die eigene kleine Stadt: Wohnhäuser,
ein Rathaus, eine Feuerwehr, ein Krankenhaus. Die vier Kapitel folgen dem üblichen Aufbau eines
Python-Kurses: Variablen, Bedingungen, Schleifen, Funktionen.

Wir entwickeln das Spiel als Schulprojekt an der Friedrich-Dessauer-Schule in Limburg (Klasse BFI 12),
von August 2026 bis zur Abgabe am 22.03.2027.

## Stand

Spielbarer Prototyp mit den ersten **5 Missionen** (Kapitel I komplett und Mission 5 aus Kapitel II).
Fertig sind:

- Flask-API mit Registrierung (Lehrkräfte mit Code vom Team, Schüler ohne Code, Klassencode freiwillig), Anmeldung (JWT), Spielstand, Freischalten und
  Platzieren von Gebäuden, Lehrer-Übersicht mit CSV-Export; SQLite im WAL-Modus
- eine persistente Stadtkarte im Tiled-Format (`frontend/public/maps/city.tmj`) mit vier Bezirken;
  Phaser 3 zeichnet sie in 2.5D, gesperrte Bezirke sind abgedunkelt
- Python im Browser: Pyodide im Web Worker, verständliche Fehlermeldungen, Abbruch nach 5 Sekunden
- Spielansicht: die Stadt füllt das Fenster; Ziele der Mission oben links, das Codefenster rechts
  (Ausführen mit Strg+Enter, Stopp-Knopf, Hinweise auf Wunsch), vor jeder Mission ein Auftrag
- je Mission ein Validator in Python mit versteckten Tests, automatisch geprüft mit `npm run test:levels`
  (Protokoll: [docs/testprotokoll-validatoren.md](docs/testprotokoll-validatoren.md))
- Schnittstellen: [docs/prototyp-schnittstellen.md](docs/prototyp-schnittstellen.md), Karte:
  [docs/karte.md](docs/karte.md), Datenbank: [backend/docs/datenbank.md](backend/docs/datenbank.md)

Entwürfe für spätere Missionen liegen schon in `frontend/src/levels/`, sind aber noch nicht geprüft und
im Spiel ausgeblendet (`PROTOTYPE_LAST_LEVEL` in `levels.js`).

## So funktioniert das Spiel

Es gibt 20 Level in 4 Kapiteln. Jedes Level stellt eine Aufgabe. Stimmt der Code, schaltet das Level
ein oder mehrere Gebäude frei, und die stellt man selbst auf die Karte. Das nächste Level öffnet sich,
sobald alles aus dem aktuellen platziert ist. Coins gibt es nur für Dekoration, ein Level kann man
sich also nicht kaufen.

Schülerinnen und Schüler registrieren sich ohne Code. Mit dem Klassencode ihrer Lehrkraft landen sie
in der richtigen Klasse, entweder gleich bei der Registrierung oder später im Spiel über das Menü oben
rechts („Klasse beitreten“); ohne Klassencode spielen sie ohne Klasse. Lehrkräfte registrieren sich mit einem Code von unserem Team (`ACCESS_CODE`
auf dem Server; ist er leer, ist die Registrierung für Lehrkräfte geschlossen, Schüler registrieren
sich weiter und vorhandene Konten melden sich weiter an). Lehrkräfte bekommen eine Übersicht, wie weit
die Klasse ist. Lokal das Backend z. B. mit `$env:ACCESS_CODE="dev-code-123"` (PowerShell) starten
und diesen Code für ein Lehrkraft-Konto eingeben.

## Wie es aufgebaut wird

```
 Browser                                     Server (Docker Compose on a VPS)
 ┌─────────────────────────────────┐         ┌──────────────────────────┐
 │ editor (CodeMirror 6)           │  REST   │ Nginx                    │
 │ city (Phaser 3, Tiled maps)     │  + JWT  │ Gunicorn + Flask API     │
 │ Web Worker: Pyodide runs and    │ ──────► │ SQLite via SQLAlchemy    │
 │ checks the student's code       │         └──────────────────────────┘
 └─────────────────────────────────┘
```

Der Code der Schüler wird nie an den Server geschickt. Er läuft im Browser mit Pyodide (Python als
WebAssembly) in einem Web Worker, und jedes Level hat eine eigene Prüfung, ebenfalls in Python, die
dort gegen die Lösung läuft. Hört eine Lösung nicht auf, etwa `while True: pass`, wird der Worker nach
5 Sekunden beendet und die Seite bleibt bedienbar. Auf dem Server liegen nur Konten und Fortschritt.

Eine Entscheidung, die uns gefällt: Der Status eines Levels (gesperrt, verfügbar, in Arbeit, wartet
auf Platzierung, fertig) wird nirgends gespeichert. Er wird aus ein paar Zeitstempeln berechnet und
kann ihnen deshalb nicht widersprechen.

## Lokal starten

Du brauchst Python 3 und Node.js. Ohne installiertes Node.js geht auch die portable Version
(Zip von nodejs.org in den Ordner `nodejs/` entpacken, der ist in `.gitignore`).

Backend (Terminal 1):

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
python seed.py                  # legt Testkonten an (leere Datenbank; zurücksetzen: --force)
python app.py                   # API auf http://localhost:5000
```

Frontend (Terminal 2):

```bash
cd frontend
npm install
npm run dev                     # kopiert Pyodide nach public/pyodide und startet Vite
```

Dann http://localhost:5173 öffnen. Testkonten aus `seed.py`:

| Rolle | Benutzername | Passwort | |
|---|---|---|---|
| Lehrkraft | `herr_mueller` | `lehrer123` | Klasse „HBFI 12“, Klassencode `AB12CD` |
| Schüler | `Khalil` | `schueler123` | in dieser Klasse |

Tests:

```bash
cd backend && venv\Scripts\python -m pytest       # API (pytest)
cd frontend && npm run test:levels                  # alle Validatoren mit echtem Pyodide
```

Mit Docker (A10): `docker compose up -d --build`, dann http://localhost. Demo-Konten
auf dem eigenen Rechner: `docker compose exec backend python seed.py --demo` (auf einem öffentlichen
Server nur mit eigenen Passwörtern, siehe Schritt 7 der Anleitung unten). Ohne `JWT_SECRET_KEY` erzeugt der Server selbst
einen zufälligen Schlüssel. Auf einem Server mit eigener Domain holt Caddy automatisch ein
HTTPS-Zertifikat: `SITE_ADDRESS` in `.env` setzen (Vorlage `.env.example`). Schritt für Schritt
für einen VPS: [docs/deploy.ru.md](docs/deploy.ru.md) (Russisch).

## Team

Wer was gemacht hat und was man in der Präsentation zeigen kann: [docs/praesentation.md](docs/praesentation.md).

- Khalil: Backend, API, Datenbank, Deployment, Projektleitung
- Vladyslav: Frontend, Spiel-Engine
- Leon: Level-Design, Lerninhalte, Qualitätssicherung

## Nicht Teil des Projekts

Mehr als die vier Kapitel, Mehrspieler oder Ranglisten über Klassen hinweg, eine App fürs Handy und
eigene Aufgaben von Lehrkräften. Das haben wir am Anfang bewusst ausgeschlossen, damit der Rest in die
Zeit passt.
