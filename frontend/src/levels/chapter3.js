// Kapitel III – Die Stadt wächst (Level 11–14): Schleifen. Inhalte nach dem Production Master V1 (Leon).
// Format eines Levels: siehe levels.js
// Die Ausgabezeilen ("Wohnhaus N geplant", "Lampe N aktiviert", "Behälter N geleert") liest das Spiel –
// sie bleiben deshalb auch in der englischen Oberfläche deutsch.

export default [
    {
        number: 11,
        chapter: 3,
        week: 4,
        key: "level_11",
        npc: "elias",
        title: { de: "Wohnungsnot", en: "Housing shortage" },
        concept: { de: "for-Schleife, range()", en: "for loop, range()" },
        unlock: [{ code: "wohnhaus", count: 9 }, { code: "wohnkomplex", count: 1 }],
        hook: {
            de: "Elias hier, Stadtplanung. Unsere Stadt hat sich herumgesprochen – jeden Tag kommen neue Familien an, aber wir haben erst ein einziges Wohnhaus. Ich brauche Pläne für neun weitere Häuser und einen großen Wohnkomplex. Neunmal fast dasselbe aufschreiben? Das muss schneller gehen.",
            en: "Elias here, city planning. Word about our city has spread – new families arrive every day, but we only have a single house. I need plans for nine more houses and a large residential complex. Writing almost the same thing nine times? There has to be a faster way."
        },
        decision: {
            question: {
                de: "Elias braucht neun gleichartige Baupläne. Wie geht das in Python am geschicktesten?",
                en: "Elias needs nine similar building plans. What is the smartest way to do that in Python?"
            },
            options: [
                {
                    text: { de: "Eine for-Schleife mit range(9), die den Plan neunmal wiederholt", en: "A for loop with range(9) that repeats the plan nine times" },
                    correct: true,
                    feedback: { de: "Richtig: Eine Schleife wiederholt Code – du schreibst ihn nur einmal, egal ob für 9 oder 900 Häuser.", en: "Right: a loop repeats code – you write it only once, whether for 9 or 900 houses." }
                },
                {
                    text: { de: "Neun print()-Befehle untereinander schreiben", en: "Write nine print() commands one below the other" },
                    correct: false,
                    feedback: { de: "Das funktioniert, ist aber mühsam und fehleranfällig. Bei 900 Häusern würdest du verzweifeln.", en: "That works, but it is tedious and error-prone. With 900 houses you would despair." }
                },
                {
                    text: { de: "print(\"Wohnhaus geplant\" * 9)", en: "print(\"Wohnhaus geplant\" * 9)" },
                    correct: false,
                    feedback: { de: "Das klebt den Text neunmal hintereinander in eine einzige Zeile – und kein Haus bekommt eine eigene Nummer.", en: "That glues the text together nine times in a single line – and no house gets its own number." }
                }
            ]
        },
        learn: {
            title: { de: "for-Schleifen und range()", en: "for loops and range()" },
            text: {
                de: "Eine for-Schleife wiederholt die eingerückten Zeilen darunter. range(3) liefert nacheinander die Zahlen 0, 1, 2 – die Schleifenvariable bekommt bei jedem Durchlauf die nächste Zahl. Achtung: range() beginnt bei 0 und hört eine Zahl vor dem Ende auf. range(1, 4) liefert 1, 2, 3. Was nach der Schleife kommt, ist nicht eingerückt und läuft nur einmal.",
                en: "A for loop repeats the indented lines below it. range(3) produces the numbers 0, 1, 2 one after another – the loop variable gets the next number in every pass. Careful: range() starts at 0 and stops one number before the end. range(1, 4) gives 1, 2, 3. Whatever comes after the loop is not indented and runs only once."
            },
            example: "for baum in range(3):\n    print(f\"Baum {baum + 1} gepflanzt\")\nprint(\"Allee fertig\")"
        },
        task: {
            de: "Plane mit einer for-Schleife und range() die Wohnhäuser 2 bis 10 – jede Zeile lautet „Wohnhaus N geplant“. Plane danach einmal den Wohnkomplex: „Wohnkomplex geplant“.",
            en: "Use a for loop and range() to plan houses 2 to 10 – each line reads \"Wohnhaus N geplant\". Then plan the residential complex once: \"Wohnkomplex geplant\". (The planning system reads German, so keep these lines exactly as shown.)"
        },
        goals: [
            { de: "Eine for-Schleife mit range() benutzen", en: "Use a for loop with range()" },
            { de: "Wohnhaus 2 bis 10 planen („Wohnhaus N geplant“)", en: "Plan houses 2 to 10 (\"Wohnhaus N geplant\")" },
            { de: "Danach einmal den Wohnkomplex planen", en: "Then plan the residential complex once" }
        ],
        starter: {
            de: "# Mission 11: Wohnungsnot\n# Wohnhaus 1 steht schon. Elias braucht Pläne für Wohnhaus 2 bis 10.\n# So wären es neun fast gleiche Zeilen:\nprint(\"Wohnhaus 2 geplant\")\nprint(\"Wohnhaus 3 geplant\")\n# ...\n\n# 1) Ersetze die Zeilen oben durch eine for-Schleife mit range().\n#    Jede Zeile soll genau so aussehen:  Wohnhaus 2 geplant\n# 2) Plane danach (nicht eingerückt) einmal den Wohnkomplex:  Wohnkomplex geplant\n",
            en: "# Mission 11: Housing shortage\n# House 1 already exists. Elias needs plans for houses 2 to 10.\n# Done like this, it would take nine almost identical lines:\nprint(\"Wohnhaus 2 geplant\")\nprint(\"Wohnhaus 3 geplant\")\n# ...\n\n# 1) Replace the lines above with a for loop using range().\n#    Each line must look exactly like this:  Wohnhaus 2 geplant\n# 2) Afterwards (not indented), plan the residential complex once:  Wohnkomplex geplant\n"
        },
        inputs: null,
        hints: [
            {
                kind: "idea",
                text: { de: "Wohnhaus 1 steht schon, du brauchst also die Nummern 2 bis 10 – das sind genau 9 Häuser. Die Schleife läuft 9-mal, der Wohnkomplex kommt danach nur einmal.", en: "House 1 already exists, so you need the numbers 2 to 10 – exactly 9 houses. The loop runs 9 times, the residential complex comes once afterwards." }
            },
            {
                kind: "concept",
                text: { de: "range(9) liefert 0 bis 8. Zählst du zu jeder Zahl 2 dazu, erhältst du 2 bis 10. In einem f-String kannst du rechnen: f\"... {haus + 2} ...\". Was nicht eingerückt ist, gehört nicht mehr zur Schleife.", en: "range(9) gives 0 to 8. If you add 2 to each number, you get 2 to 10. You can calculate inside an f-string: f\"... {haus + 2} ...\". Whatever is not indented no longer belongs to the loop." }
            },
            {
                kind: "scaffold",
                text: { de: "So sieht das Gerüst aus:", en: "This is the skeleton:" },
                code: "for haus in range(9):\n    print(f\"Wohnhaus {...} geplant\")\nprint(\"...\")"
            }
        ],
        solution: "for haus in range(9):\n    print(f\"Wohnhaus {haus + 2} geplant\")\nprint(\"Wohnkomplex geplant\")\n",
        payoff: {
            de: "Neun Wohnhäuser und der Wohnkomplex füllen sich mit Leben: Familien ziehen ein, Kinder spielen auf den Wegen, und abends leuchten überall Fenster.",
            en: "Nine houses and the residential complex come to life: families move in, children play on the paths, and in the evening windows light up everywhere."
        },
        tease: {
            de: "So viele neue Häuser verbrauchen eine Menge Holz. Jonas sagt, das Lager ist fast leer – und er hat eine Idee, wie wir nachhaltig Nachschub bekommen.",
            en: "So many new houses use up a lot of wood. Jonas says the store is almost empty – and he has an idea for a sustainable supply."
        },
        reaction: "citizens"
    },
    {
        number: 12,
        chapter: 3,
        week: 4,
        key: "level_12",
        npc: "jonas",
        title: { de: "Holzversorgung", en: "Wood supply" },
        concept: { de: "Schleife + Akkumulator", en: "Loop + accumulator" },
        unlock: [{ code: "forstbetrieb", count: 1 }],
        hook: {
            de: "Hey, ich bin Jonas – Umwelt und Rohstoffe. Die vielen neuen Häuser haben unser Holzlager fast leergeräumt. Mit einem Forstbetrieb gewinnen wir Holz nachhaltig: Heute kommen fünf Lieferungen mit je 10 Holz aus dem Wald. Das Lager soll selbst mitzählen, wie viel zusammenkommt.",
            en: "Hey, I'm Jonas – environment and resources. All the new houses have almost emptied our wood store. With a forestry yard we can harvest wood sustainably: today five deliveries of 10 wood each come in from the forest. The store should keep count of how much comes together."
        },
        decision: {
            question: {
                de: "Das Lager startet mit 0 Holz. Wie zählt das Programm bei jeder Lieferung 10 dazu?",
                en: "The store starts with 0 wood. How does the program add 10 with every delivery?"
            },
            options: [
                {
                    text: { de: "holz += 10 in der Schleife", en: "holz += 10 inside the loop" },
                    correct: true,
                    feedback: { de: "Genau: += addiert zum bisherigen Wert dazu – so wächst der Bestand mit jedem Durchlauf.", en: "Exactly: += adds to the current value – so the stock grows with every pass." }
                },
                {
                    text: { de: "holz = 10 in der Schleife", en: "holz = 10 inside the loop" },
                    correct: false,
                    feedback: { de: "Damit wird der Bestand bei jeder Lieferung wieder auf 10 gesetzt – am Ende wären nur 10 Holz im Lager statt 50.", en: "That sets the stock back to 10 with every delivery – in the end there would be only 10 wood in the store instead of 50." }
                },
                {
                    text: { de: "print(50) – das Ergebnis steht doch fest", en: "print(50) – the result is known anyway" },
                    correct: false,
                    feedback: { de: "Dann zählt das Lager gar nicht mit. Kommt eine Lieferung dazu oder liegt schon Holz im Lager, stimmt die Zahl nicht mehr.", en: "Then the store doesn't count at all. If one more delivery arrives or there is already wood in the store, the number is wrong." }
                }
            ]
        },
        learn: {
            title: { de: "Der Akkumulator: in einer Schleife sammeln", en: "The accumulator: collecting in a loop" },
            text: {
                de: "Oft soll eine Schleife etwas zusammenzählen. Dafür legst du vor der Schleife eine Variable mit dem Startwert an, meist 0. In der Schleife erhöhst du sie bei jedem Durchlauf mit +=. Nach der Schleife – nicht eingerückt – steht das Gesamtergebnis fest und kann ausgegeben werden. So eine Sammelvariable heißt Akkumulator.",
                en: "Often a loop should add something up. To do that, create a variable with a starting value before the loop, usually 0. Inside the loop you increase it with += in every pass. After the loop – not indented – the total is ready and can be printed. Such a collecting variable is called an accumulator."
            },
            example: "wasser = 0\nfor regentag in range(3):\n    wasser += 4\nprint(wasser)"
        },
        task: {
            de: "Starte mit holz = 0. Lass eine for-Schleife fünf Lieferungen durchlaufen und zähle bei jeder 10 Holz dazu. Gib am Ende den Holzbestand aus.",
            en: "Start with holz = 0. Let a for loop go through five deliveries and add 10 wood for each one. Print the wood stock at the end."
        },
        goals: [
            { de: "Fünf Lieferungen mit einer Schleife wiederholen", en: "Repeat five deliveries with a loop" },
            { de: "In der Schleife 10 Holz dazuzählen (+=)", en: "Add 10 wood inside the loop (+=)" },
            { de: "Am Ende den Holzbestand ausgeben", en: "Print the wood stock at the end" }
        ],
        starter: {
            de: "# Mission 12: Holzversorgung\n# Heute kommen 5 Lieferungen mit je 10 Holz. Das Lager ist am Anfang leer.\nholz = 0\n\n# Lass eine for-Schleife 5-mal laufen und zähle bei jeder Lieferung 10 Holz dazu.\n\n\n# Gib am Ende den Holzbestand aus.\nprint(holz)\n",
            en: "# Mission 12: Wood supply\n# Today 5 deliveries of 10 wood each arrive. The store is empty at the start.\nholz = 0\n\n# Let a for loop run 5 times and add 10 wood for every delivery.\n\n\n# Print the wood stock at the end.\nprint(holz)\n"
        },
        inputs: null,
        hints: [
            {
                kind: "idea",
                text: { de: "Der Bestand startet bei 0 und wächst bei jeder Lieferung um 10. Das Programm soll das Ergebnis selbst ausrechnen – du trägst es nicht von Hand ein.", en: "The stock starts at 0 and grows by 10 with every delivery. The program should work out the result itself – you don't type it in by hand." }
            },
            {
                kind: "concept",
                text: { de: "for lieferung in range(5): läuft fünfmal. Eingerückt darunter steht, was bei jeder Lieferung passiert: holz += 10. print(holz) steht nach der Schleife, ohne Einrückung.", en: "for lieferung in range(5): runs five times. Indented below it is what happens with every delivery: holz += 10. print(holz) comes after the loop, not indented." }
            },
            {
                kind: "scaffold",
                text: { de: "So sieht das Gerüst aus:", en: "This is the skeleton:" },
                code: "holz = 0\nfor lieferung in range(...):\n    holz += ...\nprint(holz)"
            }
        ],
        solution: "holz = 0\nfor lieferung in range(5):\n    holz += 10\nprint(holz)\n",
        payoff: {
            de: "Der Forstbetrieb arbeitet. Am Waldrand stapelt sich frisch geschlagenes Holz, im Sägewerk entstehen Bretter und Balken – und für jeden gefällten Baum wird ein neuer gepflanzt.",
            en: "The forestry yard is working. Freshly cut logs pile up at the edge of the forest, the sawmill turns out planks and beams – and a new tree is planted for every one that is felled."
        },
        tease: {
            de: "Häuser, Holz, Bewohner – aber sobald die Sonne untergeht, liegt die Stadt im Dunkeln. Karim will die Laternen einschalten. Eine nach der anderen.",
            en: "Houses, wood, citizens – but as soon as the sun sets, the city lies in darkness. Karim wants to switch on the street lamps. One after another."
        },
        reaction: "materials"
    },
    {
        number: 13,
        chapter: 3,
        week: 4,
        key: "level_13",
        npc: "karim",
        title: { de: "Die Nachtschicht", en: "The night shift" },
        concept: { de: "while-Schleife", en: "while loop" },
        unlock: [{ code: "strassenmeisterei", count: 1 }],
        hook: {
            de: "Karim, Technik und Infrastruktur. Schon mal nachts aus dem Fenster geschaut? Stockdunkel. Die Laternen sind installiert, aber niemand schaltet sie ein. Ich will ein Programm, das Lampe für Lampe aktiviert – und genau dann aufhört, wenn alle fünf Lampen der ersten Straße leuchten.",
            en: "Karim, technology and infrastructure. Ever looked out of the window at night? Pitch black. The street lamps are installed, but nobody switches them on. I want a program that activates them lamp by lamp – and stops exactly when all five lamps on the first street are on."
        },
        decision: {
            question: {
                de: "Das Programm soll Lampen einschalten, solange noch nicht alle fünf leuchten. Welche Zeile passt?",
                en: "The program should switch lamps on as long as not all five are lit. Which line fits?"
            },
            options: [
                {
                    text: { de: "while lampen < 5:", en: "while lampen < 5:" },
                    correct: true,
                    feedback: { de: "Richtig: while wiederholt, solange die Bedingung wahr ist. Sobald lampen 5 erreicht, stoppt die Schleife.", en: "Right: while repeats as long as the condition is true. As soon as lampen reaches 5, the loop stops." }
                },
                {
                    text: { de: "if lampen < 5:", en: "if lampen < 5:" },
                    correct: false,
                    feedback: { de: "if prüft nur ein einziges Mal – damit ginge höchstens eine Lampe an.", en: "if checks only once – at most one lamp would come on." }
                },
                {
                    text: { de: "while lampen > 5:", en: "while lampen > 5:" },
                    correct: false,
                    feedback: { de: "Am Anfang ist lampen 0, also nicht größer als 5. Die Schleife würde kein einziges Mal laufen.", en: "At the start lampen is 0, which is not greater than 5. The loop would not run even once." }
                }
            ]
        },
        learn: {
            title: { de: "Die while-Schleife", en: "The while loop" },
            text: {
                de: "Eine while-Schleife wiederholt ihre eingerückten Zeilen, solange die Bedingung wahr ist. Vor jedem Durchlauf prüft Python die Bedingung neu. Wichtig: In der Schleife muss sich etwas ändern – meist ein Zähler mit += 1. Sonst bleibt die Bedingung für immer wahr, und die Schleife hört nie auf (Endlosschleife).",
                en: "A while loop repeats its indented lines as long as the condition is true. Before every pass, Python checks the condition again. Important: something has to change inside the loop – usually a counter with += 1. Otherwise the condition stays true forever and the loop never stops (infinite loop)."
            },
            example: "countdown = 3\nwhile countdown > 0:\n    print(countdown)\n    countdown -= 1\nprint(\"Start!\")"
        },
        task: {
            de: "Starte mit lampen = 0. Erhöhe den Zähler in einer while-Schleife, bis 5 Lampen leuchten, und melde bei jedem Durchlauf „Lampe N aktiviert“.",
            en: "Start with lampen = 0. Increase the counter in a while loop until 5 lamps are on, and report \"Lampe N aktiviert\" in every pass. (The lamp control reads German, so keep this line exactly as shown.)"
        },
        goals: [
            { de: "Eine while-Schleife mit Bedingung für lampen", en: "A while loop with a condition on lampen" },
            { de: "Den Zähler in der Schleife erhöhen (lampen += 1)", en: "Increase the counter inside the loop (lampen += 1)" },
            { de: "Lampe 1 bis 5 nacheinander melden („Lampe N aktiviert“)", en: "Report lamps 1 to 5 one by one (\"Lampe N aktiviert\")" }
        ],
        starter: {
            de: "# Mission 13: Die Nachtschicht\n# Noch leuchtet keine Lampe.\nlampen = 0\n\n# Solange weniger als 5 Lampen leuchten:\n#   1) eine Lampe mehr einschalten (Zähler lampen erhöhen)\n#   2) melden:  Lampe 1 aktiviert, Lampe 2 aktiviert, ...\n\n",
            en: "# Mission 13: The night shift\n# No lamp is on yet.\nlampen = 0\n\n# As long as fewer than 5 lamps are on:\n#   1) switch on one more lamp (increase the counter lampen)\n#   2) report:  Lampe 1 aktiviert, Lampe 2 aktiviert, ...\n\n"
        },
        inputs: null,
        hints: [
            {
                kind: "idea",
                text: { de: "Ein Zähler merkt sich, wie viele Lampen schon leuchten. Solange es weniger als 5 sind, wird eine weitere eingeschaltet und gemeldet.", en: "A counter remembers how many lamps are already on. As long as there are fewer than 5, one more is switched on and reported." }
            },
            {
                kind: "concept",
                text: { de: "while lampen < 5: wiederholt den eingerückten Block. Darin erhöhst du zuerst lampen um 1 und gibst dann die Meldung mit einem f-String aus. Vergisst du das Erhöhen, läuft die Schleife endlos.", en: "while lampen < 5: repeats the indented block. Inside it, first increase lampen by 1, then print the message with an f-string. If you forget to increase it, the loop runs forever." }
            },
            {
                kind: "scaffold",
                text: { de: "So sieht das Gerüst aus:", en: "This is the skeleton:" },
                code: "lampen = 0\nwhile lampen < ...:\n    lampen += ...\n    print(f\"Lampe {...} aktiviert\")"
            }
        ],
        solution: "lampen = 0\nwhile lampen < 5:\n    lampen += 1\n    print(f\"Lampe {lampen} aktiviert\")\n",
        payoff: {
            de: "Lampe 1 an, Lampe 2 an … Lampe 5 an: Eine Laterne nach der anderen leuchtet auf, bis die ganze Straße hell ist. Die Straßenmeisterei übernimmt ab jetzt jede Nacht die Schicht.",
            en: "Lamp 1 on, lamp 2 on … lamp 5 on: one street lamp after another lights up until the whole street is bright. From now on the road maintenance depot takes the shift every night."
        },
        tease: {
            de: "Wo viele Menschen leben, entsteht auch Müll. Jonas will einen Kreislauf aufbauen, in dem nichts verloren geht.",
            en: "Where many people live, there is also waste. Jonas wants to build a cycle in which nothing gets lost."
        },
        reaction: "lamps"
    },
    {
        number: 14,
        chapter: 3,
        week: 4,
        key: "level_14",
        npc: "jonas",
        title: { de: "Der Müllkreislauf", en: "The waste cycle" },
        concept: { de: "Schleife + if", en: "Loop + if" },
        unlock: [{ code: "recyclingzentrum", count: 1 }],
        hook: {
            de: "Jonas wieder. Unsere Stadt wächst – und mit ihr der Müll. Fünf Sammelbehälter stehen in den Vierteln, und unser Recycling-Team leert sie der Reihe nach. Nach dem letzten Behälter muss das Recyclingzentrum Bescheid wissen, dass die Tour abgeschlossen ist – aber wirklich erst nach dem letzten.",
            en: "Jonas again. Our city is growing – and so is the waste. Five collection containers stand in the neighbourhoods, and our recycling team empties them one after another. After the last container, the recycling centre needs to know that the round is finished – but really only after the last one."
        },
        decision: {
            question: {
                de: "Bei jedem Behälter soll das Programm prüfen, ob es der letzte ist. Wie sieht diese Prüfung in der Schleife aus?",
                en: "At every container the program should check whether it is the last one. What does this check look like inside the loop?"
            },
            options: [
                {
                    text: { de: "if behaelter == 5:", en: "if behaelter == 5:" },
                    correct: true,
                    feedback: { de: "Richtig: Mit == wird verglichen. Nur beim fünften Behälter ist die Bedingung wahr.", en: "Right: == compares. The condition is only true for the fifth container." }
                },
                {
                    text: { de: "if behaelter = 5:", en: "if behaelter = 5:" },
                    correct: false,
                    feedback: { de: "Ein einzelnes = speichert einen Wert, es vergleicht nicht. Python meldet hier einen Syntaxfehler.", en: "A single = stores a value, it does not compare. Python reports a syntax error here." }
                },
                {
                    text: { de: "print(\"Tour abgeschlossen\") ohne if in die Schleife schreiben", en: "Put print(\"Tour abgeschlossen\") into the loop without an if" },
                    correct: false,
                    feedback: { de: "Dann käme die Meldung nach jedem Behälter – fünfmal statt einmal.", en: "Then the message would appear after every container – five times instead of once." }
                }
            ]
        },
        learn: {
            title: { de: "Entscheidungen in Schleifen", en: "Decisions inside loops" },
            text: {
                de: "In einer Schleife kannst du alles benutzen, was du schon kennst – auch if. Die Bedingung wird bei jedem Durchlauf neu geprüft, mit dem aktuellen Wert der Schleifenvariable. So kann die Schleife in einem bestimmten Durchlauf etwas Besonderes tun. Das if steht eingerückt in der Schleife, sein Block noch eine Stufe weiter.",
                en: "Inside a loop you can use everything you already know – including if. The condition is checked again in every pass, with the current value of the loop variable. That way the loop can do something special in one particular pass. The if is indented inside the loop, and its block one level further."
            },
            example: "for stunde in range(1, 5):\n    print(f\"Stunde {stunde}\")\n    if stunde == 2:\n        print(\"Pause!\")"
        },
        task: {
            de: "Leere mit einer for-Schleife die Behälter 1 bis 5 und gib für jeden „Behälter N geleert“ aus. Prüfe mit if in der Schleife, ob es der letzte Behälter ist, und gib dann „Tour abgeschlossen“ aus.",
            en: "Use a for loop to empty containers 1 to 5 and print \"Behälter N geleert\" for each one. Inside the loop, use if to check whether it is the last container, and then print \"Tour abgeschlossen\". (The recycling centre reads German, so keep these lines exactly as shown.)"
        },
        goals: [
            { de: "Behälter 1 bis 5 mit einer for-Schleife leeren („Behälter N geleert“)", en: "Empty containers 1 to 5 with a for loop (\"Behälter N geleert\")" },
            { de: "Mit if in der Schleife prüfen, ob es der letzte Behälter ist", en: "Use an if inside the loop to check for the last container" },
            { de: "Genau einmal am Ende „Tour abgeschlossen“ melden", en: "Report \"Tour abgeschlossen\" exactly once at the end" }
        ],
        starter: {
            de: "# Mission 14: Der Müllkreislauf\n# 1) Leere mit einer for-Schleife die Behälter 1 bis 5. Für jeden Behälter erscheint:\n#    Behälter 1 geleert\n# 2) Prüfe in der Schleife mit if, ob es der letzte Behälter ist. Nur dann erscheint zusätzlich:\n#    Tour abgeschlossen\n\nfor behaelter in range(5):\n    print(behaelter)\n",
            en: "# Mission 14: The waste cycle\n# 1) Use a for loop to empty containers 1 to 5. For every container this appears:\n#    Behälter 1 geleert\n# 2) Inside the loop, use if to check whether it is the last container. Only then this appears as well:\n#    Tour abgeschlossen\n\nfor behaelter in range(5):\n    print(behaelter)\n"
        },
        inputs: null,
        hints: [
            {
                kind: "idea",
                text: { de: "Die Schleife geht die Behälter der Reihe nach durch. Bei jedem Behälter stellst du dieselbe Frage: Ist das der letzte? Nur beim fünften lautet die Antwort Ja.", en: "The loop goes through the containers one by one. At every container you ask the same question: is this the last one? Only for the fifth is the answer yes." }
            },
            {
                kind: "concept",
                text: { de: "range(1, 6) liefert 1 bis 5. In der Schleife steht zuerst der print für den Behälter, darunter das if mit ==. Der Block des if wird noch eine Stufe weiter eingerückt.", en: "range(1, 6) gives 1 to 5. Inside the loop, first comes the print for the container, below it the if with ==. The block of the if is indented one level further." }
            },
            {
                kind: "scaffold",
                text: { de: "So sieht das Gerüst aus:", en: "This is the skeleton:" },
                code: "for behaelter in range(1, ...):\n    print(f\"Behälter {...} geleert\")\n    if behaelter == ...:\n        print(\"...\")"
            }
        ],
        solution: "for behaelter in range(1, 6):\n    print(f\"Behälter {behaelter} geleert\")\n    if behaelter == 5:\n        print(\"Tour abgeschlossen\")\n",
        payoff: {
            de: "Das Recyclingzentrum läuft. In den Vierteln erscheinen neue Sammelbehälter, die Anlage springt an, und auf den Förderbändern wird sortiert: Papier, Glas, Kunststoff.",
            en: "The recycling centre is running. New collection containers appear in the neighbourhoods, the plant starts up, and the conveyor belts sort everything: paper, glass, plastic."
        },
        tease: {
            de: "Kapitel III ist geschafft – die Stadt ist gewachsen. Jetzt soll sie intelligent werden: Karim möchte Abläufe einmal festlegen und dann immer wieder starten. Willkommen bei den Funktionen.",
            en: "Chapter III is done – the city has grown. Now it should become smart: Karim wants to define routines once and then start them again and again. Welcome to functions."
        },
        reaction: "recycling"
    }
];
