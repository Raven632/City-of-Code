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
    - bei `name += wert` (name in aug_names) wird wert zu __coc_hit(wert): zaehlt, ob die Zeile wirklich laeuft.
    So fallen print() oder += in Zweigen auf, die nie ausgefuehrt werden (z. B. if False:).
    """

    def __init__(self, aug_names=()):
        self.aug_names = set(aug_names)

    def visit_Name(self, node):
        if node.id == "print" and isinstance(node.ctx, ast.Load):
            return ast.copy_location(ast.Name(id="__coc_print", ctx=ast.Load()), node)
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
    real_print = print

    def spy(*args, **kwargs):
        calls.append(args)
        return real_print(*args, **kwargs)

    def hit(value):
        hits.append(value)
        return value

    values = dict(overrides or {})
    values.update({"__coc_print": spy, "__coc_hit": hit})
    result = engine.execute(tree, overrides=values, lang=ctx.lang)
    if result.error:
        raise engine.TestCrash(result.error)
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
    number_printed = any(_is_number(arg) for args in calls for arg in args)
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
        message = ctx.t("Gib ein Alter als Zahl aus, z. B. print(17) – Zahlen schreibt man ohne Anführungszeichen.",
                        "Print an age as a number, e.g. print(17) – numbers are written without quotation marks.")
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
# Level 2 - Der Name der Stadt
# ---------------------------------------------------------------------------

CITY_NAME_MAX = 40


def _short(value):
    """Wert fuer eine Meldung: Texte in doppelten Anfuehrungszeichen, lange Werte gekuerzt."""
    text = '"' + value + '"' if isinstance(value, str) else repr(value)
    return text if len(text) <= 40 else text[:37] + "..."


def level_02(ctx):
    """Der Name der Stadt: stadtname = "<Text>" (1-40 Zeichen) und Ausgabe ueber die Variable.

    Versteckter Test: derselbe Code mit einem anderen Stadtnamen muss den neuen Namen ausgeben.
    data = {"city_name": <Name ohne Leerzeichen am Rand>} fuer das Ortsschild.
    """
    run = ctx.run
    defined = "stadtname" in _assigned_names(ctx) and "stadtname" in run.ns  # auch stadtname, motto = ...
    value = run.var("stadtname")
    name = value.strip() if isinstance(value, str) else ""

    # Ziel 1: Variable stadtname angelegt
    goal_var = defined
    # Ziel 2: ein Text mit 1-40 Zeichen in einer Zeile
    goal_text = (defined and isinstance(value, str) and 0 < len(name) <= CITY_NAME_MAX
                 and not any(ch in name for ch in "\r\n\t"))
    # Ziel 3: die Ausgabe zeigt den gespeicherten Namen, die Variable wird dafuer gelesen,
    #         und im versteckten Test (anderer Stadtname) erscheint der neue Name (fest eingetragener Text faellt auf)
    reads_var = ctx.uses_name("stadtname")
    shown = goal_text and name.casefold() in run.text.casefold()
    hidden_ok = False
    if goal_text:
        test_name = "Testhausen" if name != "Testhausen" else "Probstadt"
        hidden = ctx.run_with(overrides={"stadtname": test_name})
        final = hidden.var("stadtname")
        hidden_ok = isinstance(final, str) and final.strip() != "" and final.strip().casefold() in hidden.text.casefold()
        if final == value:
            # Der Test-Name kam nicht an (Zuweisung z. B. in einem if-Block oder als a, b = ...):
            # dann muss stadtname wenigstens in print() stehen, ein fest eingetippter Name reicht nicht.
            hidden_ok = hidden_ok and _prints_name(ctx, "stadtname")
    goal_print = shown and hidden_ok and reads_var

    goals = [goal_var, goal_text, goal_print]
    message = None
    if not goal_var:
        similar = _similar_assigned(ctx, "stadtname")
        if similar:
            message = _typo_message(ctx, similar, "stadtname")
        else:
            message = ctx.t("Lege die Variable stadtname an: Links steht der Name der Variable, nach dem = folgt der Name deiner Stadt.",
                            "Create the variable stadtname: the variable name goes on the left, your city's name follows after the =.")
    elif not goal_text:
        if not isinstance(value, str):
            message = ctx.t(f"In stadtname steht gerade {_short(value)} – das ist kein Text. Ein Name ist ein Text (String) und steht in Anführungszeichen.",
                            f"stadtname currently holds {_short(value)} – that is not text. A name is text (a string) and goes inside quotation marks.")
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
        elif _prints_word(ctx, "stadtname") and not shown:
            message = ctx.t("Du gibst das Wort »stadtname« aus, nicht den Inhalt der Variable. Lass die Anführungszeichen um den Variablennamen weg.",
                            "You print the word \"stadtname\", not the content of the variable. Leave out the quotation marks around the variable name.")
        elif not shown:
            if _prints_name(ctx, "stadtname"):
                message = ctx.t("Die Ausgabe zeigt nicht den ganzen Namen, der in stadtname gespeichert ist. Gib die Variable vollständig aus – und zwar nach der Zuweisung.",
                                "The output does not show the whole name stored in stadtname. Print the complete variable – after the assignment.")
            else:
                message = ctx.t("Gib den Inhalt der Variable stadtname mit print() aus: Ihr Name gehört ohne Anführungszeichen in die Klammern.",
                                "Print the content of the variable stadtname with print(): its name goes inside the parentheses without quotation marks.")
        elif not reads_var or (not hidden_ok and not _prints_name(ctx, "stadtname")):
            message = ctx.t("Du schreibst den Namen direkt in print(). Nutze stattdessen die Variable: Ihr Name gehört ohne Anführungszeichen in die Klammern.",
                            "You write the name directly into print(). Use the variable instead: its name goes inside the parentheses without quotation marks.")
        else:
            message = ctx.t("Versteckter Test: Mit einem anderen Stadtnamen erscheint nicht der neue Name. Gib die Variable stadtname aus, keinen festen Text.",
                            "Hidden test: with a different city name, the new name does not appear. Print the variable stadtname, not a fixed text.")
    data = {"city_name": name} if goal_text else None
    return ctx.result(goals, message, data)


# ---------------------------------------------------------------------------
# Level 3 - Die ersten Bewohner
# ---------------------------------------------------------------------------

def level_03(ctx):
    """Die ersten Bewohner: erwachsene/kinder als ganze Zahlen, einwohner = erwachsene + kinder, print(einwohner).

    Konzept: einwohner wird mit + aus beiden Variablen berechnet (AST).
    Versteckter Test: andere Zahlen fuer erwachsene und kinder -> einwohner und Ausgabe muessen mitwachsen.
    """
    run = ctx.run
    parts = ("erwachsene", "kinder")
    values = {n: run.var(n) for n in parts}
    assigned = _assigned_names(ctx)  # auch erwachsene, kinder = 2, 2
    defined = {n: n in assigned and n in run.ns for n in parts}

    # Ziel 1: zwei ganze Zahlen (ohne Anfuehrungszeichen)
    goal_numbers = all(defined[n] and _is_count(values[n]) for n in parts)

    # Ziel 2: einwohner mit + aus beiden Variablen berechnet
    total_nodes = ctx.assigned("einwohner")
    total_defined = bool(total_nodes) and "einwohner" in run.ns
    total = run.var("einwohner")
    rhs = _value_nodes(total_nodes)
    used = _loaded_names(rhs)
    has_add = (any(isinstance(sub, ast.BinOp) and isinstance(sub.op, ast.Add) for value in rhs for sub in ast.walk(value))
               or any(isinstance(node, ast.AugAssign) and isinstance(node.op, ast.Add) for node in total_nodes))
    uses_parts = all(n in used for n in parts)
    structure = total_defined and has_add and uses_parts
    expected = values["erwachsene"] + values["kinder"] if goal_numbers else None
    own_ok = goal_numbers and structure and _is_count(total) and total == expected

    test = {"erwachsene": 7, "kinder": 5}
    if goal_numbers and (values["erwachsene"], values["kinder"]) == (7, 5):
        test = {"erwachsene": 3, "kinder": 9}
    hidden = None
    hidden_total = None
    hidden_sum_ok = False
    hidden_changed = False
    if goal_numbers and total_defined:
        hidden = ctx.run_with(overrides=test)
        h_adults, h_kids, hidden_total = hidden.var("erwachsene"), hidden.var("kinder"), hidden.var("einwohner")
        hidden_sum_ok = _is_count(h_adults) and _is_count(h_kids) and _is_count(hidden_total) and hidden_total == h_adults + h_kids
        # Kamen die Testzahlen an? (bei erwachsene, kinder = 2, 2 oder erwachsene = kinder = 2 nicht)
        hidden_changed = (h_adults, h_kids) != (values["erwachsene"], values["kinder"])
    goal_sum = own_ok and hidden_sum_ok

    # Ziel 3: die Ausgabe zeigt den Wert von einwohner (die Variable wird dafuer gelesen),
    #         im versteckten Test die neue Zahl (fest ausgegebene 4 faellt auf)
    uses_var = _prints_name(ctx, "einwohner")
    reads_var = ctx.uses_name("einwohner")
    shown = total_defined and _number_in_lines(run.lines, total)
    hidden_shown = hidden is not None and _number_in_lines(hidden.lines, hidden_total)
    if not hidden_changed:
        # ohne wirksamen versteckten Test muss einwohner wenigstens in print() stehen (print(4) reicht nicht)
        hidden_shown = hidden_shown and uses_var
    goal_print = shown and hidden_shown and reads_var

    goals = [goal_numbers, goal_sum, goal_print]
    message = None
    if not goal_numbers:
        missing = [n for n in parts if not defined[n]]
        if missing:
            similar = _similar_assigned(ctx, missing[0])
            if similar:
                message = _typo_message(ctx, similar, missing[0])
            else:
                message = ctx.t("Lege die Variablen erwachsene und kinder an und speichere darin, wie viele Erwachsene und Kinder einziehen.",
                                "Create the variables erwachsene and kinder and store how many adults and children move in.")
        else:
            bad = next(n for n in parts if not _is_count(values[n]))
            value = values[bad]
            if isinstance(value, str):
                message = ctx.t(f"In {bad} steht der Text {_short(value)}, keine Zahl. Lass die Anführungszeichen weg – mit Texten rechnet Python nicht, "
                                "es hängt sie nur aneinander (\"2\" + \"2\" ergibt \"22\").",
                                f"{bad} holds the text {_short(value)}, not a number. Leave out the quotation marks – Python does not calculate with text, "
                                "it just joins it (\"2\" + \"2\" gives \"22\").")
            elif isinstance(value, float):
                message = ctx.t(f"In {bad} steht {_short(value)}. Menschen zählt man in ganzen Zahlen – schreib die Zahl ohne Komma, z. B. 2.",
                                f"{bad} holds {_short(value)}. People are counted in whole numbers – write the number without a decimal point, e.g. 2.")
            elif _is_number(value) and value < 0:
                message = ctx.t(f"In {bad} steht {value}. Eine Anzahl von Menschen kann nicht negativ sein.",
                                f"{bad} holds {value}. A number of people cannot be negative.")
            else:
                message = ctx.t(f"In {bad} muss eine ganze Zahl stehen, z. B. 2.",
                                f"{bad} has to hold a whole number, e.g. 2.")
    elif not goal_sum:
        if not total_defined:
            similar = _similar_assigned(ctx, "einwohner")
            if similar:
                message = _typo_message(ctx, similar, "einwohner")
            else:
                message = ctx.t("Lege die Variable einwohner an und lass Python darin die Erwachsenen und die Kinder zusammenzählen.",
                                "Create the variable einwohner and let Python add up the adults and the children in it.")
        elif not (used & set(parts)):
            message = ctx.t("Du hast die Einwohnerzahl selbst ausgerechnet. Lass Python rechnen: Zähle die Variablen erwachsene und kinder mit + zusammen.",
                            "You calculated the number of residents yourself. Let Python do it: add the variables erwachsene and kinder with +.")
        elif not uses_parts:
            message = ctx.t("Rechne mit beiden Variablen, erwachsene und kinder, statt mit festen Zahlen – dann stimmt das Ergebnis auch für die nächste Familie.",
                            "Calculate with both variables, erwachsene and kinder, instead of fixed numbers – then the result is also right for the next family.")
        elif not has_add:
            message = ctx.t("Zum Zusammenzählen brauchst du das Pluszeichen +.",
                            "To add things up you need the plus sign +.")
        elif not own_ok:
            message = ctx.t(f"einwohner enthält {_short(total)}, erwartet ist erwachsene + kinder = {expected}. "
                            "Prüfe deine Rechnung – und ob einwohner danach noch einmal überschrieben wird.",
                            f"einwohner holds {_short(total)}, but erwachsene + kinder = {expected} is expected. "
                            "Check your calculation – and whether einwohner is overwritten afterwards.")
        else:
            message = ctx.t(f"Versteckter Test: Mit {test['erwachsene']} Erwachsenen und {test['kinder']} Kindern stimmt einwohner nicht mehr. "
                            "Berechne einwohner nur aus den Variablen erwachsene und kinder.",
                            f"Hidden test: with {test['erwachsene']} adults and {test['kinder']} children, einwohner is no longer right. "
                            "Calculate einwohner only from the variables erwachsene and kinder.")
    elif not goal_print:
        if not _has_print(ctx):
            message = ctx.t("Gib die Einwohnerzahl jetzt mit print() aus.",
                            "Now print the number of residents with print().")
        elif _prints_word(ctx, "einwohner") and not shown:
            message = ctx.t("Du gibst das Wort »einwohner« aus, nicht den Inhalt der Variable. Lass die Anführungszeichen um den Variablennamen weg.",
                            "You print the word \"einwohner\", not the content of the variable. Leave out the quotation marks around the variable name.")
        elif not uses_var and _prints_number_literal(ctx) and not (shown and hidden_shown):
            message = ctx.t("Du gibst eine fertige Zahl aus. Gib stattdessen die Variable einwohner aus – dann stimmt die Anzeige auch, wenn eine andere Familie einzieht.",
                            "You print a fixed number. Print the variable einwohner instead – then the display is also right when another family moves in.")
        elif not reads_var or (not shown and not uses_var):
            message = ctx.t("Gib die Variable einwohner mit print() aus.",
                            "Print the variable einwohner with print().")
        elif not shown:
            message = ctx.t("Die Ausgabe zeigt nicht die berechnete Einwohnerzahl. Steht print() nach der Rechnung?",
                            "The output does not show the calculated number of residents. Is print() placed after the calculation?")
        else:
            message = ctx.t("Versteckter Test: Mit anderen Zahlen zeigt die Ausgabe nicht die neue Einwohnerzahl. Gib die Variable einwohner aus, keine feste Zahl.",
                            "Hidden test: with other numbers the output does not show the new number of residents. Print the variable einwohner, not a fixed number.")
    return ctx.result(goals, message)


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
    """Das Materialdepot: holz = <Startbestand>, holz += <Lieferung>, print(holz).

    Konzept: holz wird mit = angelegt und mit += erhoeht (AST).
    Versteckte Tests: zwei andere Startbestaende -> holz muss jeweils um dieselbe positive Lieferung wachsen
    und die Ausgabe den neuen Bestand zeigen (fest eingetragene 150 fallen auf).
    """
    run = ctx.run
    nodes = ctx.assigned("holz")
    plain = [node for node in nodes if isinstance(node, (ast.Assign, ast.AnnAssign))]
    aug_add = [node for node in nodes if isinstance(node, ast.AugAssign) and isinstance(node.op, ast.Add)]
    aug_sub = [node for node in nodes if isinstance(node, ast.AugAssign) and isinstance(node.op, ast.Sub)]
    defined = bool(plain) and "holz" in run.ns
    final = run.var("holz")

    # Ziel 1: holz mit = als Zahl angelegt
    goal_start = defined and _is_number(final)

    # Versteckte Tests: anderer Startbestand (mit Messpunkt: laeuft die Zeile mit += wirklich?)
    hidden = []
    aug_hits = []
    if goal_start:
        for start in (1000, 2000):
            res, _, hits = _probe_run(ctx, overrides={"holz": start}, aug_names=("holz",))
            hidden.append((start, res))
            aug_hits.append(hits)
    aug_runs = bool(aug_hits) and all(hits > 0 for hits in aug_hits)
    increments = [r.var("holz") - start if _is_number(r.var("holz")) else None for start, r in hidden]
    consistent = len(increments) == 2 and None not in increments and _close(increments[0], increments[1])
    delivery = increments[0] if consistent else None

    # Ziel 2: mit += um eine positive Lieferung erhoeht (das += wird auch wirklich ausgefuehrt)
    goal_add = goal_start and bool(aug_add) and aug_runs and consistent and delivery > 0

    # Ziel 3: die Ausgabe zeigt den neuen Bestand (die Variable wird dafuer gelesen),
    #         in den versteckten Tests jeweils den neuen Wert (fest ausgegebene 150 faellt auf)
    uses_var = _prints_name(ctx, "holz")
    reads_var = ctx.uses_name("holz")
    shown = goal_start and _number_in_lines(run.lines, final)
    hidden_shown = len(hidden) == 2 and all(_number_in_lines(r.lines, r.var("holz")) for _, r in hidden)
    goal_print = shown and hidden_shown and reads_var

    goals = [goal_start, goal_add, goal_print]
    message = None
    if not goal_start:
        if not defined:
            similar = _similar_assigned(ctx, "holz")
            if similar:
                message = _typo_message(ctx, similar, "holz")
            else:
                message = ctx.t("Lege zuerst die Variable holz an und speichere darin mit = den Startbestand von 100.",
                                "First create the variable holz and use = to store the starting stock of 100.")
        elif isinstance(final, str):
            message = ctx.t(f"In holz steht gerade ein Text ({_short(final)}). Bestände sind Zahlen – schreib sie ohne Anführungszeichen, "
                            "sonst hängt Python die Texte nur aneinander.",
                            f"holz currently holds text ({_short(final)}). Stock levels are numbers – write them without quotation marks, "
                            "otherwise Python just joins the texts together.")
        else:
            message = ctx.t(f"In holz muss eine Zahl stehen, gerade ist es {_short(final)}.",
                            f"holz has to hold a number, right now it is {_short(final)}.")
    elif not goal_add:
        if not aug_add:
            if aug_sub:
                message = ctx.t("Mit -= ziehst du etwas ab. Die Lieferung kommt aber dazu – nutze +=.",
                                "-= subtracts something. But the delivery is added – use +=.")
            elif _assigns_long_form(ctx, "holz"):
                message = ctx.t("holz = holz + ... funktioniert, ist aber die Langform. In dieser Mission lernst du die Kurzform: Schreib die Erhöhung mit +=.",
                                "holz = holz + ... works, but it is the long form. In this mission you learn the short form: write the increase with +=.")
            elif _bare_addition(ctx, "holz"):
                message = ctx.t("Die Zeile mit holz + ... rechnet zwar, speichert das Ergebnis aber nirgends – holz bleibt unverändert. "
                                "Nutze +=, damit der neue Wert in holz landet.",
                                "The line with holz + ... calculates, but does not store the result anywhere – holz stays the same. "
                                "Use += so the new value ends up in holz.")
            elif len(plain) > 1:
                message = ctx.t("Du hast holz mit einem neuen festen Wert überschrieben. Rechne nicht selbst: Erhöhe den Bestand mit += um die Lieferung.",
                                "You overwrote holz with a new fixed value. Don't calculate it yourself: increase the stock with += by the delivery.")
            else:
                message = ctx.t("Erhöhe den Holzbestand jetzt mit += um die Lieferung von 50.",
                                "Now increase the wood stock with += by the delivery of 50.")
        elif not aug_runs:
            message = ctx.t("Deine Zeile mit += wird übersprungen (zumindest bei einem anderen Startbestand) – steht sie in einem if? "
                            "Die Lieferung kommt immer dazu, also muss die Erhöhung bei jedem Programmlauf passieren.",
                            "Your line with += is skipped (at least with a different starting stock) – is it inside an if? "
                            "The delivery always arrives, so the increase has to happen every time the program runs.")
        elif not consistent:
            message = ctx.t("Versteckter Test: Mit einem anderen Startbestand stimmt das Ergebnis nicht. Am Ende muss holz der Startbestand plus die Lieferung sein. "
                            "Verändert eine spätere Zeile holz noch einmal, zum Beispiel mit einem festen Wert?",
                            "Hidden test: with a different starting stock the result is wrong. In the end holz must be the starting stock plus the delivery. "
                            "Does a later line change holz again, for example to a fixed value?")
        else:
            message = ctx.t("Die Lieferung soll den Bestand erhöhen: Hinter += muss eine positive Menge stehen (die Lieferung bringt 50).",
                            "The delivery should increase the stock: += needs a positive amount (the delivery brings 50).")
    elif not goal_print:
        if not _has_print(ctx):
            message = ctx.t("Gib den neuen Holzbestand jetzt mit print() aus.",
                            "Now print the new wood stock with print().")
        elif _prints_word(ctx, "holz") and not shown:
            message = ctx.t("Du gibst das Wort »holz« aus, nicht den Inhalt der Variable. Lass die Anführungszeichen um den Variablennamen weg.",
                            "You print the word \"holz\", not the content of the variable. Leave out the quotation marks around the variable name.")
        elif not uses_var and _prints_number_literal(ctx) and not (shown and hidden_shown):
            message = ctx.t("Du gibst eine fertige Zahl aus. Gib stattdessen die Variable holz aus – dann stimmt die Anzeige auch nach der nächsten Lieferung.",
                            "You print a fixed number. Print the variable holz instead – then the display is also right after the next delivery.")
        elif not reads_var or (not shown and not uses_var):
            message = ctx.t("Gib die Variable holz mit print() aus.",
                            "Print the variable holz with print().")
        elif not shown:
            message = ctx.t("Die Ausgabe zeigt nicht den neuen Bestand. Steht print() nach dem += ?",
                            "The output does not show the new stock. Is print() placed after the += ?")
        else:
            message = ctx.t("Versteckter Test: Mit einem anderen Startbestand zeigt die Ausgabe nicht den neuen Wert. Gib die Variable holz aus, keine feste Zahl.",
                            "Hidden test: with a different starting stock the output does not show the new value. Print the variable holz, not a fixed number.")
    return ctx.result(goals, message)
