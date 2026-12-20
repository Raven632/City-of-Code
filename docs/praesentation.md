# City of Code – wer was gemacht hat und was man zeigen kann

Kurze Übersicht für die Präsentation. Live: **https://cityofcode.de** · Code: GitHub `Raven632/City-of-Code`, Branch `redesign`

**City of Code** ist ein Lernspiel für den Informatikunterricht: Schülerinnen und Schüler lösen Python-Aufgaben im Browser. Jede gelöste Mission schaltet ein Gebäude frei, das sie selbst in ihre Stadt setzen. Lehrkräfte sehen in einem Dashboard den Fortschritt ihrer Klasse.

---

## Wer hat was gemacht

### Leon – Spieldesign, Idee, Level

- Konzept „Production Master V1“: **eine dauerhafte Stadt**, die mit jeder Mission wächst
- **20 Missionen in 4 Kapiteln:** Variablen, Bedingungen, Schleifen, Funktionen; im Prototyp sind Missionen 1–5 spielbar
- Geschichte und Figuren: Mentorin **Barbara** und weitere Figuren (Mira, Elias, Karim, …)
- Welche Mission welches Gebäude freischaltet und wo man bauen darf
- Aufgaben-, Hinweis- und Story-Texte
- Wo im Code:
  - `frontend/src/levels/` – Missionen
  - `frontend/src/game/npcs.js` – Figuren
  - `frontend/public/maps/city.tmj` – Stadtkarte
  - `docs/karte.md`

### Vladyslav – Frontend und Spiel

- Alle Seiten im Browser: **Startseite, Anmeldung/Registrierung, Spiel, Lehrer-Dashboard**
- Die Stadt als 2.5D-Karte mit **Phaser 3**, Gebäude setzen und verschieben (grün = passt, rot = passt nicht)
- **Code-Editor** (CodeMirror) mit Ausgabe, Zielen, Hinweisen und Briefing vor jeder Mission
- **Python im Browser** mit Pyodide, inklusive verständlicher Fehlermeldungen und Schutz gegen Endlosschleifen
- Design, Deutsch/Englisch
- Wo im Code: `frontend/src/` – `start/`, `registration/`, `student/`, `teacher/`, `game/`, `python/`, `styles/`

### Khalil – Backend (Server und Datenbank)

Das Backend ist der Teil, den man nicht sieht: Es **speichert alles und entscheidet, was erlaubt ist**. Ohne es gäbe es keine Konten, keine Klassen, keinen gespeicherten Fortschritt und kein Lehrer-Dashboard.

- **REST-API mit Flask** (Python). Die Webseite fragt den Server über Adressen wie `/api/student/state` und bekommt JSON zurück.
- **Konten und Anmeldung:**
  - Registrierung als Schüler ohne Code (Klassencode freiwillig) oder als Lehrkraft mit dem Code vom Team
  - Login gibt ein **JWT-Token** zurück, das 8 Stunden gilt
  - Passwörter werden nur als Hash gespeichert, nie im Klartext
- **Rollen und Zugriff:**
  - Schüler kommen nicht auf die Lehrerseite („Kein Zugriff“)
  - Lehrkräfte sehen **nur ihre eigenen Klassen**
- **Datenbank (SQLite)** mit Konten, Klassen, den 20 Missionen, freigeschalteten Gebäuden, Versuchen pro Mission und jedem gesetzten Gebäude mit Position
- **Spiellogik auf dem Server:**
  - Mission bestanden → Gebäude freischalten, Münzen gutschreiben, nächste Mission öffnen
  - Nach Kapitel 1 wird ein neuer Stadtbezirk freigegeben
  - Der Server **prüft jede Gebäude-Platzierung selbst** anhand derselben Karte (kein Bauen im Wasser oder auf der Straße, auch nicht über Tricks im Browser)
- **Lehrer-Dashboard-Daten:**
  - Fortschritt pro Schüler und Modul, aktuelle Mission, letzte Aktivität
  - **Export als CSV** (Excel)
- **Tests:** 27 automatische Tests (pytest) für Anmeldung, Rollen, Platzierungsregeln, Dashboard und CSV
- **Server, Domain und Betrieb:**
  - **Server eingerichtet:** kostenlose virtuelle Maschine bei **Oracle Cloud** (Ubuntu, Frankfurt), Netzwerk und Firewall (Ports 80/443) konfiguriert
  - **Docker** mit drei Containern: Caddy (HTTPS), nginx (Webseite), Flask-Backend
  - **Domain cityofcode.de** bei **IONOS** registriert, DNS-Verwaltung zu **Cloudflare** umgezogen; die DNS-Einträge zeigen auf den Server
  - HTTPS-Zertifikat holt Caddy automatisch von Let’s Encrypt
  - Dazu Datensicherung (Backups) und Schutz gegen Passwort-Raten
- Wo im Code:
  - `backend/` – `app.py`, `models.py`, `api/auth.py`, `api/student.py`, `api/classes.py`, `citymap.py`, `tests/`
  - `docker-compose.yml`, `deploy/`, `docs/deploy.ru.md`

Teile von Code, Tests und Texten sind mit Hilfe eines KI-Assistenten (Claude) entstanden. Wenn danach gefragt wird: offen sagen.

---

## Was man zeigen kann

| Was | Wo | Zeigt die Arbeit von |
|---|---|---|
| Startseite mit Lernweg (20 Gebäude, Maus drüber zeigt Mission und Python-Thema) | cityofcode.de | Vladyslav, Leon |
| Registrierung: Schüler ohne Code, mit **Klassencode** → landet automatisch in der Klasse; Lehrkräfte mit **Code vom Team** | „Registrieren“ | Khalil, Vladyslav |
| **Briefing** vor der Mission: Geschichte, kurze Frage, was man lernt | Spiel, Mission 1 | Leon, Vladyslav |
| Code schreiben und **„Ausführen“**, Ziele werden abgehakt | Spiel | Vladyslav, Leon |
| **Verständliche Fehlermeldung** (Mission 1 hat absichtlich einen Tippfehler) mit „Zur Zeile …“ | Spiel | Vladyslav |
| **Hinweise** auf Wunsch (Glühbirne), Lösung erst am Ende | Spiel | Leon, Vladyslav |
| Endlosschleife `while True: pass` → nach 5 Sekunden gestoppt, Seite bleibt bedienbar | Spiel | Vladyslav |
| Mission bestanden → **Gebäude platzieren** (grün/rot), Münzen | Spiel | Vladyslav, Khalil |
| Gebäude **verschieben** (Hammer unten links), Platzierung prüft auch der Server | Spiel | Khalil, Vladyslav |
| Neu anmelden → **alles ist gespeichert**, Stadt steht noch | Spiel | Khalil |
| Tab **„Fortschritt“**: Versuche je Mission, Status | Spiel | Vladyslav, Khalil |
| **Lehrer-Dashboard**: Klasse anlegen, Klassencode, Tabelle, Diagramme | Lehrerbereich | Khalil, Vladyslav |
| **CSV-Export** der Klasse | Lehrerbereich | Khalil |
| Schüler öffnet die Lehrerseite → **„Kein Zugriff“** | Adresse `/#/teacher` | Khalil |
| Sprache **DE/EN**, Menü oben rechts mit „Zur Startseite“ | überall | Vladyslav |

Lösung für Mission 1 zum Vorführen:

```python
print("Leon")
print(17)
stadt = "CITY OF CODE"
print(stadt)
```

---

## Wie alles zusammenhängt (ein Bild)

```
Browser
 ├─ Webseite, Stadt, Editor          (Vladyslav)
 ├─ Missionen, Texte, Karte          (Leon)
 └─ Python läuft HIER im Browser (Pyodide), nicht auf dem Server
        │
        │  HTTPS, JSON
        ▼
Server cityofcode.de (Docker)
 └─ Flask-API + SQLite-Datenbank      (Khalil)
```

Der Server führt **nie** den Code der Schüler aus. Das ist sicher, und der kostenlose Server reicht deshalb aus.

---

## Vor der Präsentation kurz prüfen

- Oracle Cloud → Compute → Instances: Status **Running** (sonst „Start“, nach 1–2 Minuten ist die Seite wieder da)
- cityofcode.de einmal vorher öffnen und das Spiel starten (Python lädt beim ersten Mal ~7 MB)
- Zugangsdaten für eine Lehrkraft und einen Schüler bereithalten (von Khalil)
