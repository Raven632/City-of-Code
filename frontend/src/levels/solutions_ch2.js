// Musterlösungen Kapitel 2 für die automatischen Tests (A03: je richtige und falsche Lösungen).
// Format: { [levelNummer]: { correct: [{ code, inputs? }], wrong: [{ code, inputs?, why }] } }
// Ohne inputs gelten die Standard-Eingaben des Levels (level.inputs).

export default {
    5: {
        correct: [
            { code: "eingabe = input(\"Betriebsstunden: \")\nstunden = int(eingabe)\nleistung = {{leistung}}\nprint(f\"Verbrauch: {stunden * leistung} Wh\")\n" },
            { code: "stunden = int(input('Wie viele Stunden läuft die Station? '))\nverbrauch = stunden * {{leistung}}\nprint(f'Verbrauch: {verbrauch} Wh')\n", inputs: ["5"] },
            { code: "print(\"Stromstation wird geprüft ...\")\nstunden = int(input(\"Betriebsstunden: \"))\nleistung = {{leistung}}\nverbrauch = leistung * stunden\nprint(f\"Verbrauch:   {verbrauch}   Wh\")\n", inputs: ["24"] },
            { code: "# Stromstation – Verbrauch für Karim\r\n\r\nstunden = int(input(\"Wie lange läuft die Station heute? \"))\r\nleistung = {{leistung}}\r\nverbrauch = stunden * leistung\r\n\r\nprint(f'Verbrauch: {verbrauch} Wh.')\r\n" },
            { code: "eingabe = input(\"Betriebsstunden: \")\ntext = eingabe\nstunden = int(text)\nleistung = {{leistung}}\nverbrauch = stunden * leistung\nmeldung = f\"Verbrauch: {verbrauch}\"\nprint(meldung + \" Wh\")\n" },
            { code: "stunden = int(input(\"Betriebsstunden: \"))\nleistung = {{leistung}}\nverbrauch = stunden * leistung\nprint(f\"Die Station läuft {stunden} Stunden mit {leistung} Watt.\")\nprint(\"Verbrauch:\", end=\" \")\nprint(f\"{verbrauch} Wh\")\n" },
            { code: "stunden = int(input(\"Betriebsstunden: \"))\nleistung = {{leistung}}\nverbrauch = stunden * leistung\nprint(\"Verbrauch: \" + f\"{verbrauch}\", end=\" Wh\\n\")\n" },
            { code: "stunden = int(input(\"Betriebsstunden: \"))\nleistung = {{leistung}}\nverbrauch = stunden * leistung\nprint(\"Verbrauch:\", verbrauch, \"Wh\")\n", note: "f-String" },
            { code: "stunden = int(input(\"Betriebsstunden: \"))\nleistung = {{leistung}}\nverbrauch = stunden * leistung\nprint(\"Verbrauch: \" + str(verbrauch) + \" Wh\")\n", note: "f-String" },
            { code: "stunden = int(input(\"Betriebsstunden: \"))\nleistung = {{leistung}}\nverbrauch = stunden * leistung\nprint(\"Verbrauch: {} Wh\".format(verbrauch))\n", note: "f-String" },
            { code: "h = int(input())\nw = {{leistung}}\nprint(f\"Verbrauch heute: {h * w} Wh\")\n" },
            { code: "stunden = int(input(\"Betriebsstunden: \"))\nleistung = int(input(\"Leistung in Watt: \"))\nverbrauch = stunden * leistung\nprint(f\"Verbrauch: {verbrauch} Wh\")\n", inputs: ["{{stunden}}", "{{leistung}}"] }
        ],
        wrong: [
            { code: "stunden = int(input(\"Betriebsstunden: \"))\nleistung = {{leistung}}\nprint(\"Verbrauch: {{verbrauch}} Wh\")\n", why: "Ergebnis fest eingetippt (versteckter Test mit anderer Eingabe)", expect: "fest einzutippen" },
            { code: "stunden = input(\"Betriebsstunden: \")\nleistung = {{leistung}}\nverbrauch = stunden * leistung\nprint(f\"Verbrauch: {verbrauch} Wh\")\n", why: "input() nicht mit int() umgewandelt (Text wird wiederholt)", expect: "int()" },
            { code: "stunden = int(input(\"Betriebsstunden: \"))\nleistung = {{leistung}}\nverbrauch = stunden * leistung\nprint(\"Verbrauch: {verbrauch} Wh\")\n", why: "f vor dem String vergessen", expect: "fehlt das f" },
            { code: "stunden = int(input(\"Betriebsstunden: \"))\nleistung = {{leistung}}\nverbrauch = stunden + leistung\nprint(f\"Verbrauch: {verbrauch} Wh\")\n", why: "falsche Rechnung (+ statt *)", expect: "müsste der Verbrauch" },
            { code: "stunden = int(input(\"Betriebsstunden: \"))\nleistung = {{leistung}}\nverbrauch = stunden * leistung\nprint(f\"{verbrauch} Wattstunden\")\n", why: "Ausgabe ohne »Verbrauch«", expect: "so aussehen" },
            { code: "stunden = int(input(\"Betriebsstunden: \"))\nleistung = {{leistung}}\nverbrauch = stunden * leistung\nprint(f\"Verbrauch: {verbrauch}\")\n", why: "Einheit Wh fehlt", expect: "so aussehen" },
            { code: "stunden = float(input(\"Betriebsstunden: \"))\nleistung = {{leistung}}\nverbrauch = stunden * leistung\nprint(f\"Verbrauch: {verbrauch} Wh\")\n", why: "float() statt int()", expect: "float()" },
            { code: "stunden = int(input(\"Betriebsstunden: \"))\nprint(f\"Verbrauch: {stunden * leistng} Wh\")\n", why: "Absturz (NameError, Tippfehler)", expect: "NameError" },
            { code: "stunden = int(input(\"Betriebsstunden: \"))\nleistung = 1\nprint(f\"Verbrauch: {stunden} Wh\")\n", why: "keine Multiplikation (Leistung auf 1 gesetzt)", expect: "Leistung von {{leistung}} Watt" },
            { code: "stunden = int(input(\"Betriebsstunden: \"))\nleistung = 123\nverbrauch = stunden * leistung\nprint(f\"Verbrauch: {verbrauch} Wh\")\n", why: "Leistung eines anderen Auftrags", expect: "Leistung von {{leistung}} Watt" },
            { code: "stunden = input(\"Betriebsstunden: \")\nleistung = {{leistung}}\nverbrauch = int(stunden * leistung)\nprint(f\"Verbrauch: {verbrauch} Wh\")\n", why: "int() erst nach der Rechnung (Text wird wiederholt)", expect: "int(input" },
            { code: "stunden = {{stunden}}\nleistung = {{leistung}}\nverbrauch = stunden * leistung\nprint(f\"Verbrauch: {verbrauch} Wh\")\n", why: "Stunden fest im Code statt input()", expect: "mit input() ab" },
            { code: "stunden = int(input(\"Betriebsstunden: \"))\nleistung = {{leistung}}\nverbrauch = stunden * leistung\nif stunden < 10:\n    print(f\"Verbrauch: {verbrauch} Wh\")\n", why: "Ausgabe nur bei wenigen Stunden (versteckter Test)", expect: "müsste der Verbrauch" }
        ]
    },
    6: {
        correct: [
            { code: "vorname = input(\"Vorname: \")\nnachname = input(\"Nachname: \")\nname = f\"{vorname} {nachname}\"\nprint(f\"Willkommen, {name}!\")\n" },
            { code: "v = input('Wie heißt du mit Vornamen? ')\nn = input('Und mit Nachnamen? ')\nprint(f'Willkommen, {v} {n}!')\nprint('Deine Registrierung ist abgeschlossen.')\n", inputs: ["Aylin", "Kaya"] },
            { code: "vorname = input(\"Vorname: \")\nnachname = input(\"Nachname: \")\nprint(f\"Willkommen,  {vorname}  {nachname} !\")\n", inputs: ["Jonas", "Weber"] }
        ],
        wrong: [
            { code: "vorname = input(\"Vorname: \")\nnachname = input(\"Nachname: \")\nprint(\"Willkommen, Mia Schulz!\")\n", why: "Begrüßung fest eingetippt (versteckter Test mit anderen Namen)" },
            { code: "name = input(\"Name: \")\nprint(f\"Willkommen, {name}!\")\n", why: "nur ein input()" },
            { code: "vorname = input(\"Vorname: \")\nnachname = input(\"Nachname: \")\nprint(\"Willkommen, \" + vorname + \" \" + nachname + \"!\")\n", why: "kein f-String (Verkettung mit +)" },
            { code: "vorname = input(\"Vorname: \")\nnachname = input(\"Nachname: \")\nprint(\"Willkommen, {vorname} {nachname}!\")\n", why: "f vor dem String vergessen" },
            { code: "vorname = input(\"Vorname: \")\nnachname = input(\"Nachname: \")\nprint(f\"Willkommen, {nachname} {vorname}!\")\n", why: "Reihenfolge der Namen vertauscht" },
            { code: "vorname = input(\"Vorname: \")\nnachname = input(\"Nachname: \")\nprint(f\"Willkommen, {vorname}!\")\n", why: "Nachname fehlt in der Begrüßung" },
            { code: "vorname = input(\"Vorname: \")\nnachname = input(\"Nachname: )\nprint(f\"Willkommen, {vorname} {nachname}!\")\n", why: "Syntaxfehler (Anführungszeichen nicht geschlossen)" }
        ]
    },
    7: {
        correct: [
            { code: "budget = float(input(\"Stadtbudget: \"))\nausgaben = float(input(\"Ausgaben: \"))\nprint(\"Verbleibend: \" + format(budget - ausgaben, \".2f\") + \" Euro\")\n" },
            { code: "b = input(\"Wie hoch ist das Budget? \")\na = input(\"Wie hoch sind die Ausgaben? \")\nrest = float(b) - float(a)\nprint(f\"Verbleibend: {rest:.2f} Euro\")\n", inputs: ["999.99", "0.99"] },
            { code: "budget = float(input(\"Stadtbudget: \"))\nausgaben = float(input(\"Ausgaben: \"))\nrest = budget - ausgaben\nprint(f\"Budget: {budget:.2f} Euro\")\nprint(f\"Verbleibend: {rest:.2f} Euro\")\n", inputs: ["300", "450.75"] }
        ],
        wrong: [
            { code: "budget = int(input(\"Stadtbudget: \"))\nausgaben = int(input(\"Ausgaben: \"))\nrest = budget - ausgaben\nprint(f\"Verbleibend: {rest:.2f} Euro\")\n", inputs: ["2500", "1200"], why: "int() statt float() (Kommabeträge stürzen ab)" },
            { code: "budget = float(input(\"Stadtbudget: \"))\nausgaben = float(input(\"Ausgaben: \"))\nrest = budget - ausgaben\nprint(f\"Verbleibend: {rest} Euro\")\n", why: "nicht auf zwei Nachkommastellen formatiert" },
            { code: "budget = float(input(\"Stadtbudget: \"))\nausgaben = float(input(\"Ausgaben: \"))\nrest = ausgaben - budget\nprint(f\"Verbleibend: {rest:.2f} Euro\")\n", why: "falsche Rechnung (Ausgaben minus Budget)" },
            { code: "budget = float(input(\"Stadtbudget: \"))\nausgaben = float(input(\"Ausgaben: \"))\nprint(\"Verbleibend: 1299.50 Euro\")\n", why: "Ergebnis fest eingetippt (versteckter Test mit anderen Beträgen)" },
            { code: "budget = float(input(\"Stadtbudget: \"))\nausgaben = float(input(\"Ausgaben: \"))\nrest = round(budget - ausgaben, 2)\nprint(f\"Verbleibend: {rest} Euro\")\n", why: "round() zeigt 1299.5 statt 1299.50" },
            { code: "budget = input(\"Stadtbudget: \")\nausgaben = input(\"Ausgaben: \")\nrest = budget - ausgaben\nprint(f\"Verbleibend: {rest} Euro\")\n", why: "Absturz: Text minus Text (TypeError)" },
            { code: "budget = float(input(\"Stadtbudget: \"))\nausgaben = float(input(\"Ausgaben: \"))\nrest = budget - ausgaben\nprint(f\"Rest: {rest:.2f}\")\n", why: "falsches Ausgabeformat" }
        ]
    },
    8: {
        correct: [
            { code: "einwohner = int(input(\"Einwohnerzahl: \"))\nif einwohner < 10:\n    print(\"Noch nicht bereit\")\nelse:\n    print(\"Rathaus bereit\")\n" },
            { code: "zahl = input(\"Wie viele Menschen wohnen in der Stadt? \")\neinwohner = int(zahl)\nif einwohner > 9:\n    print('Rathaus bereit!')\nelse:\n    print('Noch nicht bereit.')\n", inputs: ["7"] },
            { code: "einwohner = int(input(\"Einwohnerzahl: \"))\nprint(f\"Gemeldete Einwohner: {einwohner}\")\nif einwohner >= 10:\n    print(\"Rathaus bereit\")\nelse:\n    print(\"Noch nicht bereit\")\n", inputs: ["10"] }
        ],
        wrong: [
            { code: "einwohner = int(input(\"Einwohnerzahl: \"))\nif einwohner > 10:\n    print(\"Rathaus bereit\")\nelse:\n    print(\"Noch nicht bereit\")\n", why: "Grenze falsch (> statt >=, bei genau 10)" },
            { code: "einwohner = 12\nif einwohner >= 10:\n    print(\"Rathaus bereit\")\nelse:\n    print(\"Noch nicht bereit\")\n", why: "keine Eingabe mit input()" },
            { code: "einwohner = int(input(\"Einwohnerzahl: \"))\nprint(\"Rathaus bereit\")\n", why: "Ergebnis fest eingetippt, kein if/else" },
            { code: "einwohner = int(input(\"Einwohnerzahl: \"))\nif einwohner >= 10:\n    print(\"Rathaus bereit\")\nif einwohner < 10:\n    print(\"Noch nicht bereit\")\n", why: "zwei einzelne if statt if/else" },
            { code: "einwohner = int(input(\"Einwohnerzahl: \"))\nif einwohner >= 10:\n    print(\"Rathaus bereit\")\nelse:\n    print(\"Noch nicht bereit\")\nprint(\"Rathaus bereit\")\n", why: "Meldung zusätzlich außerhalb von if/else" },
            { code: "einwohner = int(input(\"Einwohnerzahl: \"))\nif einwohner <= 10:\n    print(\"Rathaus bereit\")\nelse:\n    print(\"Noch nicht bereit\")\n", why: "Vergleich falsch herum" },
            { code: "einwohner = input(\"Einwohnerzahl: \")\nif einwohner >= 10:\n    print(\"Rathaus bereit\")\nelse:\n    print(\"Noch nicht bereit\")\n", why: "Absturz: Text mit Zahl verglichen (int() fehlt)" },
            { code: "einwohner = int(input(\"Einwohnerzahl: \"))\nif einwohner >= 10\n    print(\"Rathaus bereit\")\nelse:\n    print(\"Noch nicht bereit\")\n", why: "Syntaxfehler (Doppelpunkt fehlt)" }
        ]
    },
    9: {
        correct: [
            { code: "feuer = True\nzufahrt_blockiert = False\n\nif not zufahrt_blockiert and feuer:\n    print(\"Einsatz starten\")\nelse:\n    print(\"Einsatz nicht möglich\")\n" },
            { code: "feuer = True\nzufahrt_blockiert = True\neinsatz_moeglich = feuer and not zufahrt_blockiert\nif einsatz_moeglich:\n    print('Einsatz starten!')\nelse:\n    print('Einsatz nicht möglich!')\n" },
            { code: "feuer = False\nzufahrt_blockiert = False\nprint(\"Alarmsystem prüft ...\")\nif feuer and not zufahrt_blockiert:\n    print(\"Einsatz starten\")\nelse:\n    print(\"Einsatz nicht moeglich\")\n" }
        ],
        wrong: [
            { code: "feuer = True\nzufahrt_blockiert = False\nprint(\"Einsatz starten\")\n", why: "Ergebnis fest eingetippt, keine Bedingung" },
            { code: "feuer = True\nzufahrt_blockiert = False\nif feuer and zufahrt_blockiert == False:\n    print(\"Einsatz starten\")\nelse:\n    print(\"Einsatz nicht möglich\")\n", why: "kein not (Vergleich mit == False)" },
            { code: "feuer = True\nzufahrt_blockiert = False\nif feuer or not zufahrt_blockiert:\n    print(\"Einsatz starten\")\nelse:\n    print(\"Einsatz nicht möglich\")\n", why: "or statt and (Einsatz auch ohne Feuer)" },
            { code: "feuer = True\nzufahrt_blockiert = False\nif not feuer and zufahrt_blockiert:\n    print(\"Einsatz nicht möglich\")\nelse:\n    print(\"Einsatz starten\")\n", why: "falsche Logik (not am falschen Wert)" },
            { code: "brand = True\nblockiert = False\nif brand and not blockiert:\n    print(\"Einsatz starten\")\nelse:\n    print(\"Einsatz nicht möglich\")\n", why: "vorgegebene Variablen umbenannt" },
            { code: "feuer = True\nzufahrt_blockiert = False\nif feuer and not zufahrt_blockiert:\n    print(\"Einsatz starten\")\nprint(\"Einsatz nicht möglich\")\n", why: "else fehlt (beide Meldungen)" },
            { code: "feuer = True\nzufahrt_blockiert = False\nif feuer and not zufahrt_blockiert\n    print(\"Einsatz starten\")\nelse:\n    print(\"Einsatz nicht möglich\")\n", why: "Syntaxfehler (Doppelpunkt fehlt)" }
        ]
    },
    10: {
        correct: [
            { code: "signal = \"grün\"\nstoerung = False\n\nif stoerung or signal == \"rot\":\n    print(\"Stopp\")\nelif signal == \"gelb\":\n    print(\"Achtung\")\nelse:\n    print(\"Weg frei\")\n" },
            { code: "signal = 'gelb'\nstoerung = True\nprint('Verkehrszentrale online')\nif signal == 'rot' or stoerung == True:\n    print('Stopp!')\nelif signal == 'gelb':\n    print('Achtung!')\nelse:\n    print('Weg frei!')\n" },
            { code: "signal = \"rot\"\nstoerung = False\nif signal == \"gelb\" and not stoerung:\n    print(\"Achtung\")\nelif signal == \"rot\" or stoerung:\n    print(\"Stopp\")\nelse:\n    print(\"Weg frei\")\n" }
        ],
        wrong: [
            { code: "signal = \"grün\"\nstoerung = False\nif stoerung:\n    print(\"Stopp\")\nelif signal == \"rot\":\n    print(\"Stopp\")\nelif signal == \"gelb\":\n    print(\"Achtung\")\nelse:\n    print(\"Weg frei\")\n", why: "kein or (zwei Stopp-Zweige)" },
            { code: "signal = \"grün\"\nstoerung = False\nif signal == \"gelb\":\n    print(\"Achtung\")\nelif signal == \"rot\" or stoerung:\n    print(\"Stopp\")\nelse:\n    print(\"Weg frei\")\n", why: "falsche Reihenfolge (gelb bei Störung zeigt Achtung)" },
            { code: "signal = \"grün\"\nstoerung = False\nif signal == \"rot\" or stoerung:\n    print(\"Stopp\")\nif signal == \"gelb\":\n    print(\"Achtung\")\nif signal == \"grün\":\n    print(\"Weg frei\")\n", why: "drei einzelne if statt if/elif/else" },
            { code: "signal = \"grün\"\nstoerung = False\nif signal == \"rot\" and stoerung:\n    print(\"Stopp\")\nelif signal == \"gelb\":\n    print(\"Achtung\")\nelse:\n    print(\"Weg frei\")\n", why: "and statt or" },
            { code: "signal = \"grün\"\nstoerung = False\nif signal == \"rot\" or \"stoerung\":\n    print(\"Stopp\")\nelif signal == \"gelb\":\n    print(\"Achtung\")\nelse:\n    print(\"Weg frei\")\n", why: "stoerung in Anführungszeichen (immer True)" },
            { code: "signal = \"grün\"\nstoerung = False\nprint(\"Weg frei\")\n", why: "Ergebnis fest eingetippt" },
            { code: "signal = \"grün\"\nstoerung = False\nif signal == \"rot\" or stoerung:\n    print(\"Stopp\")\nelif signal = \"gelb\":\n    print(\"Achtung\")\nelse:\n    print(\"Weg frei\")\n", why: "Syntaxfehler (= statt ==)" }
        ]
    }
};
