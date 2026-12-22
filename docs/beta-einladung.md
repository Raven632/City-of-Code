# Einladung zum Ausprobieren (Text für die Lehrkraft)

Ausführlichere Fassung des Textes, den `demo.py` ausgibt (zusätzlich mit Rundgang und Hinweisen zu den
Daten). Es wird nur einer der beiden Texte gesendet. Vor dem Senden ‹Code für Lehrkräfte› und ‹Passwort›
ersetzen: Beides steht in der Ausgabe von `demo.py` (siehe docs/deploy.ru.md, Abschnitt „Бета: что
отправить учителю“, Schritt 2). Das Video steht auf der Website, ein Anhang ist nicht nötig.
`demo.py --reset` löscht auch Klassen, die jemand im gemeinsamen Konto `lehrkraft.demo` angelegt hat
(ihre echten Schülerkonten bleiben, nur ohne Klasse); darauf weist der Text unten hin.

---

Betreff: City of Code – Zugang zum Prototyp

Guten Tag,

wir möchten Ihnen City of Code zeigen, unser Lernspiel für den Informatikunterricht. Schülerinnen und Schüler lösen Python-Aufgaben direkt im Browser, und jede gelöste Mission schaltet ein Gebäude frei, das sie selbst in ihre Stadt setzen.

**Adresse:** https://cityofcode.de

**So können Sie es ausprobieren**

1. Mit den Demo-Konten (Passwort für alle drei: ‹Passwort›):
   - `lehrkraft.demo` – Lehrerbereich mit der „Demo-Klasse“ (14 Schülerinnen und Schüler mit unterschiedlichem Stand)
   - `schueler.demo` – neues Schülerkonto, beginnt bei Mission 1
   - `stadt.demo` – alle 5 Missionen gelöst, fertige Stadt
2. Mit einem eigenen Konto: Auf der Startseite „Registrieren“ wählen, bei „Ich bin“ „Lehrkraft“ anklicken und den Code für Lehrkräfte ‹Code für Lehrkräfte› eingeben (Groß- und Kleinschreibung zählt). Diesen Code brauchen nur Sie, nicht Ihre Schülerinnen und Schüler. Danach legen Sie eine Klasse an und bekommen einen Klassencode. Schülerinnen und Schüler registrieren sich nur mit Benutzername und Passwort. Damit sie in Ihrer Übersicht erscheinen, geben sie den Klassencode bei der Registrierung ein oder später im Spiel über das Menü oben rechts.

Das Demo-Konto `lehrkraft.demo` setzen wir von Zeit zu Zeit zurück, dabei werden auch Klassen gelöscht, die darin angelegt wurden. Für eigene Klassen registrieren Sie bitte ein eigenes Konto mit dem Code für Lehrkräfte.

Lehrer- und Schülerkonto lassen sich gleichzeitig nutzen, zum Beispiel in einem privaten Fenster. Die Demo-Konten teilen sich alle Eingeladenen; Abmelden beendet nur die Anmeldung im eigenen Browser. Am besten geht es mit einem aktuellen Browser auf einem Computer oder Laptop.

**Was sich in etwa 15 Minuten ansehen lässt**

- Als `lehrkraft.demo`: die Klassenübersicht mit Fortschritt je Modul, zwei Diagrammen und dem CSV-Export.
- Als `stadt.demo`: die fertige Stadt im Tab „Stadt“ und die Versuche je Mission im Tab „Fortschritt“.
- Als `schueler.demo`: Mission 1 selbst spielen. Der Startcode enthält absichtlich einen Tippfehler, damit Sie die Fehlermeldung sehen. Die Glühbirne gibt bis zu drei Hinweise. Nach der Lösung setzen Sie das Gebäude auf die Karte.
- Danach als Lehrkraft „Aktualisieren“: `schueler.demo` steht jetzt bei Mission 2.

Einen Rundgang als Video (4 Minuten) finden Sie hier: https://cityofcode.de/#/video

**Rückmeldung**

Über Ihre Eindrücke freuen wir uns. Antworten Sie einfach auf diese Nachricht.

**Gut zu wissen**

City of Code ist ein Prototyp: Von 20 geplanten Missionen sind die ersten 5 spielbar. Der Python-Code läuft nur im Browser. Gespeichert werden Benutzername, Passwort (nicht im Klartext), Klasse, Stadtname und Fortschritt, keine E-Mail-Adressen. Der Server steht in Frankfurt am Main.

Viele Grüße
Ihr City-of-Code-Team
