# Testprotokoll: Validatoren (A03)

Automatisch erzeugt mit `npm run test:levels` (Pyodide 314.0.8).

Ergebnis: **900 von 900 Prüfungen bestanden**.

## Was geprüft wird

- Jede Mission läuft mit der Musterlösung, mehreren richtigen und falschen Beispiellösungen und dem Startcode.
- Richtige Lösungen sind absichtlich verschieden geschrieben: andere Variablennamen, andere Reihenfolge, f-String, `+` oder `print()` mit mehreren Werten, `+=` oder `x = x + n`.
- Falsche Lösungen müssen nicht nur durchfallen, sondern die passende Rückmeldung zeigen (Spalte „Rückmeldung enthält“).
- Die Validatoren prüfen das Verhalten: Versteckte Tests tauschen die Zahlen bzw. Eingaben aus und führen das Programm erneut aus. Fest eingetippte Ergebnisse fallen so auf.
- Missionen 3–5 haben eigene Zahlen je Konto. Sie laufen mit den Standardwerten und 7 Benutzer-IDs; die Spalte „ok“ zählt die Durchläufe.

## Eigene Zahlen

Die Zahlen hängen nur von Benutzer-ID und Mission ab (`frontend/src/levels/params.js`). Benachbarte IDs bekommen immer verschiedene Zahlen.

| Mission | Kombinationen | Pool ok |
|---|---|---|
| 3 | 56 | ✓ |
| 4 | 371 | ✓ |
| 5 | 190 | ✓ |

Beispiele:

| Mission | Standard | ID 1 | ID 2 | ID 3 | ID 17 | ID 42 | ID 311 | ID 4711 |
|---|---|---|---|---|---|---|---|---|
| 3 | erwachsene 2, kinder 3, einwohner 5 | erwachsene 4, kinder 3, einwohner 7 | erwachsene 3, kinder 2, einwohner 5 | erwachsene 4, kinder 2, einwohner 6 | erwachsene 5, kinder 9, einwohner 14 | erwachsene 7, kinder 6, einwohner 13 | erwachsene 8, kinder 4, einwohner 12 | erwachsene 8, kinder 6, einwohner 14 |
| 4 | holz 100, lieferung 50, bestand 150 | holz 230, lieferung 30, bestand 260 | holz 220, lieferung 35, bestand 255 | holz 110, lieferung 25, bestand 135 | holz 130, lieferung 90, bestand 220 | holz 120, lieferung 40, bestand 160 | holz 250, lieferung 40, bestand 290 | holz 220, lieferung 25, bestand 245 |
| 5 | leistung 200, stunden 8, verbrauch 1600 | leistung 200, stunden 8, verbrauch 1600 | leistung 360, stunden 8, verbrauch 2880 | leistung 240, stunden 8, verbrauch 1920 | leistung 400, stunden 11, verbrauch 4400 | leistung 180, stunden 10, verbrauch 1800 | leistung 320, stunden 6, verbrauch 1920 | leistung 320, stunden 9, verbrauch 2880 |

## Ergebnisse

| Mission | Fall | erwartet | Rückmeldung enthält | ok | |
|---|---|---|---|---|---|
| 1 | Leveltext ohne offene Platzhalter | besteht |  | 1 von 1 | ✓ |
| 1 | Musterlösung | besteht |  | 1 von 1 | ✓ |
| 1 | richtig #1 | besteht |  | 1 von 1 | ✓ |
| 1 | richtig #2 | besteht |  | 1 von 1 | ✓ |
| 1 | richtig #3 | besteht |  | 1 von 1 | ✓ |
| 1 | richtig #4 | besteht |  | 1 von 1 | ✓ |
| 1 | richtig #5 | besteht |  | 1 von 1 | ✓ |
| 1 | richtig #6 | besteht |  | 1 von 1 | ✓ |
| 1 | richtig #7 | besteht |  | 1 von 1 | ✓ |
| 1 | richtig #8 | besteht |  | 1 von 1 | ✓ |
| 1 | richtig #9 | besteht |  | 1 von 1 | ✓ |
| 1 | richtig #10 | besteht |  | 1 von 1 | ✓ |
| 1 | richtig #11 | besteht |  | 1 von 1 | ✓ |
| 1 | richtig #12 | besteht |  | 1 von 1 | ✓ |
| 1 | falsch #1 (NameError nicht repariert) | besteht nicht | »NameError« | 1 von 1 | ✓ |
| 1 | falsch #2 (Alter als Text statt als Zahl) | besteht nicht | »als Zahl« | 1 von 1 | ✓ |
| 1 | falsch #3 (kein Name ausgegeben) | besteht nicht | »Namen als Text« | 1 von 1 | ✓ |
| 1 | falsch #4 (Variable stadt nicht benutzt) | besteht nicht | »tippst den Stadtnamen selbst« | 1 von 1 | ✓ |
| 1 | falsch #5 (Syntaxfehler (Klammer fehlt)) | besteht nicht | »Syntaxfehler« | 1 von 1 | ✓ |
| 1 | falsch #6 (Name nur in einem Zweig, der nie läuft) | besteht nicht | »Namen als Text« | 1 von 1 | ✓ |
| 1 | falsch #7 (Zahl nur im toten Zweig, ausgegeben wird Text) | besteht nicht | »als Zahl« | 1 von 1 | ✓ |
| 1 | falsch #8 (Alter als Text (f-String mit fester Zahl)) | besteht nicht | »als Zahl« | 1 von 1 | ✓ |
| 1 | falsch #9 (Stadtname fest eingetippt, print(stadt) läuft nie (versteckter Test)) | besteht nicht | »tippst den Stadtnamen selbst« | 1 von 1 | ✓ |
| 1 | falsch #10 (Variable in stdat umbenannt statt Tippfehler repariert) | besteht nicht | »umbenannt« | 1 von 1 | ✓ |
| 1 | falsch #11 (Variablenname in Anführungszeichen) | besteht nicht | »das Wort« | 1 von 1 | ✓ |
| 1 | falsch #12 (nur Beschriftung des Stadtnamens, kein Name) | besteht nicht | »Namen als Text« | 1 von 1 | ✓ |
| 1 | falsch #13 (str() mit fester Zahl zählt wie Text) | besteht nicht | »als Zahl« | 1 von 1 | ✓ |
| 1 | falsch #14 (.format() mit fester Zahl zählt wie Text) | besteht nicht | »als Zahl« | 1 von 1 | ✓ |
| 1 | falsch #15 (str(alter) gebildet, aber nicht ausgegeben) | besteht nicht | »als Zahl« | 1 von 1 | ✓ |
| 1 | Startcode | besteht nicht |  | 1 von 1 | ✓ |
| 2 | Leveltext ohne offene Platzhalter | besteht |  | 1 von 1 | ✓ |
| 2 | Musterlösung | besteht |  | 1 von 1 | ✓ |
| 2 | richtig #1 | besteht |  | 1 von 1 | ✓ |
| 2 | richtig #2 | besteht |  | 1 von 1 | ✓ |
| 2 | richtig #3 | besteht |  | 1 von 1 | ✓ |
| 2 | richtig #4 | besteht |  | 1 von 1 | ✓ |
| 2 | richtig #5 | besteht |  | 1 von 1 | ✓ |
| 2 | richtig #6 | besteht |  | 1 von 1 | ✓ |
| 2 | richtig #7 | besteht | »funktioniert genauso« | 1 von 1 | ✓ |
| 2 | richtig #8 | besteht | »Schreibweise« | 1 von 1 | ✓ |
| 2 | richtig #9 | besteht |  | 1 von 1 | ✓ |
| 2 | richtig #10 | besteht | »stadt funktioniert genauso« | 1 von 1 | ✓ |
| 2 | richtig #11 | besteht | »ort funktioniert genauso« | 1 von 1 | ✓ |
| 2 | richtig #12 | besteht |  | 1 von 1 | ✓ |
| 2 | richtig #13 | besteht | »funktioniert genauso« | 1 von 1 | ✓ |
| 2 | richtig #14 | besteht | »funktioniert genauso« | 1 von 1 | ✓ |
| 2 | richtig #15 | besteht | »funktioniert genauso« | 1 von 1 | ✓ |
| 2 | richtig #16 | besteht | »jeder Buchstabe« | 1 von 1 | ✓ |
| 2 | richtig #17 | besteht | »jeder Buchstabe« | 1 von 1 | ✓ |
| 2 | falsch #1 (Ausgabe fest eingetragen, Variable nicht benutzt) | besteht nicht | »direkt in print()« | 1 von 1 | ✓ |
| 2 | falsch #2 (Variablenname in Anführungszeichen) | besteht nicht | »das Wort« | 1 von 1 | ✓ |
| 2 | falsch #3 (Zahl statt Text) | besteht nicht | »kein Text« | 1 von 1 | ✓ |
| 2 | falsch #4 (leerer Name) | besteht nicht | »noch leer« | 1 von 1 | ✓ |
| 2 | falsch #5 (Name länger als 40 Zeichen) | besteht nicht | »höchstens 40« | 1 von 1 | ✓ |
| 2 | falsch #6 (keine Variable) | besteht nicht | »in einer Variable« | 1 von 1 | ✓ |
| 2 | falsch #7 (keine Ausgabe) | besteht nicht | »print()« | 1 von 1 | ✓ |
| 2 | falsch #8 (Syntaxfehler (Anführungszeichen fehlen)) | besteht nicht | »Syntaxfehler« | 1 von 1 | ✓ |
| 2 | falsch #9 (NameError (Tippfehler)) | besteht nicht | »stadtname« | 1 von 1 | ✓ |
| 2 | falsch #10 (fest eingetippt, print(stadtname) läuft nie (versteckter Test)) | besteht nicht | »Versteckter Test« | 1 von 1 | ✓ |
| 2 | falsch #11 (fest eingetippt, Variable nur nebenbei gelesen) | besteht nicht | »direkt in print()« | 1 von 1 | ✓ |
| 2 | falsch #12 (nur ein Teil des Namens) | besteht nicht | »ganzen Namen« | 1 von 1 | ✓ |
| 2 | Startcode | besteht nicht |  | 1 von 1 | ✓ |
| 3 | Leveltext ohne offene Platzhalter | besteht |  | 8 von 8 | ✓ |
| 3 | Musterlösung | besteht |  | 8 von 8 | ✓ |
| 3 | richtig #1 | besteht |  | 8 von 8 | ✓ |
| 3 | richtig #2 | besteht |  | 8 von 8 | ✓ |
| 3 | richtig #3 | besteht |  | 8 von 8 | ✓ |
| 3 | richtig #4 | besteht |  | 8 von 8 | ✓ |
| 3 | richtig #5 | besteht |  | 8 von 8 | ✓ |
| 3 | richtig #6 | besteht |  | 8 von 8 | ✓ |
| 3 | richtig #7 | besteht |  | 8 von 8 | ✓ |
| 3 | richtig #8 | besteht |  | 8 von 8 | ✓ |
| 3 | richtig #9 | besteht |  | 8 von 8 | ✓ |
| 3 | falsch #1 (Ergebnis fest ausgegeben, keine Rechnung) | besteht nicht | »selbst ausgerechnet« | 8 von 8 | ✓ |
| 3 | falsch #2 (im Kopf gerechnet) | besteht nicht | »selbst ausgerechnet« | 8 von 8 | ✓ |
| 3 | falsch #3 (mit Zahlen statt Variablen gerechnet) | besteht nicht | »selbst ausgerechnet« | 8 von 8 | ✓ |
| 3 | falsch #4 (Zahlen als Text (Ergebnis wird aneinandergehängt)) | besteht nicht | »keine Zahl« | 8 von 8 | ✓ |
| 3 | falsch #5 (falscher Operator (*)) | besteht nicht | »Pluszeichen« | 8 von 8 | ✓ |
| 3 | falsch #6 (falscher Operator (-)) | besteht nicht | »Pluszeichen« | 8 von 8 | ✓ |
| 3 | falsch #7 (Ergebnis danach fest überschrieben (versteckter Test)) | besteht nicht | »Versteckter Test« | 8 von 8 | ✓ |
| 3 | falsch #8 (Variablenname in Anführungszeichen) | besteht nicht | »das Wort« | 8 von 8 | ✓ |
| 3 | falsch #9 (keine Ausgabe) | besteht nicht | »print()« | 8 von 8 | ✓ |
| 3 | falsch #10 (berechnet, aber feste Zahl ausgegeben) | besteht nicht | »feste Zahl« | 8 von 8 | ✓ |
| 3 | falsch #11 (NameError (Ausgabe vor der Rechnung)) | besteht nicht | »NameError« | 8 von 8 | ✓ |
| 3 | falsch #12 (TypeError (Zahl + Text)) | besteht nicht | »TypeError« | 8 von 8 | ✓ |
| 3 | falsch #13 (Rechnung nur im toten Zweig (versteckter Test)) | besteht nicht | »Versteckter Test« | 8 von 8 | ✓ |
| 3 | falsch #14 (um eins verrechnet) | besteht nicht | »erwartet ist« | 8 von 8 | ✓ |
| 3 | falsch #15 (Ausgabe weicht von der Rechnung ab) | besteht nicht | »Ausgabe zeigt nicht« | 8 von 8 | ✓ |
| 3 | falsch #16 (Zahlen eines anderen Auftrags) | besteht nicht | »Nimm die Zahlen aus dem Auftrag« | 8 von 8 | ✓ |
| 3 | falsch #17 (beide Variablen mit derselben Zahl) | besteht nicht | »Nimm die Zahlen aus dem Auftrag« | 8 von 8 | ✓ |
| 3 | falsch #18 (keine Variablen) | besteht nicht | »Lege eine Variable« | 8 von 8 | ✓ |
| 3 | falsch #19 (Kommazahl) | besteht nicht | »ganzen Zahlen« | 8 von 8 | ✓ |
| 3 | Startcode | besteht nicht |  | 8 von 8 | ✓ |
| 4 | Leveltext ohne offene Platzhalter | besteht |  | 8 von 8 | ✓ |
| 4 | Musterlösung | besteht |  | 8 von 8 | ✓ |
| 4 | richtig #1 | besteht |  | 8 von 8 | ✓ |
| 4 | richtig #2 | besteht |  | 8 von 8 | ✓ |
| 4 | richtig #3 | besteht |  | 8 von 8 | ✓ |
| 4 | richtig #4 | besteht |  | 8 von 8 | ✓ |
| 4 | richtig #5 | besteht | »Kurzform« | 8 von 8 | ✓ |
| 4 | richtig #6 | besteht |  | 8 von 8 | ✓ |
| 4 | richtig #7 | besteht |  | 8 von 8 | ✓ |
| 4 | richtig #8 | besteht |  | 8 von 8 | ✓ |
| 4 | falsch #1 (im Kopf gerechnet, fester Wert) | besteht nicht | »festen Wert« | 8 von 8 | ✓ |
| 4 | falsch #2 (Ausgabe fest eingetragen) | besteht nicht | »fertige Zahl« | 8 von 8 | ✓ |
| 4 | falsch #3 (Ergebnis nicht gespeichert) | besteht nicht | »nirgends« | 8 von 8 | ✓ |
| 4 | falsch #4 (Bestand überschrieben) | besteht nicht | »festen Wert« | 8 von 8 | ✓ |
| 4 | falsch #5 (Ausgabe vor der Erhöhung) | besteht nicht | »alten Bestand« | 8 von 8 | ✓ |
| 4 | falsch #6 (falscher Operator (-=)) | besteht nicht | »-=« | 8 von 8 | ✓ |
| 4 | falsch #7 (danach fest überschrieben (versteckter Test)) | besteht nicht | »festen Wert« | 8 von 8 | ✓ |
| 4 | falsch #8 (Bestand danach verdoppelt) | besteht nicht | »Die Lieferung bringt« | 8 von 8 | ✓ |
| 4 | falsch #9 (Zahlen als Text) | besteht nicht | »Text« | 8 von 8 | ✓ |
| 4 | falsch #10 (NameError (kein Startbestand)) | besteht nicht | »NameError« | 8 von 8 | ✓ |
| 4 | falsch #11 (Variablenname in Anführungszeichen) | besteht nicht | »das Wort« | 8 von 8 | ✓ |
| 4 | falsch #12 (+= nur bei kleinem Startbestand (versteckter Test)) | besteht nicht | »übersprungen« | 8 von 8 | ✓ |
| 4 | falsch #13 (Lieferung 0) | besteht nicht | »Lieferung von« | 8 von 8 | ✓ |
| 4 | falsch #14 (*= statt +=) | besteht nicht | »*=« | 8 von 8 | ✓ |
| 4 | falsch #15 (Ergebnis in neuer Variable, Bestand unverändert) | besteht nicht | »selbst steigen« | 8 von 8 | ✓ |
| 4 | falsch #16 (Startbestand eines anderen Auftrags) | besteht nicht | »Nimm die Zahl aus dem Auftrag« | 8 von 8 | ✓ |
| 4 | falsch #17 (falsche Liefermenge) | besteht nicht | »Die Lieferung bringt« | 8 von 8 | ✓ |
| 4 | falsch #18 (Variable lieferung angelegt, aber feste Zahl benutzt) | besteht nicht | »festen Zahl« | 8 von 8 | ✓ |
| 4 | Startcode | besteht nicht |  | 8 von 8 | ✓ |
| 5 | Leveltext ohne offene Platzhalter | besteht |  | 8 von 8 | ✓ |
| 5 | Musterlösung | besteht |  | 8 von 8 | ✓ |
| 5 | richtig #1 | besteht |  | 8 von 8 | ✓ |
| 5 | richtig #2 | besteht |  | 8 von 8 | ✓ |
| 5 | richtig #3 | besteht |  | 8 von 8 | ✓ |
| 5 | richtig #4 | besteht |  | 8 von 8 | ✓ |
| 5 | richtig #5 | besteht |  | 8 von 8 | ✓ |
| 5 | richtig #6 | besteht |  | 8 von 8 | ✓ |
| 5 | richtig #7 | besteht |  | 8 von 8 | ✓ |
| 5 | richtig #8 | besteht | »f-String« | 8 von 8 | ✓ |
| 5 | richtig #9 | besteht | »f-String« | 8 von 8 | ✓ |
| 5 | richtig #10 | besteht | »f-String« | 8 von 8 | ✓ |
| 5 | richtig #11 | besteht |  | 8 von 8 | ✓ |
| 5 | richtig #12 | besteht |  | 8 von 8 | ✓ |
| 5 | falsch #1 (Ergebnis fest eingetippt (versteckter Test mit anderer Eingabe)) | besteht nicht | »fest einzutippen« | 8 von 8 | ✓ |
| 5 | falsch #2 (input() nicht mit int() umgewandelt (Text wird wiederholt)) | besteht nicht | »int()« | 8 von 8 | ✓ |
| 5 | falsch #3 (f vor dem String vergessen) | besteht nicht | »fehlt das f« | 8 von 8 | ✓ |
| 5 | falsch #4 (falsche Rechnung (+ statt *)) | besteht nicht | »müsste der Verbrauch« | 8 von 8 | ✓ |
| 5 | falsch #5 (Ausgabe ohne »Verbrauch«) | besteht nicht | »so aussehen« | 8 von 8 | ✓ |
| 5 | falsch #6 (Einheit Wh fehlt) | besteht nicht | »so aussehen« | 8 von 8 | ✓ |
| 5 | falsch #7 (float() statt int()) | besteht nicht | »float()« | 8 von 8 | ✓ |
| 5 | falsch #8 (Absturz (NameError, Tippfehler)) | besteht nicht | »NameError« | 8 von 8 | ✓ |
| 5 | falsch #9 (keine Multiplikation (Leistung auf 1 gesetzt)) | besteht nicht | »Leistung von {{leistung}} Watt« | 8 von 8 | ✓ |
| 5 | falsch #10 (Leistung eines anderen Auftrags) | besteht nicht | »Leistung von {{leistung}} Watt« | 8 von 8 | ✓ |
| 5 | falsch #11 (int() erst nach der Rechnung (Text wird wiederholt)) | besteht nicht | »int(input« | 8 von 8 | ✓ |
| 5 | falsch #12 (Stunden fest im Code statt input()) | besteht nicht | »mit input() ab« | 8 von 8 | ✓ |
| 5 | falsch #13 (Ausgabe nur bei wenigen Stunden (versteckter Test)) | besteht nicht | »müsste der Verbrauch« | 8 von 8 | ✓ |
| 5 | Startcode | besteht nicht |  | 8 von 8 | ✓ |
| 6 | Leveltext ohne offene Platzhalter | besteht |  | 1 von 1 | ✓ |
| 6 | Musterlösung | besteht |  | 1 von 1 | ✓ |
| 6 | richtig #1 | besteht |  | 1 von 1 | ✓ |
| 6 | richtig #2 | besteht |  | 1 von 1 | ✓ |
| 6 | richtig #3 | besteht |  | 1 von 1 | ✓ |
| 6 | falsch #1 (Begrüßung fest eingetippt (versteckter Test mit anderen Namen)) | besteht nicht |  | 1 von 1 | ✓ |
| 6 | falsch #2 (nur ein input()) | besteht nicht |  | 1 von 1 | ✓ |
| 6 | falsch #3 (kein f-String (Verkettung mit +)) | besteht nicht |  | 1 von 1 | ✓ |
| 6 | falsch #4 (f vor dem String vergessen) | besteht nicht |  | 1 von 1 | ✓ |
| 6 | falsch #5 (Reihenfolge der Namen vertauscht) | besteht nicht |  | 1 von 1 | ✓ |
| 6 | falsch #6 (Nachname fehlt in der Begrüßung) | besteht nicht |  | 1 von 1 | ✓ |
| 6 | falsch #7 (Syntaxfehler (Anführungszeichen nicht geschlossen)) | besteht nicht |  | 1 von 1 | ✓ |
| 6 | Startcode | besteht nicht |  | 1 von 1 | ✓ |
| 7 | Leveltext ohne offene Platzhalter | besteht |  | 1 von 1 | ✓ |
| 7 | Musterlösung | besteht |  | 1 von 1 | ✓ |
| 7 | richtig #1 | besteht |  | 1 von 1 | ✓ |
| 7 | richtig #2 | besteht |  | 1 von 1 | ✓ |
| 7 | richtig #3 | besteht |  | 1 von 1 | ✓ |
| 7 | falsch #1 (int() statt float() (Kommabeträge stürzen ab)) | besteht nicht |  | 1 von 1 | ✓ |
| 7 | falsch #2 (nicht auf zwei Nachkommastellen formatiert) | besteht nicht |  | 1 von 1 | ✓ |
| 7 | falsch #3 (falsche Rechnung (Ausgaben minus Budget)) | besteht nicht |  | 1 von 1 | ✓ |
| 7 | falsch #4 (Ergebnis fest eingetippt (versteckter Test mit anderen Beträgen)) | besteht nicht |  | 1 von 1 | ✓ |
| 7 | falsch #5 (round() zeigt 1299.5 statt 1299.50) | besteht nicht |  | 1 von 1 | ✓ |
| 7 | falsch #6 (Absturz: Text minus Text (TypeError)) | besteht nicht |  | 1 von 1 | ✓ |
| 7 | falsch #7 (falsches Ausgabeformat) | besteht nicht |  | 1 von 1 | ✓ |
| 7 | Startcode | besteht nicht |  | 1 von 1 | ✓ |
| 8 | Leveltext ohne offene Platzhalter | besteht |  | 1 von 1 | ✓ |
| 8 | Musterlösung | besteht |  | 1 von 1 | ✓ |
| 8 | richtig #1 | besteht |  | 1 von 1 | ✓ |
| 8 | richtig #2 | besteht |  | 1 von 1 | ✓ |
| 8 | richtig #3 | besteht |  | 1 von 1 | ✓ |
| 8 | falsch #1 (Grenze falsch (> statt >=, bei genau 10)) | besteht nicht |  | 1 von 1 | ✓ |
| 8 | falsch #2 (keine Eingabe mit input()) | besteht nicht |  | 1 von 1 | ✓ |
| 8 | falsch #3 (Ergebnis fest eingetippt, kein if/else) | besteht nicht |  | 1 von 1 | ✓ |
| 8 | falsch #4 (zwei einzelne if statt if/else) | besteht nicht |  | 1 von 1 | ✓ |
| 8 | falsch #5 (Meldung zusätzlich außerhalb von if/else) | besteht nicht |  | 1 von 1 | ✓ |
| 8 | falsch #6 (Vergleich falsch herum) | besteht nicht |  | 1 von 1 | ✓ |
| 8 | falsch #7 (Absturz: Text mit Zahl verglichen (int() fehlt)) | besteht nicht |  | 1 von 1 | ✓ |
| 8 | falsch #8 (Syntaxfehler (Doppelpunkt fehlt)) | besteht nicht |  | 1 von 1 | ✓ |
| 8 | Startcode | besteht nicht |  | 1 von 1 | ✓ |
| 9 | Leveltext ohne offene Platzhalter | besteht |  | 1 von 1 | ✓ |
| 9 | Musterlösung | besteht |  | 1 von 1 | ✓ |
| 9 | richtig #1 | besteht |  | 1 von 1 | ✓ |
| 9 | richtig #2 | besteht |  | 1 von 1 | ✓ |
| 9 | richtig #3 | besteht |  | 1 von 1 | ✓ |
| 9 | falsch #1 (Ergebnis fest eingetippt, keine Bedingung) | besteht nicht |  | 1 von 1 | ✓ |
| 9 | falsch #2 (kein not (Vergleich mit == False)) | besteht nicht |  | 1 von 1 | ✓ |
| 9 | falsch #3 (or statt and (Einsatz auch ohne Feuer)) | besteht nicht |  | 1 von 1 | ✓ |
| 9 | falsch #4 (falsche Logik (not am falschen Wert)) | besteht nicht |  | 1 von 1 | ✓ |
| 9 | falsch #5 (vorgegebene Variablen umbenannt) | besteht nicht |  | 1 von 1 | ✓ |
| 9 | falsch #6 (else fehlt (beide Meldungen)) | besteht nicht |  | 1 von 1 | ✓ |
| 9 | falsch #7 (Syntaxfehler (Doppelpunkt fehlt)) | besteht nicht |  | 1 von 1 | ✓ |
| 9 | Startcode | besteht nicht |  | 1 von 1 | ✓ |
| 10 | Leveltext ohne offene Platzhalter | besteht |  | 1 von 1 | ✓ |
| 10 | Musterlösung | besteht |  | 1 von 1 | ✓ |
| 10 | richtig #1 | besteht |  | 1 von 1 | ✓ |
| 10 | richtig #2 | besteht |  | 1 von 1 | ✓ |
| 10 | richtig #3 | besteht |  | 1 von 1 | ✓ |
| 10 | falsch #1 (kein or (zwei Stopp-Zweige)) | besteht nicht |  | 1 von 1 | ✓ |
| 10 | falsch #2 (falsche Reihenfolge (gelb bei Störung zeigt Achtung)) | besteht nicht |  | 1 von 1 | ✓ |
| 10 | falsch #3 (drei einzelne if statt if/elif/else) | besteht nicht |  | 1 von 1 | ✓ |
| 10 | falsch #4 (and statt or) | besteht nicht |  | 1 von 1 | ✓ |
| 10 | falsch #5 (stoerung in Anführungszeichen (immer True)) | besteht nicht |  | 1 von 1 | ✓ |
| 10 | falsch #6 (Ergebnis fest eingetippt) | besteht nicht |  | 1 von 1 | ✓ |
| 10 | falsch #7 (Syntaxfehler (= statt ==)) | besteht nicht |  | 1 von 1 | ✓ |
| 10 | Startcode | besteht nicht |  | 1 von 1 | ✓ |
| 11 | Leveltext ohne offene Platzhalter | besteht |  | 1 von 1 | ✓ |
| 11 | Musterlösung | besteht |  | 1 von 1 | ✓ |
| 11 | richtig #1 | besteht |  | 1 von 1 | ✓ |
| 11 | richtig #2 | besteht |  | 1 von 1 | ✓ |
| 11 | richtig #3 | besteht |  | 1 von 1 | ✓ |
| 11 | richtig #4 | besteht |  | 1 von 1 | ✓ |
| 11 | falsch #1 (Ausgabe fest einprogrammiert, keine Schleife) | besteht nicht |  | 1 von 1 | ✓ |
| 11 | falsch #2 (fest einprogrammiert in einer Schein-Schleife) | besteht nicht |  | 1 von 1 | ✓ |
| 11 | falsch #3 (Zählung beginnt bei 0 statt bei 2) | besteht nicht |  | 1 von 1 | ✓ |
| 11 | falsch #4 (Wohnhaus 1 doppelt, 10 statt 9 Häuser) | besteht nicht |  | 1 von 1 | ✓ |
| 11 | falsch #5 (Wohnkomplex eingerückt, wird 9-mal geplant) | besteht nicht |  | 1 von 1 | ✓ |
| 11 | falsch #6 (Wohnkomplex fehlt) | besteht nicht |  | 1 von 1 | ✓ |
| 11 | falsch #7 (falsches Ausgabeformat) | besteht nicht |  | 1 von 1 | ✓ |
| 11 | falsch #8 (Nummer nicht aus der Schleifenvariable) | besteht nicht |  | 1 von 1 | ✓ |
| 11 | falsch #9 (for ohne range()) | besteht nicht |  | 1 von 1 | ✓ |
| 11 | falsch #10 (while statt for mit range()) | besteht nicht |  | 1 von 1 | ✓ |
| 11 | falsch #11 (Syntaxfehler: Doppelpunkt fehlt) | besteht nicht |  | 1 von 1 | ✓ |
| 11 | Startcode | besteht nicht |  | 1 von 1 | ✓ |
| 12 | Leveltext ohne offene Platzhalter | besteht |  | 1 von 1 | ✓ |
| 12 | Musterlösung | besteht |  | 1 von 1 | ✓ |
| 12 | richtig #1 | besteht |  | 1 von 1 | ✓ |
| 12 | richtig #2 | besteht |  | 1 von 1 | ✓ |
| 12 | richtig #3 | besteht |  | 1 von 1 | ✓ |
| 12 | falsch #1 (Ergebnis fest eingetragen (versteckter Test mit anderem Startbestand)) | besteht nicht |  | 1 von 1 | ✓ |
| 12 | falsch #2 (überschreibt statt zu addieren) | besteht nicht |  | 1 von 1 | ✓ |
| 12 | falsch #3 (keine Schleife) | besteht nicht |  | 1 von 1 | ✓ |
| 12 | falsch #4 (+= steht nicht in der Schleife) | besteht nicht |  | 1 von 1 | ✓ |
| 12 | falsch #5 (falsche Anzahl Lieferungen) | besteht nicht |  | 1 von 1 | ✓ |
| 12 | falsch #6 (Startbestand nicht 0) | besteht nicht |  | 1 von 1 | ✓ |
| 12 | falsch #7 (Ausgabe fehlt) | besteht nicht |  | 1 von 1 | ✓ |
| 12 | falsch #8 (Variablenname in Anführungszeichen) | besteht nicht |  | 1 von 1 | ✓ |
| 12 | falsch #9 (Absturz: Text statt Zahl (TypeError)) | besteht nicht |  | 1 von 1 | ✓ |
| 12 | falsch #10 (Syntaxfehler: Klammer fehlt) | besteht nicht |  | 1 von 1 | ✓ |
| 12 | Startcode | besteht nicht |  | 1 von 1 | ✓ |
| 13 | Leveltext ohne offene Platzhalter | besteht |  | 1 von 1 | ✓ |
| 13 | Musterlösung | besteht |  | 1 von 1 | ✓ |
| 13 | richtig #1 | besteht |  | 1 von 1 | ✓ |
| 13 | richtig #2 | besteht |  | 1 von 1 | ✓ |
| 13 | richtig #3 | besteht |  | 1 von 1 | ✓ |
| 13 | richtig #4 | besteht |  | 1 von 1 | ✓ |
| 13 | falsch #1 (fest einprogrammiert, keine while-Schleife) | besteht nicht |  | 1 von 1 | ✓ |
| 13 | falsch #2 (for statt while) | besteht nicht |  | 1 von 1 | ✓ |
| 13 | falsch #3 (Zählung beginnt bei 0 (Meldung vor dem Erhöhen)) | besteht nicht |  | 1 von 1 | ✓ |
| 13 | falsch #4 (eine Lampe zu viel (<= statt <)) | besteht nicht |  | 1 von 1 | ✓ |
| 13 | falsch #5 (Meldungen fest nach der Schleife) | besteht nicht |  | 1 von 1 | ✓ |
| 13 | falsch #6 (Meldung hängt nicht von lampen ab (versteckter Test mit 2 leuchtenden Lampen)) | besteht nicht |  | 1 von 1 | ✓ |
| 13 | falsch #7 (Endlosschleife: Zähler wird nicht erhöht) | besteht nicht |  | 1 von 1 | ✓ |
| 13 | falsch #8 (falsches Ausgabeformat) | besteht nicht |  | 1 von 1 | ✓ |
| 13 | falsch #9 (Bedingung prüft den Zähler nicht (while True)) | besteht nicht |  | 1 von 1 | ✓ |
| 13 | falsch #10 (Syntaxfehler: Doppelpunkt fehlt) | besteht nicht |  | 1 von 1 | ✓ |
| 13 | Startcode | besteht nicht |  | 1 von 1 | ✓ |
| 14 | Leveltext ohne offene Platzhalter | besteht |  | 1 von 1 | ✓ |
| 14 | Musterlösung | besteht |  | 1 von 1 | ✓ |
| 14 | richtig #1 | besteht |  | 1 von 1 | ✓ |
| 14 | richtig #2 | besteht |  | 1 von 1 | ✓ |
| 14 | richtig #3 | besteht |  | 1 von 1 | ✓ |
| 14 | falsch #1 (kein if in der Schleife) | besteht nicht |  | 1 von 1 | ✓ |
| 14 | falsch #2 (Meldung ohne if, erscheint 5-mal) | besteht nicht |  | 1 von 1 | ✓ |
| 14 | falsch #3 (Reihenfolge falsch: Tour vor Behälter 5) | besteht nicht |  | 1 von 1 | ✓ |
| 14 | falsch #4 (falsche Bedingung (== 4)) | besteht nicht |  | 1 von 1 | ✓ |
| 14 | falsch #5 (Zählung beginnt bei 0) | besteht nicht |  | 1 von 1 | ✓ |
| 14 | falsch #6 (fest einprogrammiert, keine Schleife) | besteht nicht |  | 1 von 1 | ✓ |
| 14 | falsch #7 (Schreibweise ohne ä (das System erwartet „Behälter“)) | besteht nicht |  | 1 von 1 | ✓ |
| 14 | falsch #8 (Syntaxfehler: = statt ==) | besteht nicht |  | 1 von 1 | ✓ |
| 14 | Startcode | besteht nicht |  | 1 von 1 | ✓ |
