// Musterlösungen Kapitel 3 für die automatischen Tests (A03: richtige und falsche Lösungen je Level).
// Format: { [levelNummer]: { correct: [{ code, inputs? }], wrong: [{ code, inputs?, why }] } }

export default {
    11: {
        correct: [
            { code: "for haus in range(2, 11):\n    print(f\"Wohnhaus {haus} geplant\")\nprint(\"Wohnkomplex geplant\")\n" },
            { code: "for i in range(1, 10):\n    print(\"Wohnhaus \" + str(i + 1) + \" geplant\")\nprint('Wohnkomplex geplant')\n" },
            { code: "print(\"Planung startet\")\nfor haus in range(9):\n    nummer = haus + 2\n    print(\"Wohnhaus\", nummer, \"geplant\")\n    if haus == 8:\n        print(\"Wohnkomplex geplant!\")\n" },
            { code: "nummer = 2\nfor _ in range(9):\n    print(f\"Wohnhaus {nummer} geplant\")\n    nummer += 1\nprint(\"Wohnkomplex geplant\")\n" }
        ],
        wrong: [
            { code: "print(\"Wohnhaus 2 geplant\")\nprint(\"Wohnhaus 3 geplant\")\nprint(\"Wohnhaus 4 geplant\")\nprint(\"Wohnhaus 5 geplant\")\nprint(\"Wohnhaus 6 geplant\")\nprint(\"Wohnhaus 7 geplant\")\nprint(\"Wohnhaus 8 geplant\")\nprint(\"Wohnhaus 9 geplant\")\nprint(\"Wohnhaus 10 geplant\")\nprint(\"Wohnkomplex geplant\")\n", why: "Ausgabe fest einprogrammiert, keine Schleife" },
            { code: "for haus in range(1):\n    print(\"Wohnhaus 2 geplant\")\n    print(\"Wohnhaus 3 geplant\")\n    print(\"Wohnhaus 4 geplant\")\n    print(\"Wohnhaus 5 geplant\")\n    print(\"Wohnhaus 6 geplant\")\n    print(\"Wohnhaus 7 geplant\")\n    print(\"Wohnhaus 8 geplant\")\n    print(\"Wohnhaus 9 geplant\")\n    print(\"Wohnhaus 10 geplant\")\nprint(\"Wohnkomplex geplant\")\n", why: "fest einprogrammiert in einer Schein-Schleife" },
            { code: "for haus in range(9):\n    print(f\"Wohnhaus {haus} geplant\")\nprint(\"Wohnkomplex geplant\")\n", why: "Zählung beginnt bei 0 statt bei 2" },
            { code: "for haus in range(10):\n    print(f\"Wohnhaus {haus + 1} geplant\")\nprint(\"Wohnkomplex geplant\")\n", why: "Wohnhaus 1 doppelt, 10 statt 9 Häuser" },
            { code: "for haus in range(9):\n    print(f\"Wohnhaus {haus + 2} geplant\")\n    print(\"Wohnkomplex geplant\")\n", why: "Wohnkomplex eingerückt, wird 9-mal geplant" },
            { code: "for haus in range(9):\n    print(f\"Wohnhaus {haus + 2} geplant\")\n", why: "Wohnkomplex fehlt" },
            { code: "for haus in range(9):\n    print(f\"Haus {haus + 2} geplant\")\nprint(\"Wohnkomplex geplant\")\n", why: "falsches Ausgabeformat" },
            { code: "for haus in range(9):\n    print(\"Wohnhaus 2 geplant\")\nprint(\"Wohnkomplex geplant\")\n", why: "Nummer nicht aus der Schleifenvariable" },
            { code: "for haus in [2, 3, 4, 5, 6, 7, 8, 9, 10]:\n    print(f\"Wohnhaus {haus} geplant\")\nprint(\"Wohnkomplex geplant\")\n", why: "for ohne range()" },
            { code: "haus = 2\nwhile haus <= 10:\n    print(f\"Wohnhaus {haus} geplant\")\n    haus += 1\nprint(\"Wohnkomplex geplant\")\n", why: "while statt for mit range()" },
            { code: "for haus in range(9)\n    print(f\"Wohnhaus {haus + 2} geplant\")\nprint(\"Wohnkomplex geplant\")\n", why: "Syntaxfehler: Doppelpunkt fehlt" }
        ]
    },
    12: {
        correct: [
            { code: "holz = 0\nfor lieferung in range(5):\n    holz = holz + 10\nprint(holz)\n" },
            { code: "holz = 0\nmenge = 10\nfor lieferung in range(1, 6):\n    holz += menge\n    print(f\"Lieferung {lieferung}: {holz} Holz\")\nprint(f\"Holzbestand: {holz}\")\n" },
            { code: "holz = 0\nfor lieferung in [10, 10, 10, 10, 10]:\n    holz += lieferung\nprint(\"Holz im Lager:\", holz)\n" }
        ],
        wrong: [
            { code: "holz = 0\nfor lieferung in range(5):\n    holz += 10\nprint(50)\n", why: "Ergebnis fest eingetragen (versteckter Test mit anderem Startbestand)" },
            { code: "holz = 0\nfor lieferung in range(5):\n    holz = 10\nprint(holz)\n", why: "überschreibt statt zu addieren" },
            { code: "holz = 0\nholz += 50\nprint(holz)\n", why: "keine Schleife" },
            { code: "holz = 0\nfor lieferung in range(5):\n    pass\nholz += 10\nprint(holz)\n", why: "+= steht nicht in der Schleife" },
            { code: "holz = 0\nfor lieferung in range(4):\n    holz += 10\nprint(holz)\n", why: "falsche Anzahl Lieferungen" },
            { code: "holz = 100\nfor lieferung in range(5):\n    holz += 10\nprint(holz)\n", why: "Startbestand nicht 0" },
            { code: "holz = 0\nfor lieferung in range(5):\n    holz += 10\n", why: "Ausgabe fehlt" },
            { code: "holz = 0\nfor lieferung in range(5):\n    holz += 10\nprint(\"holz\")\n", why: "Variablenname in Anführungszeichen" },
            { code: "holz = \"0\"\nfor lieferung in range(5):\n    holz += 10\nprint(holz)\n", why: "Absturz: Text statt Zahl (TypeError)" },
            { code: "holz = 0\nfor lieferung in range(5):\n    holz += 10\nprint(holz\n", why: "Syntaxfehler: Klammer fehlt" }
        ]
    },
    13: {
        correct: [
            { code: "lampen = 0\nwhile lampen < 5:\n    lampen = lampen + 1\n    print(\"Lampe\", lampen, \"aktiviert\")\n" },
            { code: "lampen = 1\nwhile lampen <= 5:\n    print(f\"Lampe {lampen} aktiviert\")\n    lampen += 1\nprint(\"Alle Lampen leuchten\")\n" },
            { code: "lampen = 0\nwhile lampen < 5:\n    print(f\"Lampe {lampen + 1} aktiviert\")\n    lampen += 1\n" },
            { code: "lampen = 0\nwhile lampen != 5:\n    lampen += 1\n    print('Lampe ' + str(lampen) + ' aktiviert')\n" }
        ],
        wrong: [
            { code: "print(\"Lampe 1 aktiviert\")\nprint(\"Lampe 2 aktiviert\")\nprint(\"Lampe 3 aktiviert\")\nprint(\"Lampe 4 aktiviert\")\nprint(\"Lampe 5 aktiviert\")\n", why: "fest einprogrammiert, keine while-Schleife" },
            { code: "lampen = 0\nfor lampe in range(1, 6):\n    lampen += 1\n    print(f\"Lampe {lampe} aktiviert\")\n", why: "for statt while" },
            { code: "lampen = 0\nwhile lampen < 5:\n    print(f\"Lampe {lampen} aktiviert\")\n    lampen += 1\n", why: "Zählung beginnt bei 0 (Meldung vor dem Erhöhen)" },
            { code: "lampen = 0\nwhile lampen <= 5:\n    lampen += 1\n    print(f\"Lampe {lampen} aktiviert\")\n", why: "eine Lampe zu viel (<= statt <)" },
            { code: "lampen = 0\nwhile lampen < 5:\n    lampen += 1\nprint(\"Lampe 1 aktiviert\")\nprint(\"Lampe 2 aktiviert\")\nprint(\"Lampe 3 aktiviert\")\nprint(\"Lampe 4 aktiviert\")\nprint(\"Lampe 5 aktiviert\")\n", why: "Meldungen fest nach der Schleife" },
            { code: "lampen = 0\nnummer = 0\nwhile lampen < 5:\n    lampen += 1\n    nummer += 1\n    print(f\"Lampe {nummer} aktiviert\")\n", why: "Meldung hängt nicht von lampen ab (versteckter Test mit 2 leuchtenden Lampen)" },
            { code: "lampen = 0\nwhile lampen < 5:\n    print(f\"Lampe {lampen} aktiviert\")\n", why: "Endlosschleife: Zähler wird nicht erhöht" },
            { code: "lampen = 0\nwhile lampen < 5:\n    lampen += 1\n    print(f\"Lampe {lampen} an\")\n", why: "falsches Ausgabeformat" },
            { code: "lampen = 0\nwhile True:\n    lampen += 1\n    print(f\"Lampe {lampen} aktiviert\")\n    if lampen == 5:\n        break\n", why: "Bedingung prüft den Zähler nicht (while True)" },
            { code: "lampen = 0\nwhile lampen < 5\n    lampen += 1\n    print(f\"Lampe {lampen} aktiviert\")\n", why: "Syntaxfehler: Doppelpunkt fehlt" }
        ]
    },
    14: {
        correct: [
            { code: "for behaelter in range(5):\n    print(f\"Behälter {behaelter + 1} geleert\")\n    if behaelter == 4:\n        print(\"Tour abgeschlossen\")\n" },
            { code: "for behaelter in range(1, 6):\n    print(\"Behälter \" + str(behaelter) + \" geleert\")\n    if behaelter >= 5:\n        print('Tour abgeschlossen!')\n" },
            { code: "for behaelter in range(1, 6):\n    print(\"Behälter\", behaelter, \"geleert\")\n    if behaelter < 5:\n        print(\"Weiter zum nächsten Behälter\")\n    else:\n        print(\"Tour abgeschlossen\")\n" }
        ],
        wrong: [
            { code: "for behaelter in range(1, 6):\n    print(f\"Behälter {behaelter} geleert\")\nprint(\"Tour abgeschlossen\")\n", why: "kein if in der Schleife" },
            { code: "for behaelter in range(1, 6):\n    print(f\"Behälter {behaelter} geleert\")\n    print(\"Tour abgeschlossen\")\n", why: "Meldung ohne if, erscheint 5-mal" },
            { code: "for behaelter in range(1, 6):\n    if behaelter == 5:\n        print(\"Tour abgeschlossen\")\n    print(f\"Behälter {behaelter} geleert\")\n", why: "Reihenfolge falsch: Tour vor Behälter 5" },
            { code: "for behaelter in range(1, 6):\n    print(f\"Behälter {behaelter} geleert\")\n    if behaelter == 4:\n        print(\"Tour abgeschlossen\")\n", why: "falsche Bedingung (== 4)" },
            { code: "for behaelter in range(5):\n    print(f\"Behälter {behaelter} geleert\")\n    if behaelter == 4:\n        print(\"Tour abgeschlossen\")\n", why: "Zählung beginnt bei 0" },
            { code: "print(\"Behälter 1 geleert\")\nprint(\"Behälter 2 geleert\")\nprint(\"Behälter 3 geleert\")\nprint(\"Behälter 4 geleert\")\nprint(\"Behälter 5 geleert\")\nprint(\"Tour abgeschlossen\")\n", why: "fest einprogrammiert, keine Schleife" },
            { code: "for behaelter in range(1, 6):\n    print(f\"Behaelter {behaelter} geleert\")\n    if behaelter == 5:\n        print(\"Tour abgeschlossen\")\n", why: "Schreibweise ohne ä (das System erwartet „Behälter“)" },
            { code: "for behaelter in range(1, 6):\n    print(f\"Behälter {behaelter} geleert\")\n    if behaelter = 5:\n        print(\"Tour abgeschlossen\")\n", why: "Syntaxfehler: = statt ==" }
        ]
    }
};
