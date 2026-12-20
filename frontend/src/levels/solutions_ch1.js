// Beispiellösungen Kapitel 1 für die automatischen Tests (scripts/test-levels.mjs).
// Format: { [levelNummer]: { correct: [{ code, inputs?, note? }], wrong: [{ code, inputs?, why, expect? }] } }
//   - {{name}} wird wie im Leveltext durch die eigenen Zahlen der Person ersetzt (levels/params.js);
//     jede Probe läuft deshalb mit mehreren Benutzer-IDs.
//   - expect: Teil der deutschen Rückmeldung (oder Fehlermeldung), die bei dieser falschen Lösung kommen muss.
//   - note: Teil des Tipps, der bei einer richtigen Lösung erscheinen muss (z. B. anderer Variablenname).

export default {
    1: {
        correct: [
            { code: "print(\"Leon\")\nprint(17)\nstadt = \"CITY OF CODE\"\nprint(stadt)\n" },
            { code: "print('Mia')\nprint(16)\n\nstadt = \"CITY OF CODE\"\nprint(stadt)\n" },
            { code: "name = \"Leon\"\nalter = 17\nprint(name)\nprint(alter)\nstadt = \"CITY OF CODE\"\nprint(stadt)\n" },
            { code: "print(\"Name:\", \"Aylin\")\nprint(\"Alter:\", 16)\nstadt = \"CITY OF CODE\"\nprint(\"Stadt:\", stadt)\n" },
            { code: "# Grüße an Barbara – Straße frei!\r\nprint(\"Jürgen\")\r\nprint(18)\r\n\r\nstadt = \"CITY OF CODE\"\r\nprint(f\"Willkommen in {stadt}!\")\r\n" },
            { code: "print(\"Leon\", 17)\nstadt = \"CITY OF CODE\"\nprint(stadt.lower())\n" },
            { code: "stadt = \"CITY OF CODE\"\nprint(stadt)\nalter = 15\nprint(\"Ich heiße Emre.\")\nprint(f\"Ich bin {alter} Jahre alt.\")\n" },
            { code: "print(\"Ich heiße Lina und bin\", 16, \"Jahre alt.\")\nstadt = \"CITY OF CODE\"\nprint(\"Stadtsystem:\", stadt)\n" },
            { code: "name = \"Leon\"\nalter = 17\nprint(\"Ich heiße \" + name)\nprint(\"Ich bin \" + str(alter) + \" Jahre alt\")\nstadt = \"CITY OF CODE\"\nprint(stadt)\n" },
            { code: "alter = 17\nprint(\"Leon\")\nprint(\"Ich bin {} Jahre alt\".format(alter))\nstadt = \"CITY OF CODE\"\nprint(stadt)\n" },
            { code: "alter = 16\nprint(\"Mia\")\nprint(\"Ich bin {a} Jahre alt\".format(a=alter))\nstadt = \"CITY OF CODE\"\nprint(stadt)\n" },
            { code: "alter = 18\nprint(\"Ben\")\nprint(\"Ich bin %d Jahre alt\" % alter)\nstadt = \"CITY OF CODE\"\nprint(stadt)\n" }
        ],
        wrong: [
            { code: "print(\"Leon\")\nprint(17)\nstadt = \"CITY OF CODE\"\nprint(stdat)\n", why: "NameError nicht repariert", expect: "NameError" },
            { code: "print(\"Leon\")\nprint(\"17\")\nstadt = \"CITY OF CODE\"\nprint(stadt)\n", why: "Alter als Text statt als Zahl", expect: "als Zahl" },
            { code: "print(17)\nstadt = \"CITY OF CODE\"\nprint(stadt)\n", why: "kein Name ausgegeben", expect: "Namen als Text" },
            { code: "print(\"Leon\")\nprint(17)\nstadt = \"CITY OF CODE\"\nprint(\"CITY OF CODE\")\n", why: "Variable stadt nicht benutzt", expect: "tippst den Stadtnamen selbst" },
            { code: "print(\"Leon\"\nprint(17)\n", why: "Syntaxfehler (Klammer fehlt)", expect: "Syntaxfehler" },
            { code: "if False:\n    print(\"Leon\")\nprint(17)\nstadt = \"CITY OF CODE\"\nprint(stadt)\n", why: "Name nur in einem Zweig, der nie läuft", expect: "Namen als Text" },
            { code: "print(\"Leon\")\nif False:\n    print(17)\nprint(\"17\")\nstadt = \"CITY OF CODE\"\nprint(stadt)\n", why: "Zahl nur im toten Zweig, ausgegeben wird Text", expect: "als Zahl" },
            { code: "print(\"Leon\")\nprint(f\"{17}\")\nstadt = \"CITY OF CODE\"\nprint(stadt)\n", why: "Alter als Text (f-String mit fester Zahl)", expect: "als Zahl" },
            { code: "print(\"Leon\")\nprint(17)\nstadt = \"CITY OF CODE\"\nif False:\n    print(stadt)\nprint(\"CITY OF CODE\")\n", why: "Stadtname fest eingetippt, print(stadt) läuft nie (versteckter Test)", expect: "tippst den Stadtnamen selbst" },
            { code: "print(\"Leon\")\nprint(17)\nstdat = \"CITY OF CODE\"\nprint(stdat)\n", why: "Variable in stdat umbenannt statt Tippfehler repariert", expect: "umbenannt" },
            { code: "print(\"Leon\")\nprint(17)\nstadt = \"CITY OF CODE\"\nprint(\"stadt\")\n", why: "Variablenname in Anführungszeichen", expect: "das Wort" },
            { code: "print(17)\nstadt = \"CITY OF CODE\"\nprint(\"Stadt:\", stadt)\n", why: "nur Beschriftung des Stadtnamens, kein Name", expect: "Namen als Text" },
            { code: "print(\"Leon\")\nprint(\"Ich bin \" + str(17) + \" Jahre alt\")\nstadt = \"CITY OF CODE\"\nprint(stadt)\n", why: "str() mit fester Zahl zählt wie Text", expect: "als Zahl" },
            { code: "print(\"Leon\")\nprint(\"Ich bin {} Jahre alt\".format(17))\nstadt = \"CITY OF CODE\"\nprint(stadt)\n", why: ".format() mit fester Zahl zählt wie Text", expect: "als Zahl" },
            { code: "alter = 17\nprint(\"Leon\")\ntext = \"Ich bin \" + str(alter)\nprint(\"Ich bin 18\")\nstadt = \"CITY OF CODE\"\nprint(stadt)\n", why: "str(alter) gebildet, aber nicht ausgegeben", expect: "als Zahl" }
        ]
    },
    2: {
        correct: [
            { code: "stadtname = 'Neu-Codingen'\nprint(stadtname)\n" },
            { code: "stadtname = \"Pythonia\"\nprint(\"Willkommen in \" + stadtname + \"!\")\n" },
            { code: "stadtname = \"  Bit am See  \"\nprint(f\"Ortsschild: {stadtname}\")\n" },
            { code: "stadtname = \"Nova City\"\nprint(stadtname.upper())\n" },
            { code: "# Mein Städtchen – schön!\r\nstadtname = \"Köln am Code\"\r\n\r\nprint(stadtname)\r\n" },
            { code: "stadtname, motto = \"Nova City\", \"Code first\"\nprint(\"Ortsschild\", stadtname, sep=\": \", end=\"!\\n\")\n" },
            { code: "name = \"Bytebach\"\nprint(\"Ortsschild:\", name)\n", note: "funktioniert genauso" },
            { code: "Stadtname = \"Nova City\"\nprint(Stadtname)\n", note: "Schreibweise" },
            { code: "if True:\n    stadtname = \"Nova City\"\nprint(stadtname)\n" },
            { code: "buergermeister = \"Leon\"\nstadt = \"Bytebach\"\nprint(buergermeister)\nprint(stadt)\n", note: "stadt funktioniert genauso", city: "Bytebach", cityVar: "stadt" },
            { code: "vorname = \"Mia\"\nort = \"Bytebach\"\nprint(vorname, \"wohnt in\", ort)\n", note: "ort funktioniert genauso", city: "Bytebach", cityVar: "ort" },
            { code: "motto = \"Code first\"\nstadtname = \"Nova City\"\nprint(motto)\nprint(stadtname)\n", city: "Nova City", cityVar: "stadtname" },
            { code: "name = \"Bytebach\"\nantwort = \"ja\"\nprint(name)\nprint(antwort)\n", note: "funktioniert genauso", city: "Bytebach", cityVar: "name" },
            { code: "name = \"Bytebach\"\npasswort = \"geheim\"\nprint(name)\nprint(passwort)\n", note: "funktioniert genauso", city: "Bytebach", cityVar: "name" },
            { code: "vorname = \"Mia\"\nwohnort = \"Bytebach\"\nprint(vorname)\nprint(wohnort)\n", note: "funktioniert genauso", city: "Bytebach", cityVar: "wohnort" },
            { code: "städtename = \"Bytebach\"\nprint(städtename)\n", note: "jeder Buchstabe", city: "Bytebach", cityVar: "städtename" },
            { code: "stadt_name = \"Bytebach\"\nprint(stadt_name)\n", note: "jeder Buchstabe", city: "Bytebach", cityVar: "stadt_name" }
        ],
        wrong: [
            { code: "stadtname = \"Nova City\"\nprint(\"Nova City\")\n", why: "Ausgabe fest eingetragen, Variable nicht benutzt", expect: "direkt in print()" },
            { code: "stadtname = \"Nova City\"\nprint(\"stadtname\")\n", why: "Variablenname in Anführungszeichen", expect: "das Wort" },
            { code: "stadtname = 42\nprint(stadtname)\n", why: "Zahl statt Text", expect: "kein Text" },
            { code: "stadtname = \"   \"\nprint(stadtname)\n", why: "leerer Name", expect: "noch leer" },
            { code: "stadtname = \"Die wunderschöne Hauptstadt des Programmierens am Fluss\"\nprint(stadtname)\n", why: "Name länger als 40 Zeichen", expect: "höchstens 40" },
            { code: "print(\"Nova City\")\n", why: "keine Variable", expect: "in einer Variable" },
            { code: "stadtname = \"Nova City\"\n", why: "keine Ausgabe", expect: "print()" },
            { code: "stadtname = Nova City\nprint(stadtname)\n", why: "Syntaxfehler (Anführungszeichen fehlen)", expect: "Syntaxfehler" },
            { code: "stadtname = \"Nova City\"\nprint(stadname)\n", why: "NameError (Tippfehler)", expect: "stadtname" },
            { code: "stadtname = \"Nova City\"\nif False:\n    print(stadtname)\nprint(\"Nova City\")\n", why: "fest eingetippt, print(stadtname) läuft nie (versteckter Test)", expect: "Versteckter Test" },
            { code: "if True:\n    stadtname = \"Nova City\"\nschild = stadtname\nprint(\"Nova City\")\n", why: "fest eingetippt, Variable nur nebenbei gelesen", expect: "direkt in print()" },
            { code: "stadtname = \"Nova City\"\nprint(stadtname[:4])\n", why: "nur ein Teil des Namens", expect: "ganzen Namen" }
        ]
    },
    3: {
        correct: [
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\neinwohner = kinder + erwachsene\nprint(\"Einwohner:\", einwohner)\n" },
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\neinwohner = erwachsene + kinder\nprint(f\"Es wohnen {einwohner} Menschen in der Stadt.\")\n" },
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\neinwohner = erwachsene\neinwohner += kinder\nprint(einwohner)\n" },
            { code: "erwachsene, kinder = {{erwachsene}}, {{kinder}}\neinwohner = erwachsene + kinder\nprint(einwohner)\n" },
            { code: "# Familie Müller zieht ein\r\nerwachsene = {{erwachsene}}\r\nkinder = {{kinder}}\r\n\r\neinwohner = erwachsene + kinder\r\nprint(erwachsene, \"+\", kinder, \"=\", einwohner)\r\n" },
            { code: "einwohner = 0\nerwachsene = {{erwachsene}}\nkinder = {{kinder}}\neinwohner += erwachsene\neinwohner = einwohner + kinder\nprint(\"Einwohner: \" + str(einwohner))\n" },
            { code: "kinder = {{kinder}}\nerwachsene = {{erwachsene}}\nprint(erwachsene + kinder)\n" },
            { code: "grosse = {{erwachsene}}\nkleine = {{kinder}}\nalle = grosse + kleine\nprint(\"Im Register:\", alle)\n" },
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\nprint(f\"{erwachsene} Erwachsene und {kinder} Kinder: {erwachsene + kinder} Einwohner\")\n" }
        ],
        wrong: [
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\nprint({{einwohner}})\n", why: "Ergebnis fest ausgegeben, keine Rechnung", expect: "selbst ausgerechnet" },
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\neinwohner = {{einwohner}}\nprint(einwohner)\n", why: "im Kopf gerechnet", expect: "selbst ausgerechnet" },
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\neinwohner = {{erwachsene}} + {{kinder}}\nprint(einwohner)\n", why: "mit Zahlen statt Variablen gerechnet", expect: "selbst ausgerechnet" },
            { code: "erwachsene = \"{{erwachsene}}\"\nkinder = \"{{kinder}}\"\neinwohner = erwachsene + kinder\nprint(einwohner)\n", why: "Zahlen als Text (Ergebnis wird aneinandergehängt)", expect: "keine Zahl" },
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\neinwohner = erwachsene * kinder\nprint(einwohner)\n", why: "falscher Operator (*)", expect: "Pluszeichen" },
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\neinwohner = erwachsene - kinder\nprint(einwohner)\n", why: "falscher Operator (-)", expect: "Pluszeichen" },
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\neinwohner = erwachsene + kinder\neinwohner = {{einwohner}}\nprint(einwohner)\n", why: "Ergebnis danach fest überschrieben (versteckter Test)", expect: "Versteckter Test" },
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\neinwohner = erwachsene + kinder\nprint(\"einwohner\")\n", why: "Variablenname in Anführungszeichen", expect: "das Wort" },
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\neinwohner = erwachsene + kinder\n", why: "keine Ausgabe", expect: "print()" },
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\neinwohner = erwachsene + kinder\nprint({{einwohner}})\n", why: "berechnet, aber feste Zahl ausgegeben", expect: "feste Zahl" },
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\nprint(einwohner)\neinwohner = erwachsene + kinder\n", why: "NameError (Ausgabe vor der Rechnung)", expect: "NameError" },
            { code: "erwachsene = {{erwachsene}}\nkinder = \"{{kinder}}\"\neinwohner = erwachsene + kinder\nprint(einwohner)\n", why: "TypeError (Zahl + Text)", expect: "TypeError" },
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\nif False:\n    einwohner = erwachsene + kinder\neinwohner = {{einwohner}}\nprint(einwohner)\n", why: "Rechnung nur im toten Zweig (versteckter Test)", expect: "Versteckter Test" },
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\neinwohner = erwachsene + kinder + 1\nprint(einwohner)\n", why: "um eins verrechnet", expect: "erwartet ist" },
            { code: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\neinwohner = erwachsene + kinder\nprint(einwohner + 1)\n", why: "Ausgabe weicht von der Rechnung ab", expect: "Ausgabe zeigt nicht" },
            { code: "erwachsene = 11\nkinder = 13\neinwohner = erwachsene + kinder\nprint(einwohner)\n", why: "Zahlen eines anderen Auftrags", expect: "Nimm die Zahlen aus dem Auftrag" },
            { code: "erwachsene = kinder = {{erwachsene}}\neinwohner = erwachsene + kinder\nprint(einwohner)\n", why: "beide Variablen mit derselben Zahl", expect: "Nimm die Zahlen aus dem Auftrag" },
            { code: "print({{erwachsene}} + {{kinder}})\n", why: "keine Variablen", expect: "Lege eine Variable" },
            { code: "erwachsene = {{erwachsene}}.0\nkinder = {{kinder}}\neinwohner = erwachsene + kinder\nprint(einwohner)\n", why: "Kommazahl", expect: "ganzen Zahlen" }
        ]
    },
    4: {
        correct: [
            { code: "holz = {{holz}}\nlieferung = {{lieferung}}\nholz += lieferung\nprint(holz)\n" },
            { code: "holz = {{holz}}\nprint(\"Vorher:\", holz)\nholz += {{lieferung}}\nprint(f\"Holzbestand: {holz}\")\n" },
            { code: "holz = {{holz}}\nholz += {{lieferung}} - 5\nholz += 5\nprint(\"Holz im Depot:\", holz)\n" },
            { code: "# Lieferung für das Depot\r\nholz = {{holz}}\r\nlieferung = {{lieferung}}\r\nif lieferung > 0:\r\n\tholz += lieferung\r\nprint(\"Neuer Bestand: \" + str(holz) + \" Einheiten\")\r\n" },
            { code: "holz = {{holz}}\nlieferung = {{lieferung}}\nholz = holz + lieferung\nprint(holz)\n", note: "Kurzform" },
            { code: "bestand = {{holz}}\nneu = {{lieferung}}\nbestand += neu\nprint(\"Holz im Depot:\", bestand)\n" },
            { code: "holz, lieferung = {{holz}}, {{lieferung}}\nholz += lieferung\nprint(holz)\n" },
            { code: "lieferung = {{lieferung}}\nholz = {{holz}}\nholz += lieferung\nprint(\"Lieferung:\", lieferung)\nprint(\"Bestand:\", holz)\n" }
        ],
        wrong: [
            { code: "holz = {{holz}}\nholz = {{bestand}}\nprint(holz)\n", why: "im Kopf gerechnet, fester Wert", expect: "festen Wert" },
            { code: "holz = {{holz}}\nholz += {{lieferung}}\nprint({{bestand}})\n", why: "Ausgabe fest eingetragen", expect: "fertige Zahl" },
            { code: "holz = {{holz}}\nlieferung = {{lieferung}}\nholz + lieferung\nprint(holz)\n", why: "Ergebnis nicht gespeichert", expect: "nirgends" },
            { code: "holz = {{holz}}\nholz = {{lieferung}}\nprint(holz)\n", why: "Bestand überschrieben", expect: "festen Wert" },
            { code: "holz = {{holz}}\nprint(holz)\nholz += {{lieferung}}\n", why: "Ausgabe vor der Erhöhung", expect: "alten Bestand" },
            { code: "holz = {{holz}}\nholz -= {{lieferung}}\nprint(holz)\n", why: "falscher Operator (-=)", expect: "-=" },
            { code: "holz = {{holz}}\nholz += {{lieferung}}\nholz = {{bestand}}\nprint(holz)\n", why: "danach fest überschrieben (versteckter Test)", expect: "festen Wert" },
            { code: "holz = {{holz}}\nholz += {{lieferung}}\nholz = holz * 2\nprint(holz)\n", why: "Bestand danach verdoppelt", expect: "Die Lieferung bringt" },
            { code: "holz = \"{{holz}}\"\nholz += \"{{lieferung}}\"\nprint(holz)\n", why: "Zahlen als Text", expect: "Text" },
            { code: "holz += {{lieferung}}\nprint(holz)\n", why: "NameError (kein Startbestand)", expect: "NameError" },
            { code: "holz = {{holz}}\nholz += {{lieferung}}\nprint(\"holz\")\n", why: "Variablenname in Anführungszeichen", expect: "das Wort" },
            { code: "holz = {{holz}}\nif holz < 500:\n    holz += {{lieferung}}\nprint(holz)\n", why: "+= nur bei kleinem Startbestand (versteckter Test)", expect: "übersprungen" },
            { code: "holz = {{holz}}\nholz += 0\nprint(holz)\n", why: "Lieferung 0", expect: "Lieferung von" },
            { code: "holz = {{holz}}\nholz *= 2\nprint(holz)\n", why: "*= statt +=", expect: "*=" },
            { code: "holz = {{holz}}\nlieferung = {{lieferung}}\nneu = holz + lieferung\nprint(neu)\n", why: "Ergebnis in neuer Variable, Bestand unverändert", expect: "selbst steigen" },
            { code: "holz = 55\nholz += {{lieferung}}\nprint(holz)\n", why: "Startbestand eines anderen Auftrags", expect: "Nimm die Zahl aus dem Auftrag" },
            { code: "holz = {{holz}}\nholz += 13\nprint(holz)\n", why: "falsche Liefermenge", expect: "Die Lieferung bringt" },
            { code: "holz = {{holz}}\nlieferung = {{lieferung}}\nholz += {{lieferung}}\nprint(holz)\n", why: "Variable lieferung angelegt, aber feste Zahl benutzt", expect: "festen Zahl" }
        ]
    }
};
