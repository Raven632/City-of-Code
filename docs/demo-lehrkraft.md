# City of Code ausprobieren – für Lehrkräfte

**Adresse:** https://cityofcode.de
Die Zugangsdaten (Lehrkraft und zwei Schülerkonten) bekommen Sie separat.

City of Code ist ein Lernspiel für den Informatikunterricht. Schülerinnen und Schüler lösen Python-Aufgaben im Browser. Jede gelöste Mission schaltet ein Gebäude frei, das sie selbst in ihre Stadt setzen. Im Prototyp sind die Missionen 1–5 spielbar.

Empfohlen: ein aktueller Browser (Chrome, Edge oder Firefox) auf einem Computer oder Laptop. Beim ersten Öffnen des Spiels lädt der Browser einmalig etwa 7 MB für Python, danach geht es schnell. Eine Anmeldung gilt 8 Stunden und nur im jeweiligen Tab: Ein neuer Tab fragt noch einmal nach Benutzername und Passwort.

Tipp: Lehrkraft und Schülerkonto lassen sich gleichzeitig nutzen, zum Beispiel in einem zweiten Browser oder einem privaten Fenster.

Die Demo-Konten teilen sich alle, die diese Einladung bekommen haben. Wenn Sie sich abmelden, endet nur die Anmeldung in Ihrem Browser; andere Personen im selben Demo-Konto bleiben angemeldet.

---

## Rundgang (etwa 15 Minuten)

### 1. Als Lehrkraft (`lehrkraft.demo`)

1. **Anmelden** (oben rechts auf der Startseite). Nach der Anmeldung öffnet sich der Lehrerbereich von selbst.
2. Die **„Demo-Klasse“** hat 14 Schülerinnen und Schüler mit unterschiedlichem Stand.
   - Oben stehen die Zahl der Schüler, der Fortschritt im Schnitt und die letzte Aktivität.
   - Zwei Diagramme zeigen die gelösten Missionen je Modul und wo die Klasse gerade steht.
   - Der Fortschritt bezieht sich auf alle 20 geplanten Missionen: Wer die fünf Missionen des Prototyps geschafft hat, steht bei 25 % und im Diagramm bei „Fertig“.
3. In der Tabelle stehen für jede Person:
   - die aktuelle Mission und der Fortschritt;
   - die Module Variablen, Bedingungen, Schleifen und Funktionen;
   - die Woche und die letzte Aktivität.
4. **„CSV exportieren“** lädt die Tabelle für Excel herunter.
5. Oben rechts steht der **Klassencode** mit „Kopieren“. Wer ihn bei der Registrierung oder später im Spiel über das Menü oben rechts eingibt, landet in dieser Klasse. Schülerinnen und Schüler brauchen sonst keinen Code.

### 2. Eine fertige Stadt ansehen (`stadt.demo`)

1. Abmelden (Menü oben rechts mit dem Benutzernamen) und als `stadt.demo` anmelden.
2. Tab **„Stadt“**: Alle fünf Gebäude der Missionen 1–5 stehen, auf dem Ortsschild steht „Nova City“.
   - Mit dem Mausrad oder Plus/Minus unten links zoomen; das Symbol rechts daneben zeigt die ganze Stadt.
   - Mit gedrückter Maustaste lässt sich die Karte verschieben.
   - Mit dem Hammer unten links („Stadt bearbeiten“) ein Gebäude anklicken und neu setzen. Ob der Platz passt, prüft auch der Server.
3. Tab **„Fortschritt“**: Versuche je Mission und Status.

### 3. Selbst spielen (`schueler.demo`)

1. Als `schueler.demo` anmelden: Das Konto beginnt bei Mission 1.
2. **Auftrag:** Vor der Mission stellt Barbara die Lage vor und stellt eine kurze Frage. Erst nach der richtigen Antwort geht es weiter. Danach folgen eine kurze Erklärung mit Beispiel und „Los geht's“.
3. **Fehlermeldungen ansehen:** Der Startcode hat absichtlich einen Tippfehler. „Ausführen“ (oder Strg+Enter, am Mac ⌘+Enter) zeigt „Unbekannter Name (NameError) in Zeile 8“, den Vorschlag „Meintest du stadt?“ und den Link „Zur Zeile 8“.
4. **Hinweise:** Die Glühbirne oben im Codefenster gibt bis zu drei Hinweise (Denkansatz, Python-Konzept, Codegerüst). Danach lässt sich nach einer Rückfrage die Musterlösung ansehen und mit „In den Editor übernehmen“ einfügen.
5. **Mission lösen:** Die Ziele links oben werden abgehakt, dann folgt „Mission erfüllt“ mit „Jetzt platzieren“.
   - Das Gebäude setzen Sie per Klick auf die Karte: Grün heißt, der Platz passt; Gelb, er passt, ist aber ungünstig; Rot, er passt nicht.
   - „Automatisch platzieren“ sucht selbst einen Platz.
   - Erst wenn das Gebäude steht, ist die nächste Mission frei.
6. **Zurück als Lehrkraft:** Im Lehrerbereich auf „Aktualisieren“ klicken. In der Zeile von `schueler.demo` stehen jetzt Mission 2, 5 % und „Heute“ als letzte Aktivität.

### 4. Was sonst noch geht

- **Endlosschleife:** Ein Programm wie `while True: pass` wird nach 5 Sekunden gestoppt, die Seite bleibt bedienbar. Mit „Stopp“ geht es sofort.
- **Sprache:** Deutsch und Englisch, im Menü oben rechts.
- **Rollen:** Ein Schülerkonto, das die Lehrerseite (`cityofcode.de/#/teacher`) aufruft, bekommt „Kein Zugriff“.
- **Eigene Klasse:** Als Lehrkraft eine neue Klasse anlegen. Dann abmelden oder ein privates Fenster nutzen und sich über „Registrieren“ → „Schüler“ mit dem neuen Klassencode registrieren. Klassen im gemeinsamen Konto `lehrkraft.demo` löscht das City-of-Code-Team mit, wenn es die Demo zurücksetzt (`demo.py --reset`). Für Klassen, die bleiben sollen, registrieren Sie bitte ein eigenes Konto mit dem Code für Lehrkräfte.
- **Klasse löschen:** „Klasse löschen“ steht unten im Lehrerbereich. Die Schülerkonten bleiben mit ihrem Fortschritt bestehen, sie gehören danach nur keiner Klasse mehr an. Mit einem neuen Klassencode können die Schülerinnen und Schüler im Spiel über „Klasse beitreten“ (Menü oben rechts) wieder einer Klasse beitreten. Zum Ausprobieren am besten eine eigene Klasse anlegen und diese löschen. Wird die Demo-Klasse gelöscht, kann nur das City-of-Code-Team sie wiederherstellen.
- **Eigenes Konto:** Als Lehrkraft brauchen Sie den Code für Lehrkräfte, den Sie vom City-of-Code-Team bekommen. Schülerinnen und Schüler registrieren sich ohne Code. Der Klassencode ist für sie freiwillig: Ohne ihn spielen sie zunächst ohne Klasse und erscheinen in keiner Tabelle, bis sie den Klassencode im Spiel über das Menü oben rechts eintragen. In eine andere Klasse wechseln können sie danach nicht.

---

## Lösungen zum schnellen Durchklicken

**Jedes Schülerkonto hat eigene Zahlen.** In den Missionen 3–5 bekommt jede Person andere Werte (Erwachsene und Kinder, Holzbestand und Lieferung, Leistung der Stromstation). Die Zahlen hängen fest am Konto: Sie bleiben nach dem Neuladen und auf jedem Gerät gleich, Nachbarn in der Klasse sehen aber andere. Die eigenen Zahlen stehen im Auftrag, in den Zielen, im Startcode und in den Hinweisen. Die Lösungen unten stehen deshalb mit Platzhaltern aus dem Auftrag des jeweiligen Kontos: *A* Erwachsene, *K* Kinder, *H* Holz im Depot, *L* Lieferung, *W* Watt der Stromstation.

**Am schnellsten:** Glühbirne oben im Codefenster viermal klicken, die Musterlösung bestätigen, „In den Editor übernehmen“, „Ausführen“. Die Musterlösung enthält bereits die Zahlen dieses Kontos.

| Mission | Lösung (Zahlen aus dem eigenen Auftrag) |
|---|---|
| 1 Systemstart | `print("Leon")`, `print(17)`, dann `stadt = "CITY OF CODE"` und `print(stadt)` |
| 2 Der Name der Stadt | `stadtname = "Nova City"` und `print(stadtname)`. Danach fragt das Spiel „Diesen Stadtnamen übernehmen?“, mit „Übernehmen“ geht es weiter |
| 3 Die ersten Bewohner | `erwachsene = A`, `kinder = K`, `einwohner = erwachsene + kinder`, `print(einwohner)` |
| 4 Das Materialdepot | `holz = H`, `lieferung = L`, `holz += lieferung`, `print(holz)` |
| 5 Energieversorgung | `stunden = int(input("Betriebsstunden: "))`, `leistung = W`, `verbrauch = stunden * leistung`, `print(f"Verbrauch: {verbrauch} Wh")`. Die Eingabe steht im Feld unter dem Editor und ist mit den Stunden aus dem Auftrag vorbelegt |

So geht es am schnellsten:
- Jeder Befehl kommt im Editor in eine eigene Zeile.
- Vor jeder Mission ist die kurze Frage zu beantworten. Richtig ist:
  - Mission 1: `print("Hallo")`
  - Mission 2: `stadtname = "Nova City"`
  - Mission 3: `einwohner = erwachsene + kinder`
  - Mission 4: `holz += …` (die Zeile mit `+=`)
  - Mission 5: „Die Eingabe mit int() in eine Zahl umwandeln“
- Nach jeder Mission das Gebäude setzen, sonst bleibt die nächste gesperrt.

**Was als richtig zählt:** Geprüft wird, was das Programm tut, nicht wie es aussieht. Andere Variablennamen, eine andere Reihenfolge, `print()` mit mehreren Werten, `+` statt f-String oder `holz = holz + lieferung` statt `+=` bestehen ebenfalls; bei einem anderen Namen oder ohne f-String bzw. `+=` gibt es einen kurzen Tipp. Versteckte Tests führen das Programm mit anderen Zahlen und Eingaben noch einmal aus. Wer das Ergebnis fest eintippt, im Kopf rechnet, den falschen Rechenoperator nimmt oder bei `input()` das `int()` vergisst, bekommt eine Rückmeldung, die genau diesen Fehler nennt. Zahlen aus dem Auftrag einer anderen Person werden ebenfalls erkannt („Nimm die Zahlen aus dem Auftrag“).

---

## Gut zu wissen

- **Wo Python läuft:** nur im Browser, nicht auf dem Server.
- **Passwort vergessen:** Schreiben Sie uns den Benutzernamen, zum Beispiel als Antwort auf die Einladung. Wir setzen ein neues Passwort und schicken es Ihnen; Fortschritt, Klasse und Stadt bleiben erhalten.
- **Was gespeichert wird:** Benutzername, Passwort (nur als Hash), Klasse, Stadtname, Fortschritt mit Versuchen, letzte Aktivität und die gesetzten Gebäude. Keine E-Mail-Adressen und nicht der Code selbst: Der Entwurf bleibt im Browser.
- **Prototyp:** Missionen 6–20 sind geplant und auf der Startseite im „Lernweg“ zu sehen, aber noch nicht spielbar.
