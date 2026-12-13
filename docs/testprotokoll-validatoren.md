# Testprotokoll: Validatoren (A03)

Automatisch erzeugt mit `npm run test:levels` (Pyodide 314.0.8).
Je Level werden die Musterlösung, richtige und falsche Beispiellösungen und der Startcode geprüft.

Ergebnis: **108 von 108 Prüfungen bestanden**.

| Level | Fall | erwartet | tatsächlich | ok |
|---|---|---|---|---|
| 1 | Musterlösung | besteht | besteht | ✓ |
| 1 | richtig #1 | besteht | besteht | ✓ |
| 1 | richtig #2 | besteht | besteht | ✓ |
| 1 | richtig #3 | besteht | besteht | ✓ |
| 1 | richtig #4 | besteht | besteht | ✓ |
| 1 | richtig #5 | besteht | besteht | ✓ |
| 1 | richtig #6 | besteht | besteht | ✓ |
| 1 | falsch #1 (NameError nicht repariert) | besteht nicht | besteht nicht | ✓ |
| 1 | falsch #2 (Alter als Text statt als Zahl) | besteht nicht | besteht nicht | ✓ |
| 1 | falsch #3 (kein Name ausgegeben) | besteht nicht | besteht nicht | ✓ |
| 1 | falsch #4 (Variable stadt nicht benutzt) | besteht nicht | besteht nicht | ✓ |
| 1 | falsch #5 (Syntaxfehler (Klammer fehlt)) | besteht nicht | besteht nicht | ✓ |
| 1 | falsch #6 (Name nur in einem Zweig, der nie läuft) | besteht nicht | besteht nicht | ✓ |
| 1 | falsch #7 (Zahl nur im toten Zweig, ausgegeben wird Text) | besteht nicht | besteht nicht | ✓ |
| 1 | falsch #8 (Alter als Text (f-String)) | besteht nicht | besteht nicht | ✓ |
| 1 | falsch #9 (Stadtname fest eingetippt, print(stadt) läuft nie (versteckter Test)) | besteht nicht | besteht nicht | ✓ |
| 1 | falsch #10 (Variable in stdat umbenannt statt Tippfehler repariert) | besteht nicht | besteht nicht | ✓ |
| 1 | falsch #11 (Variablenname in Anführungszeichen) | besteht nicht | besteht nicht | ✓ |
| 1 | falsch #12 (nur Beschriftung des Stadtnamens, kein Name) | besteht nicht | besteht nicht | ✓ |
| 1 | Startcode | besteht nicht | besteht nicht | ✓ |
| 2 | Musterlösung | besteht | besteht | ✓ |
| 2 | richtig #1 | besteht | besteht | ✓ |
| 2 | richtig #2 | besteht | besteht | ✓ |
| 2 | richtig #3 | besteht | besteht | ✓ |
| 2 | richtig #4 | besteht | besteht | ✓ |
| 2 | richtig #5 | besteht | besteht | ✓ |
| 2 | richtig #6 | besteht | besteht | ✓ |
| 2 | falsch #1 (Ausgabe fest eingetragen, Variable nicht benutzt) | besteht nicht | besteht nicht | ✓ |
| 2 | falsch #2 (Variablenname in Anführungszeichen) | besteht nicht | besteht nicht | ✓ |
| 2 | falsch #3 (falscher Variablenname (Großschreibung)) | besteht nicht | besteht nicht | ✓ |
| 2 | falsch #4 (Zahl statt Text) | besteht nicht | besteht nicht | ✓ |
| 2 | falsch #5 (leerer Name) | besteht nicht | besteht nicht | ✓ |
| 2 | falsch #6 (Name länger als 40 Zeichen) | besteht nicht | besteht nicht | ✓ |
| 2 | falsch #7 (keine Variable) | besteht nicht | besteht nicht | ✓ |
| 2 | falsch #8 (keine Ausgabe) | besteht nicht | besteht nicht | ✓ |
| 2 | falsch #9 (Syntaxfehler (Anführungszeichen fehlen)) | besteht nicht | besteht nicht | ✓ |
| 2 | falsch #10 (NameError (Tippfehler)) | besteht nicht | besteht nicht | ✓ |
| 2 | falsch #11 (fest eingetippt, print(stadtname) läuft nie (versteckter Test)) | besteht nicht | besteht nicht | ✓ |
| 2 | falsch #12 (fest eingetippt, Variable nur nebenbei gelesen) | besteht nicht | besteht nicht | ✓ |
| 2 | falsch #13 (nur ein Teil des Namens) | besteht nicht | besteht nicht | ✓ |
| 2 | Startcode | besteht nicht | besteht nicht | ✓ |
| 3 | Musterlösung | besteht | besteht | ✓ |
| 3 | richtig #1 | besteht | besteht | ✓ |
| 3 | richtig #2 | besteht | besteht | ✓ |
| 3 | richtig #3 | besteht | besteht | ✓ |
| 3 | richtig #4 | besteht | besteht | ✓ |
| 3 | richtig #5 | besteht | besteht | ✓ |
| 3 | richtig #6 | besteht | besteht | ✓ |
| 3 | falsch #1 (Ergebnis fest ausgegeben, keine Rechnung) | besteht nicht | besteht nicht | ✓ |
| 3 | falsch #2 (im Kopf gerechnet) | besteht nicht | besteht nicht | ✓ |
| 3 | falsch #3 (mit Zahlen statt Variablen gerechnet) | besteht nicht | besteht nicht | ✓ |
| 3 | falsch #4 (Zahlen als Text (Ergebnis "22")) | besteht nicht | besteht nicht | ✓ |
| 3 | falsch #5 (falscher Operator (2 * 2 = 4 nur zufällig)) | besteht nicht | besteht nicht | ✓ |
| 3 | falsch #6 (Ergebnis danach fest überschrieben (versteckter Test)) | besteht nicht | besteht nicht | ✓ |
| 3 | falsch #7 (Variablenname in Anführungszeichen) | besteht nicht | besteht nicht | ✓ |
| 3 | falsch #8 (keine Ausgabe) | besteht nicht | besteht nicht | ✓ |
| 3 | falsch #9 (einwohner berechnet, aber nicht ausgegeben) | besteht nicht | besteht nicht | ✓ |
| 3 | falsch #10 (NameError (Ausgabe vor der Rechnung)) | besteht nicht | besteht nicht | ✓ |
| 3 | falsch #11 (TypeError (Zahl + Text)) | besteht nicht | besteht nicht | ✓ |
| 3 | falsch #12 (fest ausgegeben, versteckter Test wirkt bei a, b = ... nicht) | besteht nicht | besteht nicht | ✓ |
| 3 | falsch #13 (Rechnung nur im toten Zweig (versteckter Test)) | besteht nicht | besteht nicht | ✓ |
| 3 | falsch #14 (um eins verrechnet) | besteht nicht | besteht nicht | ✓ |
| 3 | falsch #15 (Ausgabe weicht von einwohner ab) | besteht nicht | besteht nicht | ✓ |
| 3 | Startcode | besteht nicht | besteht nicht | ✓ |
| 4 | Musterlösung | besteht | besteht | ✓ |
| 4 | richtig #1 | besteht | besteht | ✓ |
| 4 | richtig #2 | besteht | besteht | ✓ |
| 4 | richtig #3 | besteht | besteht | ✓ |
| 4 | richtig #4 | besteht | besteht | ✓ |
| 4 | falsch #1 (im Kopf gerechnet, kein +=) | besteht nicht | besteht nicht | ✓ |
| 4 | falsch #2 (Ausgabe fest eingetragen) | besteht nicht | besteht nicht | ✓ |
| 4 | falsch #3 (Langform statt += (Konzept der Mission fehlt)) | besteht nicht | besteht nicht | ✓ |
| 4 | falsch #4 (Ergebnis nicht gespeichert) | besteht nicht | besteht nicht | ✓ |
| 4 | falsch #5 (Bestand überschrieben) | besteht nicht | besteht nicht | ✓ |
| 4 | falsch #6 (Ausgabe vor der Erhöhung) | besteht nicht | besteht nicht | ✓ |
| 4 | falsch #7 (falscher Operator (-=)) | besteht nicht | besteht nicht | ✓ |
| 4 | falsch #8 (danach fest überschrieben (versteckter Test)) | besteht nicht | besteht nicht | ✓ |
| 4 | falsch #9 (Bestand danach verdoppelt (falsche Logik, versteckter Test)) | besteht nicht | besteht nicht | ✓ |
| 4 | falsch #10 (Zahlen als Text (Ergebnis "10050")) | besteht nicht | besteht nicht | ✓ |
| 4 | falsch #11 (NameError (kein Startbestand)) | besteht nicht | besteht nicht | ✓ |
| 4 | falsch #12 (Variablenname in Anführungszeichen) | besteht nicht | besteht nicht | ✓ |
| 4 | falsch #13 (+= nur im toten Zweig, gerechnet wird mit der Langform) | besteht nicht | besteht nicht | ✓ |
| 4 | falsch #14 (+= nur bei kleinem Startbestand (versteckter Test)) | besteht nicht | besteht nicht | ✓ |
| 4 | falsch #15 (Lieferung 0) | besteht nicht | besteht nicht | ✓ |
| 4 | falsch #16 (*= statt += (150 nur zufällig)) | besteht nicht | besteht nicht | ✓ |
| 4 | Startcode | besteht nicht | besteht nicht | ✓ |
| 5 | Musterlösung | besteht | besteht | ✓ |
| 5 | richtig #1 | besteht | besteht | ✓ |
| 5 | richtig #2 | besteht | besteht | ✓ |
| 5 | richtig #3 | besteht | besteht | ✓ |
| 5 | richtig #4 | besteht | besteht | ✓ |
| 5 | richtig #5 | besteht | besteht | ✓ |
| 5 | richtig #6 | besteht | besteht | ✓ |
| 5 | richtig #7 | besteht | besteht | ✓ |
| 5 | falsch #1 (Ergebnis fest eingetippt (versteckter Test mit anderer Eingabe)) | besteht nicht | besteht nicht | ✓ |
| 5 | falsch #2 (input() nicht mit int() umgewandelt (Text wird wiederholt)) | besteht nicht | besteht nicht | ✓ |
| 5 | falsch #3 (kein f-String) | besteht nicht | besteht nicht | ✓ |
| 5 | falsch #4 (f vor dem String vergessen) | besteht nicht | besteht nicht | ✓ |
| 5 | falsch #5 (falsche Rechnung (+ statt *)) | besteht nicht | besteht nicht | ✓ |
| 5 | falsch #6 (falsches Ausgabeformat) | besteht nicht | besteht nicht | ✓ |
| 5 | falsch #7 (float() statt int()) | besteht nicht | besteht nicht | ✓ |
| 5 | falsch #8 (Absturz (NameError, Tippfehler)) | besteht nicht | besteht nicht | ✓ |
| 5 | falsch #9 (f-String nur in einer Zusatzzeile, Verbrauch mit Kommas) | besteht nicht | besteht nicht | ✓ |
| 5 | falsch #10 (f-String nur in einem Zweig, der nie läuft) | besteht nicht | besteht nicht | ✓ |
| 5 | falsch #11 (format() statt f-String) | besteht nicht | besteht nicht | ✓ |
| 5 | falsch #12 (keine Multiplikation (Leistung auf 1 gesetzt)) | besteht nicht | besteht nicht | ✓ |
| 5 | falsch #13 (int() erst nach der Rechnung (Text wird wiederholt)) | besteht nicht | besteht nicht | ✓ |
| 5 | Startcode | besteht nicht | besteht nicht | ✓ |
