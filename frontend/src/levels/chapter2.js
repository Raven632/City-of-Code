// Kapitel II – Die Stadt erwacht (Level 5–10). Inhalte nach dem Production Master V1 (Leon).
// Format eines Levels: siehe levels.js

export default [
    {
        number: 5,
        chapter: 2,
        week: 2,
        key: "level_05",
        npc: "karim",
        title: { de: "Energieversorgung", en: "Power Supply" },
        concept: { de: "input(), int(), Rechnen, f-String", en: "input(), int(), calculations, f-strings" },
        unlock: [{ code: "stromstation", count: 1 }],
        hook: {
            de: "Hallo, ich bin Karim – Technik und Infrastruktur sind mein Revier. Die ersten Gebäude stehen, aber sobald es dunkel wird, sieht man nichts mehr. Ich will eine Stromstation anschließen, doch vorher muss das System wissen, wie viel Energie sie verbraucht. Die Betriebsstunden ändern sich jeden Tag – das Programm muss sie also selbst abfragen und damit rechnen.",
            en: "Hi, I'm Karim – technology and infrastructure are my thing. The first buildings are up, but as soon as it gets dark you can't see a thing. I want to connect a power station, but first the system has to know how much energy it uses. The operating hours change every day – so the program has to ask for them and calculate with them itself."
        },
        decision: {
            question: {
                de: "Die Betriebsstunden kommen über input() ins Programm. Was ist nötig, damit Python mit dieser Eingabe rechnen kann?",
                en: "The operating hours enter the program through input(). What is needed so that Python can calculate with this input?"
            },
            options: [
                {
                    text: { de: "Die Eingabe mit int() in eine Zahl umwandeln", en: "Convert the input to a number with int()" },
                    correct: true,
                    feedback: { de: "Richtig: input() liefert immer Text. int() macht daraus eine ganze Zahl, mit der Python rechnen kann.", en: "Correct: input() always returns text. int() turns it into a whole number that Python can calculate with." }
                },
                {
                    text: { de: "Nichts – input() liefert automatisch eine Zahl", en: "Nothing – input() returns a number automatically" },
                    correct: false,
                    feedback: { de: "Leider nein: input() liefert immer einen Text, auch wenn jemand {{stunden}} eintippt. \"{{stunden}}\" * {{leistung}} würde den Text {{leistung}}-mal wiederholen, statt zu rechnen.", en: "Unfortunately not: input() always returns text, even if someone types {{stunden}}. \"{{stunden}}\" * {{leistung}} would repeat the text {{leistung}} times instead of calculating." }
                },
                {
                    text: { de: "Die Eingabe in Anführungszeichen setzen", en: "Put the input in quotation marks" },
                    correct: false,
                    feedback: { de: "Anführungszeichen machen etwas zu Text – die Eingabe ist aber schon Text. Gebraucht wird eine Umwandlung in eine Zahl.", en: "Quotation marks turn something into text – but the input already is text. What you need is a conversion into a number." }
                }
            ]
        },
        learn: {
            title: { de: "Eingaben, Zahlen und f-Strings", en: "Inputs, numbers and f-strings" },
            text: {
                de: "input(\"Frage: \") zeigt eine Frage an und wartet auf eine Eingabe. Das Ergebnis ist immer ein Text (String) – auch wenn jemand eine Zahl eintippt. Mit int() wandelst du den Text in eine ganze Zahl um; erst dann kannst du rechnen (* bedeutet mal). Für die Ausgabe nutzt du einen f-String: ein f vor dem Anführungszeichen, und alles in geschweiften Klammern { } wird durch seinen Wert ersetzt.",
                en: "input(\"Question: \") shows a question and waits for an input. The result is always text (a string) – even if someone types a number. int() converts the text into a whole number; only then can you calculate (* means times). For the output you use an f-string: an f before the quotation mark, and everything inside curly braces { } is replaced by its value."
            },
            example: "tage = int(input(\"Wie viele Tage? \"))\nstunden = tage * 24\nprint(f\"Das sind {stunden} Stunden.\")"
        },
        task: {
            de: "Frage die Betriebsstunden ab, berechne den Verbrauch der Stromstation (Stunden mal {{leistung}} Watt) und gib ihn mit einem f-String aus: Verbrauch: … Wh",
            en: "Ask for the operating hours, calculate the power station's consumption (hours times {{leistung}} watts) and print it with an f-string: Verbrauch: … Wh"
        },
        goals: [
            { de: "Betriebsstunden mit input() abfragen und mit int() umwandeln", en: "Ask for the operating hours with input() and convert them with int()" },
            { de: "Den Verbrauch berechnen: Stunden mal {{leistung}} Watt", en: "Calculate the consumption: hours times {{leistung}} watts" },
            { de: "Ausgeben als Verbrauch: … Wh, am besten mit einem f-String", en: "Print it as Verbrauch: … Wh, ideally with an f-string" }
        ],
        starter: {
            de: "# Mission 5: Energieversorgung\n# Die Stromstation hat eine Leistung von {{leistung}} Watt.\n\n# 1) Frage die Betriebsstunden mit input() ab und wandle sie mit int() in eine Zahl um.\nstunden = input(\"Betriebsstunden: \")\nleistung = {{leistung}}\n\n# 2) Berechne den Verbrauch: Stunden mal Leistung.\nverbrauch = 0\n\n# 3) Gib den Verbrauch mit einem f-String aus, z. B.: Verbrauch: {{verbrauch}} Wh\nprint(\"Verbrauch:\")\n",
            en: "# Mission 5: Power Supply\n# The power station has a power of {{leistung}} watts.\n\n# 1) Ask for the operating hours with input() and convert them to a number with int().\nstunden = input(\"Betriebsstunden: \")\nleistung = {{leistung}}\n\n# 2) Calculate the consumption: hours times power.\nverbrauch = 0\n\n# 3) Print the consumption with an f-string, e.g.: Verbrauch: {{verbrauch}} Wh\nprint(\"Verbrauch:\")\n"
        },
        inputs: ["{{stunden}}"],
        hints: [
            {
                kind: "idea",
                text: { de: "Drei Schritte: Eingabe holen und umwandeln, rechnen, ausgeben. Die Eingabe kommt immer als Text an – erst nach der Umwandlung kannst du mit ihr rechnen. Zur Kontrolle: Bei {{stunden}} Stunden sind es {{verbrauch}} Wh.", en: "Three steps: get the input and convert it, calculate, print. The input always arrives as text – only after converting it can you calculate with it. To check: with {{stunden}} hours it is {{verbrauch}} Wh." }
            },
            {
                kind: "concept",
                text: { de: "int(input(\"...\")) fragt ab und wandelt sofort um. Mal rechnest du mit *. Ein f-String beginnt mit f vor dem Anführungszeichen: f\"... {variable} ...\".", en: "int(input(\"...\")) asks and converts right away. Multiply with *. An f-string starts with an f before the quotation mark: f\"... {variable} ...\"." }
            },
            {
                kind: "scaffold",
                text: { de: "So sieht das Gerüst aus – setze die Umwandlung, die Rechnung und die Variable ein:", en: "This is the skeleton – fill in the conversion, the calculation and the variable:" },
                code: "stunden = ...(input(\"Betriebsstunden: \"))\nleistung = {{leistung}}\nverbrauch = ... * ...\nprint(f\"Verbrauch: {...} Wh\")"
            }
        ],
        solution: "stunden = int(input(\"Betriebsstunden: \"))\nleistung = {{leistung}}\nverbrauch = stunden * leistung\nprint(f\"Verbrauch: {verbrauch} Wh\")\n",
        payoff: {
            de: "Die Stromstation summt los. In den Fenstern gehen die Lichter an, die Straßenlaternen flackern auf, und an der Station leuchten die Anzeigen. Die Stadt erwacht.",
            en: "The power station hums to life. Lights come on in the windows, the street lamps flicker on and the displays at the station light up. The city is awakening."
        },
        tease: {
            de: "Mit dem Licht kommen die Menschen. Mira braucht dringend Hilfe – immer mehr Leute wollen sich in der Stadt anmelden …",
            en: "With the light come the people. Mira urgently needs help – more and more people want to register in the city …"
        },
        reaction: "power"
    },
    {
        number: 6,
        chapter: 2,
        week: 2,
        key: "level_06",
        npc: "mira",
        title: { de: "Bürgerregistrierung", en: "Citizen Registration" },
        concept: { de: "mehrere Inputs, f-String", en: "multiple inputs, f-strings" },
        unlock: [{ code: "buergerbuero", count: 1 }],
        hook: {
            de: "Seit es Strom gibt, ziehen immer mehr Menschen in die Stadt – und alle stehen bei mir an. Für das neue Bürgerbüro brauche ich ein Programm, das Vor- und Nachnamen abfragt und jede Person persönlich willkommen heißt. Das spart mir eine Menge Papier.",
            en: "Since we have power, more and more people are moving to the city – and they are all queuing up at my desk. For the new citizens' office I need a program that asks for first and last names and welcomes every person personally. That saves me a lot of paper."
        },
        decision: {
            question: {
                de: "Die Begrüßung soll beide Namen enthalten. Welche Zeile setzt die Werte von vorname und nachname richtig in den Text ein?",
                en: "The greeting should contain both names. Which line correctly inserts the values of vorname and nachname into the text?"
            },
            options: [
                {
                    text: { de: "print(f\"Hallo, {vorname} {nachname}!\")", en: "print(f\"Hello, {vorname} {nachname}!\")" },
                    correct: true,
                    feedback: { de: "Genau: Das f macht den Text zum f-String, und jede Variable in { } wird durch ihren Wert ersetzt.", en: "Exactly: the f turns the text into an f-string, and every variable in { } is replaced by its value." }
                },
                {
                    text: { de: "print(\"Hallo, {vorname} {nachname}!\")", en: "print(\"Hello, {vorname} {nachname}!\")" },
                    correct: false,
                    feedback: { de: "Ohne das f vor dem Anführungszeichen ist es ein normaler Text – die geschweiften Klammern würden einfach mit ausgegeben.", en: "Without the f before the quotation mark it is plain text – the curly braces would simply be printed as they are." }
                },
                {
                    text: { de: "print(f\"Hallo, vorname nachname!\")", en: "print(f\"Hello, vorname nachname!\")" },
                    correct: false,
                    feedback: { de: "Ohne geschweifte Klammern weiß Python nicht, dass vorname und nachname Variablen sind – es würde die Wörter selbst ausgeben.", en: "Without curly braces Python doesn't know that vorname and nachname are variables – it would print the words themselves." }
                }
            ]
        },
        learn: {
            title: { de: "Mehrere Eingaben", en: "Several inputs" },
            text: {
                de: "Ein Programm darf input() mehrmals aufrufen. Jeder Aufruf wartet auf eine neue Eingabe, und jede Antwort speicherst du in einer eigenen Variable. Namen sind Text – hier brauchst du kein int(). In einem f-String kannst du beliebig viele Werte einsetzen: Jeder Wert bekommt seine eigenen geschweiften Klammern.",
                en: "A program may call input() several times. Each call waits for a new input, and you store each answer in its own variable. Names are text – no int() needed here. An f-string can insert as many values as you like: each value gets its own curly braces."
            },
            example: "stadt = input(\"Stadt: \")\nfluss = input(\"Fluss: \")\nprint(f\"{stadt} liegt am Fluss {fluss}.\")"
        },
        task: {
            de: "Frage Vorname und Nachname mit zwei input()-Befehlen ab und begrüße die Person mit einem f-String: Willkommen, Vorname Nachname!",
            en: "Ask for the first name and the last name with two input() commands and greet the person with an f-string: Willkommen, Vorname Nachname!"
        },
        goals: [
            { de: "Vor- und Nachnamen mit zwei input()-Befehlen abfragen", en: "Ask for first and last name with two input() commands" },
            { de: "Beide Namen mit einem f-String in den Text einsetzen", en: "Insert both names into the text with an f-string" },
            { de: "Begrüßen: Willkommen, Vorname Nachname!", en: "Greet: Willkommen, Vorname Nachname!" }
        ],
        starter: {
            de: "# Mission 6: Bürgerregistrierung\n# 1) Frage den Vornamen und den Nachnamen mit zwei input()-Befehlen ab.\nvorname = input(\"Vorname: \")\n\n\n# 2) Begrüße die Person mit einem f-String, z. B.: Willkommen, Mia Schulz!\nprint(\"Willkommen!\")\n",
            en: "# Mission 6: Citizen Registration\n# 1) Ask for the first name and the last name with two input() commands.\nvorname = input(\"Vorname: \")\n\n\n# 2) Greet the person with an f-string, e.g.: Willkommen, Mia Schulz!\nprint(\"Willkommen!\")\n"
        },
        inputs: ["Mia", "Schulz"],
        hints: [
            {
                kind: "idea",
                text: { de: "Du brauchst zwei Eingaben in zwei Variablen und eine Ausgabe, in der beide Variablen vorkommen.", en: "You need two inputs in two variables and one output in which both variables appear." }
            },
            {
                kind: "concept",
                text: { de: "Die zweite Eingabe funktioniert genau wie die erste: nachname = input(\"...\"). Im f-String setzt du Variablen mit { } ein – auch mehrere hintereinander.", en: "The second input works exactly like the first: nachname = input(\"...\"). In an f-string you insert variables with { } – several in a row are fine." }
            },
            {
                kind: "scaffold",
                text: { de: "So sieht das Gerüst aus:", en: "This is the skeleton:" },
                code: "vorname = input(\"Vorname: \")\nnachname = input(\"...\")\nprint(f\"Willkommen, {...} {...}!\")"
            }
        ],
        solution: "vorname = input(\"Vorname: \")\nnachname = input(\"Nachname: \")\nprint(f\"Willkommen, {vorname} {nachname}!\")\n",
        payoff: {
            de: "Das Bürgerbüro öffnet. Neue Bürgerinnen und Bürger kommen in die Stadt, winken dir zu und beziehen ihre ersten Wohnungen.",
            en: "The citizens' office opens. New citizens arrive in the city, wave at you and move into their first homes."
        },
        tease: {
            de: "So viele Menschen brauchen eine funktionierende Verwaltung – und die kostet Geld. Wie viel kann sich die Stadt eigentlich leisten?",
            en: "So many people need a working administration – and that costs money. How much can the city actually afford?"
        },
        reaction: "citizens"
    },
    {
        number: 7,
        chapter: 2,
        week: 2,
        key: "level_07",
        npc: "mira",
        title: { de: "Das Stadtbudget", en: "The City Budget" },
        concept: { de: "float(), Berechnung", en: "float(), calculations" },
        unlock: [{ code: "bank", count: 1 }],
        hook: {
            de: "Die Stadt bekommt ihr erstes eigenes Budget. Bevor wir eine Bank eröffnen, muss ich jederzeit wissen, wie viel Geld nach allen Ausgaben übrig bleibt – und zwar auf den Cent genau. Beträge wie 1200.50 Euro sind aber keine ganzen Zahlen …",
            en: "The city is getting its very first budget. Before we open a bank, I need to know at any time how much money is left after all expenses – down to the cent. But amounts like 1200.50 euros are not whole numbers …"
        },
        decision: {
            question: {
                de: "Die Ausgaben betragen 1200.50 Euro. Mit welcher Funktion wandelst du diese Eingabe in eine Zahl um?",
                en: "The expenses are 1200.50 euros. Which function converts this input into a number?"
            },
            options: [
                {
                    text: { de: "float()", en: "float()" },
                    correct: true,
                    feedback: { de: "Richtig: float() wandelt Text in eine Kommazahl um – genau das Richtige für Geldbeträge.", en: "Correct: float() converts text into a decimal number – just right for amounts of money." }
                },
                {
                    text: { de: "int()", en: "int()" },
                    correct: false,
                    feedback: { de: "int() erwartet eine ganze Zahl. Bei \"1200.50\" meldet Python einen ValueError.", en: "int() expects a whole number. With \"1200.50\" Python reports a ValueError." }
                },
                {
                    text: { de: "str()", en: "str()" },
                    correct: false,
                    feedback: { de: "str() macht aus einem Wert Text – die Eingabe ist aber schon Text, und mit Text kann man nicht rechnen.", en: "str() turns a value into text – but the input already is text, and you can't calculate with text." }
                }
            ]
        },
        learn: {
            title: { de: "Kommazahlen mit float()", en: "Decimal numbers with float()" },
            text: {
                de: "float() wandelt einen Text in eine Kommazahl um (in Python heißt sie Gleitkommazahl). Wichtig: Python schreibt Dezimalzahlen mit Punkt statt Komma – also 12.5, nicht 12,5. Mit Kommazahlen rechnest du wie gewohnt mit +, -, * und /. Damit ein Geldbetrag ordentlich aussieht, zeigt {wert:.2f} im f-String genau zwei Nachkommastellen an.",
                en: "float() converts text into a decimal number (Python calls it a floating-point number). Important: Python writes decimals with a dot instead of a comma – so 12.5, not 12,5. You calculate with decimals as usual using +, -, * and /. To make an amount of money look tidy, {value:.2f} in an f-string shows exactly two decimal places."
            },
            example: "preis = float(input(\"Preis pro Laterne: \"))\nanzahl = 4\ngesamt = preis * anzahl\nprint(f\"Gesamtpreis: {gesamt:.2f} Euro\")"
        },
        task: {
            de: "Frage das Stadtbudget und die Ausgaben ab, berechne den Rest und gib ihn mit zwei Nachkommastellen aus: Verbleibend: … Euro",
            en: "Ask for the city budget and the expenses, calculate what is left and print it with two decimal places: Verbleibend: … Euro"
        },
        goals: [
            { de: "Budget und Ausgaben mit input() abfragen und mit float() umwandeln", en: "Ask for budget and expenses with input() and convert them with float()" },
            { de: "Den Rest berechnen: Budget minus Ausgaben", en: "Calculate what is left: budget minus expenses" },
            { de: "Mit zwei Nachkommastellen ausgeben: Verbleibend: … Euro", en: "Print it with two decimal places: Verbleibend: … Euro" }
        ],
        starter: {
            de: "# Mission 7: Das Stadtbudget\n# 1) Frage das Stadtbudget und die Ausgaben ab\n#    und wandle beide Eingaben mit float() in Kommazahlen um.\nbudget = input(\"Stadtbudget: \")\nausgaben = input(\"Ausgaben: \")\n\n# 2) Berechne, wie viel Geld übrig bleibt.\nrest = 0\n\n# 3) Gib den Rest mit zwei Nachkommastellen aus, z. B.: Verbleibend: 1299.50 Euro\nprint(f\"Verbleibend: {rest} Euro\")\n",
            en: "# Mission 7: The City Budget\n# 1) Ask for the city budget and the expenses\n#    and convert both inputs to decimal numbers with float().\nbudget = input(\"Stadtbudget: \")\nausgaben = input(\"Ausgaben: \")\n\n# 2) Calculate how much money is left.\nrest = 0\n\n# 3) Print what is left with two decimal places, e.g.: Verbleibend: 1299.50 Euro\nprint(f\"Verbleibend: {rest} Euro\")\n"
        },
        inputs: ["2500", "1200.50"],
        hints: [
            {
                kind: "idea",
                text: { de: "Wie in Mission 5: Eingabe holen, umwandeln, rechnen, ausgeben – nur diesmal mit zwei Eingaben und Kommazahlen.", en: "Like in mission 5: get the input, convert it, calculate, print – only this time with two inputs and decimal numbers." }
            },
            {
                kind: "concept",
                text: { de: "float(input(\"...\")) fragt ab und wandelt in eine Kommazahl um. Minus rechnest du mit -. {rest:.2f} zeigt im f-String genau zwei Nachkommastellen.", en: "float(input(\"...\")) asks and converts to a decimal number. Subtract with -. {rest:.2f} in an f-string shows exactly two decimal places." }
            },
            {
                kind: "scaffold",
                text: { de: "So sieht das Gerüst aus:", en: "This is the skeleton:" },
                code: "budget = float(input(\"Stadtbudget: \"))\nausgaben = ...\nrest = ... - ...\nprint(f\"Verbleibend: {...:.2f} Euro\")"
            }
        ],
        solution: "budget = float(input(\"Stadtbudget: \"))\nausgaben = float(input(\"Ausgaben: \"))\nrest = budget - ausgaben\nprint(f\"Verbleibend: {rest:.2f} Euro\")\n",
        payoff: {
            de: "Die Bank öffnet ihre Türen. Im Schaufenster leuchtet die Budgetanzeige, und die Stadt hat zum ersten Mal einen genauen Überblick über ihre Finanzen.",
            en: "The bank opens its doors. The budget display lights up in the window, and for the first time the city has an exact overview of its finances."
        },
        tease: {
            de: "Die Finanzen stimmen. Jetzt stellt sich eine große Frage: Ist die Stadt schon groß genug für ein eigenes Rathaus?",
            en: "The finances add up. Now there's a big question: is the city big enough for its own town hall yet?"
        },
        reaction: "budget"
    },
    {
        number: 8,
        chapter: 2,
        week: 3,
        key: "level_08",
        npc: "mira",
        title: { de: "Das Rathaus", en: "The Town Hall" },
        concept: { de: "Vergleich, if/else", en: "comparisons, if/else" },
        unlock: [{ code: "rathaus", count: 1 }],
        hook: {
            de: "Unsere Stadt wächst. Jetzt fehlt nur noch ein Rathaus, in dem alle Fäden zusammenlaufen. Aber die Stadtordnung ist streng: Gebaut wird erst, wenn mindestens 10 Menschen hier wohnen. Das System soll die Einwohnerzahl prüfen und selbst entscheiden, ob es losgehen kann.",
            en: "Our city is growing. All we need now is a town hall where everything comes together. But the city rules are strict: it may only be built once at least 10 people live here. The system should check the number of residents and decide on its own whether we can start."
        },
        decision: {
            question: {
                de: "Das Rathaus ist ab 10 Einwohnern bereit. Welche Bedingung prüft das richtig?",
                en: "The town hall is ready from 10 residents on. Which condition checks this correctly?"
            },
            options: [
                {
                    text: { de: "einwohner >= 10", en: "einwohner >= 10" },
                    correct: true,
                    feedback: { de: "Genau: >= heißt »größer oder gleich« – auch bei genau 10 Einwohnern ist das Rathaus bereit.", en: "Exactly: >= means “greater than or equal to” – with exactly 10 residents the town hall is ready, too." }
                },
                {
                    text: { de: "einwohner > 10", en: "einwohner > 10" },
                    correct: false,
                    feedback: { de: "Fast: > heißt »größer als«. Bei genau 10 Einwohnern würde das Rathaus dann noch nicht gebaut.", en: "Almost: > means “greater than”. With exactly 10 residents the town hall would not be built yet." }
                },
                {
                    text: { de: "einwohner = 10", en: "einwohner = 10" },
                    correct: false,
                    feedback: { de: "Ein einzelnes = speichert einen Wert in einer Variable. Zum Vergleichen braucht man Operatoren wie ==, > oder >=.", en: "A single = stores a value in a variable. To compare you need operators like ==, > or >=." }
                }
            ]
        },
        learn: {
            title: { de: "Entscheidungen mit if und else", en: "Decisions with if and else" },
            text: {
                de: "Mit if trifft dein Programm Entscheidungen. Hinter if steht eine Bedingung, die True (wahr) oder False (falsch) ist, und am Ende ein Doppelpunkt. Die eingerückten Zeilen darunter laufen nur, wenn die Bedingung stimmt. Unter else: steht, was sonst passieren soll. Vergleichen kannst du mit == (gleich), != (ungleich), <, >, <= und >=.",
                en: "With if your program makes decisions. After if comes a condition that is True or False, followed by a colon. The indented lines below only run if the condition is true. Under else: goes what should happen otherwise. You can compare with == (equal), != (not equal), <, >, <= and >=."
            },
            example: "temperatur = int(input(\"Temperatur: \"))\nif temperatur > 25:\n    print(\"Brunnen einschalten\")\nelse:\n    print(\"Brunnen bleibt aus\")"
        },
        task: {
            de: "Frage die Einwohnerzahl ab. Ab 10 Einwohnern gibt das Programm »Rathaus bereit« aus, sonst »Noch nicht bereit«.",
            en: "Ask for the number of residents. From 10 residents on the program prints “Rathaus bereit”, otherwise “Noch nicht bereit”."
        },
        goals: [
            { de: "Die Einwohnerzahl mit input() abfragen und mit int() umwandeln", en: "Ask for the number of residents with input() and convert it with int()" },
            { de: "Mit if und else zwischen zwei Fällen entscheiden", en: "Decide between two cases with if and else" },
            { de: "Richtig entscheiden: ab 10 Einwohnern »Rathaus bereit«, sonst »Noch nicht bereit«", en: "Decide correctly: from 10 residents “Rathaus bereit”, otherwise “Noch nicht bereit”" }
        ],
        starter: {
            de: "# Mission 8: Das Rathaus\n# Das Rathaus wird erst ab 10 Einwohnern gebaut.\neinwohner = int(input(\"Einwohnerzahl: \"))\n\n# Entscheide mit if/else:\n#   mindestens 10 Einwohner  ->  Rathaus bereit\n#   sonst                    ->  Noch nicht bereit\nprint(\"Rathaus bereit\")\n",
            en: "# Mission 8: The Town Hall\n# The town hall is only built from 10 residents on.\neinwohner = int(input(\"Einwohnerzahl: \"))\n\n# Decide with if/else:\n#   at least 10 residents  ->  Rathaus bereit\n#   otherwise              ->  Noch nicht bereit\nprint(\"Rathaus bereit\")\n"
        },
        inputs: ["12"],
        hints: [
            {
                kind: "idea",
                text: { de: "Es gibt zwei mögliche Ausgaben. Welche erscheint, hängt davon ab, ob die Einwohnerzahl groß genug ist.", en: "There are two possible outputs. Which one appears depends on whether the number of residents is big enough." }
            },
            {
                kind: "concept",
                text: { de: "if bedingung: … else: … – beide Zeilen enden mit einem Doppelpunkt, und die Befehle darunter sind eingerückt. »Mindestens 10« schreibt man als >= 10.", en: "if condition: … else: … – both lines end with a colon, and the commands below are indented. “At least 10” is written as >= 10." }
            },
            {
                kind: "scaffold",
                text: { de: "So sieht das Gerüst aus:", en: "This is the skeleton:" },
                code: "einwohner = int(input(\"Einwohnerzahl: \"))\nif einwohner ...:\n    print(\"...\")\nelse:\n    print(\"...\")"
            }
        ],
        solution: "einwohner = int(input(\"Einwohnerzahl: \"))\nif einwohner >= 10:\n    print(\"Rathaus bereit\")\nelse:\n    print(\"Noch nicht bereit\")\n",
        payoff: {
            de: "Das Rathaus steht. Vor dem Eingang wird feierlich die Stadtflagge gehisst – deine Stadt hat jetzt eine eigene Verwaltung.",
            en: "The town hall is up. In front of the entrance the city flag is solemnly hoisted – your city now has its own administration."
        },
        tease: {
            de: "Mehr Menschen bedeuten auch mehr Verantwortung. Nele macht sich Sorgen: Was passiert, wenn es in der Stadt brennt?",
            en: "More people also means more responsibility. Nele is worried: what happens if there is a fire in the city?"
        },
        reaction: "flag"
    },
    {
        number: 9,
        chapter: 2,
        week: 3,
        key: "level_09",
        npc: "nele",
        title: { de: "Feueralarm", en: "Fire Alarm" },
        concept: { de: "and, not", en: "and, not" },
        unlock: [{ code: "feuerwehr", count: 2 }],
        hook: {
            de: "Hallo, ich bin Nele – ich kümmere mich um Sicherheit und Gesundheit. Unsere Stadt braucht dringend zwei Feuerwachen. Bevor sie in Betrieb gehen, muss das Alarmsystem eine wichtige Regel kennen: Ein Einsatz startet nur, wenn es wirklich brennt UND die Zufahrt NICHT blockiert ist. Sonst bringen wir unsere Leute unnötig in Gefahr.",
            en: "Hello, I'm Nele – I take care of safety and health. Our city urgently needs two fire stations. Before they go into service, the alarm system has to know one important rule: a mission only starts if there really is a fire AND the access road is NOT blocked. Otherwise we put our people in danger for nothing."
        },
        decision: {
            question: {
                de: "Ein Einsatz soll nur starten, wenn es brennt und die Zufahrt frei ist. Welche Bedingung ist richtig?",
                en: "A mission should only start if there is a fire and the access road is clear. Which condition is right?"
            },
            options: [
                {
                    text: { de: "feuer and not zufahrt_blockiert", en: "feuer and not zufahrt_blockiert" },
                    correct: true,
                    feedback: { de: "Richtig: and verlangt, dass beide Teile stimmen, und not zufahrt_blockiert ist True, wenn die Zufahrt frei ist.", en: "Correct: and requires both parts to be true, and not zufahrt_blockiert is True when the access road is clear." }
                },
                {
                    text: { de: "feuer or not zufahrt_blockiert", en: "feuer or not zufahrt_blockiert" },
                    correct: false,
                    feedback: { de: "Mit or reicht schon ein Teil: Dann würde sogar ohne Feuer ein Einsatz starten, nur weil die Zufahrt frei ist.", en: "With or one part is enough: a mission would even start without a fire, just because the access road is clear." }
                },
                {
                    text: { de: "feuer and zufahrt_blockiert", en: "feuer and zufahrt_blockiert" },
                    correct: false,
                    feedback: { de: "Dann würde der Einsatz genau dann starten, wenn die Zufahrt blockiert ist – also genau falsch herum.", en: "Then the mission would start exactly when the access road is blocked – the wrong way round." }
                }
            ]
        },
        learn: {
            title: { de: "Bedingungen verbinden: and und not", en: "Combining conditions: and and not" },
            text: {
                de: "True und False heißen Wahrheitswerte (Boolean). Mit and verbindest du zwei Bedingungen: Das Ergebnis ist nur True, wenn beide stimmen. not dreht einen Wahrheitswert um: not True ergibt False, not False ergibt True. So kannst du ausdrücken: »wenn A und nicht B«.",
                en: "True and False are called truth values (Booleans). With and you connect two conditions: the result is only True if both are true. not flips a truth value: not True gives False, not False gives True. This lets you express: “if A and not B”."
            },
            example: "park_offen = True\nregen = False\nif park_offen and not regen:\n    print(\"Picknick im Park\")\nelse:\n    print(\"Picknick fällt aus\")"
        },
        task: {
            de: "Prüfe mit and und not, ob ein Einsatz starten darf: »Einsatz starten« nur bei Feuer und freier Zufahrt, sonst »Einsatz nicht möglich«.",
            en: "Use and and not to check whether a mission may start: “Einsatz starten” only with a fire and a clear access road, otherwise “Einsatz nicht möglich”."
        },
        goals: [
            { de: "Zwei Bedingungen mit and verbinden", en: "Connect two conditions with and" },
            { de: "Die blockierte Zufahrt mit not umdrehen", en: "Flip the blocked access road with not" },
            { de: "Richtig entscheiden: »Einsatz starten« nur bei Feuer und freier Zufahrt", en: "Decide correctly: “Einsatz starten” only with a fire and a clear access road" }
        ],
        starter: {
            de: "# Mission 9: Feueralarm\n# Ein Einsatz darf nur starten, wenn es brennt UND die Zufahrt NICHT blockiert ist.\nfeuer = True\nzufahrt_blockiert = False\n\n# Verbinde beide Bedingungen mit and und not:\nif feuer:\n    print(\"Einsatz starten\")\nelse:\n    print(\"Einsatz nicht möglich\")\n",
            en: "# Mission 9: Fire Alarm\n# A mission may only start if there is a fire AND the access road is NOT blocked.\nfeuer = True\nzufahrt_blockiert = False\n\n# Connect both conditions with and and not:\nif feuer:\n    print(\"Einsatz starten\")\nelse:\n    print(\"Einsatz nicht möglich\")\n"
        },
        inputs: null,
        hints: [
            {
                kind: "idea",
                text: { de: "Der Einsatz braucht zwei Dinge gleichzeitig: Es brennt, und die Zufahrt ist frei. »Frei« ist das Gegenteil von »blockiert«.", en: "The mission needs two things at the same time: there is a fire, and the access road is clear. “Clear” is the opposite of “blocked”." }
            },
            {
                kind: "concept",
                text: { de: "and verbindet zwei Bedingungen, die beide stimmen müssen. not vor einer Variable dreht ihren Wert um: Aus False wird True.", en: "and connects two conditions that must both be true. not in front of a variable flips its value: False becomes True." }
            },
            {
                kind: "scaffold",
                text: { de: "So sieht das Gerüst aus:", en: "This is the skeleton:" },
                code: "feuer = True\nzufahrt_blockiert = False\n\nif feuer and ...:\n    print(\"Einsatz starten\")\nelse:\n    print(\"...\")"
            }
        ],
        solution: "feuer = True\nzufahrt_blockiert = False\n\nif feuer and not zufahrt_blockiert:\n    print(\"Einsatz starten\")\nelse:\n    print(\"Einsatz nicht möglich\")\n",
        payoff: {
            de: "Beide Feuerwachen sind in Betrieb. Bei der ersten Übung leuchtet das Alarmlicht, die Sirene heult kurz auf, das Tor öffnet sich – und die Rauchmarkierung über der Stadt verschwindet.",
            en: "Both fire stations are in service. During the first drill the alarm light flashes, the siren wails briefly, the gate opens – and the smoke marker above the city disappears."
        },
        tease: {
            de: "Die Stadt ist sicherer geworden – doch an den Kreuzungen herrscht Durcheinander. Karim hat schon eine Idee für die Signalanlagen.",
            en: "The city has become safer – but the crossings are chaotic. Karim already has an idea for the signal systems."
        },
        reaction: "alarm"
    },
    {
        number: 10,
        chapter: 2,
        week: 3,
        key: "level_10",
        npc: "karim",
        title: { de: "Verkehrssteuerung", en: "Traffic Control" },
        concept: { de: "if/elif/else, or", en: "if/elif/else, or" },
        unlock: [{ code: "verkehrszentrale", count: 1 }],
        hook: {
            de: "Die Wege und Kreuzungen sind fertig, aber die Signalanlagen sind noch aus – niemand weiß, wann er gehen darf. Ich will alle Signale zentral von der Verkehrszentrale aus steuern. Dafür braucht jedes Signal klare Regeln, und bei einer Störung muss aus Sicherheitsgründen sofort überall Stopp gelten. Logik pur – genau mein Ding.",
            en: "The paths and crossings are finished, but the signal systems are still off – nobody knows when it's safe to cross. I want to control all signals centrally from the traffic control centre. Every signal needs clear rules, and during a fault every signal must switch to Stopp immediately for safety. Pure logic – right up my street."
        },
        decision: {
            question: {
                de: "Stopp soll gelten, wenn das Signal rot ist oder eine Störung vorliegt. Welche Bedingung ist richtig?",
                en: "Stopp should apply if the signal is red or there is a fault. Which condition is right?"
            },
            options: [
                {
                    text: { de: "signal == \"rot\" or stoerung", en: "signal == \"rot\" or stoerung" },
                    correct: true,
                    feedback: { de: "Genau: or ist True, sobald mindestens eine der beiden Bedingungen stimmt.", en: "Exactly: or is True as soon as at least one of the two conditions is true." }
                },
                {
                    text: { de: "signal == \"rot\" and stoerung", en: "signal == \"rot\" and stoerung" },
                    correct: false,
                    feedback: { de: "Mit and müssten beide Bedingungen gleichzeitig stimmen – bei einer Störung und grünem Signal gäbe es dann kein Stopp.", en: "With and both conditions would have to be true at once – during a fault with a green signal there would be no Stopp." }
                },
                {
                    text: { de: "signal == \"rot\" or \"stoerung\"", en: "signal == \"rot\" or \"stoerung\"" },
                    correct: false,
                    feedback: { de: "In Anführungszeichen ist \"stoerung\" nur ein Text, keine Variable – und ein Text gilt in einer Bedingung immer als True. Das Signal würde immer Stopp zeigen.", en: "In quotation marks \"stoerung\" is just text, not a variable – and text always counts as True in a condition. The signal would always show Stopp." }
                }
            ]
        },
        learn: {
            title: { de: "Mehrere Fälle: elif und or", en: "Several cases: elif and or" },
            text: {
                de: "Mit elif (kurz für »else if«) prüfst du weitere Fälle. Python geht von oben nach unten und führt nur den ersten Block aus, dessen Bedingung stimmt – else fängt alles auf, was übrig bleibt. Mit or verbindest du zwei Bedingungen: Das Ergebnis ist True, sobald mindestens eine davon stimmt.",
                en: "With elif (short for “else if”) you check further cases. Python goes from top to bottom and only runs the first block whose condition is true – else catches everything that is left. With or you connect two conditions: the result is True as soon as at least one of them is true."
            },
            example: "wetter = \"sonnig\"\nferien = False\nif wetter == \"regen\" or ferien:\n    print(\"Bibliothek öffnet länger\")\nelif wetter == \"sonnig\":\n    print(\"Freibad öffnet\")\nelse:\n    print(\"Normaler Betrieb\")"
        },
        task: {
            de: "Schalte das Signal mit if, elif und else: Bei »rot« oder einer Störung gilt »Stopp«, bei »gelb« »Achtung«, sonst »Weg frei«.",
            en: "Switch the signal with if, elif and else: with “rot” or a fault it shows “Stopp”, with “gelb” “Achtung”, otherwise “Weg frei”."
        },
        goals: [
            { de: "Mit if, elif und else drei Fälle unterscheiden", en: "Tell three cases apart with if, elif and else" },
            { de: "Zwei Bedingungen mit or verbinden", en: "Connect two conditions with or" },
            { de: "Jedes Signal richtig schalten – auch bei einer Störung", en: "Switch every signal correctly – even during a fault" }
        ],
        starter: {
            de: "# Mission 10: Verkehrssteuerung\n# Die Verkehrszentrale schaltet die Signale an den Kreuzungen.\nsignal = \"grün\"\nstoerung = False\n\n# Regeln:\n#   signal ist \"rot\" ODER es gibt eine Störung  ->  Stopp\n#   signal ist \"gelb\"                          ->  Achtung\n#   sonst                                      ->  Weg frei\nif signal == \"rot\":\n    print(\"Stopp\")\n",
            en: "# Mission 10: Traffic Control\n# The traffic control centre switches the signals at the crossings.\nsignal = \"grün\"\nstoerung = False\n\n# Rules:\n#   signal is \"rot\" OR there is a fault  ->  Stopp\n#   signal is \"gelb\"                     ->  Achtung\n#   otherwise                            ->  Weg frei\nif signal == \"rot\":\n    print(\"Stopp\")\n"
        },
        inputs: null,
        hints: [
            {
                kind: "idea",
                text: { de: "Es gibt drei mögliche Ausgaben. Überlege, welcher Fall zuerst geprüft werden muss: Eine Störung ist wichtiger als jede Farbe.", en: "There are three possible outputs. Think about which case must be checked first: a fault matters more than any colour." }
            },
            {
                kind: "concept",
                text: { de: "Ein elif-Zweig prüft eine weitere Bedingung, else fängt den Rest auf. or verbindet zwei Bedingungen, von denen nur eine stimmen muss. Texte vergleichst du mit ==, z. B. signal == \"gelb\".", en: "An elif branch checks another condition, else catches the rest. or connects two conditions of which only one has to be true. You compare text with ==, e.g. signal == \"gelb\"." }
            },
            {
                kind: "scaffold",
                text: { de: "So sieht das Gerüst aus:", en: "This is the skeleton:" },
                code: "signal = \"grün\"\nstoerung = False\n\nif signal == \"rot\" or ...:\n    print(\"Stopp\")\nelif ...:\n    print(\"Achtung\")\nelse:\n    print(\"...\")"
            }
        ],
        solution: "signal = \"grün\"\nstoerung = False\n\nif signal == \"rot\" or stoerung:\n    print(\"Stopp\")\nelif signal == \"gelb\":\n    print(\"Achtung\")\nelse:\n    print(\"Weg frei\")\n",
        payoff: {
            de: "Die Verkehrszentrale ist online. An allen Kreuzungen schalten sich die Signalanlagen ein, die Lichter wechseln im Takt, und die Menschen überqueren sicher die Wege. Die Stadt ist erwacht.",
            en: "The traffic control centre is online. The signal systems switch on at every crossing, the lights change in rhythm and people cross the paths safely. The city has awakened."
        },
        tease: {
            de: "Die Stadt ist erwacht – und sie zieht immer mehr Menschen an. Elias schlägt Alarm: Bald gibt es nicht mehr genug Wohnungen …",
            en: "The city has awakened – and it attracts more and more people. Elias is sounding the alarm: soon there won't be enough homes …"
        },
        reaction: "signals"
    }
];
