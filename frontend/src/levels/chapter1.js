// Kapitel I – Die Gründung (Level 1–4). Inhalte nach dem Production Master V1 (Leon).
// Format eines Levels: siehe levels.js

export default [
    {
        number: 1,
        chapter: 1,
        week: 1,
        key: "level_01",
        npc: "barbara",
        title: { de: "Systemstart", en: "System start" },
        concept: { de: "print(), Strings, Fehler", en: "print(), strings, errors" },
        unlock: [{ code: "bauamt", count: 1 }],
        hook: {
            de: "Willkommen, Bürgermeisterin oder Bürgermeister. Ich bin Barbara und führe den Stadtplan. Darauf ist bisher wenig abgehakt: Das Gelände ist vorbereitet, ein paar Wege sind angelegt, Gebäude gibt es noch keine. Zuerst muss das Stadtsystem laufen, danach trage ich das Bauamt als erstes Gebäude ein.",
            en: "Welcome, Mayor. I'm Barbara and I keep the city plan. Not much on it is ticked off yet: the land is prepared and a few paths are laid out, but there are no buildings. First the city system has to run, then I can add the building authority as the first building."
        },
        decision: {
            question: {
                de: "Das Stadtsystem soll eine Nachricht anzeigen. Welcher Python-Befehl gibt etwas im Terminal aus?",
                en: "The city system should display a message. Which Python command shows something in the terminal?"
            },
            options: [
                {
                    text: { de: "print(\"Hallo\")", en: "print(\"Hello\")" },
                    correct: true,
                    feedback: { de: "Genau: print() zeigt einen Wert im Terminal an.", en: "Exactly: print() shows a value in the terminal." }
                },
                {
                    text: { de: "show(\"Hallo\")", en: "show(\"Hello\")" },
                    correct: false,
                    feedback: { de: "show() gibt es in Python nicht – Python würde einen NameError melden.", en: "show() does not exist in Python – Python would report a NameError." }
                },
                {
                    text: { de: "\"Hallo\" einfach in die Zeile schreiben", en: "Just write \"Hello\" on a line" },
                    correct: false,
                    feedback: { de: "Ein Text allein wird in einem Programm nicht angezeigt. Dafür braucht es einen Befehl.", en: "A text on its own is not displayed by a program. You need a command for that." }
                }
            ]
        },
        learn: {
            title: { de: "print() und Strings", en: "print() and strings" },
            text: {
                de: "print() zeigt einen Wert im Terminal an. Texte (Strings) stehen in Anführungszeichen, Zahlen nicht. Eine Variable speichert einen Wert unter einem Namen. Schreibt man den Namen falsch, meldet Python einen NameError. Die Meldung nennt die Zeile, in der du suchen musst, und den Namen, den Python nicht kennt.",
                en: "print() shows a value in the terminal. Text (strings) goes inside quotation marks, numbers don't. A variable stores a value under a name. If you misspell the name, Python reports a NameError. The message names the line to look at and the name Python does not know."
            },
            example: "print(\"Barbara\")\nprint(29)\n\nstadt = \"CITY OF CODE\"\nprint(stadt)"
        },
        task: {
            de: "Gib einen Namen und ein Alter mit zwei print()-Befehlen aus. Repariere danach Barbaras fehlerhafte Zeile.",
            en: "Print a name and an age with two print() commands. Then fix Barbara's broken line."
        },
        goals: [
            { de: "Einen Namen als Text ausgeben", en: "Print a name as text" },
            { de: "Ein Alter als Zahl ausgeben (ohne Anführungszeichen)", en: "Print an age as a number (without quotation marks)" },
            { de: "Barbaras Fehler reparieren: Die Zeile gibt die Variable stadt aus", en: "Fix Barbara's error: the line prints the variable stadt" }
        ],
        starter: {
            de: "# Mission 1: Systemstart\n# 1) Gib einen Namen und ein Alter mit zwei print()-Befehlen aus.\n\n\n# 2) Barbara hat das Stadtsystem vorbereitet, aber eine Zeile enthält einen Fehler.\n#    Führe den Code aus, lies die Fehlermeldung und repariere die Zeile.\nstadt = \"CITY OF CODE\"\nprint(stdat)\n",
            en: "# Mission 1: System start\n# 1) Print a name and an age with two print() commands.\n\n\n# 2) Barbara prepared the city system, but one line contains an error.\n#    Run the code, read the error message and fix the line.\nstadt = \"CITY OF CODE\"\nprint(stdat)\n"
        },
        inputs: null,
        hints: [
            {
                kind: "idea",
                text: { de: "Du brauchst zwei neue Zeilen mit print(): eine für den Namen, eine für das Alter. Führe danach den Code aus und lies die Fehlermeldung: Sie nennt die Zeile und den Namen, den Python nicht kennt.", en: "You need two new lines with print(): one for the name, one for the age. Then run the code and read the error message: it names the line and the name Python does not know." }
            },
            {
                kind: "concept",
                text: { de: "Text steht in Anführungszeichen: print(\"Leon\"). Zahlen ohne: print(17). Ein NameError bedeutet: Python kennt den Namen nicht – oft ein Tippfehler.", en: "Text goes in quotes: print(\"Leon\"). Numbers without: print(17). A NameError means Python doesn't know the name – often a typo." }
            },
            {
                kind: "scaffold",
                text: { de: "So sieht das Gerüst aus:", en: "This is the skeleton:" },
                code: "print(\"...\")\nprint(...)\n\nstadt = \"CITY OF CODE\"\nprint(st...)"
            }
        ],
        solution: "print(\"Leon\")\nprint(17)\n\nstadt = \"CITY OF CODE\"\nprint(stadt)\n",
        payoff: {
            de: "Das Bauamt steht, ich habe es im Stadtplan abgehakt. Auf dem Gelände sind jetzt Vermessungsmarkierungen zu sehen: Dort kann gebaut werden.",
            en: "The building authority is up and ticked off on my city plan. Survey markers now show on the land: that is where we can build."
        },
        tease: {
            de: "Eine Stadt braucht einen Namen. Wie soll deine heißen?",
            en: "A city needs a name. What will yours be called?"
        },
        reaction: "survey"
    },
    {
        number: 2,
        chapter: 1,
        week: 1,
        key: "level_02",
        npc: "barbara",
        title: { de: "Der Name der Stadt", en: "The name of the city" },
        concept: { de: "Variablen, Strings", en: "Variables, strings" },
        unlock: [{ code: "ortsschild", count: 1 }],
        hook: {
            de: "Das Bauamt läuft, aber oben auf meinem Stadtplan und auf jedem Formular steht noch »Stadt ohne Namen«. Bevor wir am Stadteingang ein Ortsschild aufstellen, braucht die Stadt einen Namen. Das System soll ihn sich merken, damit niemand ihn überall neu eintippen muss.",
            en: "The building authority is running, but the top of my city plan and every form still say \"City without a name\". Before we put up a town sign at the entrance, the city needs a name. The system should remember it, so nobody has to type it in again everywhere."
        },
        decision: {
            question: {
                de: "Den Stadtnamen brauchen wir an vielen Stellen. Wie speichert man ihn in Python, damit man ihn wiederverwenden kann?",
                en: "We will need the city name in many places. How do you store it in Python so you can reuse it?"
            },
            options: [
                {
                    text: { de: "stadtname = \"Nova City\"", en: "stadtname = \"Nova City\"" },
                    correct: true,
                    feedback: { de: "Genau: Links steht der Name der Variable, rechts der Wert. Das = legt den Text in die Variable.", en: "Exactly: the variable name is on the left, the value on the right. The = puts the text into the variable." }
                },
                {
                    text: { de: "\"Nova City\" = stadtname", en: "\"Nova City\" = stadtname" },
                    correct: false,
                    feedback: { de: "Andersherum: Links vom = steht immer der Variablenname, rechts der Wert. So meldet Python einen Syntaxfehler.", en: "The other way round: the variable name always goes on the left of the =, the value on the right. Written like this, Python reports a syntax error." }
                },
                {
                    text: { de: "stadtname = Nova City", en: "stadtname = Nova City" },
                    correct: false,
                    feedback: { de: "Ohne Anführungszeichen hält Python Nova und City für Namen von Variablen – das gibt einen Fehler. Texte brauchen Anführungszeichen.", en: "Without quotation marks Python thinks Nova and City are variable names – that causes an error. Text needs quotation marks." }
                }
            ]
        },
        learn: {
            title: { de: "Variablen", en: "Variables" },
            text: {
                de: "Eine Variable ist wie eine beschriftete Kiste: Unter einem Namen speicherst du einen Wert. Mit = legst du den Wert hinein – links der Name, rechts der Wert. Danach kannst du den Namen überall benutzen: print(name) zeigt den Inhalt. Achtung: print(\"name\") mit Anführungszeichen zeigt nur das Wort »name«. Variablennamen schreibt man klein, ohne Leerzeichen und ohne Umlaute.",
                en: "A variable is like a labelled box: you store a value under a name. The = puts the value inside – name on the left, value on the right. After that you can use the name anywhere: print(name) shows the content. Careful: print(\"name\") with quotation marks only shows the word \"name\". Variable names are written in lower case, without spaces and without special letters like ä or ü."
            },
            example: "buergermeisterin = \"Barbara\"\nprint(buergermeisterin)"
        },
        task: {
            de: "Speichere den Namen deiner Stadt als Text in einer Variable – im Stadtsystem heißt sie stadtname – und gib ihn mit print() über die Variable aus.",
            en: "Store your city's name as text in a variable – in the city system it is called stadtname – and print it with print() using the variable."
        },
        goals: [
            { de: "Eine Variable für den Stadtnamen anlegen, z. B. stadtname", en: "Create a variable for the city name, e.g. stadtname" },
            { de: "Den Namen als Text speichern (1–40 Zeichen)", en: "Store the name as text (1–40 characters)" },
            { de: "Den Namen über die Variable ausgeben, nicht als festen Text", en: "Print the name using the variable, not as fixed text" }
        ],
        starter: {
            de: "# Mission 2: Der Name der Stadt\n# 1) Lege die Variable stadtname an und speichere darin den Namen deiner Stadt.\n#    Ein Name ist ein Text – er steht in Anführungszeichen.\n\n\n# 2) Gib den Inhalt der Variable mit print() aus.\n\n",
            en: "# Mission 2: The name of the city\n# 1) Create the variable stadtname and store your city's name in it.\n#    A name is text – it goes inside quotation marks.\n\n\n# 2) Print the content of the variable with print().\n\n"
        },
        inputs: null,
        hints: [
            {
                kind: "idea",
                text: { de: "Zwei Schritte: Zuerst speicherst du den Namen, danach gibst du ihn aus. Du brauchst also eine Zeile mit = und darunter eine Zeile mit print().", en: "Two steps: first you store the name, then you print it. So you need one line with = and below it a line with print()." }
            },
            {
                kind: "concept",
                text: { de: "name = \"Wert\" speichert einen Text in einer Variable. print(name) – ohne Anführungszeichen – zeigt den Inhalt der Variable. Mit Anführungszeichen würde nur das Wort selbst erscheinen.", en: "name = \"value\" stores a text in a variable. print(name) – without quotation marks – shows the content of the variable. With quotation marks only the word itself would appear." }
            },
            {
                kind: "scaffold",
                text: { de: "So sieht das Gerüst aus – setze deinen Stadtnamen und die Variable ein:", en: "This is the skeleton – fill in your city name and the variable:" },
                code: "stadtname = \"...\"\nprint(...)"
            }
        ],
        solution: "stadtname = \"Nova City\"\nprint(stadtname)\n",
        payoff: {
            de: "Das Ortsschild steht am Stadteingang, mit deinem Stadtnamen darauf. Den Namen habe ich auch oben in den Stadtplan geschrieben.",
            en: "The town sign stands at the city entrance with your city's name on it. I have also written the name at the top of the city plan."
        },
        tease: {
            de: "Noch wohnt niemand in der Stadt. Mira hat die ersten Familien schon auf ihrer Liste.",
            en: "Nobody lives in the city yet. Mira already has the first families on her list."
        },
        reaction: "sign"
    },
    {
        number: 3,
        chapter: 1,
        week: 1,
        key: "level_03",
        npc: "mira",
        title: { de: "Die ersten Bewohner", en: "The first residents" },
        concept: { de: "Zahlen, Addition", en: "Numbers, addition" },
        unlock: [{ code: "wohnhaus", count: 1 }],
        hook: {
            de: "Hallo, ich bin Mira und führe das Einwohnerregister. Die ersten Familien möchten einziehen: {{erwachsene}} Erwachsene und {{kinder}} Kinder. Bevor ihr Wohnhaus fertig wird, muss im Register stehen, wie viele Menschen in der Stadt leben. Beim Kopfrechnen vertue ich mich schnell, deshalb soll das Register selbst rechnen.",
            en: "Hi, I'm Mira and I keep the resident register. The first families want to move in: {{erwachsene}} adults and {{kinder}} children. Before their house is finished, the register has to show how many people live in the city. I often miscount in my head, so the register should do the maths itself."
        },
        decision: {
            question: {
                de: "Das Register soll die Einwohnerzahl ausrechnen. Welche Zeile rechnet richtig?",
                en: "The register should calculate the number of residents. Which line calculates correctly?"
            },
            options: [
                {
                    text: { de: "einwohner = erwachsene + kinder", en: "einwohner = erwachsene + kinder" },
                    correct: true,
                    feedback: { de: "Richtig: Python rechnet erwachsene + kinder aus und speichert das Ergebnis in einwohner.", en: "Correct: Python calculates erwachsene + kinder and stores the result in einwohner." }
                },
                {
                    text: { de: "einwohner = \"erwachsene + kinder\"", en: "einwohner = \"erwachsene + kinder\"" },
                    correct: false,
                    feedback: { de: "In Anführungszeichen ist das nur ein Text – Python rechnet dann gar nichts aus.", en: "Inside quotation marks this is just text – Python does not calculate anything." }
                },
                {
                    text: { de: "erwachsene + kinder = einwohner", en: "erwachsene + kinder = einwohner" },
                    correct: false,
                    feedback: { de: "Links vom = muss die Variable stehen, die das Ergebnis bekommt. So meldet Python einen Syntaxfehler.", en: "The variable that receives the result has to be on the left of the =. Written like this, Python reports a syntax error." }
                }
            ]
        },
        learn: {
            title: { de: "Zahlen und Rechnen", en: "Numbers and calculating" },
            text: {
                de: "Zahlen schreibt man ohne Anführungszeichen. Mit ihnen kann Python rechnen: + addiert, - subtrahiert, * multipliziert, / teilt. Rechts vom = darf eine ganze Rechnung stehen, auch mit Variablen. Python rechnet zuerst und speichert dann das Ergebnis in der Variable links. Achtung: \"2\" + \"2\" ergibt \"22\" – Texte werden nur aneinandergehängt.",
                en: "Numbers are written without quotation marks. Python can calculate with them: + adds, - subtracts, * multiplies, / divides. A whole calculation may stand to the right of the =, including variables. Python calculates first and then stores the result in the variable on the left. Careful: \"2\" + \"2\" gives \"22\" – text is just joined together."
            },
            example: "baeume = 3\nbuesche = 5\npflanzen = baeume + buesche\nprint(pflanzen)   # 8"
        },
        task: {
            de: "Speichere die {{erwachsene}} Erwachsenen und die {{kinder}} Kinder in zwei Variablen, lass Python die Einwohner zusammenzählen und gib das Ergebnis aus.",
            en: "Store the {{erwachsene}} adults and the {{kinder}} children in two variables, let Python add up the residents and print the result."
        },
        goals: [
            { de: "{{erwachsene}} Erwachsene und {{kinder}} Kinder als Zahlen in zwei Variablen speichern", en: "Store {{erwachsene}} adults and {{kinder}} children as numbers in two variables" },
            { de: "Die Einwohnerzahl mit + aus beiden Variablen berechnen", en: "Calculate the number of residents from both variables with +" },
            { de: "Die berechnete Einwohnerzahl ausgeben", en: "Print the calculated number of residents" }
        ],
        starter: {
            de: "# Mission 3: Die ersten Bewohner\n# Die ersten Familien ziehen ein: {{erwachsene}} Erwachsene und {{kinder}} Kinder.\n# 1) Speichere die Anzahl in den Variablen erwachsene und kinder.\n\n\n# 2) Lass Python die Einwohner in der Variable einwohner zusammenzählen.\n\n\n# 3) Gib die Einwohnerzahl aus.\n\n",
            en: "# Mission 3: The first residents\n# The first families move in: {{erwachsene}} adults and {{kinder}} children.\n# 1) Store the numbers in the variables erwachsene (adults) and kinder (children).\n\n\n# 2) Let Python add up the residents in the variable einwohner.\n\n\n# 3) Print the number of residents.\n\n"
        },
        inputs: null,
        hints: [
            {
                kind: "idea",
                text: { de: "Drei Schritte: die {{erwachsene}} Erwachsenen und die {{kinder}} Kinder speichern, beide zusammenzählen, das Ergebnis ausgeben. Rechne nicht im Kopf – Python soll rechnen. Zur Kontrolle: Im Terminal steht am Ende {{einwohner}}.", en: "Three steps: store the {{erwachsene}} adults and the {{kinder}} children, add both up, print the result. Don't calculate in your head – Python should do it. To check: in the end the terminal shows {{einwohner}}." }
            },
            {
                kind: "concept",
                text: { de: "Zahlen ohne Anführungszeichen: kinder = {{kinder}}. Rechts vom = darf eine Rechnung mit Variablen stehen: summe = a + b. print(summe) zeigt das Ergebnis. Rechnest du mit den Variablen statt mit festen Zahlen, stimmt das Register auch für die nächste Familie.", en: "Numbers without quotation marks: kinder = {{kinder}}. A calculation with variables may stand to the right of the =: summe = a + b. print(summe) shows the result. If you calculate with the variables instead of fixed numbers, the register is also right for the next family." }
            },
            {
                kind: "scaffold",
                text: { de: "So sieht das Gerüst aus:", en: "This is the skeleton:" },
                code: "erwachsene = {{erwachsene}}\nkinder = ...\neinwohner = ... + ...\nprint(...)"
            }
        ],
        solution: "erwachsene = {{erwachsene}}\nkinder = {{kinder}}\neinwohner = erwachsene + kinder\nprint(einwohner)\n",
        payoff: {
            de: "Das erste Wohnhaus ist bezogen, im Register stehen jetzt {{einwohner}} Menschen. Auf den Wegen deiner Stadt sind die ersten Leute unterwegs.",
            en: "The first house is occupied and the register now lists {{einwohner}} people. The first residents are out on the paths of your city."
        },
        tease: {
            de: "Für weitere Häuser fehlt noch Baumaterial. Elias zählt am Depot schon die Holzstapel.",
            en: "More houses need building materials first. Elias is already counting the wood piles at the depot."
        },
        reaction: "citizens"
    },
    {
        number: 4,
        chapter: 1,
        week: 1,
        key: "level_04",
        npc: "elias",
        title: { de: "Das Materialdepot", en: "The material depot" },
        concept: { de: "Zuweisung, +=", en: "Assignment, +=" },
        unlock: [{ code: "lagerhaus", count: 1 }],
        hook: {
            de: "Hi, ich bin Elias, ich plane und baue. Für die nächsten Gebäude brauchen wir ein Materialdepot. Im Depot liegen {{holz}} Einheiten Holz, laut Lieferschein sind gerade {{lieferung}} weitere angekommen. Ich baue nur mit den Zahlen aus dem System, also muss der Bestand dort stimmen.",
            en: "Hi, I'm Elias, I plan and build. For the next buildings we need a material depot. There are {{holz}} units of wood in the depot, and the delivery note says {{lieferung}} more have just arrived. I only build with the numbers from the system, so the stock there has to be right."
        },
        decision: {
            question: {
                de: "Der Holzbestand soll um {{lieferung}} steigen. Welche Zeile erhöht den Wert der Variable holz?",
                en: "The wood stock should go up by {{lieferung}}. Which line increases the value of the variable holz?"
            },
            options: [
                {
                    text: { de: "holz += {{lieferung}}", en: "holz += {{lieferung}}" },
                    correct: true,
                    feedback: { de: "Genau: += nimmt den alten Wert, addiert {{lieferung}} und speichert das Ergebnis wieder in holz.", en: "Exactly: += takes the old value, adds {{lieferung}} and stores the result back in holz." }
                },
                {
                    text: { de: "holz = {{lieferung}}", en: "holz = {{lieferung}}" },
                    correct: false,
                    feedback: { de: "Damit wird der alte Bestand überschrieben – holz wäre danach nur noch {{lieferung}}.", en: "That overwrites the old stock – afterwards holz would only be {{lieferung}}." }
                },
                {
                    text: { de: "holz + {{lieferung}}", en: "holz + {{lieferung}}" },
                    correct: false,
                    feedback: { de: "Python rechnet zwar {{bestand}} aus, speichert das Ergebnis aber nirgends. holz bleibt {{holz}}.", en: "Python does calculate {{bestand}}, but stores the result nowhere. holz stays {{holz}}." }
                }
            ]
        },
        learn: {
            title: { de: "Zuweisung und +=", en: "Assignment and +=" },
            text: {
                de: "Mit = gibst du einer Variable einen Wert. Weist du ihr später einen neuen Wert zu, ist der alte weg – eine Variable merkt sich immer nur den letzten. Soll ein Wert wachsen, schreibst du x = x + 5: Python rechnet rechts mit dem alten Wert und speichert das Ergebnis links. Die Kurzform dafür ist x += 5. Genauso zieht -= etwas ab.",
                en: "With = you give a variable a value. If you assign a new value later, the old one is gone – a variable only remembers the latest one. If a value should grow, you write x = x + 5: Python calculates the right side with the old value and stores the result on the left. The short form is x += 5. In the same way, -= subtracts something."
            },
            example: "steine = 20\nsteine += 30\nprint(steine)   # 50"
        },
        task: {
            de: "Speichere den Startbestand von {{holz}} Holz in einer Variable (z. B. holz), erhöhe ihn mit += um die Lieferung von {{lieferung}} und gib den neuen Bestand aus.",
            en: "Store the starting stock of {{holz}} wood in a variable (e.g. holz), increase it with += by the delivery of {{lieferung}} and print the new stock."
        },
        goals: [
            { de: "Den Startbestand von {{holz}} in einer Variable speichern, z. B. holz", en: "Store the starting stock of {{holz}} in a variable, e.g. holz" },
            { de: "Den Bestand mit += um die Lieferung von {{lieferung}} erhöhen", en: "Increase the stock by the delivery of {{lieferung}} with +=" },
            { de: "Den neuen Holzbestand ausgeben", en: "Print the new wood stock" }
        ],
        starter: {
            de: "# Mission 4: Das Materialdepot\n# Im Depot liegen {{holz}} Einheiten Holz. Eine Lieferung bringt {{lieferung}} dazu.\n# 1) Speichere den Startbestand in der Variable holz.\n\n\n# 2) Erhöhe holz mit += um die Lieferung.\n\n\n# 3) Gib den neuen Bestand aus.\n\n",
            en: "# Mission 4: The material depot\n# There are {{holz}} units of wood in the depot. A delivery adds {{lieferung}}.\n# 1) Store the starting stock in the variable holz (wood).\n\n\n# 2) Increase holz by the delivery with +=.\n\n\n# 3) Print the new stock.\n\n"
        },
        inputs: null,
        hints: [
            {
                kind: "idea",
                text: { de: "Der Bestand verändert sich: Erst liegen {{holz}} Einheiten im Depot, dann kommen {{lieferung}} dazu. Du brauchst keine Variable für das Ergebnis – du veränderst holz selbst. Zur Kontrolle: Danach liegen {{bestand}} Einheiten Holz im Depot.", en: "The stock changes: first there are {{holz}} in the depot, then {{lieferung}} are added. You don't need a variable for the result – you change holz itself. To check: afterwards there are {{bestand}} in the depot." }
            },
            {
                kind: "concept",
                text: { de: "x += 5 bedeutet: Nimm den alten Wert von x, addiere 5 und speichere das Ergebnis wieder in x. Es ist die Kurzform von x = x + 5. Hinter += darf auch eine Variable stehen, z. B. holz += lieferung.", en: "x += 5 means: take the old value of x, add 5 and store the result back in x. It is the short form of x = x + 5. A variable may also follow +=, e.g. holz += lieferung." }
            },
            {
                kind: "scaffold",
                text: { de: "So sieht das Gerüst aus:", en: "This is the skeleton:" },
                code: "holz = {{holz}}\nlieferung = ...\nholz += ...\nprint(...)"
            }
        ],
        solution: "holz = {{holz}}\nlieferung = {{lieferung}}\nholz += lieferung\nprint(holz)\n",
        payoff: {
            de: "Das Lagerhaus steht, {{bestand}} Einheiten Holz sind im System eingebucht. Das reicht für die nächsten Gebäude.",
            en: "The warehouse is up and {{bestand}} units of wood are booked into the system. That is enough for the next buildings."
        },
        tease: {
            de: "Kapitel I ist geschafft. Nachts ist es in der Stadt noch dunkel, weil es keinen Strom gibt. Karim plant schon die Stromstation.",
            en: "Chapter I is done. At night the city is still dark because there is no power. Karim is already planning the power station."
        },
        reaction: "materials"
    }
];
