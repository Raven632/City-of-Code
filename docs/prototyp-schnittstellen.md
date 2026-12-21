# Prototyp: verbindliche Schnittstellen

Stand: Dezember 2026. Grundlage: Pflichtenheft v1.0 und "City of Code Final Production Master V1" (Leon).
Dieses Dokument legt fest, wie Backend, Karte (Tiled), Python-Laufzeit und Frontend zusammenspielen.

## 1. Spielablauf (V1)

Eine einzige persistente Stadt-Map. 20 Missionen in 4 Kapiteln (Variablen, Bedingungen, Schleifen, Funktionen).
Pro Mission: HOOK → ENTSCHEIDUNG (3 Antworten) → LERNEN → CODE → PRÜFEN → BAUEN → REAKTION → TEASER.
Ist der Code richtig (Validator in Pyodide), werden Gebäude freigeschaltet; der Spieler platziert sie selbst
auf dem Raster der Map. Erst wenn alle Gebäude einer Mission platziert sind, ist die Mission abgeschlossen.
Keine Fahrzeuge, kein XP, Coins nur Kosmetik, Pflichtobjekte kostenlos, Verschieben kostenlos, keine Rotation.

Levelstatus (berechnet, nicht gespeichert):

| Status | Bedingung |
|---|---|
| `completed` | `completed_at` gesetzt |
| `placement_pending` | `code_passed_at` gesetzt, `completed_at` leer |
| `in_progress` | Eintrag vorhanden, `code_passed_at` leer |
| `available` | Level 1 oder vorheriges Level `completed` |
| `locked` | sonst |

Zonen (A08): Die Map hat 4 Bezirke (Kapitel 1–4). Bezirk 1 ist immer offen. Bezirk k+1 öffnet sich,
sobald alle Level von Kapitel k `completed` sind. Gebäude dürfen in jeden offenen Bezirk gesetzt werden.

## 2. Gebäudekatalog (eingefroren)

| Lv. | Code | Name | Anzahl | Größe | requires_access |
|---|---|---|---|---|---|
| 1 | bauamt | Bauamt | 1 | 3×3 | ja |
| 2 | ortsschild | Ortsschild | 1 | 1×1 | nein |
| 3, 11 | wohnhaus | Wohnhaus | 1 + 9 | 2×2 | ja |
| 4 | lagerhaus | Lagerhaus | 1 | 3×3 | ja |
| 5 | stromstation | Stromstation | 1 | 3×3 | ja |
| 6 | buergerbuero | Bürgerbüro | 1 | 3×3 | ja |
| 7 | bank | Bank | 1 | 3×3 | ja |
| 8 | rathaus | Rathaus | 1 | 4×4 | ja |
| 9 | feuerwehr | Feuerwehr | 2 | 3×3 | ja |
| 10 | verkehrszentrale | Verkehrszentrale | 1 | 3×3 | ja |
| 11 | wohnkomplex | Wohnkomplex | 1 | 4×4 | ja |
| 12 | forstbetrieb | Forstbetrieb | 1 | 3×3 | ja |
| 13 | strassenmeisterei | Straßenmeisterei | 1 | 2×2 | ja |
| 14 | recyclingzentrum | Recyclingzentrum | 1 | 4×4 | ja |
| 15 | fabrik | Fabrik | 1 | 5×5 | ja |
| 16 | stadtpark | Stadtpark | 1 | 5×5 | nein |
| 17 | notrufzentrale | Notrufzentrale | 1 | 3×3 | ja |
| 18 | krankenhaus | Krankenhaus | 1 | 5×5 | ja |
| 19 | schule | Schule | 1 | 4×4 | ja |
| 20 | universitaet | Universität | 1 | 6×6 | ja |

Summe: 30 Pflichtobjekte, 310 Tiles. Level 11 schaltet 9 Wohnhäuser und 1 Wohnkomplex frei.

## 3. Karte: `frontend/public/maps/city.tmj` (Tiled JSON)

- `orientation: "isometric"`, `renderorder: "right-down"`, `tilewidth: 64`, `tileheight: 32`, `infinite: false`.
  Intern ist es ein quadratisches Raster (`tile_x`, `tile_y`); nur die Darstellung ist isometrisch.
- Größe `width × height` frei, Richtwert ca. 48 × 40 Tiles.
- Genau ein eingebettetes Tileset (`firstgid: 1`, Bild `tiles.png`, 64×32 pro Tile). Jedes Tile hat die
  Eigenschaft `type` (string). Code liest Tiles **immer über `type`**, nie über feste GIDs.
- Tile-Typen: `water_deep`, `water`, `sand`, `grass`, `meadow`, `rock`, `plaza`, `lot`, `road`, `path`,
  `bridge`, `tree_pine`, `tree_round`, `boulder`, `flowers`, `waterfall`, `lamp`, `bench`, `pier`, `fountain`,
  `buildable`, `blocked`, `access`, `zone_1`, `zone_2`, `zone_3`, `zone_4`, `spawn`.
- Tile-Ebenen (alle `type: "tilelayer"`, `data` = Array der Länge `width*height`, 0 = leer), Namen exakt:

| Ebene | Inhalt |
|---|---|
| `Ground` | jede Zelle: `water_deep`, `water`, `sand`, `grass`, `meadow`, `plaza` oder `lot` |
| `Water` | Fluss/See/Wasserfall auf dem Land: `water`, `waterfall` |
| `Cliffs` | Felsen/Klippen: `rock` |
| `Roads` | `road`, `bridge` |
| `Paths` | `path`, `pier` |
| `Nature` | `tree_pine`, `tree_round`, `boulder`, `flowers` |
| `Decorations` | `lamp` (Laternenstandort), `bench`, `fountain` |
| `Buildable` | `buildable` = hier darf gebaut werden |
| `Blocked` | `blocked` = hier nie bauen (hat Vorrang vor Buildable) |
| `Access` | `access` = Straße/Weg/Platz, über die ein Gebäude erreichbar ist |
| `Zones` | `zone_1` … `zone_4` = Bezirk der Zelle (0 = außerhalb jedes Bezirks) |
| `Spawnpoints` | `spawn` = Startpunkte für Bürger-NPCs |

- Map-Properties (`properties` am Map-Objekt): `start_x`, `start_y` (int, Tile, auf das die Kamera zuerst zeigt),
  `zone_1_name` … `zone_4_name` (string), englisch `zone_1_name_en` … `zone_4_name_en` (string, optional).

### Platzierungsregeln (Backend und Frontend identisch)

Ein Gebäude mit Größe `w × h` an `(x, y)` (linke obere Ecke) ist gültig, wenn:
1. `0 <= x`, `0 <= y`, `x + w <= width`, `y + h <= height`;
2. jede Zelle des Footprints `Buildable` ist und nicht `Blocked`;
3. jede Zelle in einem offenen Bezirk liegt (`Zones` = 1..4 und Bezirk freigeschaltet);
4. keine Zelle von einem anderen Gebäude desselben Spielers belegt ist (das verschobene Gebäude selbst zählt nicht);
5. falls `requires_access`: mindestens eine Zelle direkt neben dem Footprint (4er-Nachbarschaft, außerhalb des
   Footprints) eine `Access`-Zelle ist.

Gelb (gültig, aber ungünstig) wird nur im Frontend angezeigt und blockiert nicht.

## 4. REST-API (JSON, JWT im Header `Authorization: Bearer …`)

Bestehend: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`,
`POST /api/auth/logout`, `GET /api/auth/config`,
`POST|GET /api/teacher/classes`, `GET /api/teacher/classes/<id>/students`,
`DELETE /api/teacher/classes/<id>`, `POST /api/student/class`.

`POST /api/auth/register` mit `{name, password, role, access_code?, class_code?}`: Zuerst wird `role`
geprüft: nur genau `student` oder `teacher`, sonst 400. Lehrkräfte brauchen
`access_code` = `ACCESS_CODE` des Servers (Groß- und Kleinschreibung zählt). Er wird danach geprüft,
vor dem Namen. Schüler brauchen keinen Code; ein mitgeschicktes `access_code` wird bei ihnen nicht
beachtet. Schüler können `class_code` angeben (Groß- und Kleinschreibung egal): gültig = Klasse, leer
oder fehlend = Konto ohne Klasse (`class_id` null), falsch = 404 „Klassencode ungültig“ (vor der
Namensprüfung). Ohne Klasse lässt sich der Klassencode später im Spiel nachtragen (`POST /student/class`). Lehrkräfte treten keiner Klasse bei. Die Antwort (201) enthält `class_id`. Fehler mit
Kürzel `code`: `access_code_missing` (400), `access_code_wrong` (403), `registration_closed` (403,
kein Code auf dem Server; nur für Lehrkräfte), `student_registration_closed` (403, Notschalter
`STUDENT_REGISTRATION=closed`; nur für Schüler), `class_code_wrong` (404), `name_reserved` (400, Name
endet auf `.demo`; diese Namen vergibt nur `demo.py`), `name_taken` (409, Name vergeben).

Regeln für neue Konten (Prüfung nach `role` und Code für Lehrkräfte, vor Klassencode und Namenssuche;
vorhandene Konten melden sich weiter an, auch wenn sie diese Regeln nicht erfüllen):

| Kürzel | Status | Bedeutung |
|---|---|---|
| `name_invalid` | 400 | Name enthält Steuer- oder Formatzeichen (Unicode-Kategorie `C*`: Zeilenumbruch, Tab, U+200B, U+202E, privater Bereich), leere Zeichen außerhalb von `C*` (U+3164 und andere Hangul-Füllzeichen, U+2800, Variantenzeichen, U+034F), andere Leerzeichen als U+0020, Sonderformen, die NFKC ändert (Vollbreite, mathematische Buchstaben), oder mischt lateinische, kyrillische, griechische, armenische oder Cherokee-Buchstaben |
| `name_too_short` | 400 | weniger als 3 Zeichen (nach dem Trimmen) |
| `name_too_long` | 400 | mehr als 32 Zeichen |
| `name_reserved` | 400 | genau `admin`, `administrator`, `root`, `system`, `support`, `lehrer`, `lehrerin`, `lehrkraft`, `teacher`, `cityofcode`, `city-of-code`, `moderator`, `team` (verglichen nach NFKC, casefold und ohne Akzente: `ADMİN`, `Ädmin` zählen) oder Endung `.demo` (ebenso verglichen) |
| `password_too_short` | 400 | weniger als 8 Zeichen |
| `password_too_long` | 400 | mehr als 128 Zeichen |
| `password_contains_name` | 400 | Passwort enthält den Benutzernamen (ohne Groß- und Kleinschreibung) |
| `password_common` | 400 | Passwort steht in `backend/common_passwords.txt` (ohne Groß- und Kleinschreibung), oder ist ein Wort daraus mit Ziffern oder Zeichen am Ende (`limburg1`, `daniel123`), oder besteht nur aus weniger als 12 Ziffern |
| `class_code_required` | 400 | nur Schüler, nur mit `STUDENT_REGISTRATION=class_code`: kein Klassencode |
| `name_taken` | 409 | Name vergeben, auch in anderer Schreibweise (`lena` neben `Lena`; nur A–Z, `Ä`/`ä` gelten als verschieden) |

Neue Namen werden vor der Prüfung vereinheitlicht und so gespeichert: NFC (ä als ein Zeichen) und Leerzeichen
innen nur einzeln (`Lena  Schmidt` wird `Lena Schmidt`). Reihenfolge: `name_invalid`, `name_too_short`,
`name_too_long`, `name_reserved`, dann die Passwortregeln in der Reihenfolge der Tabelle. Zwei gleichzeitige Registrierungen mit demselben Namen ergeben 201 und 409, nie 500.

`POST /api/auth/login` mit `{name, password}`: zuerst das Konto mit genau diesem Namen; gibt es keins, das
Konto mit demselben Namen ohne Groß- und Kleinschreibung (nur A–Z), aber nur, wenn genau ein Konto passt.
Passt nichts, dasselbe noch einmal mit dem vereinheitlichten Namen (NFC, Leerzeichen einzeln).
Antwort (200) `{"access_token": "…", "role": "student"}`. Fehler: `fields_missing` (400),
`credentials_wrong` (401, auch wenn mehrere Konten passen).

`POST /api/auth/logout` (JWT nötig): meldet das Konto auf allen Geräten ab. Alle Tokens, deren `iat` vor dem
Zeitpunkt des Abmeldens liegt, gelten nicht mehr (401 `{"error": "Bitte neu anmelden"}`); ein Token aus
derselben Sekunde gilt weiter, damit eine neue Anmeldung direkt danach funktioniert. Antwort (200)
`{"ok": true}`. Ohne oder mit ungültigem Token 401 (kaputtes Token: 422, wie bei allen geschützten Pfaden).
Gespeichert in der Tabelle `session_cutoff (user_id, valid_after)`; dieselbe Grenze setzt `reset_password.py`.
Ausnahme: Konten in `demo_accounts` (von `demo.py`, von allen Eingeladenen geteilt). Dort antwortet der Server
ebenfalls 200 `{"ok": true}`, beendet aber keine anderen Sitzungen; nur das Frontend vergisst sein Token.

`GET /api/auth/config` (ohne Anmeldung): `{"student_registration": "open" | "class_code" | "closed"}` aus
`STUDENT_REGISTRATION`. Damit zeigt die Seite das Feld „Klassencode“ als Pflichtfeld oder die Registrierung
für Schüler als geschlossen.

Allgemeine Fehler, alle als JSON `{"error": "<Text auf Deutsch>", "code": "<Kürzel>"}`:
`not_found` (404, nur unter `/api`), `method_not_allowed` (405), `too_large` (413, Flask ab 64 KB),
`server_error` (500, ohne Details), `too_many` (429, von nginx bei zu vielen Anmeldeversuchen).
nginx antwortet selbst ebenfalls als JSON: `too_large` (413, über 64 KB) und `server_error` (503, wenn das Backend
nicht erreichbar ist, z. B. während eines Updates). Kommt trotzdem eine Antwort ohne JSON (413, 429, 500, 502–504),
setzt das Frontend (`core/api.js`) dasselbe Kürzel und einen übersetzten Text statt „HTTP 502“.
Alle Antworten unter `/api/` haben `Cache-Control: no-store`. Kein CORS: Seite und API kommen von derselben Adresse.

### Schüler (`/api/student`, nur Rolle `student`, sonst 403 `{"error": "Kein Zugriff"}`)

`GET /state` – kompletter Spielstand (auch Antwort von `pass` und `position`):

```json
{
  "user": {"id": 2, "username": "Khalil", "city_name": "Nova City", "coins": 50, "class_id": 1},
  "levels": [
    {"number": 1, "title": "Systemstart", "chapter": 1, "week": 1, "coin_reward": 25,
     "status": "completed", "attempts": 3,
     "unlocks": [{"code": "bauamt", "count": 1}]}
  ],
  "buildings": [
    {"id": 7, "code": "bauamt", "level": 1, "instance_number": 1, "x": 12, "y": 8}
  ],
  "catalog": {
    "bauamt": {"name": "Bauamt", "width": 3, "height": 3, "requires_access": true}
  },
  "modules": [{"chapter": 1, "solved": 2, "completed": 1, "total": 4}],
  "unlocked_zones": [1],
  "current_level": 2,
  "totals": {"levels_completed": 1, "levels_total": 20, "objects_placed": 1, "objects_total": 30,
             "tiles_placed": 9, "tiles_total": 310}
}
```

- `buildings[].x/y` = `null`, wenn noch nicht platziert.
- `modules[].solved` = Level mit `code_passed_at`; `completed` = Level mit `completed_at` (A09 zeigt `solved/total`).
- `current_level` = kleinste Levelnummer, die nicht `completed` ist; `null`, wenn alles fertig.
- `user.class_id` = `null`: ohne Klasse; das Frontend zeigt dann „Klasse beitreten“ im Menü oben rechts.

`POST /class` – Body `{"class_code": "PALFCU"}` (getrimmt, Groß- und Kleinschreibung egal): Konto ohne
Klasse tritt einer Klasse bei (auch nach „Klasse löschen“). Antwort (200) `{"class_id": 4, "class_name": "HBFI 12"}`.
Schon in einer Klasse → 409 `already_in_class` (vor der Codeprüfung, ein Wechsel ist nicht möglich),
kein Code → 400 `class_code_missing`, falscher Code → 404 `class_code_wrong`. nginx begrenzt den Pfad
mit eigenem Limit (60 sofort, danach 30 pro Minute und IP).

`POST /levels/<n>/attempt` – zählt einen Fehlversuch (`attempts += 1`, legt Fortschritt an).
Antwort `{"attempts": 4}`. `locked` → 409.

`POST /levels/<n>/pass` – Body optional `{"city_name": "Nova City"}` (nur Level 2, 1–40 Zeichen).
Erstes Bestehen: `attempts += 1`, `code_passed_at = jetzt`, Coins gutschreiben (`reward_claimed`),
Gebäudeinstanzen laut `level_unlocks` anlegen (unplatziert, `instance_number` läuft je Typ und Spieler weiter).
Erneutes Bestehen ändert nichts (außer `city_name` bei Level 2). `locked` → 409. Antwort: `GET /state`.

`PUT /buildings/<id>/position` – Body `{"x": 12, "y": 8}`. Prüft die Regeln aus Abschnitt 3 (Map aus
`CITY_MAP_PATH`). Ungültig → 409 `{"error": "<verständlicher Grund>"}`. Gültig → speichern; sind danach alle
Instanzen des Levels platziert und `code_passed_at` gesetzt, wird `completed_at` gesetzt. Antwort: `GET /state`.
Fremdes Gebäude → 404.

### Lehrkraft (`/api/teacher`, nur Rolle `teacher`, sonst 403 `{"error": "Kein Zugriff"}`)

`GET /classes` – zusätzlich `student_count` je Klasse.

`GET /classes/<id>/students`:

```json
[{"id": 3, "name": "Khalil", "level": 8, "completed": 7, "progress": 35, "week": 3,
  "last_active_at": "2026-12-13T09:42:00+00:00",
  "modules": [{"chapter": 1, "solved": 4, "total": 4}, {"chapter": 2, "solved": 3, "total": 6},
              {"chapter": 3, "solved": 0, "total": 4}, {"chapter": 4, "solved": 0, "total": 6}],
  "objects_placed": 8}]
```

`level` = aktuelles Level (wie `current_level`, 20 wenn fertig), `progress` = `completed / 20 * 100` gerundet,
`week` = `python_week` des aktuellen Levels.

`GET /classes/<id>/export.csv` (A15) – `text/csv; charset=utf-8` mit BOM, Trennzeichen `;`, eine Zeile je Schüler:
`Name;Variablen;Bedingungen;Schleifen;Funktionen;Level;Fortschritt (%);Zuletzt aktiv`
(Modulspalten als `gelöst/gesamt`, z. B. `4/4`). Dateiname per `Content-Disposition`.

`DELETE /classes/<id>` mit `{"class_code": "PALFCU"}` – löscht eine eigene Klasse. Der Code muss zur Klasse
passen, sonst 404 „Klasse nicht gefunden“, ohne Code 400: SQLite vergibt die ID einer gelöschten Klasse neu, und
ein Tab mit veralteter Liste soll nicht die neue Klasse mit derselben ID löschen. In einer Transaktion bekommen erst alle Konten der Klasse
`class_id` null, dann wird die Klasse gelöscht. Schülerkonten, Fortschritt und Gebäude bleiben; die Schüler
spielen ohne Klasse weiter und erscheinen in keiner Liste und keiner CSV, bis sie mit einem neuen Klassencode
über `POST /api/student/class` („Klasse beitreten“) wieder einer Klasse beitreten. Der Klassencode gilt danach
nicht mehr (Registrierung → 404 `class_code_wrong`). Antwort (200): `{"id": 4, "unlinked_students": 14}`.
Fremde oder unbekannte Klasse → 404 „Klasse nicht gefunden“ (wie bei `students` und `export.csv`, damit sich
fremde IDs nicht erkennen lassen), Schüler → 403. Neue Codes zieht `generate_class_code` zufällig aus
32^6 ≈ 1,07 Mrd. Möglichkeiten und prüft nur gegen bestehende Klassen; dass ein gelöschter Code zufällig
wieder vergeben wird, ist möglich, aber praktisch ausgeschlossen.

### Allgemein

- `users.last_active_at` wird bei jeder Schüler-/Lehrer-Anfrage aktualisiert.
- SQLite im WAL-Modus, `foreign_keys=ON`.
- Beim Start legt die App fehlende Katalogdaten (Level, Gebäudetypen, Freischaltungen) an, ohne Daten zu löschen.
  `seed.py` setzt dagegen alles zurück und legt Testkonten an.

## 5. Python-Laufzeit (Frontend)

- Pyodide läuft in einem Web Worker (`frontend/src/python/worker.js`), geladen aus `/pyodide/`.
- `frontend/src/python/engine.py`: führt Schülercode aus, simuliert `input()`, fängt Fehler ab und erklärt sie.
- `frontend/src/python/validators.py`: eine Funktion je Level, Name = `validator_key` (z. B. `level_01`).
- Hauptthread bricht nach 5 s ab, beendet den Worker und startet ihn neu (A12).
- Leveldaten (Texte, Startcode, Hinweise): `frontend/src/levels/levels.js`.
