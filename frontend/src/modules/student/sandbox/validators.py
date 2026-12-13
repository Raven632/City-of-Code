"""Prüfungen der 20 Level (AP10a). Läuft im Browser in Pyodide (python-worker.js).

Eine Funktion pro Level; der Name entspricht Level.validator_key in der Datenbank
(level_01 ... level_20). Geprüft wird vor allem das VERHALTEN: Der Code läuft mehrmals
mit anderen Eingaben oder Startwerten, fest eingetippte Ergebnisse fallen dadurch auf.
Die Struktur (if, for, def ...) wird nur geprüft, wenn das Level genau das übt.

Jede Meldung steht zweimal da: zuerst deutsch, dann englisch. Variablennamen und
erwartete Ausgaben sind in beiden Sprachen deutsch.

Tests: python frontend/tests/test_validators.py
"""
import ast
import contextlib
import io
import re


class Fail(Exception):
    """Lösung noch nicht richtig. Die Nachricht sieht der Schüler."""

    def __init__(self, de, en):
        super().__init__(de)
        self.text = {"de": de, "en": en}


NO_CASE = ("", "")


def _clean(text):
    return " ".join(str(text).split())


def _contains(line, expected):
    # Ganze Wörter/Zahlen: "50" steckt nicht in "150" und nicht in "50.5".
    pattern = r"(?<![\w.])" + re.escape(_clean(expected)) + r"(?!\w|\.\d)"
    return re.search(pattern, line, re.IGNORECASE) is not None


def _missing_variable(name):
    return Fail(f"Die Variable {name} fehlt.", f"The variable {name} is missing.")


def _override(tree, values):
    """Ersetzt die erste Zuweisung `name = ...` auf oberster Ebene durch einen Testwert."""
    values = dict(values)
    for statement in tree.body:
        if isinstance(statement, ast.Assign) and isinstance(statement.targets[0], ast.Name):
            name = statement.targets[0].id
            if name in values:
                statement.value = ast.parse(repr(values.pop(name)), mode="eval").body
    for name in values:
        raise _missing_variable(name)
    return ast.fix_missing_locations(tree)


class Solution:
    def __init__(self, source):
        self.source = source
        self.tree = ast.parse(source)

    def run(self, inputs=(), **values):
        """Führt den Code aus. inputs = Antworten für input(), values = andere Startwerte."""
        tree = _override(ast.parse(self.source), values)
        answers = list(inputs)

        def fake_input(prompt=""):
            if not answers:
                raise Fail("Dein Programm fragt öfter mit input() ab, als es soll.",
                           "Your program calls input() more often than it should.")
            return answers.pop(0)

        names = {"__name__": "__main__", "input": fake_input}
        out = io.StringIO()
        try:
            with contextlib.redirect_stdout(out):
                exec(compile(tree, "<check>", "exec"), names)
        except (Fail, SystemExit) as stop:
            if isinstance(stop, Fail):
                raise
        except Exception as error:
            problem = f"{type(error).__name__}: {error}"
            raise Fail(f"Mit anderen Werten gibt es einen Fehler: {problem}",
                       f"With other values there is an error: {problem}") from None
        if answers:
            raise Fail("Dein Programm fragt nicht alle Eingaben mit input() ab.",
                       "Your program does not ask for all values with input().")
        return Run(out.getvalue(), names)

    def has(self, kind, test=lambda node: True):
        return any(isinstance(node, kind) and test(node) for node in ast.walk(self.tree))

    def calls(self, name):
        """Wird name(...) oder x.name(...) aufgerufen?"""
        return self.has(ast.Call, lambda n: getattr(n.func, "id", getattr(n.func, "attr", None)) == name)

    def need(self, condition, de, en):
        if not condition:
            raise Fail(de, en)

    def need_def(self, name, params):
        for node in ast.walk(self.tree):
            if isinstance(node, ast.FunctionDef) and node.name == name:
                self.need(len(node.args.args) == params,
                          f"{name}() soll {'genau einen' if params else 'keinen'} Parameter haben.",
                          f"{name}() should have {'exactly one parameter' if params else 'no parameters'}.")
                return
        raise Fail(f"Schreibe mit def die Funktion {name}().", f"Write the function {name}() with def.")

    def need_return(self):
        self.need(self.has(ast.Return, lambda n: n.value is not None),
                  "Gib das Ergebnis mit return zurück.", "Give the result back with return.")

    def need_for(self):
        self.need(self.has(ast.For), "Benutze eine for-Schleife.", "Use a for loop.")

    def need_fstring(self):
        self.need(self.has(ast.JoinedStr), "Benutze für die Ausgabe einen f-String: f\"...{variable}...\"",
                  "Use an f-string for the output: f\"...{variable}...\"")


class Run:
    """Ergebnis eines Durchlaufs: Ausgabezeilen und Variablen."""

    def __init__(self, text, names):
        self.names = names
        self.lines = [_clean(line) for line in text.splitlines() if line.strip()]

    def variable(self, name):
        if name not in self.names:
            raise _missing_variable(name)
        return self.names[name]

    def call(self, name, *args):
        """Ruft eine Funktion des Schülers auf. Liefert (Rückgabewert, Ausgabe)."""
        function = self.names.get(name)
        if not callable(function):
            raise Fail(f"Die Funktion {name}() fehlt.", f"The function {name}() is missing.")
        out = io.StringIO()
        try:
            with contextlib.redirect_stdout(out):
                result = function(*args)
        except Exception as error:
            problem = f"{type(error).__name__}: {error}"
            raise Fail(f"{name}() funktioniert beim Aufruf nicht: {problem}",
                       f"{name}() does not work when it is called: {problem}") from None
        return result, _clean(out.getvalue())

    def shows(self, expected):
        """Kommt der Text in einer Zeile vor (Groß-/Kleinschreibung egal)?"""
        return any(_contains(line, expected) for line in self.lines)

    def expect(self, *expected, when=NO_CASE):
        for text in expected:
            if not self.shows(text):
                raise Fail(f"{when[0]}Erwartet wird die Ausgabe: {text}", f"{when[1]}Expected output: {text}")

    def expect_only(self, expected, others, when):
        self.expect(expected, when=when)
        for other in others:
            if self.shows(other):
                raise Fail(f"{when[0]}„{other}“ darf hier nicht ausgegeben werden.",
                           f"{when[1]}\"{other}\" must not be printed here.")

    def expect_lines(self, expected):
        for index, line in enumerate(expected):
            if index >= len(self.lines):
                raise Fail(f"Es fehlt die Ausgabe: {line}", f"This output is missing: {line}")
            if self.lines[index].casefold() != line.casefold():
                raise Fail(f"In Ausgabezeile {index + 1} wird erwartet: {line}",
                           f"Expected in output line {index + 1}: {line}")
        if len(self.lines) > len(expected):
            raise Fail("Dein Programm gibt zu viele Zeilen aus.", "Your program prints too many lines.")


# ---------------------------------------------------------------- Kapitel 1

def level_01(s):
    run = s.run()
    prints = sum(isinstance(n, ast.Call) and getattr(n.func, "id", "") == "print" for n in ast.walk(s.tree))
    s.need(prints >= 3, "Du brauchst zwei eigene print()-Befehle und das reparierte print(stadt).",
           "You need two print() commands of your own and the repaired print(stadt).")
    run.expect("CITY OF CODE")
    own = [line for line in run.lines if line != "CITY OF CODE"]
    s.need(any(re.search(r"\d", line) for line in own),
           "Gib auch dein Alter als Zahl aus.", "Print your age as a number too.")
    s.need(any(re.search(r"[^\W\d]", line) for line in own),
           "Gib auch deinen Namen aus.", "Print your name too.")


def level_02(s):
    name = s.run().variable("stadtname")
    s.need(isinstance(name, str), "Die Variable stadtname soll ein Text in Anführungszeichen sein.",
           "The variable stadtname should be text in quotation marks.")
    name = name.strip()
    s.need(name, "Der Stadtname ist leer.", "The name of the city is empty.")
    s.need(len(name) <= 40, "Der Stadtname darf höchstens 40 Zeichen lang sein.",
           "The name of the city can be 40 characters long at most.")
    s.need(s.run(stadtname="Teststadt").shows("Teststadt"), "Gib die Variable stadtname mit print() aus.",
           "Print the variable stadtname with print().")
    return {"city_name": name}


def level_03(s):
    run = s.run()
    run.variable("einwohner")
    run.expect("4")
    s.need(s.run(erwachsene=3, kinder=5).shows("8"),
           "Berechne einwohner aus den Variablen erwachsene und kinder.",
           "Calculate einwohner from the variables erwachsene and kinder.")


def level_04(s):
    s.need(s.has(ast.AugAssign, lambda n: isinstance(n.op, ast.Add)),
           "Benutze += zum Erhöhen.", "Use += to increase the value.")
    s.run().expect("150")
    s.need(s.run(holz=200).shows("250"), "Erhöhe den vorhandenen Bestand um 50 und gib holz aus.",
           "Increase the existing amount by 50 and print holz.")


# ---------------------------------------------------------------- Kapitel 2

def _needs_if(s):
    s.need(s.has(ast.If), "Benutze if und else.", "Use if and else.")


def level_05(s):
    s.need(s.calls("input"), "Frage die Stunden mit input() ab.", "Ask for the hours with input().")
    s.need(s.calls("int"), "Wandle die Eingabe mit int() in eine Zahl um.",
           "Convert the input into a number with int().")
    s.need_fstring()
    for hours in (5, 8):
        s.run([str(hours)]).expect(str(hours * 200), when=(f"Bei {hours} Stunden: ", f"For {hours} hours: "))


def level_06(s):
    s.need(s.calls("input"), "Frage die Namen mit input() ab.", "Ask for the names with input().")
    s.need_fstring()
    for first, last in (("Mia", "Schulz"), ("Emre", "Yilmaz")):
        s.run([first, last]).expect(f"{first} {last}")


def level_07(s):
    s.need(s.calls("float"), "Wandle die Eingaben mit float() um.", "Convert the inputs with float().")
    s.need_fstring()
    for budget, spent, rest in (("1000.50", "250.75", "749.75"), ("100", "33.3", "66.70")):
        s.run([budget, spent]).expect(rest, when=(f"Budget {budget}, Ausgaben {spent}: ",
                                                  f"Budget {budget}, expenses {spent}: "))


def level_08(s):
    _needs_if(s)
    ready, not_ready = "Rathaus bereit", "Noch nicht bereit"
    for count in (12, 10, 9, 0):
        good, bad = (ready, not_ready) if count >= 10 else (not_ready, ready)
        s.run([str(count)]).expect_only(good, [bad], (f"Bei {count} Einwohnern: ", f"For {count} residents: "))


def level_09(s):
    _needs_if(s)
    s.need(s.has(ast.And), "Verbinde die Bedingungen mit and.", "Connect the conditions with and.")
    s.need(s.has(ast.Not), "Benutze not für „nicht blockiert“.", "Use not for \"not blocked\".")
    go, stop = "Einsatz starten", "Einsatz nicht möglich"
    for fire in (True, False):
        for blocked in (True, False):
            good, bad = (go, stop) if fire and not blocked else (stop, go)
            s.run(feuer=fire, zufahrt_blockiert=blocked).expect_only(good, [bad], (
                f"Bei feuer = {fire} und zufahrt_blockiert = {blocked}: ",
                f"For feuer = {fire} and zufahrt_blockiert = {blocked}: "))


def level_10(s):
    s.need(s.has(ast.If, lambda n: len(n.orelse) == 1 and isinstance(n.orelse[0], ast.If)),
           "Benutze if, elif und else.", "Use if, elif and else.")
    s.need(s.has(ast.Or), "Verbinde „hoch“ und „Notfall“ mit or.", "Connect \"hoch\" and the emergency with or.")
    lights = ["Ampel rot", "Ampel gelb", "Ampel grün"]
    for traffic, emergency, light in (("hoch", False, 0), ("mittel", False, 1), ("niedrig", False, 2),
                                      ("mittel", True, 0), ("niedrig", True, 0)):
        s.run(verkehr=traffic, notfall=emergency).expect_only(
            lights[light], [other for other in lights if other != lights[light]], (
                f"Bei verkehr = \"{traffic}\" und notfall = {emergency}: ",
                f"For verkehr = \"{traffic}\" and notfall = {emergency}: "))


# ---------------------------------------------------------------- Kapitel 3

def level_11(s):
    s.need_for()
    s.need(s.calls("range"), "Benutze range().", "Use range().")
    s.run().expect_lines([f"Wohnhaus {n} geplant" for n in range(2, 11)] + ["Wohnkomplex geplant"])


def level_12(s):
    s.need_for()
    run = s.run()
    s.need(run.variable("holz") == 50, "Am Ende sollen es 50 Einheiten Holz sein.",
           "At the end there should be 50 units of wood.")
    run.expect("50")
    s.need(len(run.lines) == 1, "Gib den Bestand nur einmal aus, nach der Schleife.",
           "Print the amount only once, after the loop.")
    s.need(s.run(holz=30).shows("80"), "Erhöhe holz in der Schleife fünfmal um 10.",
           "Increase holz by 10 five times in the loop.")


def level_13(s):
    s.need(s.has(ast.While), "Benutze eine while-Schleife.", "Use a while loop.")
    s.run().expect_lines([f"Lampe {n} aktiviert" for n in range(1, 6)])


def level_14(s):
    s.need_for()
    s.need(s.has(ast.For, lambda loop: any(isinstance(n, ast.If) for n in ast.walk(loop))),
           "Prüfe mit einem if in der Schleife, ob es der fünfte Behälter ist.",
           "Use an if inside the loop to check whether it is the fifth bin.")
    s.run().expect_lines([f"Behälter {n} geleert" for n in range(1, 6)] + ["Tour abgeschlossen"])


# ---------------------------------------------------------------- Kapitel 4

def level_15(s):
    s.need_def("produktion_starten", 0)
    s.need(s.calls("produktion_starten"), "Rufe die Funktion auf: produktion_starten()",
           "Call the function: produktion_starten()")
    run = s.run()
    run.expect("Produktion gestartet")
    _, printed = run.call("produktion_starten")
    s.need(_contains(printed, "Produktion gestartet"), "Die Ausgabe soll in der Funktion stehen.",
           "The print() should be inside the function.")


def level_16(s):
    s.need_def("park_planen", 1)
    run = s.run()
    run.expect("20 Bäume werden gepflanzt")
    _, printed = run.call("park_planen", 7)
    s.need(_contains(printed, "7 Bäume werden gepflanzt"),
           "Mit park_planen(7) sollen 7 Bäume gepflanzt werden. Benutze den Parameter.",
           "park_planen(7) should print: 7 Bäume werden gepflanzt. Use the parameter.")


def level_17(s):
    s.need_def("einsatz_erstellen", 1)
    s.need_return()
    run = s.run()
    result, _ = run.call("einsatz_erstellen", "Hafen")
    s.need(_contains(_clean(result), "Einsatz nach Hafen"),
           "einsatz_erstellen(\"Hafen\") soll zurückgeben: Einsatz nach Hafen",
           "einsatz_erstellen(\"Hafen\") should return: Einsatz nach Hafen")
    s.need(_contains(_clean(run.variable("meldung")), "Einsatz nach Nordviertel"),
           "Speichere den Einsatz für \"Nordviertel\" in meldung.",
           "Store the result for \"Nordviertel\" in meldung.")
    run.expect("Einsatz nach Nordviertel")


def level_18(s):
    s.need(s.calls("append"), "Füge \"Noah\" mit append() hinzu.", "Add \"Noah\" with append().")
    s.need(s.calls("len"), "Zähle die Patienten mit len().", "Count the patients with len().")
    run = s.run()
    s.need(run.variable("patienten") == ["Mia", "Jonas", "Aylin", "Noah"],
           "In der Liste sollen Mia, Jonas, Aylin und Noah stehen.",
           "The list should contain Mia, Jonas, Aylin and Noah.")
    run.expect("Mia", "4")
    s.run(patienten=["Ida", "Tom"]).expect("Ida", "3", when=("Mit einer anderen Liste: ", "With another list: "))


def level_19(s):
    s.need_def("schulbericht", 1)
    s.need_return()
    run = s.run()
    school = run.variable("schule")
    s.need(isinstance(school, dict) and school.get("schueler") == 35,
           "Erhöhe schule[\"schueler\"] um 5. Es sollen 35 sein.",
           "Increase schule[\"schueler\"] by 5. It should be 35.")
    report, _ = run.call("schulbericht", {"schueler": 99, "klassen": 4})
    s.need(_contains(_clean(report), "Schüler: 99, Klassen: 4"),
           "Für 99 Schüler und 4 Klassen soll schulbericht() zurückgeben: Schüler: 99, Klassen: 4",
           "For 99 students and 4 classes schulbericht() should return: Schüler: 99, Klassen: 4")
    run.expect("Schüler: 35, Klassen: 2")


def level_20(s):
    s.need_def("stadt_pruefen", 1)
    s.need_return()
    s.need_for()
    s.need(s.has(ast.If), "Benutze Bedingungen mit if.", "Use conditions with if.")
    city = {"einwohner": 120, "wohnplaetze": 110, "strom": True, "verkehr": "hoch", "lager": 40, "freie_betten": 20}
    run = s.run()
    for change, status in (({}, "STABIL"), ({"lager": 20, "freie_betten": 10}, "STABIL"),
                           ({"strom": False}, "KRITISCH"), ({"lager": 19}, "KRITISCH"),
                           ({"freie_betten": 9}, "KRITISCH")):
        result, _ = run.call("stadt_pruefen", {**city, **change})
        values = ", ".join(f"{k} = {v}" for k, v in change.items())
        s.need(result == status,
               f"stadt_pruefen() soll \"{status}\" zurückgeben"
               + (f", wenn gilt: {values}" if values else " für deine Stadt") + ".",
               f"stadt_pruefen() should return \"{status}\" for "
               + (f"these values: {values}" if values else "your city") + ".")
    run.expect("Wohnraum: 10 Plätze fehlen", "Verkehr: umleiten",
               "Nord geprüft", "Mitte geprüft", "Sued geprüft", "Stadtstatus: STABIL")
    other = s.run(stadt={**city, "einwohner": 90, "verkehr": "niedrig", "strom": False}, stadtteile=["Hafen"])
    other.expect("Wohnraum: ausreichend", "Verkehr: frei", "Hafen geprüft", "Stadtstatus: KRITISCH",
                 when=("Mit anderen Stadtdaten: ", "With other city data: "))


def check_solution(number, source, language="de"):
    """Ergebnis für das Frontend: { passed, message, data }."""
    try:
        data = globals()[f"level_{number:02d}"](Solution(source))
        return {"passed": True, "message": "", "data": data or {}}
    except Fail as problem:
        return {"passed": False, "message": problem.text[language], "data": {}}
