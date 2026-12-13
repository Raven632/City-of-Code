// Musterlösungen Kapitel 1 für die automatischen Tests (A03: je eine richtige und eine falsche Lösung).
// Format: { [levelNummer]: { correct: [{ code, inputs? }], wrong: [{ code, inputs?, why }] } }

export default {
    1: {
        correct: [
            { code: "print(\"Leon\")\nprint(17)\nstadt = \"CITY OF CODE\"\nprint(stadt)\n" },
            { code: "print('Mia')\nprint(16)\n\nstadt = \"CITY OF CODE\"\nprint(stadt)\n" },
            { code: "name = \"Leon\"\nalter = 17\nprint(name)\nprint(alter)\nstadt = \"CITY OF CODE\"\nprint(stadt)\n" },
            { code: "print(\"Name:\", \"Aylin\")\nprint(\"Alter:\", 16)\nstadt = \"CITY OF CODE\"\nprint(\"Stadt:\", stadt)\n" },
            { code: "# Grüße an Barbara – Straße frei!\r\nprint(\"Jürgen\")\r\nprint(18)\r\n\r\nstadt = \"CITY OF CODE\"\r\nprint(f\"Willkommen in {stadt}!\")\r\n" },
            { code: "print(\"Leon\", 17)\nstadt = \"CITY OF CODE\"\nprint(stadt.lower())\n" }
        ],
        wrong: [
            { code: "print(\"Leon\")\nprint(17)\nstadt = \"CITY OF CODE\"\nprint(stdat)\n", why: "NameError nicht repariert" },
            { code: "print(\"Leon\")\nprint(\"17\")\nstadt = \"CITY OF CODE\"\nprint(stadt)\n", why: "Alter als Text statt als Zahl" },
            { code: "print(17)\nstadt = \"CITY OF CODE\"\nprint(stadt)\n", why: "kein Name ausgegeben" },
            { code: "print(\"Leon\")\nprint(17)\nstadt = \"CITY OF CODE\"\nprint(\"CITY OF CODE\")\n", why: "Variable stadt nicht benutzt" },
            { code: "print(\"Leon\"\nprint(17)\n", why: "Syntaxfehler (Klammer fehlt)" },
            { code: "if False:\n    print(\"Leon\")\nprint(17)\nstadt = \"CITY OF CODE\"\nprint(stadt)\n", why: "Name nur in einem Zweig, der nie läuft" },
            { code: "print(\"Leon\")\nif False:\n    print(17)\nprint(\"17\")\nstadt = \"CITY OF CODE\"\nprint(stadt)\n", why: "Zahl nur im toten Zweig, ausgegeben wird Text" },
            { code: "print(\"Leon\")\nprint(f\"{17}\")\nstadt = \"CITY OF CODE\"\nprint(stadt)\n", why: "Alter als Text (f-String)" },
            { code: "print(\"Leon\")\nprint(17)\nstadt = \"CITY OF CODE\"\nif False:\n    print(stadt)\nprint(\"CITY OF CODE\")\n", why: "Stadtname fest eingetippt, print(stadt) läuft nie (versteckter Test)" },
            { code: "print(\"Leon\")\nprint(17)\nstdat = \"CITY OF CODE\"\nprint(stdat)\n", why: "Variable in stdat umbenannt statt Tippfehler repariert" },
            { code: "print(\"Leon\")\nprint(17)\nstadt = \"CITY OF CODE\"\nprint(\"stadt\")\n", why: "Variablenname in Anführungszeichen" },
            { code: "print(17)\nstadt = \"CITY OF CODE\"\nprint(\"Stadt:\", stadt)\n", why: "nur Beschriftung des Stadtnamens, kein Name" }
        ]
    },
    2: {
        correct: [
            { code: "stadtname = 'Neu-Codingen'\nprint(stadtname)\n" },
            { code: "stadtname = \"Pythonia\"\nprint(\"Willkommen in \" + stadtname + \"!\")\n" },
            { code: "stadtname = \"  Bit am See  \"\nprint(f\"Ortsschild: {stadtname}\")\n" },
            { code: "stadtname = \"Nova City\"\nprint(stadtname.upper())\n" },
            { code: "# Mein Städtchen – schön!\r\nstadtname = \"Köln am Code\"\r\n\r\nprint(stadtname)\r\n" },
            { code: "stadtname, motto = \"Nova City\", \"Code first\"\nprint(\"Ortsschild\", stadtname, sep=\": \", end=\"!\\n\")\n" }
        ],
        wrong: [
            { code: "stadtname = \"Nova City\"\nprint(\"Nova City\")\n", why: "Ausgabe fest eingetragen, Variable nicht benutzt" },
            { code: "stadtname = \"Nova City\"\nprint(\"stadtname\")\n", why: "Variablenname in Anführungszeichen" },
            { code: "Stadtname = \"Nova City\"\nprint(Stadtname)\n", why: "falscher Variablenname (Großschreibung)" },
            { code: "stadtname = 42\nprint(stadtname)\n", why: "Zahl statt Text" },
            { code: "stadtname = \"   \"\nprint(stadtname)\n", why: "leerer Name" },
            { code: "stadtname = \"Die wunderschöne Hauptstadt des Programmierens am Fluss\"\nprint(stadtname)\n", why: "Name länger als 40 Zeichen" },
            { code: "print(\"Nova City\")\n", why: "keine Variable" },
            { code: "stadtname = \"Nova City\"\n", why: "keine Ausgabe" },
            { code: "stadtname = Nova City\nprint(stadtname)\n", why: "Syntaxfehler (Anführungszeichen fehlen)" },
            { code: "stadtname = \"Nova City\"\nprint(stadname)\n", why: "NameError (Tippfehler)" },
            { code: "stadtname = \"Nova City\"\nif False:\n    print(stadtname)\nprint(\"Nova City\")\n", why: "fest eingetippt, print(stadtname) läuft nie (versteckter Test)" },
            { code: "if True:\n    stadtname = \"Nova City\"\nschild = stadtname\nprint(\"Nova City\")\n", why: "fest eingetippt, Variable nur nebenbei gelesen" },
            { code: "stadtname = \"Nova City\"\nprint(stadtname[:4])\n", why: "nur ein Teil des Namens" }
        ]
    },
    3: {
        correct: [
            { code: "erwachsene = 2\nkinder = 2\neinwohner = kinder + erwachsene\nprint(\"Einwohner:\", einwohner)\n" },
            { code: "erwachsene = 3\nkinder = 1\neinwohner = erwachsene + kinder\nprint(f\"Es wohnen {einwohner} Menschen in der Stadt.\")\n" },
            { code: "erwachsene = 2\nkinder = 2\neinwohner = erwachsene\neinwohner += kinder\nprint(einwohner)\n" },
            { code: "erwachsene, kinder = 2, 2\neinwohner = erwachsene + kinder\nprint(einwohner)\n" },
            { code: "# Familie Müller zieht ein\r\nerwachsene = 2\r\nkinder = 2\r\n\r\neinwohner = erwachsene + kinder\r\nprint(erwachsene, \"+\", kinder, \"=\", einwohner)\r\n" },
            { code: "erwachsene = kinder = 2\neinwohner = 0\neinwohner += erwachsene\neinwohner += kinder\nprint(\"Einwohner: \" + str(einwohner))\n" }
        ],
        wrong: [
            { code: "erwachsene = 2\nkinder = 2\nprint(4)\n", why: "Ergebnis fest ausgegeben, keine Rechnung" },
            { code: "erwachsene = 2\nkinder = 2\neinwohner = 4\nprint(einwohner)\n", why: "im Kopf gerechnet" },
            { code: "erwachsene = 2\nkinder = 2\neinwohner = 2 + 2\nprint(einwohner)\n", why: "mit Zahlen statt Variablen gerechnet" },
            { code: "erwachsene = \"2\"\nkinder = \"2\"\neinwohner = erwachsene + kinder\nprint(einwohner)\n", why: "Zahlen als Text (Ergebnis \"22\")" },
            { code: "erwachsene = 2\nkinder = 2\neinwohner = erwachsene * kinder\nprint(einwohner)\n", why: "falscher Operator (2 * 2 = 4 nur zufällig)" },
            { code: "erwachsene = 2\nkinder = 2\neinwohner = erwachsene + kinder\neinwohner = 4\nprint(einwohner)\n", why: "Ergebnis danach fest überschrieben (versteckter Test)" },
            { code: "erwachsene = 2\nkinder = 2\neinwohner = erwachsene + kinder\nprint(\"einwohner\")\n", why: "Variablenname in Anführungszeichen" },
            { code: "erwachsene = 2\nkinder = 2\neinwohner = erwachsene + kinder\n", why: "keine Ausgabe" },
            { code: "erwachsene = 2\nkinder = 2\neinwohner = erwachsene + kinder\nprint(erwachsene + kinder)\n", why: "einwohner berechnet, aber nicht ausgegeben" },
            { code: "erwachsene = 2\nkinder = 2\nprint(einwohner)\neinwohner = erwachsene + kinder\n", why: "NameError (Ausgabe vor der Rechnung)" },
            { code: "erwachsene = 2\nkinder = \"2\"\neinwohner = erwachsene + kinder\nprint(einwohner)\n", why: "TypeError (Zahl + Text)" },
            { code: "erwachsene, kinder = 2, 2\neinwohner = erwachsene + kinder\nkontrolle = einwohner\nprint(4)\n", why: "fest ausgegeben, versteckter Test wirkt bei a, b = ... nicht" },
            { code: "erwachsene = 2\nkinder = 2\nif False:\n    einwohner = erwachsene + kinder\neinwohner = 4\nprint(einwohner)\n", why: "Rechnung nur im toten Zweig (versteckter Test)" },
            { code: "erwachsene = 2\nkinder = 2\neinwohner = erwachsene + kinder + 1\nprint(einwohner)\n", why: "um eins verrechnet" },
            { code: "erwachsene = 2\nkinder = 2\neinwohner = erwachsene + kinder\nprint(einwohner + 1)\n", why: "Ausgabe weicht von einwohner ab" }
        ]
    },
    4: {
        correct: [
            { code: "holz = 100\nlieferung = 50\nholz += lieferung\nprint(holz)\n" },
            { code: "holz = 100\nprint(\"Vorher:\", holz)\nholz += 50\nprint(f\"Holzbestand: {holz}\")\n" },
            { code: "holz = 100\nholz += 25\nholz += 25\nprint(\"Holz im Depot:\", holz)\n" },
            { code: "# Lieferung für das Depot – Größe 50\r\nholz = 100\r\nlieferung = 50\r\nif lieferung > 0:\r\n\tholz += lieferung\r\nprint(\"Neuer Bestand: \" + str(holz) + \" Einheiten\")\r\n" }
        ],
        wrong: [
            { code: "holz = 100\nholz = 150\nprint(holz)\n", why: "im Kopf gerechnet, kein +=" },
            { code: "holz = 100\nholz += 50\nprint(150)\n", why: "Ausgabe fest eingetragen" },
            { code: "holz = 100\nholz = holz + 50\nprint(holz)\n", why: "Langform statt += (Konzept der Mission fehlt)" },
            { code: "holz = 100\nholz + 50\nprint(holz)\n", why: "Ergebnis nicht gespeichert" },
            { code: "holz = 100\nholz = 50\nprint(holz)\n", why: "Bestand überschrieben" },
            { code: "holz = 100\nprint(holz)\nholz += 50\n", why: "Ausgabe vor der Erhöhung" },
            { code: "holz = 100\nholz -= 50\nprint(holz)\n", why: "falscher Operator (-=)" },
            { code: "holz = 100\nholz += 50\nholz = 150\nprint(holz)\n", why: "danach fest überschrieben (versteckter Test)" },
            { code: "holz = 100\nholz += 50\nholz = holz * 2\nprint(holz)\n", why: "Bestand danach verdoppelt (falsche Logik, versteckter Test)" },
            { code: "holz = \"100\"\nholz += \"50\"\nprint(holz)\n", why: "Zahlen als Text (Ergebnis \"10050\")" },
            { code: "holz += 50\nprint(holz)\n", why: "NameError (kein Startbestand)" },
            { code: "holz = 100\nholz += 50\nprint(\"holz\")\n", why: "Variablenname in Anführungszeichen" },
            { code: "holz = 100\nif False:\n    holz += 50\nholz = holz + 50\nprint(holz)\n", why: "+= nur im toten Zweig, gerechnet wird mit der Langform" },
            { code: "holz = 100\nif holz < 500:\n    holz += 50\nprint(holz)\n", why: "+= nur bei kleinem Startbestand (versteckter Test)" },
            { code: "holz = 100\nholz += 0\nprint(holz)\n", why: "Lieferung 0" },
            { code: "holz = 100\nholz *= 1.5\nprint(holz)\n", why: "*= statt += (150 nur zufällig)" }
        ]
    }
};
