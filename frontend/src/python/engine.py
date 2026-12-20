"""
City of Code - Python-Laufzeit fuer Schuelercode.

Laeuft in Pyodide im Web Worker (siehe worker.js), laesst sich aber auch mit normalem Python testen.
Ablauf pro Ausfuehrung (run_level):
  1. Syntax pruefen (compile)         -> Syntaxfehler verstaendlich erklaeren (A07)
  2. Schuelercode ausfuehren           -> print-Ausgaben sammeln, input() mit vorgegebenen Eingaben beantworten
  3. Validator des Levels aufrufen     -> Konzept (AST), versteckte Tests, Verhalten (A03)
Ergebnis ist ein JSON-String, den der Hauptthread anzeigt.
"""

import ast
import builtins
import copy
import difflib
import json
import re
import sys
import time
import traceback

MAX_OUTPUT_CHARS = 20000
FILENAME = "main.py"


class OutputLimit(Exception):
    """Zu viele Ausgaben (meist eine Schleife, die zu oft print aufruft)."""


class NoMoreInput(EOFError):
    """input() wurde oefter aufgerufen, als Eingaben vorhanden sind."""


# ---------------------------------------------------------------------------
# Ausgabe sammeln
# ---------------------------------------------------------------------------

class Transcript:
    """Ersetzt sys.stdout. Trennt print-Ausgaben (fuer Validatoren) vom Terminal-Text (mit input-Echo)."""

    def __init__(self):
        self.terminal = []   # alles, was im Terminal erscheint
        self.printed = []    # nur das, was das Programm selbst ausgibt
        self.chars = 0

    def write(self, text):
        text = str(text)
        self.chars += len(text)
        if self.chars > MAX_OUTPUT_CHARS:
            raise OutputLimit()
        self.terminal.append(text)
        self.printed.append(text)
        return len(text)

    def echo(self, text):
        self.terminal.append(text)

    def flush(self):
        pass

    def isatty(self):
        return False


class Result:
    """Ergebnis einer Ausfuehrung: Ausgabe, Variablen (ns) und ggf. Fehler."""

    def __init__(self):
        self.out = Transcript()
        self.ns = {}
        self.error = None      # dict aus explain() oder None
        self.exception = None  # die echte Ausnahme (fuer Validatoren)

    @property
    def terminal(self):
        return "".join(self.out.terminal)

    @property
    def text(self):
        return "".join(self.out.printed)

    @property
    def lines(self):
        lines = self.text.split("\n")
        if lines and lines[-1] == "":
            lines.pop()
        return [line.rstrip() for line in lines]

    @property
    def ok(self):
        return self.error is None

    def printed(self, expected):
        """Gibt es eine Ausgabezeile, die genau so lautet (Leerzeichen am Rand egal)?"""
        expected = str(expected).strip()
        return any(line.strip() == expected for line in self.lines)

    def contains(self, part):
        return str(part) in self.text

    def var(self, name, default=None):
        return self.ns.get(name, default)


# ---------------------------------------------------------------------------
# Ausfuehren
# ---------------------------------------------------------------------------

def _literal(value):
    return ast.parse(repr(value), mode="eval").body


def _override_stmt(stmt, remaining):
    """Ersetzt in einer Zuweisung den Wert fuer Namen aus remaining (name = ..., name: int = ..., a, b = 1, 2)."""
    if isinstance(stmt, ast.Assign) and len(stmt.targets) == 1:
        target = stmt.targets[0]
        if isinstance(target, ast.Name) and target.id in remaining:
            stmt.value = _literal(remaining.pop(target.id))
        elif isinstance(target, (ast.Tuple, ast.List)) and isinstance(stmt.value, (ast.Tuple, ast.List)) \
                and len(target.elts) == len(stmt.value.elts):
            for index, element in enumerate(target.elts):
                if isinstance(element, ast.Name) and element.id in remaining:
                    stmt.value.elts[index] = _literal(remaining.pop(element.id))
    elif isinstance(stmt, ast.AnnAssign) and isinstance(stmt.target, ast.Name) and stmt.value is not None:
        if stmt.target.id in remaining:
            stmt.value = _literal(remaining.pop(stmt.target.id))


def _block_statements(body):
    """Anweisungen in if/else-, try- und with-Bloecken (nicht in Schleifen oder Funktionen), in Quelltext-Reihenfolge."""
    found = []
    for stmt in body:
        if isinstance(stmt, ast.If):
            blocks = [stmt.body, stmt.orelse]
        elif isinstance(stmt, ast.With):
            blocks = [stmt.body]
        elif isinstance(stmt, ast.Try):
            blocks = [stmt.body, stmt.orelse, stmt.finalbody]
        else:
            continue
        for block in blocks:
            found.extend(block)
            found.extend(_block_statements(block))
    found.sort(key=lambda node: (getattr(node, "lineno", 0), getattr(node, "col_offset", 0)))
    return found


def _apply_overrides(tree, overrides):
    """Versteckte Tests: ersetzt den Wert der ersten Zuweisung `name = ...`.

    So kann ein Validator pruefen, ob das Programm auch mit anderen Werten richtig reagiert,
    ohne dass der Schueler seinen Code umschreiben muss.
    Gesucht wird zuerst auf oberster Ebene, danach (in Quelltext-Reihenfolge) auch in if-, try- und with-Bloecken.
    Auch `a, b = 2, 3` wird erkannt. Namen, die der Schueler gar nicht zuweist, werden vorab in den Namensraum gelegt.
    """
    remaining = dict(overrides or {})
    tree = copy.deepcopy(tree) if remaining else tree  # Kopie, damit das Original unveraendert bleibt
    for stmt in tree.body:
        if not remaining:
            break
        _override_stmt(stmt, remaining)
    if remaining:
        for stmt in _block_statements(tree.body):
            if not remaining:
                break
            _override_stmt(stmt, remaining)
    ast.fix_missing_locations(tree)
    return tree, remaining


# Zaehlt alle Ausfuehrungen. Context.hidden_runs zieht davon den Stand vor dem Validator ab: so zaehlen auch
# versteckte Tests, die ein Validator selbst ueber engine.execute() startet (z. B. mit Messpunkten in Level 4 und 5).
EXECUTIONS = 0


def execute(tree, inputs=None, overrides=None, lang="de"):
    """Fuehrt einen bereits geparsten Schuelercode aus und liefert ein Result."""
    global EXECUTIONS
    EXECUTIONS += 1
    result = Result()
    queue = [str(value) for value in (inputs or [])]

    def fake_input(prompt=""):
        prompt = "" if prompt is None else str(prompt)
        if not queue:
            result.out.echo(prompt + "\n")
            raise NoMoreInput()
        value = queue.pop(0)
        result.out.echo(prompt + value + "\n")
        return value

    safe_builtins = dict(builtins.__dict__)
    safe_builtins["input"] = fake_input

    tree, missing = _apply_overrides(tree, overrides)
    namespace = {"__name__": "__main__", "__builtins__": safe_builtins}
    namespace.update(missing)
    result.ns = namespace

    old_stdout = sys.stdout
    sys.stdout = result.out
    try:
        exec(compile(tree, FILENAME, "exec"), namespace)
    except SystemExit:
        pass
    except BaseException as exc:  # noqa: BLE001 - jeder Fehler des Schuelercodes wird erklaert
        result.exception = exc
        result.error = explain(exc, lang)
    finally:
        sys.stdout = old_stdout
    return result


# ---------------------------------------------------------------------------
# Fehler verstaendlich erklaeren (A07, Production Master Abschnitt 46)
# ---------------------------------------------------------------------------

def _t(lang, de, en):
    return en if lang == "en" else de


def _student_line(exc):
    """Zeilennummer im Schuelercode (letzter Frame in main.py)."""
    if isinstance(exc, SyntaxError) and exc.filename == FILENAME:
        return exc.lineno
    line = None
    for frame in traceback.extract_tb(exc.__traceback__):
        if frame.filename == FILENAME:
            line = frame.lineno
    return line


def _detail(exc):
    """Technische Details: echter Python-Traceback, aber nur die Zeilen aus dem Schuelercode."""
    if isinstance(exc, SyntaxError):
        return "".join(traceback.format_exception_only(type(exc), exc)).rstrip()
    frames = [f for f in traceback.extract_tb(exc.__traceback__) if f.filename == FILENAME]
    lines = ["Traceback (most recent call last):"]
    for frame in frames:
        lines.append(f'  File "{FILENAME}", line {frame.lineno}, in {frame.name}')
        if frame.line:
            lines.append(f"    {frame.line}")
    lines.extend(traceback.format_exception_only(type(exc), exc))
    return "\n".join(line.rstrip() for line in lines)


SYNTAX_HINTS = [
    # (Muster in der englischen Meldung, deutsch, englisch)
    (r"expected ':'", "Hier fehlt ein Doppelpunkt `:`. Nach if, elif, else, for, while und def muss am Zeilenende ein Doppelpunkt stehen.",
     "A colon `:` is missing. Lines starting with if, elif, else, for, while and def must end with a colon."),
    (r"unterminated string literal|EOL while scanning", "Ein Text (String) wurde nicht geschlossen. Prüfe, ob jedes Anführungszeichen \" ein Gegenstück hat.",
     "A text (string) was not closed. Check that every quotation mark \" has a partner."),
    (r"unterminated triple-quoted string", "Ein Text mit drei Anführungszeichen wurde nicht geschlossen.",
     "A triple-quoted string was not closed."),
    (r"'\(' was never closed|unexpected EOF|was never closed", "Eine Klammer wurde geöffnet, aber nie geschlossen. Zähle die Klammern ( ) [ ] { }.",
     "A bracket was opened but never closed. Count your brackets ( ) [ ] { }."),
    (r"unmatched '\)'|unmatched '\]'|unmatched '\}'", "Hier steht eine schließende Klammer zu viel.",
     "There is one closing bracket too many."),
    (r"expected an indented block", "Nach einer Zeile mit Doppelpunkt muss die nächste Zeile eingerückt sein (4 Leerzeichen oder Tab).",
     "After a line ending with a colon, the next line must be indented (4 spaces or a tab)."),
    (r"unexpected indent", "Diese Zeile ist eingerückt, obwohl sie es nicht sein darf. Entferne die Leerzeichen am Zeilenanfang.",
     "This line is indented although it should not be. Remove the spaces at the start of the line."),
    (r"unindent does not match|inconsistent use of tabs", "Die Einrückung passt nicht zu den Zeilen darüber. Rücke alle Zeilen eines Blocks gleich weit ein.",
     "The indentation does not match the lines above. Indent all lines of a block by the same amount."),
    (r"Perhaps you forgot a comma", "Hier fehlt vermutlich ein Komma zwischen zwei Werten.",
     "You probably forgot a comma between two values."),
    (r"invalid character", "In dieser Zeile steht ein Zeichen, das Python nicht kennt (z. B. typografische Anführungszeichen „ “). Nutze \" auf der Tastatur.",
     "This line contains a character Python does not know (e.g. curly quotes “ ”). Use the plain \" key."),
    (r"cannot assign to|Maybe you meant '==' instead of '='", "Hier wird etwas zugewiesen, das keine Variable ist. Zum Vergleichen nutzt man `==`, zum Speichern `=`.",
     "You are assigning to something that is not a variable. Use `==` to compare and `=` to store a value."),
    (r"Missing parentheses in call to 'print'", "print braucht Klammern: print(\"Text\").",
     "print needs parentheses: print(\"text\")."),
    (r"invalid decimal literal", "Ein Name darf nicht mit einer Ziffer beginnen, und zwischen Zahl und Name fehlt vielleicht ein Operator.",
     "A name must not start with a digit; maybe an operator is missing between a number and a name."),
    (r"'return' outside function", "return darf nur innerhalb einer Funktion (def) stehen.",
     "return may only be used inside a function (def)."),
    (r"f-string", "In einem f-String stimmt etwas mit den geschweiften Klammern { } nicht.",
     "Something is wrong with the curly braces { } inside an f-string."),
]


def _similar_name(exc, unknown):
    """Aehnlicher, existierender Name fuer einen NameError (Tippfehler wie stdat -> stadt)."""
    tb = exc.__traceback__
    frame = None
    while tb is not None:
        if tb.tb_frame.f_code.co_filename == FILENAME:
            frame = tb.tb_frame
        tb = tb.tb_next
    if frame is None:
        return None
    candidates = [name for name in list(frame.f_locals) + list(frame.f_globals) + dir(builtins)
                  if not name.startswith("_")]
    match = difflib.get_close_matches(unknown, candidates, n=1, cutoff=0.6)
    return match[0] if match else None


def explain(exc, lang="de"):
    """Liefert {title, text, line, detail, type} fuer eine Ausnahme aus dem Schuelercode."""
    line = _student_line(exc)
    name = type(exc).__name__
    message = str(exc)
    title = _t(lang, "Fehler", "Error")
    text = None

    if isinstance(exc, SyntaxError):
        title = _t(lang, "Syntaxfehler", "Syntax error")
        raw = exc.msg or ""
        for pattern, de, en in SYNTAX_HINTS:
            if re.search(pattern, raw):
                text = _t(lang, de, en)
                break
        if text is None:
            text = _t(lang, "Python versteht diese Zeile nicht. Prüfe Klammern, Anführungszeichen, Doppelpunkte und Einrückung.",
                      "Python cannot understand this line. Check brackets, quotes, colons and indentation.")
        if isinstance(exc, IndentationError):
            title = _t(lang, "Einrückungsfehler", "Indentation error")
    elif isinstance(exc, NoMoreInput):
        title = _t(lang, "Keine Eingabe mehr", "No more input")
        text = _t(lang, "Dein Programm ruft input() öfter auf, als Eingaben vorhanden sind. Prüfe die Eingaben im Feld »Eingaben« oder die Anzahl deiner input()-Aufrufe.",
                  "Your program calls input() more often than there are inputs. Check the inputs field or the number of input() calls.")
    elif isinstance(exc, OutputLimit):
        title = _t(lang, "Zu viele Ausgaben", "Too much output")
        text = _t(lang, "Dein Programm gibt sehr viel aus. Läuft eine Schleife öfter als geplant?",
                  "Your program prints a lot. Does a loop run more often than planned?")
    elif isinstance(exc, UnboundLocalError):
        title = _t(lang, "Variable noch leer (UnboundLocalError)", "Variable not set (UnboundLocalError)")
        text = _t(lang, "In der Funktion wird eine Variable benutzt, bevor sie einen Wert hat.",
                  "Inside the function a variable is used before it has a value.")
    elif isinstance(exc, NameError):
        title = _t(lang, "Unbekannter Name (NameError)", "Unknown name (NameError)")
        match = re.search(r"name '([^']+)' is not defined", message)
        unknown = match.group(1) if match else "?"
        text = _t(lang, f"Python kennt den Namen `{unknown}` nicht. Ist er falsch geschrieben, oder wird die Variable erst später angelegt?",
                  f"Python does not know the name `{unknown}`. Is it misspelled, or is the variable created later?")
        suggestion = _similar_name(exc, unknown)
        if suggestion:
            text += _t(lang, f" Meintest du `{suggestion}`?", f" Did you mean `{suggestion}`?")
        elif not (unknown.startswith("'") or unknown.startswith('"')):
            text += _t(lang, " Wenn es ein Text sein soll, fehlen die Anführungszeichen.",
                       " If it is meant to be text, the quotation marks are missing.")
    elif isinstance(exc, TypeError):
        title = _t(lang, "Falscher Datentyp (TypeError)", "Wrong data type (TypeError)")
        if re.search(r'can only concatenate str \(not "(int|float)"\) to str', message) or "unsupported operand type(s) for +: 'int' and 'str'" in message \
                or "unsupported operand type(s) for +: 'float' and 'str'" in message:
            text = _t(lang, "Text und Zahl lassen sich nicht mit + verbinden. Nutze einen f-String (f\"... {zahl}\") oder str(zahl).",
                      "Text and numbers cannot be joined with +. Use an f-string (f\"... {number}\") or str(number).")
        elif "unsupported operand" in message:
            text = _t(lang, "Diese Rechnung passt nicht zu den Datentypen. Hast du input() vielleicht nicht mit int() oder float() umgewandelt?",
                      "This calculation does not fit the data types. Did you forget to convert input() with int() or float()?")
        elif "missing" in message and "required positional argument" in message:
            text = _t(lang, "Beim Aufruf der Funktion fehlt ein Wert (Argument) in den Klammern.",
                      "A value (argument) is missing in the parentheses of the function call.")
        elif "takes" in message and "positional argument" in message:
            text = _t(lang, "Die Funktion bekommt mehr oder weniger Werte, als sie Parameter hat.",
                      "The function receives a different number of values than it has parameters.")
        elif "not callable" in message:
            text = _t(lang, "Hier wird etwas wie eine Funktion aufgerufen, das keine Funktion ist. Steht vielleicht eine Klammer zu viel da?",
                      "Something is called like a function although it is not one.")
        elif "not subscriptable" in message:
            text = _t(lang, "Eckige Klammern [ ] funktionieren nur bei Listen, Texten und Dictionaries.",
                      "Square brackets [ ] only work with lists, strings and dictionaries.")
        else:
            text = _t(lang, "Ein Wert hat nicht den Datentyp, den Python hier erwartet.",
                      "A value does not have the data type Python expects here.")
    elif isinstance(exc, ValueError):
        title = _t(lang, "Ungültiger Wert (ValueError)", "Invalid value (ValueError)")
        match = re.search(r"invalid literal for int\(\) with base 10: (.+)", message)
        if match:
            text = _t(lang, f"int() kann {match.group(1)} nicht in eine ganze Zahl umwandeln. Für Kommazahlen nutze float().",
                      f"int() cannot turn {match.group(1)} into a whole number. Use float() for decimals.")
        elif "could not convert string to float" in message:
            text = _t(lang, "float() kann diesen Text nicht in eine Zahl umwandeln. Kommazahlen schreibt Python mit Punkt: 12.5",
                      "float() cannot turn this text into a number. Python writes decimals with a dot: 12.5")
        else:
            text = _t(lang, "Der Wert passt hier nicht.", "The value does not fit here.")
    elif isinstance(exc, ZeroDivisionError):
        title = _t(lang, "Division durch 0", "Division by zero")
        text = _t(lang, "Durch 0 kann man nicht teilen. Prüfe den Wert hinter / oder //.",
                  "You cannot divide by 0. Check the value after / or //.")
    elif isinstance(exc, IndexError):
        title = _t(lang, "Index außerhalb der Liste (IndexError)", "Index out of range (IndexError)")
        text = _t(lang, "Diesen Index gibt es nicht. Denk daran: Die erste Stelle hat den Index 0, die letzte len(liste) - 1.",
                  "This index does not exist. Remember: the first position is index 0, the last is len(list) - 1.")
    elif isinstance(exc, KeyError):
        title = _t(lang, "Unbekannter Schlüssel (KeyError)", "Unknown key (KeyError)")
        text = _t(lang, f"Den Schlüssel {message} gibt es im Dictionary nicht. Prüfe die Schreibweise.",
                  f"The key {message} does not exist in the dictionary. Check the spelling.")
    elif isinstance(exc, AttributeError):
        title = _t(lang, "Unbekannte Methode (AttributeError)", "Unknown method (AttributeError)")
        text = _t(lang, "Diesen Befehl mit Punkt gibt es für diesen Datentyp nicht. Prüfe die Schreibweise (z. B. .append()).",
                  "This dot command does not exist for this data type. Check the spelling (e.g. .append()).")
    elif isinstance(exc, RecursionError):
        title = _t(lang, "Endlose Wiederholung", "Endless recursion")
        text = _t(lang, "Eine Funktion ruft sich immer wieder selbst auf.", "A function keeps calling itself.")
    else:
        text = _t(lang, f"Beim Ausführen ist ein Fehler aufgetreten ({name}).", f"An error occurred while running ({name}).")

    if line:
        title = _t(lang, f"{title} in Zeile {line}", f"{title} in line {line}")
    return {"type": name, "title": title, "text": text, "line": line, "detail": _detail(exc)}


# ---------------------------------------------------------------------------
# Kontext fuer Validatoren
# ---------------------------------------------------------------------------

class TestCrash(Exception):
    """Der Schuelercode ist in einem versteckten Test abgestuerzt."""

    def __init__(self, error):
        super().__init__(error.get("title", "Fehler"))
        self.error = error


class Context:
    """Wird jedem Validator uebergeben.

    Struktur (AST): has(), count(), calls(), function(), assigned(), augassigned(), inside()
    Verhalten:       run (eigene Ausfuehrung), run_with() (versteckte Tests), call() (Funktion testen)
    Ergebnis:        result(goals, message, data)
    """

    def __init__(self, source, tree, run, inputs, lang, params=None):
        self.source = source
        self.params = dict(params or {})  # Zahlen dieser Schuelerin / dieses Schuelers (siehe levels/params.js)
        self.tree = tree
        self.run = run
        self.inputs = list(inputs or [])
        self.lang = lang
        self.nodes = list(ast.walk(tree))
        self._executions_before = EXECUTIONS  # versteckte Tests zaehlen (siehe hidden_runs)
        self._calls = 0

    # --- Sprache ---
    def t(self, de, en=None):
        return en if (self.lang == "en" and en) else de

    def param(self, name, default=None):
        """Eigene Zahl der Person fuer diese Mission (z. B. ctx.param("kinder", 3))."""
        value = self.params.get(name, default)
        return default if isinstance(value, bool) or not isinstance(value, (int, float, str)) else value

    # --- Struktur ---
    def count(self, *node_types):
        return sum(1 for node in self.nodes if isinstance(node, node_types))

    def has(self, *node_types):
        return self.count(*node_types) > 0

    def calls(self, name):
        """Anzahl der Aufrufe von name(...) oder obj.name(...)."""
        total = 0
        for node in self.nodes:
            if isinstance(node, ast.Call):
                func = node.func
                if (isinstance(func, ast.Name) and func.id == name) or (isinstance(func, ast.Attribute) and func.attr == name):
                    total += 1
        return total

    def function(self, name=None):
        """FunctionDef mit diesem Namen (oder die erste, wenn name None ist)."""
        for node in self.nodes:
            if isinstance(node, ast.FunctionDef) and (name is None or node.name == name):
                return node
        return None

    def assigned(self, name):
        """Alle Zuweisungen an name (=, +=, ...)."""
        found = []
        for node in self.nodes:
            if isinstance(node, ast.Assign):
                if any(isinstance(t, ast.Name) and t.id == name for t in node.targets):
                    found.append(node)
            elif isinstance(node, (ast.AugAssign, ast.AnnAssign)) and isinstance(node.target, ast.Name) and node.target.id == name:
                found.append(node)
        return found

    def augassigned(self, name, op=None):
        """Gibt es name += ... (oder einen anderen Operator, wenn op gesetzt ist)?"""
        for node in self.nodes:
            if isinstance(node, ast.AugAssign) and isinstance(node.target, ast.Name) and node.target.id == name:
                if op is None or isinstance(node.op, op):
                    return True
        return False

    def inside(self, outer, inner):
        """Steht ein inner-Knoten innerhalb eines outer-Knotens (z. B. if in for)?"""
        for node in self.nodes:
            if isinstance(node, outer):
                for child in ast.walk(node):
                    if child is not node and isinstance(child, inner):
                        return True
        return False

    def uses_name(self, name):
        return any(isinstance(node, ast.Name) and node.id == name and isinstance(node.ctx, ast.Load) for node in self.nodes)

    # --- Verhalten ---
    def run_with(self, inputs=None, overrides=None):
        """Fuehrt den Schuelercode erneut aus (versteckter Test). Stuerzt er ab -> TestCrash."""
        result = execute(self.tree, inputs=inputs, overrides=overrides, lang=self.lang)
        if result.error:
            raise TestCrash(result.error)
        return result

    def call(self, name, *args):
        """Ruft eine Funktion des Schuelers auf. Liefert (rueckgabewert, ausgabezeilen)."""
        self._calls += 1
        func = self.run.ns.get(name)
        if not callable(func):
            raise TestCrash({"type": "NameError", "title": self.t("Funktion fehlt", "Function missing"),
                             "text": self.t(f"Die Funktion {name}() wurde nicht gefunden.", f"The function {name}() was not found."),
                             "line": None, "detail": ""})
        out = Transcript()
        old_stdout = sys.stdout
        sys.stdout = out
        try:
            value = func(*args)
        except BaseException as exc:  # noqa: BLE001
            raise TestCrash(explain(exc, self.lang)) from None
        finally:
            sys.stdout = old_stdout
        text = "".join(out.printed)
        lines = [line.rstrip() for line in text.split("\n")]
        if lines and lines[-1] == "":
            lines.pop()
        return value, lines

    @property
    def hidden_runs(self):
        """Wie viele versteckte Tests der Validator bisher gestartet hat (erneute Ausfuehrungen und call())."""
        return EXECUTIONS - self._executions_before + self._calls

    # --- Ergebnis ---
    def result(self, goals, message=None, data=None, board=None):
        return {"goals": [bool(g) for g in goals], "message": message, "data": data or {}, "board": board}


# ---------------------------------------------------------------------------
# Einstiegspunkt fuer den Worker
# ---------------------------------------------------------------------------

def _validators():
    import validators  # noqa: WPS433 - erst hier, damit engine.py allein importierbar bleibt
    return validators


def run_level(code, key, inputs_json="[]", lang="de", params_json="{}"):
    """Fuehrt den Code fuer ein Level aus und prueft ihn. Liefert einen JSON-String.

    params_json: die eigenen Zahlen der Person fuer diese Mission (JSON-Objekt, siehe levels/params.js).
    """
    started = time.perf_counter()
    lang = "en" if lang == "en" else "de"
    inputs = json.loads(inputs_json) if isinstance(inputs_json, str) else list(inputs_json or [])
    try:
        params = json.loads(params_json) if isinstance(params_json, str) else dict(params_json or {})
    except ValueError:
        params = {}
    if not isinstance(params, dict):
        params = {}
    # hidden_tests: Anzahl der versteckten Testlaeufe des Validators (0 = keine), fuer die Zusammenfassung im Terminal
    response = {"passed": False, "goals": None, "message": None, "data": {}, "board": None,
                "terminal": "", "lines": [], "error": None, "hidden_tests": 0}

    def finish():
        response["ms"] = round((time.perf_counter() - started) * 1000)
        return json.dumps(response, ensure_ascii=False)

    # 1. Syntax
    try:
        tree = ast.parse(code, filename=FILENAME)
        compile(tree, FILENAME, "exec")
    except SyntaxError as exc:
        response["error"] = explain(exc, lang)
        return finish()

    # 2. Eigene Ausfuehrung mit den Eingaben aus dem Eingabefeld
    run = execute(tree, inputs=inputs, lang=lang)
    response["terminal"] = run.terminal
    response["lines"] = run.lines
    if run.error:
        response["error"] = run.error
        return finish()

    # 3. Validator
    validator = getattr(_validators(), key, None)
    if validator is None:
        response["message"] = _t(lang, f"Für {key} gibt es noch keinen Validator.", f"There is no validator for {key} yet.")
        return finish()

    ctx = Context(code, tree, run, inputs, lang, params)
    try:
        verdict = validator(ctx)
    except TestCrash as crash:
        error = crash.error
        response["hidden_tests"] = ctx.hidden_runs
        response["message"] = _t(lang, "Bei einem versteckten Test ist dein Programm abgestürzt: ",
                                 "Your program crashed in a hidden test: ") + f"{error['title']}. {error['text']}"
        response["error"] = None
        return finish()

    goals = verdict.get("goals") or []
    response["goals"] = goals
    response["hidden_tests"] = ctx.hidden_runs
    response["message"] = verdict.get("message")
    response["data"] = verdict.get("data") or {}
    response["board"] = verdict.get("board")
    response["passed"] = bool(goals) and all(goals)
    if not response["passed"] and not response["message"]:
        # Programm laeuft ohne Fehler, der Validator nennt aber keinen Grund: allgemeine Rueckmeldung
        response["message"] = _t(lang, "Dein Programm läuft ohne Fehler, das Ergebnis passt aber noch nicht zur Mission.",
                                 "Your program runs without errors, but the result does not match the mission yet.")
    return finish()
