# Stadtkarte (Tiled)

Stand: Dezember 2026. Verbindliches Format: [prototyp-schnittstellen.md](prototyp-schnittstellen.md), Abschnitt 3.

| Datei | Inhalt |
|---|---|
| `frontend/public/maps/city.tmj` | die persistente Stadtkarte (Tiled JSON) |
| `frontend/public/maps/tiles.png` | Tileset-Bild, nur für den Tiled-Editor (das Spiel zeichnet die Karte selbst) |
| `frontend/scripts/generate_map.py` | erzeugt beide Dateien (nur Python-Standardbibliothek, fester Zufallswert) |
| `frontend/scripts/check_map.py` | prüft die Karte gegen den Vertrag und simuliert das Bauen |
| `frontend/scripts/map_preview.png` | Draufsicht zur Kontrolle (ein Farbblock pro Zelle) |

## Überblick

- Größe **60 × 50 Tiles**, `orientation: "isometric"`, Tiles 64 × 32 px. Intern ein quadratisches Raster
  (`tile_x` nach Osten, `tile_y` nach Süden). In der Iso-Ansicht liegen Norden und Westen hinten,
  Süden und Osten vorne.
- Eine Insel im Meer: tiefes Wasser am Rand, flaches Wasser an der Küste, ein paar Felsen im Wasser.
  Hinten (Nord-/Westküste) Felsklippen, vorne (Süd-/Ostküste) Sandstrand mit Holzsteg.
- In den Nordklippen entspringt ein **Wasserfall** mit kleinem Becken. Der Fluss läuft am Westrand der
  Innenstadt nach Süden und mündet im Südwesten ins Meer. **3 Brücken**: Nordstraße, Allee West-Ost, Südstraße.
- Mitte: **runder Platz mit Brunnen** bei (30, 25), umgeben von Bänken, Blumen und Laternen.
  Vier Alleen führen vom Platz in alle Richtungen, dazu ein Raster aus Straßen.
- Fußwege: Klippenweg an der Westküste, Uferweg am Fluss, Rundweg um den See im Seepark,
  Weg zum Südstrand, Weg zum Steg.
- Waldgürtel im Norden, Nordwesten, Nordosten und Südwesten, Bäume am Flussufer, Seepark im Osten.
- Kamera-Start (`start_x`, `start_y`) = (30, 34): zwischen Platz und Gründerviertel.

### Bezirke

| Bezirk | Name | Lage | Bauland | Grundstücke |
|---|---|---|---|---|
| 1 | Gründerviertel | südlich des Platzes, zum Strand und Steg | 98 | 6×5, 6×5, 4×4, 2×4, 7×2 |
| 2 | Neue Mitte | die vier Blöcke rund um den Platz | 140 | 4 Blöcke aus 6×4 bzw. 7×4 + 3×3 |
| 3 | Wohnstadt | westlich des Flusses | 184 | 5 × 4×7, 2 × 4×6 (schmale Streifen für Häuser) |
| 4 | Zukunftsviertel | Norden und Osten | 216 | 6 × 6×6 |
| | | | **638** | 22 |

Kumuliert: Bezirk 1 = 98, 1–2 = 238, 1–3 = 422 (Mindestwerte 70 / 200 / 330).
Bezirk 4 hat sechs getrennte 6×6-Grundstücke. Vor der Universität (Level 20) werden in den offenen Bezirken
nur fünf große Gebäude gebaut, also bleibt immer mindestens ein 6×6-Grundstück frei.

## Ebenen

Alle Ebenen sind `tilelayer`, `data` hat die Länge `width * height`, 0 = leer. Reihenfolge und Namen exakt:

| Ebene | Inhalt auf dieser Karte |
|---|---|
| `Ground` | jede Zelle: `water_deep`, `water` (Meer), `sand` (Strand), `grass`, `meadow` (Wiesenflecken), `plaza`, `lot` (Grundstück) |
| `Water` | Wasser auf dem Land: Fluss, Becken, See (`water`), Wasserfall (`waterfall`) |
| `Cliffs` | `rock`: Klippen an Nord- und Westküste, Felsmassiv am Wasserfall, einzelne Felsen im Meer |
| `Roads` | `road`, `bridge` (Brücke = Straße über `Water`) |
| `Paths` | `path` (Fußweg), `pier` (Holzsteg über dem Meer) |
| `Nature` | `tree_pine`, `tree_round`, `boulder`, `flowers` |
| `Decorations` | `lamp` (Laternenstandort), `bench`, `fountain` |
| `Buildable` | `buildable` = Bauland (genau die `lot`-Zellen) |
| `Blocked` | `blocked` = nie bauen |
| `Access` | `access` = Straße, Brücke, Weg, Steg, Platz |
| `Zones` | `zone_1` … `zone_4` = Bezirk der Zelle |
| `Spawnpoints` | `spawn` = Startpunkte für Bürger-NPCs |

Die Markierungsebenen (`Buildable` bis `Spawnpoints`) sind in Tiled ausgeblendet (`visible: false`),
damit die Karte im Editor sauber aussieht. Das Spiel liest sie trotzdem.

Map-Properties: `start_x`, `start_y` (int), `zone_1_name` = "Gründerviertel", `zone_2_name` = "Neue Mitte",
`zone_3_name` = "Wohnstadt", `zone_4_name` = "Zukunftsviertel"; dazu die englischen Namen `zone_1_name_en` …
`zone_4_name_en` ("Founders' Quarter", "New Centre", "Residential Town", "Future Quarter"), die das Spiel bei
englischer Oberfläche zeigt.

## Tile-Typen

Ein eingebettetes Tileset `city` (`firstgid: 1`, `tiles.png`, 8 Spalten, 28 Tiles). Jedes Tile hat die
Eigenschaft `type`. **Code liest immer `type`, nie feste GIDs.** Zur Orientierung die aktuelle Belegung:

| GID | Typ | GID | Typ | GID | Typ | GID | Typ |
|---|---|---|---|---|---|---|---|
| 1 | `water_deep` | 8 | `lot` | 15 | `flowers` | 22 | `blocked` |
| 2 | `water` | 9 | `road` | 16 | `waterfall` | 23 | `access` |
| 3 | `sand` | 10 | `path` | 17 | `lamp` | 24 | `zone_1` |
| 4 | `grass` | 11 | `bridge` | 18 | `bench` | 25 | `zone_2` |
| 5 | `meadow` | 12 | `tree_pine` | 19 | `pier` | 26 | `zone_3` |
| 6 | `rock` | 13 | `tree_round` | 20 | `fountain` | 27 | `zone_4` |
| 7 | `plaza` | 14 | `boulder` | 21 | `buildable` | 28 | `spawn` |

`tiles.png` zeigt jeden Typ als 64 × 32-Raute in eigener Farbe; Objekte (Bäume, Laterne, Bank, Brunnen …)
als kleines Symbol, Markierungen als halbtransparente, getönte Rauten.

## Regeln

- `Buildable` nur auf `lot`-Boden (erlaubt wäre auch `grass`), nie auf Wasser, Fels, Straße, Weg, Platz,
  Bäumen oder Deko. Jede `Buildable`-Zelle liegt in einem Bezirk.
- In einem Bezirk ist jede Zelle mit Wasser, Fels, Straße, Brücke, Weg, Steg, Baum, Stein, Blumen, Deko,
  Strand oder Platzboden `Blocked`. Keine Zelle ist zugleich `Buildable` und `Blocked`.
- `Access` = jede Straßen-, Brücken-, Weg-, Steg- und Platzzelle. Die Grundstücke grenzen an Straßen
  oder Wege, Gebäude mit `requires_access` finden also überall am Rand Zugang.
- `Zones`: jede Landzelle gehört zu einem Bezirk, nur das Meer und der Platz mit Grünring (Radius ≈ 3,6) nicht.
- 54 Laternen stehen an Straßen in allen Bezirken (8 davon an den Einfahrten zum Platz),
  15 an Straßen der Wohnstadt (Level 13 „Die Nachtschicht“).
- 10 Spawnpoints: 4 am Brunnen, 6 auf Fußwegen (Uferweg, Klippenweg, Seepark, Weg zum Steg).
- Platzierung (Backend und Frontend identisch, Abschnitt 3 im Vertrag): Footprint in der Karte,
  jede Zelle `Buildable` und nicht `Blocked`, im offenen Bezirk, keine Überlappung, bei `requires_access`
  eine `Access`-Zelle direkt neben dem Footprint (4er-Nachbarschaft).

## Neu erzeugen und prüfen

```
python frontend/scripts/generate_map.py && python frontend/scripts/check_map.py
```

- `generate_map.py --preview` schreibt zusätzlich `frontend/scripts/map_preview.png`
  (Draufsicht, Grundstücke nach Bezirk getönt, Bezirksgrenzen als dunkle Linien).
- Gleicher Code ergibt immer dieselbe Karte (fester `SEED`). Planfehler (z. B. Straße auf Fels,
  Grundstück im Fluss) werden aufgelistet, das Skript endet dann mit Exit-Code 1.
- `check_map.py` prüft: JSON-Struktur, Tileset (jedes Tile mit `type`), Ebenennamen und Längen, erlaubte
  Typen je Ebene, Map-Properties, alle Regeln oben, Bauland je Bezirk (gesamt 550–650, Bezirk 1 ≥ 70,
  1–2 ≥ 200, 1–3 ≥ 330), Platzbedarf je Bezirk, und simuliert das Bauen mit den Platzierungsregeln:
  - **gierig**: alle 30 Gebäude Level für Level (Bezirke öffnen nach Level 4, 10, 14), größte zuerst;
  - **zufällig**: 300 Durchläufe, jedes Gebäude an eine zufällige gültige Position. Ziel ≥ 95 %.
- Aktuelles Ergebnis: gierig ok, zufällig 98,7 % (296/300). Die wenigen Fehlschläge betreffen das
  Recyclingzentrum (4×4, Level 14), wenn die Häuser aus Level 11 alle 4×4-Flächen zerstückelt haben.
  Exit-Code 0 = alles in Ordnung.

## In Tiled öffnen und bearbeiten

1. [Tiled](https://www.mapeditor.org/) ab Version 1.10 installieren.
2. `frontend/public/maps/city.tmj` öffnen. Das Tileset ist eingebettet und lädt `tiles.png` aus demselben Ordner.
3. Markierungsebenen bei Bedarf über das Augen-Symbol in der Ebenenliste einblenden
   (z. B. `Zones` und `Buildable`, um Bezirke und Bauland zu sehen).
4. Eigenschaften eines Tiles: im Tileset-Fenster anklicken, dann steht `type` unter „Custom Properties“.

Am besten wird die Karte **im Generator** geändert (`LOTS`, `ROADS`, `PATHS`, `RIVER`, `ZONE_AREAS` usw. oben in
`generate_map.py`), dann neu erzeugt und geprüft. Wer direkt in Tiled malt, muss wissen, dass der
nächste Lauf des Generators die Datei überschreibt. Dabei gilt:

- Ebenen nicht umbenennen, nicht umsortieren, keine Objektebenen oder weiteren Tilesets anlegen.
- Pro Ebene nur die erlaubten Typen verwenden (siehe Tabelle oben).
- Markierungen mitpflegen: neues Bauland braucht `lot` in `Ground`, `buildable` und eine Zone;
  neue Straßen/Wege brauchen `access`; neue Hindernisse in einem Bezirk brauchen `blocked`.
- Als JSON-Karte (`.tmj`) speichern, Tileset eingebettet lassen.
- Danach immer `python frontend/scripts/check_map.py` ausführen.
