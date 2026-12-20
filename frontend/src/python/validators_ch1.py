"""Kapitel I - Die Gruendung (Level 1-4): print(), Strings, Variablen, Zahlen, +=."""

import ast
import copy
import difflib
import re
import sys

NUMBER = re.compile(r"^-?\d+(\.\d+)?$")


# ---------------------------------------------------------------------------
# Versteckter Test mit Messpunkten
# ---------------------------------------------------------------------------

class _Probe(ast.NodeTransformer):
    """Baut Messpunkte in eine Kopie des Schuelercodes ein (nur fuer versteckte Tests, der Schueler sieht nichts davon).

    - jeder Aufruf von print(...) geht an __coc_print: zeichnet die Argumente auf und gibt ganz normal aus,
    - bei `name += wert` (name in aug_names) wird wert zu __coc_hit(wert): zaehlt, ob die Zeile wirklich laeuft,
    - jeder eingesetzte Wert in einem f-String {x} geht an __coc_fv: zeichnet ihn auf (f"Ich bin {alter}" mit alter = 17).
      Ebenso str(x), "...".format(x) und "..." % x: alle drei setzen eine Zahl-Variable in einen Text ein.
      Feste Werte (str(17), "{}".format(17)) werden nicht aufgezeichnet, sie zaehlen wie "17".
    So fallen print() oder += in Zweigen auf, die nie ausgefuehrt werden (z. B. if False:).
    """

    def __init__(self, aug_names=()):
        self.aug_names = set(aug_names)

    def visit_Name(self, node):
        if node.id == "print" and isinstance(node.ctx, ast.Load):
            return ast.copy_location(ast.Name(id="__coc_print", ctx=ast.Load()), node)
        return node

    def visit_FormattedValue(self, node):
        self.generic_visit(node)
        if not isinstance(node.value, ast.Constant):  # f"{17}" bleibt Text wie "17"
            call = ast.Call(func=ast.Name(id="__coc_fv", ctx=ast.Load()), args=[node.value], keywords=[])
            node.value = ast.copy_location(call, node.value)
        return node

    @staticmethod
    def _record(value):
        if isinstance(value, (ast.Constant, ast.Starred)):
            return value
        call = ast.Call(func=ast.Name(id="__coc_fv", ctx=ast.Load()), args=[value], keywords=[])
        return ast.copy_location(call, value)

    def visit_Call(self, node):
        self.generic_visit(node)
        func = node.func
        if isinstance(func, ast.Name) and func.id == "str" and len(node.args) == 1 and not node.keywords:
            node.args = [self._record(node.args[0])]
        elif (isinstance(func, ast.Attribute) and func.attr == "format"
              and isinstance(func.value, ast.Constant) and isinstance(func.value.value, str)):
            node.args = [self._record(arg) for arg in node.args]
            for keyword in node.keywords:
                if keyword.arg is not None:
                    keyword.value = self._record(keyword.value)
        return node

    def visit_BinOp(self, node):
        self.generic_visit(node)
        if isinstance(node.op, ast.Mod) and isinstance(node.left, ast.Constant) and isinstance(node.left.value, str):
            if isinstance(node.right, ast.Tuple):
                node.right.elts = [self._record(element) for element in node.right.elts]
            else:
                node.right = self._record(node.right)
        return node

    def visit_AugAssign(self, node):
        self.generic_visit(node)
        if isinstance(node.target, ast.Name) and node.target.id in self.aug_names and isinstance(node.op, ast.Add):
            call = ast.Call(func=ast.Name(id="__coc_hit", ctx=ast.Load()), args=[node.value], keywords=[])
            node.value = ast.copy_location(call, node.value)
        return node


def _probe_run(ctx, overrides=None, aug_names=()):
    """Versteckter Test wie ctx.run_with(overrides=...), zusaetzlich mit Messpunkten (siehe _Probe).

    Liefert (Result, print_calls, hits): print_calls = Argument-Tupel aller tatsaechlich ausgefuehrten print()-Aufrufe,
    hits = wie oft eine `name += ...`-Zeile (name in aug_names) ausgefuehrt wurde. Stuerzt der Code ab -> TestCrash.
    """
    engine = sys.modules[type(ctx).__module__]
    tree = _Probe(aug_names).visit(copy.deepcopy(ctx.tree))
    ast.fix_missing_locations(tree)
    calls = []
    hits = []
    formatted = []
    real_print = print

    def spy(*args, **kwargs):
        calls.append(args)
        return real_print(*args, **kwargs)

    def hit(value):
        hits.append(value)
        return value

    def fv(value):
        formatted.append(value)
        return value

    values = dict(overrides or {})
    values.update({"__coc_print": spy, "__coc_hit": hit, "__coc_fv": fv})
    result = engine.execute(tree, overrides=values, lang=ctx.lang)
    if result.error:
        raise engine.TestCrash(result.error)
    result.formatted = formatted  # Werte, die in Texte eingesetzt wurden (f-String, str(), .format(), %)
    return result, calls, len(hits)


def _print_args(ctx):
    """Alle Argumente aller print()-Aufrufe."""
    args = []
    for node in ctx.nodes:
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == "print":
            args.extend(node.args)
    return args


# ---------------------------------------------------------------------------
# Hilfsfunktionen fuer Level 2-4
# ---------------------------------------------------------------------------

def _has_print(ctx):
    return ctx.calls("print") > 0


def _prints_name(ctx, name):
    """Wird die Variable name in einem print()-Argument gelesen (print(x), print("A", x), print(f"{x}"))?"""
    for arg in _print_args(ctx):
        for node in ast.walk(arg):
            if isinstance(node, ast.Name) and node.id == name and isinstance(node.ctx, ast.Load):
                return True
    return False


def _prints_word(ctx, word):
    """print("stadtname") - der Variablenname steht in Anfuehrungszeichen."""
    for arg in _print_args(ctx):
        for node in ast.walk(arg):
            if isinstance(node, ast.Constant) and isinstance(node.value, str) and node.value.strip().lower() == word.lower():
                return True
    return False


def _prints_number_literal(ctx):
    """print(150) oder print("150") - eine fertige Zahl statt einer Variable."""
    for arg in _print_args(ctx):
        if isinstance(arg, ast.Constant) and not isinstance(arg.value, bool):
            if isinstance(arg.value, (int, float)) or (isinstance(arg.value, str) and NUMBER.match(arg.value.strip())):
                return True
    return False


def _assigned_names(ctx):
    names = set()
    for node in ctx.nodes:
        if isinstance(node, ast.Assign):
            for target in node.targets:
                for sub in ast.walk(target):
                    if isinstance(sub, ast.Name):
                        names.add(sub.id)
        elif isinstance(node, (ast.AugAssign, ast.AnnAssign)) and isinstance(node.target, ast.Name):
            names.add(node.target.id)
    return names


def _similar_assigned(ctx, name):
    """Aehnlicher Variablenname, den der Schueler stattdessen angelegt hat (Stadtname, stadt_name, kindr ...)."""
    candidates = [n for n in _assigned_names(ctx) if n != name]
    if not candidates:
        return None
    simple = {n.lower().replace("_", ""): n for n in candidates}
    key = name.lower().replace("_", "")
    if key in simple:
        return simple[key]
    match = difflib.get_close_matches(key, list(simple), n=1, cutoff=0.75)
    return simple[match[0]] if match else None


def _typo_message(ctx, wrong, name):
    return ctx.t(f"Du hast die Variable `{wrong}` genannt, sie muss aber genau `{name}` heißen. "
                 "Python unterscheidet Groß- und Kleinschreibung, und jedes Zeichen zählt.",
                 f"You named the variable `{wrong}`, but it must be called exactly `{name}`. "
                 "Python is case-sensitive and every character counts.")


def _is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _is_count(value):
    return isinstance(value, int) and not isinstance(value, bool) and value >= 0


def _number_in_lines(lines, value):
    """Steht die Zahl als eigenes Wort in einer Ausgabezeile ("150", "Holz: 150", aber nicht "1150")?"""
    forms = [str(value)]
    if isinstance(value, float) and value.is_integer():
        forms.append(str(int(value)))  # 150.0 darf auch als 150 erscheinen
    for form in forms:
        pattern = re.compile(r"(?<!\d)(?<!\d\.)" + re.escape(form) + r"(?!\.?\d)")
        if any(pattern.search(line) for line in lines):
            return True
    return False


def _value_nodes(nodes):
    """Die rechten Seiten von Zuweisungen (=, +=, :)."""
    return [node.value for node in nodes if getattr(node, "value", None) is not None]


def _loaded_names(tree_nodes):
    names = set()
    for value in tree_nodes:
        for sub in ast.walk(value):
            if isinstance(sub, ast.Name) and isinstance(sub.ctx, ast.Load):
                names.add(sub.id)
    return names


L1_CITY = "CITY OF CODE"
L1_TEST_CITY = "Teststadt Nord"


def level_01(ctx):
    """Systemstart: zwei print()-Befehle (Text und Zahl) und Barbaras NameError reparieren.

    Geprueft wird, was print() beim Ausfuehren wirklich bekommt (Messpunkte, siehe _probe_run):
    print() in einem toten Zweig zaehlt nicht, print(alter) mit alter = 17 zaehlt als Zahl, print("17") nicht.
    Versteckter Test: Barbaras Variable stadt bekommt einen anderen Wert -> die Ausgabe muss ihm folgen
    (fest eingetipptes print("CITY OF CODE") faellt auf).
    """
    has_stadt = bool(ctx.assigned("stadt"))
    hidden, calls, _ = _probe_run(ctx, overrides={"stadt": L1_TEST_CITY} if has_stadt else None)
    markers = (L1_CITY.casefold(), L1_TEST_CITY.casefold())

    def city_call(args):
        return any(isinstance(arg, str) and any(m in arg.casefold() for m in markers) for arg in args)

    # Ziel 1: ein Name als Text (ein Text, der keine Zahl ist, in einem print(), das nicht den Stadtnamen ausgibt)
    text_printed = any(
        not city_call(args) and any(isinstance(arg, str) and arg.strip() and not NUMBER.match(arg.strip()) for arg in args)
        for args in calls
    )
    # Ziel 2: ein Alter als Zahl (print bekommt eine Zahl, keinen Text in Anfuehrungszeichen)
    #         oder eine Zahl-Variable steckt in einem ausgegebenen f-String: f"Ich bin {alter} Jahre alt"
    number_printed = any(_is_number(arg) for args in calls for arg in args) or any(
        _is_number(value) and _number_in_lines(hidden.lines, value) for value in getattr(hidden, "formatted", []))
    # Ziel 3: Barbaras Zeile repariert -> der Inhalt der Variable stadt wird ausgegeben (auch mit anderem Wert)
    city_shown = L1_CITY.casefold() in ctx.run.text.casefold()
    city_follows = has_stadt and L1_TEST_CITY.casefold() in hidden.text.casefold()
    city_fixed = city_shown and city_follows

    goals = [text_printed, number_printed, city_fixed]
    message = None
    if not text_printed:
        message = ctx.t('Gib einen Namen als Text aus, z. B. print("Leon"). Texte stehen in Anführungszeichen.',
                        'Print a name as text, e.g. print("Leon"). Text goes inside quotation marks.')
    elif not number_printed:
        message = ctx.t('Gib ein Alter als Zahl aus, z. B. print(17) oder print("Alter:", 17) – Zahlen schreibt man ohne Anführungszeichen.',
                        'Print an age as a number, e.g. print(17) or print("Alter:", 17) – numbers are written without quotation marks.')
    elif not has_stadt:
        if ctx.assigned("stdat"):
            message = ctx.t("Du hast Barbaras Variable in stdat umbenannt. Sie heißt aber stadt – repariere lieber den Tippfehler in der Zeile mit print().",
                            "You renamed Barbara's variable to stdat. But it is called stadt – fix the typo in the line with print() instead.")
        else:
            message = ctx.t('Barbaras Zeile stadt = "CITY OF CODE" fehlt. Setze sie wieder ein und repariere die Zeile mit print() darunter.',
                            'Barbara\'s line stadt = "CITY OF CODE" is missing. Put it back and fix the line with print() below it.')
    elif not city_follows:
        if _prints_word(ctx, "stadt"):
            message = ctx.t("Du gibst das Wort »stadt« aus, nicht den Inhalt der Variable. Lass die Anführungszeichen um den Variablennamen weg.",
                            "You print the word \"stadt\", not the content of the variable. Leave out the quotation marks around the variable name.")
        elif city_shown:
            message = ctx.t("Du tippst den Stadtnamen selbst in print(). Barbaras Zeile soll den Inhalt der Variable stadt ausgeben – dann stimmt sie auch, wenn die Stadt einmal anders heißt.",
                            "You type the city name into print() yourself. Barbara's line should print the content of the variable stadt – then it is still right if the city gets a different name.")
        else:
            message = ctx.t("Barbaras Zeile soll den Inhalt der Variable stadt mit print() ausgeben. Prüfe, ob der Variablenname genau stimmt.",
                            "Barbara's line should print the content of the variable stadt with print(). Check that the variable name is exactly right.")
    elif not city_shown:
        message = ctx.t('In stadt soll weiterhin "CITY OF CODE" stehen. Ändere nur Barbaras Zeile mit print().',
                        'stadt should still hold "CITY OF CODE". Only change Barbara\'s line with print().')
    return ctx.result(goals, message)


# ---------------------------------------------------------------------------
# Hilfsfunktionen fuer Level 2-4: Variablen am Wert erkennen
# ---------------------------------------------------------------------------
#
# Die Validatoren pruefen Verhalten, nicht die Schreibweise: Die Variablennamen aus dem Auftrag
# (stadtname, erwachsene, kinder, einwohner, holz, lieferung) sind Vorschlaege. Heisst eine Variable anders,
# erkennt der Validator sie an ihrem Wert (z. B. die Zahl der Erwachsenen dieser Person) und tauscht sie
# im versteckten Test aus. Die vorgeschlagenen Namen haben dabei Vorrang.

_NOT_LITERAL = object()


def _assignments_in_order(ctx):
    """[(name, Wert-Knoten oder None, Zuweisung)] in Quelltext-Reihenfolge; a, b = 1, 2 wird aufgeteilt."""
    found = []
    for node in ctx.nodes:
        if isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name):
                    found.append((target.id, node.value, node))
                elif isinstance(target, (ast.Tuple, ast.List)):
                    values = node.value.elts if isinstance(node.value, (ast.Tuple, ast.List)) and len(node.value.elts) == len(target.elts) else None
                    for index, element in enumerate(target.elts):
                        if isinstance(element, ast.Name):
                            found.append((element.id, values[index] if values else None, node))
        elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.value is not None:
            found.append((node.target.id, node.value, node))
    found.sort(key=lambda item: (getattr(item[2], "lineno", 0), getattr(item[2], "col_offset", 0)))
    return found


def _literal(value_node):
    if value_node is None:
        return _NOT_LITERAL
    try:
        return ast.literal_eval(value_node)
    except (ValueError, TypeError, SyntaxError, MemoryError, RecursionError):
        return _NOT_LITERAL


def _first_literals(ctx):
    """{name: Wert der ersten Zuweisung} fuer Zuweisungen mit festem Wert (Zahl oder Text), in Reihenfolge."""
    values = {}
    for name, value_node, _ in _assignments_in_order(ctx):
        if name not in values:
            values[name] = _literal(value_node)
    return {name: value for name, value in values.items() if value is not _NOT_LITERAL}


def _same_number(value, wanted):
    """Ist value die gesuchte Zahl – auch als Text ("3") oder Kommazahl (3.0)? (fuer bessere Meldungen)"""
    if isinstance(value, bool):
        return False
    if isinstance(value, (int, float)):
        return value == wanted
    if isinstance(value, str):
        return value.strip() == str(wanted)
    return False


def _pick_var(ctx, preferred, wanted, exclude=()):
    """Vorgeschlagener Name, wenn er vorkommt, sonst die erste Variable, die mit der Zahl wanted beginnt."""
    if preferred in _assigned_names(ctx) and preferred not in exclude:
        return preferred
    for name, value in _first_literals(ctx).items():
        if name not in exclude and _same_number(value, wanted):
            return name
    return None


def _code(name):
    return f"`{name}`"


def _other_number_vars(run, skip):
    """Ganzzahlige Variablen des Programms ausser skip (fuer: wo steht das Ergebnis?)."""
    return {name: value for name, value in run.ns.items()
            if not name.startswith("_") and name not in skip and _is_count(value)}


# ---------------------------------------------------------------------------
# Level 2 - Der Name der Stadt
# ---------------------------------------------------------------------------

CITY_NAME_MAX = 40
L2_NAME = "stadtname"


def _short(value):
    """Wert fuer eine Meldung: Texte in doppelten Anfuehrungszeichen, lange Werte gekuerzt."""
    text = '"' + value + '"' if isinstance(value, str) else repr(value)
    return text if len(text) <= 40 else text[:37] + "..."


# Wortteile, die irgendwo im Namen nach Stadt klingen (auch staedtename, mycity, hometown)
_L2_CITY_WORDS = ("stadt", "städt", "staedt", "city", "town")
# "ort" nur als eigener Wortteil: ort, orte, ortsname, wohnort ... aber nicht antwort, passwort, sport, export
_L2_ORT_WORDS = ("ort", "orte", "wohnort", "heimatort", "standort", "geburtsort", "zielort", "urlaubsort")


def _l2_cityish(name):
    low = name.lower()
    if any(word in low for word in _L2_CITY_WORDS):
        return True
    parts = [part for part in re.split(r"[_\d]+", low) if part]
    return any(part in _L2_ORT_WORDS or part.startswith("orts") for part in parts)


def _l2_rank(names):
    """Kandidaten nach dem Namen ordnen: zuerst Namen, die nach Stadt klingen (stadt, city, town, ort ...),
    dann Namen, die stadtname sehr aehnlich sind, sonst Quelltext-Reihenfolge.
    So wird bei buergermeister = "Leon" und stadt = "Bytebach" die Variable stadt gewaehlt,
    bei name = "Bytebach" und antwort = "ja" aber name (antwort klingt nicht nach Ort)."""
    def key(item):
        index, name = item
        low = name.lower()
        cityish = _l2_cityish(name)
        ratio = difflib.SequenceMatcher(None, low, L2_NAME).ratio()
        return (0 if cityish else 1, -ratio if ratio >= 0.7 else 0, index)
    return [name for _, name in sorted(enumerate(names), key=key)]


def _l2_pick(ctx):
    """Welche Variable haelt den Stadtnamen? stadtname, sonst eine Variable mit festem Text, die ausgegeben wird
    (bei mehreren die, deren Name am ehesten nach Stadt klingt, siehe _l2_rank)."""
    run = ctx.run
    assigned = _assigned_names(ctx)
    if L2_NAME in assigned and L2_NAME in run.ns:
        return L2_NAME
    literals = _first_literals(ctx)
    texts = [name for name, value in literals.items()
             if isinstance(value, str) and name in run.ns and isinstance(run.var(name), str)]
    shown = [name for name in texts if run.var(name).strip() and run.var(name).strip().casefold() in run.text.casefold()]
    printed = [name for name in shown if _prints_name(ctx, name)]
    for group in (printed, shown, texts):
        if group:
            return _l2_rank(group)[0]
    others = [name for name, _, _ in _assignments_in_order(ctx) if name in run.ns]
    return others[0] if others else None


def level_02(ctx):
    """Der Name der Stadt: ein Text (1-40 Zeichen) in einer Variable und die Ausgabe ueber diese Variable.

    Der Name stadtname ist ein Vorschlag: Eine andere Variable mit dem Stadtnamen besteht auch, mit einem kurzen Tipp.
    Versteckter Test: dieselbe Variable bekommt einen anderen Stadtnamen -> die Ausgabe muss den neuen Namen zeigen.
    data = {"city_name": <Name ohne Leerzeichen am Rand>, "city_var": <Variable>} fuer das Ortsschild
    (city_var nennt die Zeile, die der Schueler aendert, wenn er den Namen doch nicht will).
    """
    run = ctx.run
    var = _l2_pick(ctx)
    value = run.var(var) if var else None
    name = value.strip() if isinstance(value, str) else ""

    # Ziel 1: eine Variable fuer den Stadtnamen
    goal_var = var is not None
    # Ziel 2: ein Text mit 1-40 Zeichen in einer Zeile
    goal_text = (goal_var and isinstance(value, str) and 0 < len(name) <= CITY_NAME_MAX
                 and not any(ch in name for ch in "\r\n\t"))
    # Ziel 3: die Ausgabe zeigt den gespeicherten Namen, die Variable wird dafuer gelesen,
    #         und im versteckten Test (anderer Stadtname) erscheint der neue Name (fest eingetragener Text faellt auf)
    reads_var = goal_var and ctx.uses_name(var)
    shown = goal_text and name.casefold() in run.text.casefold()
    hidden_ok = False
    if goal_text:
        test_name = "Testhausen" if name != "Testhausen" else "Probstadt"
        hidden = ctx.run_with(overrides={var: test_name})
        final = hidden.var(var)
        hidden_ok = isinstance(final, str) and final.strip() != "" and final.strip().casefold() in hidden.text.casefold()
        if final == value:
            # Der Test-Name kam nicht an (Zuweisung z. B. in einer Schleife):
            # dann muss die Variable wenigstens in print() stehen, ein fest eingetippter Name reicht nicht.
            hidden_ok = hidden_ok and _prints_name(ctx, var)
    goal_print = shown and hidden_ok and reads_var

    goals = [goal_var, goal_text, goal_print]
    shown_var = _code(var) if var else ""
    message = None
    if not goal_var:
        if _has_print(ctx) and run.text.strip():
            message = ctx.t('Du gibst den Namen direkt aus. Speichere ihn zuerst in einer Variable, z. B. stadtname = "Nova City", und gib dann die Variable aus.',
                            'You print the name directly. Store it in a variable first, e.g. stadtname = "Nova City", and then print the variable.')
        else:
            message = ctx.t('Lege eine Variable für den Stadtnamen an: links der Name der Variable, nach dem = der Name deiner Stadt, z. B. stadtname = "Nova City".',
                            'Create a variable for the city name: the variable name on the left, your city\'s name after the =, e.g. stadtname = "Nova City".')
    elif not goal_text:
        if not isinstance(value, str):
            message = ctx.t(f"In {shown_var} steht gerade {_short(value)} – das ist kein Text. Ein Name ist ein Text (String) und steht in Anführungszeichen.",
                            f"{shown_var} currently holds {_short(value)} – that is not text. A name is text (a string) and goes inside quotation marks.")
        elif not name:
            message = ctx.t("Der Name ist noch leer. Schreib den Namen deiner Stadt zwischen die Anführungszeichen.",
                            "The name is still empty. Write your city's name between the quotation marks.")
        elif len(name) > CITY_NAME_MAX:
            message = ctx.t(f"Der Name ist {len(name)} Zeichen lang. Aufs Ortsschild passen höchstens {CITY_NAME_MAX} Zeichen – wähle einen kürzeren Namen.",
                            f"The name is {len(name)} characters long. The town sign fits at most {CITY_NAME_MAX} characters – choose a shorter name.")
        else:
            message = ctx.t("Der Name soll auf eine Zeile des Ortsschilds passen – ohne Zeilenumbruch oder Tabulator.",
                            "The name has to fit on one line of the town sign – without line breaks or tabs.")
    elif not goal_print:
        if not _has_print(ctx):
            message = ctx.t("Gib den Stadtnamen jetzt mit print() aus.",
                            "Now print the city name with print().")
        elif _prints_word(ctx, var) and not shown:
            message = ctx.t(f"Du gibst das Wort »{var}« aus, nicht den Inhalt der Variable. Lass die Anführungszeichen um den Variablennamen weg.",
                            f"You print the word \"{var}\", not the content of the variable. Leave out the quotation marks around the variable name.")
        elif not shown:
            if _prints_name(ctx, var):
                message = ctx.t(f"Die Ausgabe zeigt nicht den ganzen Namen, der in {shown_var} gespeichert ist. Gib die Variable vollständig aus – und zwar nach der Zuweisung.",
                                f"The output does not show the whole name stored in {shown_var}. Print the complete variable – after the assignment.")
            else:
                message = ctx.t(f"Gib den Inhalt der Variable {shown_var} mit print() aus: Ihr Name gehört ohne Anführungszeichen in die Klammern.",
                                f"Print the content of the variable {shown_var} with print(): its name goes inside the parentheses without quotation marks.")
        elif not reads_var or (not hidden_ok and not _prints_name(ctx, var)):
            message = ctx.t(f"Du schreibst den Namen direkt in print(). Nutze stattdessen die Variable: print({var}) – ohne Anführungszeichen.",
                            f"You write the name directly into print(). Use the variable instead: print({var}) – without quotation marks.")
        else:
            message = ctx.t(f"Versteckter Test: Mit einem anderen Stadtnamen erscheint nicht der neue Name. Gib die Variable {shown_var} aus, keinen festen Text.",
                            f"Hidden test: with a different city name, the new name does not appear. Print the variable {shown_var}, not a fixed text.")
    elif var != L2_NAME:
        # bestanden, aber mit anderem Variablennamen: freundlicher Tipp
        if var.lower() == L2_NAME:
            message = ctx.t(f"Geschafft. Kleiner Tipp zur Schreibweise: Im Stadtsystem heißt die Variable stadtname, nicht {var}. Python unterscheidet Groß- und Kleinschreibung.",
                            f"Done. A small tip on spelling: in the city system the variable is called stadtname, not {var}. Python is case-sensitive.")
        elif var.lower().replace("_", "") == L2_NAME or difflib.SequenceMatcher(None, var.lower(), L2_NAME).ratio() >= 0.8:
            message = ctx.t(f"Geschafft. Kleiner Tipp zur Schreibweise: Im Stadtsystem heißt die Variable stadtname, nicht {var}. Bei Namen zählt für Python jeder Buchstabe.",
                            f"Done. A small tip on spelling: in the city system the variable is called stadtname, not {var}. Python checks every letter of a name.")
        else:
            message = ctx.t(f"Geschafft. Im Stadtsystem heißt diese Variable stadtname – {var} funktioniert genauso.",
                            f"Done. In the city system this variable is called stadtname – {var} works just as well.")
    data = {"city_name": name, "city_var": var} if goal_text else None
    return ctx.result(goals, message, data)


# ---------------------------------------------------------------------------
# Level 3 - Die ersten Bewohner
# ---------------------------------------------------------------------------

def _value_text(ctx, value):
    if isinstance(value, str):
        return ctx.t(f"der Text {_short(value)}", f"the text {_short(value)}")
    return _short(value)


def level_03(ctx):
    """Die ersten Bewohner: Erwachsene und Kinder (eigene Zahlen der Person) in zwei Variablen, Summe mit +, Ausgabe.

    Namen sind frei (erwachsene/kinder/einwohner werden bevorzugt, sonst erkennt der Validator die Variablen an den Zahlen).
    print(erwachsene + kinder) ohne Ergebnisvariable besteht auch.
    Versteckte Tests: beide Variablen bekommen andere Zahlen -> Rechnung und Ausgabe muessen mitgehen
    (fest ausgegebene Zahl, im Kopf gerechnet, falscher Operator fallen auf).
    """
    run = ctx.run
    adults_n = ctx.param("erwachsene", 2)
    kids_n = ctx.param("kinder", 3)
    total_n = adults_n + kids_n
    adult = _pick_var(ctx, "erwachsene", adults_n)
    kids = _pick_var(ctx, "kinder", kids_n, exclude=(adult,))
    values = {adult: run.var(adult) if adult else None, kids: run.var(kids) if kids else None}

    # Ziel 1: die eigenen Zahlen als ganze Zahlen in zwei Variablen
    goal_numbers = (adult is not None and kids is not None
                    and _is_count(values[adult]) and values[adult] == adults_n
                    and _is_count(values[kids]) and values[kids] == kids_n)

    # Wo wird gerechnet? Rechte Seiten anderer Variablen und print()-Argumente
    calc_nodes = [value for name, value, _ in _assignments_in_order(ctx) if name not in (adult, kids) and value is not None]
    calc_nodes += [node.value for node in ctx.nodes if isinstance(node, ast.AugAssign) and getattr(node.target, "id", None) not in (adult, kids)]
    calc_nodes += _print_args(ctx)
    used = _loaded_names(calc_nodes)
    ops = {type(sub.op) for value in calc_nodes for sub in ast.walk(value) if isinstance(sub, ast.BinOp)}
    ops |= {type(node.op) for node in ctx.nodes if isinstance(node, ast.AugAssign) and getattr(node.target, "id", None) not in (adult, kids)}
    result_var = "einwohner" if "einwohner" in _assigned_names(ctx) and "einwohner" in run.ns else None
    if result_var is None:
        candidates = [n for n, v in _other_number_vars(run, (adult, kids)).items() if v == total_n]
        result_var = candidates[0] if candidates else None

    def computed(res, expected, skip):
        in_vars = any(v == expected for v in _other_number_vars(res, skip).values())
        return in_vars or _number_in_lines(res.lines, expected)

    own_calc = goal_numbers and computed(run, total_n, (adult, kids))
    own_shown = goal_numbers and _number_in_lines(run.lines, total_n)

    # Versteckte Tests: andere Familien
    tests = [(adults_n + 5, kids_n + 3), (adults_n + 11, kids_n + 7)]
    hidden = []
    took = True
    if goal_numbers:
        for test_adults, test_kids in tests:
            res = ctx.run_with(overrides={adult: test_adults, kids: test_kids})
            took = took and res.var(adult) == test_adults and res.var(kids) == test_kids
            hidden.append((test_adults, test_kids, res))
    hidden_calc = bool(hidden) and all(computed(res, a + k, (adult, kids)) for a, k, res in hidden)
    hidden_shown = bool(hidden) and all(_number_in_lines(res.lines, a + k) for a, k, res in hidden)

    goal_sum = goal_numbers and took and own_calc and hidden_calc
    goal_print = goal_numbers and took and own_shown and hidden_shown

    goals = [goal_numbers, goal_sum, goal_print]
    message = None
    if not goal_numbers:
        for var, wanted, word_de, word_en, suggestion in ((adult, adults_n, "Erwachsenen", "adults", "erwachsene"),
                                                           (kids, kids_n, "Kinder", "children", "kinder")):
            if var is None:
                similar = _similar_assigned(ctx, suggestion)
                if similar and similar in run.ns:
                    message = ctx.t(f"Laut Mira sind es {wanted} {word_de}, in {_code(similar)} steht aber {_value_text(ctx, run.var(similar))}.",
                                    f"According to Mira there are {wanted} {word_en}, but {_code(similar)} holds {_value_text(ctx, run.var(similar))}.")
                else:
                    message = ctx.t(f"Lege eine Variable für die {wanted} {word_de} an, z. B. {suggestion} = {wanted}.",
                                    f"Create a variable for the {wanted} {word_en}, e.g. {suggestion} = {wanted}.")
                break
            value = values[var]
            if _is_count(value) and value == wanted:
                continue
            if isinstance(value, str):
                message = ctx.t(f"In {_code(var)} steht der Text {_short(value)}, keine Zahl. Lass die Anführungszeichen weg – mit Texten rechnet Python nicht, "
                                "es hängt sie nur aneinander (\"2\" + \"3\" ergibt \"23\").",
                                f"{_code(var)} holds the text {_short(value)}, not a number. Leave out the quotation marks – Python does not calculate with text, "
                                "it just joins it (\"2\" + \"3\" gives \"23\").")
            elif isinstance(value, float):
                message = ctx.t(f"In {_code(var)} steht {_short(value)}. Menschen zählt man in ganzen Zahlen – schreib {wanted} ohne Komma.",
                                f"{_code(var)} holds {_short(value)}. People are counted in whole numbers – write {wanted} without a decimal point.")
            elif _is_number(value) and value < 0:
                message = ctx.t(f"In {_code(var)} steht {value}. Eine Anzahl von Menschen kann nicht negativ sein.",
                                f"{_code(var)} holds {value}. A number of people cannot be negative.")
            else:
                message = ctx.t(f"Laut Mira ziehen {adults_n} Erwachsene und {kids_n} Kinder ein – in {_code(var)} steht {_value_text(ctx, value)}. Nimm die Zahlen aus dem Auftrag.",
                                f"According to Mira, {adults_n} adults and {kids_n} children move in – {_code(var)} holds {_value_text(ctx, value)}. Use the numbers from the task.")
            break
    elif not goal_sum:
        test_adults, test_kids, first = hidden[0] if hidden else (None, None, None)
        if not took:
            message = ctx.t(f"Der versteckte Test konnte deine Zahlen nicht austauschen. Schreib beide Zahlen in eigene Zeilen: {adult} = {adults_n} und {kids} = {kids_n}.",
                            f"The hidden test could not swap your numbers. Put both numbers on their own lines: {adult} = {adults_n} and {kids} = {kids_n}.")
        elif adult not in used and kids not in used:
            message = ctx.t(f"Du hast die Einwohnerzahl selbst ausgerechnet. Lass Python rechnen: Zähle die Variablen mit + zusammen, z. B. einwohner = {adult} + {kids}.",
                            f"You calculated the number of residents yourself. Let Python do it: add the variables with +, e.g. einwohner = {adult} + {kids}.")
        elif adult not in used or kids not in used:
            message = ctx.t(f"Rechne mit beiden Variablen, {_code(adult)} und {_code(kids)}, statt mit festen Zahlen – dann stimmt das Ergebnis auch für die nächste Familie.",
                            f"Calculate with both variables, {_code(adult)} and {_code(kids)}, instead of fixed numbers – then the result is also right for the next family.")
        elif ast.Add not in ops:
            symbol = "*" if ast.Mult in ops else "-" if ast.Sub in ops else "/" if ast.Div in ops else None
            if symbol:
                message = ctx.t(f"Mit {symbol} rechnest du nicht zusammen. Zum Zusammenzählen brauchst du das Pluszeichen +.",
                                f"{symbol} does not add things up. To add you need the plus sign +.")
            else:
                message = ctx.t("Zum Zusammenzählen brauchst du das Pluszeichen +.",
                                "To add things up you need the plus sign +.")
        elif not own_calc:
            got = run.var(result_var) if result_var else None
            if result_var and "einwohner" == result_var and _is_number(got):
                message = ctx.t(f"`einwohner` enthält {_short(got)}, erwartet ist {adults_n} + {kids_n} = {total_n}. "
                                "Prüfe deine Rechnung – und ob `einwohner` danach noch einmal überschrieben wird.",
                                f"`einwohner` holds {_short(got)}, but {adults_n} + {kids_n} = {total_n} is expected. "
                                "Check your calculation – and whether `einwohner` is overwritten afterwards.")
            else:
                message = ctx.t(f"Dein Programm kommt nicht auf {adults_n} + {kids_n} = {total_n}. Prüfe deine Rechnung.",
                                f"Your program does not get {adults_n} + {kids_n} = {total_n}. Check your calculation.")
        else:
            message = ctx.t(f"Versteckter Test: Mit {test_adults} Erwachsenen und {test_kids} Kindern müssten es {test_adults + test_kids} Einwohner sein, "
                            f"dein Programm zeigt {_lines_text(ctx, first.lines)}. Wird das Ergebnis danach fest überschrieben? Berechne es nur aus den beiden Variablen.",
                            f"Hidden test: with {test_adults} adults and {test_kids} children there should be {test_adults + test_kids} residents, "
                            f"your program shows {_lines_text(ctx, first.lines)}. Is the result overwritten with a fixed value? Calculate it only from the two variables.")
    elif not goal_print:
        name = result_var or "einwohner"
        if not _has_print(ctx):
            message = ctx.t("Gib die Einwohnerzahl jetzt mit print() aus.",
                            "Now print the number of residents with print().")
        elif _prints_word(ctx, name) and not own_shown:
            message = ctx.t(f"Du gibst das Wort »{name}« aus, nicht den Inhalt der Variable. Lass die Anführungszeichen um den Variablennamen weg.",
                            f"You print the word \"{name}\", not the content of the variable. Leave out the quotation marks around the variable name.")
        elif own_shown:
            message = ctx.t(f"Du gibst eine feste Zahl aus. Gib stattdessen die berechnete Einwohnerzahl aus, z. B. print({name}) – dann stimmt die Anzeige auch, wenn andere Familien einziehen.",
                            f"You print a fixed number. Print the calculated number of residents instead, e.g. print({name}) – then the display is also right when other families move in.")
        else:
            message = ctx.t(f"Die Ausgabe zeigt nicht die berechnete Einwohnerzahl ({total_n}). Gib sie mit print() aus – nach der Rechnung, z. B. print({name}).",
                            f"The output does not show the calculated number of residents ({total_n}). Print it with print() – after the calculation, e.g. print({name}).")
    return ctx.result(goals, message)


def _lines_text(ctx, lines):
    lines = [" ".join(str(line).split()) for line in (lines or []) if str(line).strip()]
    if not lines:
        return ctx.t("nichts", "nothing")
    text = " / ".join(lines[:3]) + (" / …" if len(lines) > 3 else "")
    if len(text) > 80:
        text = text[:77] + "…"
    return ctx.t(f"»{text}«", f"“{text}”")


# ---------------------------------------------------------------------------
# Level 4 - Das Materialdepot
# ---------------------------------------------------------------------------

def _close(a, b):
    return abs(a - b) <= 1e-9 * max(1.0, abs(a), abs(b))


def _assigns_long_form(ctx, name):
    """name = name + ... (Langform statt +=)."""
    for node in ctx.assigned(name):
        if isinstance(node, ast.Assign) and isinstance(node.value, ast.BinOp) and isinstance(node.value.op, ast.Add):
            if name in _loaded_names([node.value]):
                return True
    return False


def _bare_addition(ctx, name):
    """Eine Zeile wie `holz + 50`, deren Ergebnis nirgends gespeichert wird."""
    for node in ctx.nodes:
        if isinstance(node, ast.Expr) and isinstance(node.value, ast.BinOp) and isinstance(node.value.op, ast.Add):
            if name in _loaded_names([node.value]):
                return True
    return False


def level_04(ctx):
    """Das Materialdepot: Startbestand (eigene Zahl) in einer Variable, um die Lieferung erhoehen, neuen Bestand ausgeben.

    Namen sind frei (holz/lieferung werden bevorzugt, sonst erkennt der Validator die Variablen an den Zahlen).
    Erhoehen mit += ist das Konzept der Mission; holz = holz + lieferung besteht auch, mit einem Tipp zur Kurzform.
    Versteckte Tests: zwei andere Startbestaende (und, falls vorhanden, eine andere Lieferung) -> der Bestand muss
    jeweils richtig wachsen und die Ausgabe den neuen Wert zeigen. Messpunkt: laeuft die Zeile mit += wirklich?
    """
    run = ctx.run
    start_n = ctx.param("holz", 100)
    delivery_n = ctx.param("lieferung", 50)
    goal_n = start_n + delivery_n
    stock = _pick_var(ctx, "holz", start_n)
    delivery = _pick_var(ctx, "lieferung", delivery_n, exclude=(stock,))
    start = _first_literals(ctx).get(stock, _NOT_LITERAL) if stock else _NOT_LITERAL
    final = run.var(stock) if stock else None
    nodes = ctx.assigned(stock) if stock else []
    plain = [node for node in nodes if isinstance(node, (ast.Assign, ast.AnnAssign))]
    aug = {type(node.op) for node in nodes if isinstance(node, ast.AugAssign)}
    # spaeter mit einer festen Zahl ueberschrieben (holz = 150)?
    overwritten = any(_is_number(_literal(node.value)) for node in plain[1:])

    # Ziel 1: Startbestand dieser Person als Zahl in einer Variable
    goal_start = stock is not None and stock in run.ns and _is_number(start) and start == start_n

    # Versteckte Tests: andere Startbestaende, andere Lieferung (nur wenn es eine Variable dafuer gibt)
    tests = []
    hits = []
    if goal_start:
        cases = [({stock: start_n + 400}, start_n + 400 + delivery_n), ({stock: start_n + 900}, start_n + 900 + delivery_n)]
        if delivery and _same_number(_first_literals(ctx).get(delivery), delivery_n):
            cases.append(({delivery: delivery_n + 7}, start_n + delivery_n + 7))
        for overrides, expected in cases:
            res, _, count = _probe_run(ctx, overrides=overrides, aug_names=(stock,))
            tests.append((overrides, expected, res))
            hits.append(count)
    own_ok = goal_start and _is_number(final) and _close(final, goal_n)
    stock_tests = tests[:2]
    stock_ok = bool(stock_tests) and all(_is_number(r.var(stock)) and _close(r.var(stock), e) for _, e, r in stock_tests)
    delivery_ok = all(_is_number(r.var(stock)) and _close(r.var(stock), e) for _, e, r in tests[2:])
    aug_skipped = ast.Add in aug and any(count == 0 for count in hits)
    aug_used = ast.Add in aug and bool(hits) and all(count > 0 for count in hits)

    # Ziel 2: der Bestand selbst waechst um die Lieferung (auch bei anderen Zahlen)
    goal_add = own_ok and stock_ok and delivery_ok

    # Ziel 3: die Ausgabe zeigt den neuen Bestand, auch in den versteckten Tests
    shown = goal_start and _number_in_lines(run.lines, goal_n)
    hidden_shown = bool(tests) and all(_number_in_lines(r.lines, e) for _, e, r in tests)
    goal_print = goal_add and shown and hidden_shown

    goals = [goal_start, goal_add, goal_print]
    name = stock or "holz"
    message = None
    if not goal_start:
        if stock is None:
            similar = _similar_assigned(ctx, "holz")
            if similar and similar in run.ns:
                message = ctx.t(f"Im Depot liegen {start_n} Einheiten Holz – in {_code(similar)} steht zu Beginn aber {_value_text(ctx, _first_literals(ctx).get(similar, run.var(similar)))}.",
                                f"There are {start_n} units of wood in the depot – but {_code(similar)} starts with {_value_text(ctx, _first_literals(ctx).get(similar, run.var(similar)))}.")
            else:
                message = ctx.t(f"Lege zuerst eine Variable für den Holzbestand an und speichere darin mit = den Startbestand, z. B. holz = {start_n}.",
                                f"First create a variable for the wood stock and use = to store the starting stock, e.g. holz = {start_n}.")
        elif isinstance(start, str) or isinstance(final, str):
            message = ctx.t(f"In {_code(stock)} steht ein Text. Bestände sind Zahlen – schreib {start_n} ohne Anführungszeichen, "
                            "sonst hängt Python die Texte nur aneinander.",
                            f"{_code(stock)} holds text. Stock levels are numbers – write {start_n} without quotation marks, "
                            "otherwise Python just joins the texts together.")
        elif start is _NOT_LITERAL:
            message = ctx.t(f"Schreib den Startbestand als Zahl in die erste Zeile: {stock} = {start_n}.",
                            f"Write the starting stock as a number in the first line: {stock} = {start_n}.")
        else:
            message = ctx.t(f"Im Depot liegen {start_n} Einheiten Holz – bei dir beginnt {_code(stock)} mit {_short(start)}. Nimm die Zahl aus dem Auftrag.",
                            f"There are {start_n} units of wood in the depot – your {_code(stock)} starts with {_short(start)}. Use the number from the task.")
    elif not goal_add:
        elsewhere = [n for n, v in _other_number_vars(run, (stock,)).items() if v == goal_n]
        first_test = stock_tests[0] if stock_tests else None
        if ast.Sub in aug and ast.Add not in aug:
            message = ctx.t("Mit -= ziehst du etwas ab. Die Lieferung kommt aber dazu – nutze +=.",
                            "-= subtracts something. But the delivery is added – use +=.")
        elif ast.Mult in aug and ast.Add not in aug:
            message = ctx.t(f"Mit *= vervielfachst du den Bestand. Die Lieferung kommt dazu – nutze +=, z. B. {stock} += {delivery or delivery_n}.",
                            f"*= multiplies the stock. The delivery is added – use +=, e.g. {stock} += {delivery or delivery_n}.")
        elif aug_skipped:
            message = ctx.t("Deine Zeile mit += wird übersprungen (zumindest bei einem anderen Startbestand) – steht sie in einem if? "
                            "Die Lieferung kommt immer dazu, also muss die Erhöhung bei jedem Programmlauf passieren.",
                            "Your line with += is skipped (at least with a different starting stock) – is it inside an if? "
                            "The delivery always arrives, so the increase has to happen every time the program runs.")
        elif _is_number(final) and _close(final, start_n) and elsewhere:
            message = ctx.t(f"Der Bestand soll in {_code(stock)} selbst steigen. Du speicherst das Ergebnis in {_code(elsewhere[0])} – "
                            f"schreib stattdessen {stock} += {delivery or delivery_n}.",
                            f"The stock in {_code(stock)} itself should go up. You store the result in {_code(elsewhere[0])} – "
                            f"write {stock} += {delivery or delivery_n} instead.")
        elif _is_number(final) and _close(final, start_n):
            if _bare_addition(ctx, stock):
                message = ctx.t(f"Die Zeile mit {stock} + ... rechnet zwar, speichert das Ergebnis aber nirgends – {_code(stock)} bleibt {start_n}. "
                                "Nutze +=, damit der neue Wert in der Variable landet.",
                                f"The line with {stock} + ... calculates, but does not store the result anywhere – {_code(stock)} stays {start_n}. "
                                "Use += so the new value ends up in the variable.")
            else:
                message = ctx.t(f"Erhöhe den Holzbestand jetzt mit += um die Lieferung von {delivery_n}.",
                                f"Now increase the wood stock with += by the delivery of {delivery_n}.")
        elif not own_ok and _is_number(final) and final > start_n and not overwritten:
            message = ctx.t(f"Die Lieferung bringt {delivery_n} Einheiten – bei dir steigt der Bestand um {_short(final - start_n)}.",
                            f"The delivery brings {delivery_n} units – your stock goes up by {_short(final - start_n)}.")
        elif not stock_ok and first_test is not None:
            overrides, expected, res = first_test
            got = res.var(stock)
            test_start = overrides[stock]
            if overwritten:
                message = ctx.t(f"Versteckter Test: Mit einem Startbestand von {test_start} müsste {_code(stock)} am Ende {expected} sein, dein Programm kommt auf {_short(got)}. "
                                "Du überschreibst den Bestand mit einem festen Wert – rechne nicht selbst, erhöhe ihn mit += um die Lieferung.",
                                f"Hidden test: with a starting stock of {test_start}, {_code(stock)} should end up as {expected}, your program gets {_short(got)}. "
                                "You overwrite the stock with a fixed value – don't calculate it yourself, increase it with += by the delivery.")
            else:
                message = ctx.t(f"Versteckter Test: Mit einem Startbestand von {test_start} müsste {_code(stock)} am Ende {expected} sein, dein Programm kommt auf {_short(got)}. "
                                "Am Ende muss der Bestand der Startbestand plus die Lieferung sein.",
                                f"Hidden test: with a starting stock of {test_start}, {_code(stock)} should end up as {expected}, your program gets {_short(got)}. "
                                "In the end the stock must be the starting stock plus the delivery.")
        elif not delivery_ok:
            message = ctx.t(f"Du hast die Lieferung in {_code(delivery)} gespeichert, rechnest aber mit einer festen Zahl. Erhöhe den Bestand um die Variable: {stock} += {delivery}.",
                            f"You stored the delivery in {_code(delivery)}, but calculate with a fixed number. Increase the stock by the variable: {stock} += {delivery}.")
        else:
            message = ctx.t(f"Am Ende muss {_code(stock)} {start_n} + {delivery_n} = {goal_n} sein, bei dir ist es {_short(final)}.",
                            f"In the end {_code(stock)} must be {start_n} + {delivery_n} = {goal_n}, yours is {_short(final)}.")
    elif not goal_print:
        if not _has_print(ctx):
            message = ctx.t("Gib den neuen Holzbestand jetzt mit print() aus.",
                            "Now print the new wood stock with print().")
        elif _prints_word(ctx, name) and not shown:
            message = ctx.t(f"Du gibst das Wort »{name}« aus, nicht den Inhalt der Variable. Lass die Anführungszeichen um den Variablennamen weg.",
                            f"You print the word \"{name}\", not the content of the variable. Leave out the quotation marks around the variable name.")
        elif shown:
            message = ctx.t(f"Du gibst eine fertige Zahl aus. Gib stattdessen die Variable aus, print({name}) – dann stimmt die Anzeige auch nach der nächsten Lieferung.",
                            f"You print a fixed number. Print the variable instead, print({name}) – then the display is also right after the next delivery.")
        elif _number_in_lines(run.lines, start_n):
            message = ctx.t(f"Die Ausgabe zeigt noch den alten Bestand ({start_n}). Steht print() nach der Erhöhung?",
                            f"The output still shows the old stock ({start_n}). Is print() placed after the increase?")
        else:
            message = ctx.t(f"Die Ausgabe zeigt nicht den neuen Bestand ({goal_n}). Gib die Variable mit print({name}) aus.",
                            f"The output does not show the new stock ({goal_n}). Print the variable with print({name}).")
    elif not aug_used:
        message = ctx.t(f"Geschafft. Die Kurzform dafür ist {stock} += {delivery or delivery_n} – sie macht dasselbe und ist schneller geschrieben.",
                        f"Done. The short form is {stock} += {delivery or delivery_n} – it does the same and is quicker to write.")
    return ctx.result(goals, message)
