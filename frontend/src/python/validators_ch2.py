"""Kapitel II - Die Stadt erwacht (Level 5-10): input(), int(), float(), f-Strings, if/elif/else, and/or/not.

Jeder Validator prueft (Production Master, Abschnitt 45):
  - Konzept per AST (z. B. int(input()), f-String, if/else, and/not, elif/or),
  - Verhalten mit versteckten Tests: andere Eingaben (run_with(inputs=...)) bzw. andere Variablenwerte
    (run_with(overrides=...)). Fest eingetippte Ergebnisse fallen dadurch durch.
Abstuerze in versteckten Tests werden hier abgefangen, damit die Zielliste sichtbar bleibt.
"""

import ast
import copy
import difflib
import re
import sys

NUMBER = re.compile(r"-?\d+(?:\.\d+)?")
NO_INPUT = ("Diese Mission braucht kein input() – die Werte stehen schon in den Variablen.",
            "This mission needs no input() – the values are already stored in the variables.")
UMLAUTS = str.maketrans({"ä": "ae", "ö": "oe", "ü": "ue", "Ä": "Ae", "Ö": "Oe", "Ü": "Ue", "ß": "ss"})


# ---------------------------------------------------------------------------
# Hilfsfunktionen
# ---------------------------------------------------------------------------

def _norm(text):
    """Vergleichsform einer Ausgabezeile: Gross/klein, Umlaut-Schreibweise (ö/oe), Satzzeichen und Leerzeichen egal."""
    text = str(text).translate(UMLAUTS).casefold()
    text = re.sub(r"[.,!?;:]", " ", text)
    return " ".join(text.split())


def _squash(text):
    """Leerzeichen am Rand entfernen, mehrere Leerzeichen innen zu einem zusammenfassen."""
    return " ".join(str(text).split())


def _is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _quote(ctx, text):
    return ctx.t(f"»{text}«", f"“{text}”")


def _shown(ctx, lines):
    """Kurzfassung der Ausgabe eines Tests fuer die Rueckmeldung."""
    lines = [_squash(line) for line in (lines or []) if str(line).strip()]
    if not lines:
        return ctx.t("nichts", "nothing")
    text = " / ".join(lines[:3])
    if len(lines) > 3:
        text += " / …"
    if len(text) > 90:
        text = text[:87] + "…"
    return _quote(ctx, text)


def _hidden(ctx, inputs=None, overrides=None):
    """Versteckter Test. Liefert (Result, None) oder (None, Fehler-dict), stuerzt selbst nie ab."""
    try:
        return ctx.run_with(inputs=inputs, overrides=overrides), None
    except Exception as exc:  # noqa: BLE001 - TestCrash aus engine.py
        error = getattr(exc, "error", None)
        if isinstance(error, dict):
            return None, error
        return None, {"type": type(exc).__name__, "title": ctx.t("Fehler", "Error"), "text": str(exc)}


def _crash_message(ctx, what_de, what_en, error, asks=None):
    """Rueckmeldung fuer einen Absturz im versteckten Test. asks = (de, en): Satz, welche Eingaben die Mission vorsieht."""
    if error.get("type") == "NoMoreInput" and asks:
        return ctx.t(f"Dein Programm ruft input() öfter auf, als die Aufgabe vorsieht. {asks[0]}",
                     f"Your program calls input() more often than the task intends. {asks[1]}")
    text = f"{error.get('title', '')}. {error.get('text', '')}".strip()
    return ctx.t(f"Bei einem versteckten Test {what_de} ist dein Programm abgestürzt: {text}",
                 f"Your program crashed in a hidden test {what_en}: {text}")


def _call_name(node):
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
        return node.func.id
    return None


def _contains_input(node):
    return any(_call_name(child) == "input" for child in ast.walk(node))


def _input_names(ctx):
    """Variablen, denen (direkt oder umgewandelt) eine Eingabe zugewiesen wird."""
    names = set()
    for node in ctx.nodes:
        if isinstance(node, ast.Assign) and _contains_input(node.value):
            names.update(target.id for target in node.targets if isinstance(target, ast.Name))
    return names


def _converted(ctx, func):
    """Wie oft wird func (int/float) auf eine Eingabe angewendet: int(input(...)) oder int(name) mit name = input(...)."""
    names = _input_names(ctx)
    total = 0
    for node in ctx.nodes:
        if _call_name(node) == func and node.args:
            arg = node.args[0]
            if _contains_input(arg) or (isinstance(arg, ast.Name) and arg.id in names):
                total += 1
    return total


def _fstrings(ctx):
    """f-Strings mit mindestens einem eingesetzten Wert {…}."""
    return [node for node in ctx.nodes
            if isinstance(node, ast.JoinedStr) and any(isinstance(v, ast.FormattedValue) for v in node.values)]


def _forgot_f(ctx):
    """Ein normaler Text mit { } – typischer Fehler: das f vor dem f-String fehlt."""
    fstring_parts = set()
    for node in ctx.nodes:
        if isinstance(node, ast.JoinedStr):
            fstring_parts.update(id(child) for child in ast.walk(node))
    return any(isinstance(node, ast.Constant) and isinstance(node.value, str) and id(node) not in fstring_parts
               and re.search(r"\{[^{}]+\}", node.value) for node in ctx.nodes)


def _has_boolop(ctx, op):
    return any(isinstance(node, ast.BoolOp) and isinstance(node.op, op) for node in ctx.nodes)


def _has_not(ctx):
    return any(isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.Not) for node in ctx.nodes)


def _numbers(text):
    values = []
    for token in NUMBER.findall(str(text)):
        try:
            values.append(float(token))
        except (ValueError, OverflowError):
            pass
    return values


def _close(token, expected):
    """Passt die ausgegebene Zahl zum erwarteten Wert, gerundet auf so viele Nachkommastellen, wie sie selbst hat?"""
    try:
        value = float(token)
    except (ValueError, OverflowError):
        return False
    decimals = len(token.split(".")[1]) if "." in token else 0
    return abs(value - expected) <= 0.5 * 10 ** -decimals + 1e-9


def _shows_value(text, expected):
    return any(_close(token, expected) for token in NUMBER.findall(str(text)))


def _misspelled(ctx, lines, options):
    """Rueckmeldung, wenn eine Ausgabezeile einer erwarteten Meldung nur aehnlich ist (Tippfehler), sonst None."""
    targets = {_norm(option): option for option in options}
    for line in lines:
        norm = _norm(line)
        if not norm or norm in targets:
            continue
        for target, option in targets.items():
            if difflib.SequenceMatcher(None, norm, target).ratio() >= 0.75:
                return ctx.t(f"Achte auf die genaue Schreibweise: Dein Programm gibt {_quote(ctx, _squash(line))} aus, erwartet wird {_quote(ctx, option)}.",
                             f"Watch the exact spelling: your program prints {_quote(ctx, _squash(line))}, expected is {_quote(ctx, option)}.")
    return None


def _found(lines, options):
    """Welche der moeglichen Meldungen erscheinen als eigene Ausgabezeile?"""
    normalized = {_norm(line) for line in lines}
    return [option for option in options if _norm(option) in normalized]


def _variables_message(ctx, names, tester_de, tester_en):
    """Rueckmeldung, wenn eine vorgegebene Variable fehlt oder nicht geprueft wird (sonst None)."""
    for name in names:
        if not ctx.assigned(name):
            joined = " und ".join(names)
            joined_en = " and ".join(names)
            return ctx.t(f"Lass die Variablen {joined} im Code stehen und prüfe genau diese – {tester_de} testet dein Programm mit anderen Werten.",
                         f"Keep the variables {joined_en} in your code and check exactly those – {tester_en} tests your program with other values.")
    for name in names:
        if not ctx.uses_name(name):
            quoted = any(isinstance(node, ast.Constant) and node.value == name for node in ctx.nodes)
            if quoted:
                return ctx.t(f'In Anführungszeichen ist "{name}" nur ein Text, keine Variable – und ein Text gilt in einer Bedingung immer als True. Schreibe {name} ohne Anführungszeichen.',
                             f'In quotation marks "{name}" is just text, not a variable – and text always counts as True in a condition. Write {name} without quotation marks.')
            return ctx.t(f"Du legst die Variable {name} an, prüfst sie aber nirgends. Baue sie in deine Bedingung ein.",
                         f"You create the variable {name} but never check it. Use it in your condition.")
    return None


def _first_message(goals, messages):
    for goal, message in zip(goals, messages):
        if not goal:
            return message
    return None


# ---------------------------------------------------------------------------
# Level 5 – Energieversorgung: input(), int(), Rechnen, f-String
# ---------------------------------------------------------------------------

L5_LINE = re.compile(r"^verbrauch\s*:\s*(-?\d+(?:\.\d+)?)\s*wh\s*[.!]?$", re.IGNORECASE)


class _FText(str):
    """Text aus einem f-String. Bleibt beim Verketten mit + markiert (nur im versteckten Test von Level 5)."""

    def __add__(self, other):
        joined = str.__add__(self, other)
        return joined if joined is NotImplemented else _FText(joined)

    def __radd__(self, other):
        return _FText(other + str(self)) if isinstance(other, str) else NotImplemented


class _L5Probe(ast.NodeTransformer):
    """Messpunkte fuer Level 5: print(...) -> __coc_print(...), jeder f-String f"..." -> __coc_f(f"...").

    So laesst sich pruefen, ob die Zeile "Verbrauch: … Wh" wirklich von einem f-String kommt,
    und nicht etwa ein f-String an anderer Stelle (oder in einem toten Zweig) steht.
    """

    def visit_Name(self, node):
        if node.id == "print" and isinstance(node.ctx, ast.Load):
            return ast.copy_location(ast.Name(id="__coc_print", ctx=ast.Load()), node)
        return node

    def visit_JoinedStr(self, node):
        # nur die eingesetzten Werte besuchen, Formatangaben wie {x:.2f} bleiben unveraendert
        for part in node.values:
            if isinstance(part, ast.FormattedValue):
                part.value = self.visit(part.value)
        if not any(isinstance(part, ast.FormattedValue) for part in node.values):
            return node
        call = ast.Call(func=ast.Name(id="__coc_f", ctx=ast.Load()), args=[node], keywords=[])
        return ast.copy_location(call, node)


def _l5_probe_run(ctx, inputs):
    """Versteckter Test mit Messpunkten.

    Liefert (Result, [(Ausgabezeile, enthaelt_f_string_text)], None) oder bei einem Absturz (None, None, Fehler).
    Eine Zeile gilt als f-String-Zeile, wenn ein Teil davon von einem print() mit f-String-Argument stammt
    (auch bei print(..., end=...) oder wenn eine Zeile aus mehreren print() entsteht).
    """
    engine = sys.modules[type(ctx).__module__]
    tree = _L5Probe().visit(copy.deepcopy(ctx.tree))
    ast.fix_missing_locations(tree)
    segments = []
    real_print = print

    def spy(*args, **kwargs):
        sep, end = kwargs.get("sep"), kwargs.get("end")
        text = (" " if sep is None else str(sep)).join(str(arg) for arg in args) + ("\n" if end is None else str(end))
        segments.append((text, any(isinstance(arg, _FText) for arg in args)))
        return real_print(*args, **kwargs)

    result = engine.execute(tree, inputs=inputs, overrides={"__coc_print": spy, "__coc_f": _FText}, lang=ctx.lang)
    if result.error:
        return None, None, result.error
    lines = []
    current, flagged = "", False
    for text, is_f in segments:
        for index, part in enumerate(text.split("\n")):
            if index:
                lines.append((current, flagged))
                current, flagged = "", False
            current += part
            flagged = flagged or (is_f and part != "")
    if current:
        lines.append((current, flagged))
    return result, lines, None


def _l5_input_names(ctx):
    """Variablen, die (auch ueber Zwischenvariablen) aus einer Eingabe stammen: e = input(), s = e -> {e, s}."""
    names = _input_names(ctx)
    changed = True
    while changed:
        changed = False
        for node in ctx.nodes:
            if isinstance(node, ast.Assign) and any(isinstance(sub, ast.Name) and sub.id in names for sub in ast.walk(node.value)):
                for target in node.targets:
                    if isinstance(target, ast.Name) and target.id not in names:
                        names.add(target.id)
                        changed = True
    return names


def _l5_converts(ctx, func):
    """Wird func (int/float) auf die Eingabe angewendet: int(input()), int(e) oder int(s) mit s = e = input()?"""
    names = _l5_input_names(ctx)
    return sum(1 for node in ctx.nodes
               if _call_name(node) == func and node.args
               and (_contains_input(node.args[0]) or (isinstance(node.args[0], ast.Name) and node.args[0].id in names)))


def level_05(ctx):
    """Betriebsstunden abfragen (int(input())), Verbrauch = Stunden * Leistung, f-String "Verbrauch: N Wh".

    Versteckte Tests mit 8, 3 und 13 Stunden. Die Zeile "Verbrauch: N Wh" muss dabei von einem f-String kommen
    (Messpunkte, siehe _L5Probe). Die Leistung nimmt der Validator aus der Variable leistung (sonst 200).
    """
    asks = ctx.calls("input") >= 1
    converts = _l5_converts(ctx, "int") >= 1
    goal_input = asks and converts
    fstring = bool(_fstrings(ctx))
    multiplies = any(isinstance(node, (ast.BinOp, ast.AugAssign)) and isinstance(node.op, ast.Mult) for node in ctx.nodes)

    goal_calc = True
    format_ok = True
    from_fstring = True
    calc_msg = None
    format_msg = None
    default_lines = None  # Ausgabe beim ersten Test (Standard-Eingabe), wenn dort richtig gerechnet
    for index, hours in enumerate(("8", "3", "13")):
        # "200" als zweite Eingabe: wer die Leistung zusaetzlich abfragt, bekommt die vorgegebenen 200 Watt
        res, probe_lines, crash = _l5_probe_run(ctx, inputs=[hours, "200"])
        if crash:
            goal_calc = format_ok = False
            calc_msg = format_msg = _crash_message(ctx, f"mit der Eingabe »{hours}«", f"with the input “{hours}”", crash,
                                                   asks=("In dieser Mission werden nur die Betriebsstunden abgefragt.", "This mission only asks for the operating hours."))
            break
        power = res.var("leistung")
        if not _is_number(power) or power <= 0:
            power = 200
        expected = int(hours) * power
        expected_text = str(expected)
        calc_here = any(abs(value - expected) < 1e-6 for value in _numbers(res.text))
        if not calc_here:
            goal_calc = False
            if calc_msg is None:
                if default_lines is not None and res.lines == default_lines:
                    calc_msg = ctx.t(
                        f"Mit 8 Stunden stimmt dein Ergebnis – aber bei {hours} Stunden müssten es {expected_text} Wh sein, "
                        f"dein Programm zeigt {_shown(ctx, res.lines)}. Berechne den Verbrauch aus der Eingabe, statt das Ergebnis fest einzutippen.",
                        f"With 8 hours your result is right – but with {hours} hours it should be {expected_text} Wh, "
                        f"your program shows {_shown(ctx, res.lines)}. Calculate the consumption from the input instead of typing in the result.")
                else:
                    calc_msg = ctx.t(
                        f"Bei {hours} Betriebsstunden müsste der Verbrauch {expected_text} Wh sein (Stunden mal Leistung), "
                        f"dein Programm zeigt {_shown(ctx, res.lines)}.",
                        f"With {hours} operating hours the consumption should be {expected_text} Wh (hours times power), "
                        f"your program shows {_shown(ctx, res.lines)}.")
        elif index == 0:
            default_lines = res.lines

        def is_line(line):
            match = L5_LINE.match(_squash(line))
            return bool(match) and match.group(1) == expected_text

        line_ok = any(is_line(line) for line in res.lines)
        if not line_ok:
            format_ok = False
            if format_msg is None:
                format_msg = ctx.t(
                    f"Die Ausgabe soll genau so aufgebaut sein: Verbrauch: {expected_text} Wh (bei {hours} Stunden). "
                    f"Dein Programm zeigt {_shown(ctx, res.lines)}.",
                    f"The output should look exactly like this: Verbrauch: {expected_text} Wh (for {hours} hours). "
                    f"Your program shows {_shown(ctx, res.lines)}.")
        elif not any(is_f and is_line(line) for line, is_f in probe_lines):
            # die Zeile stimmt, kommt aber nicht aus einem f-String (z. B. print("Verbrauch:", verbrauch, "Wh"))
            from_fstring = False

    if goal_calc and not multiplies:
        goal_calc = False
        calc_msg = ctx.t("Lass Python den Verbrauch ausrechnen: Stunden mal Leistung, mit dem Malzeichen *.",
                         "Let Python calculate the consumption: hours times power, with the multiplication sign *.")

    if format_ok and not from_fstring:
        format_ok = False
        if fstring:
            format_msg = ctx.t("Die Zeile »Verbrauch: … Wh« stimmt, entsteht aber nicht aus einem f-String. Baue genau diese Ausgabe mit einem f-String: "
                               "ein f vor dem Anführungszeichen und der Verbrauch in geschweiften Klammern { }.",
                               "The line “Verbrauch: … Wh” is right, but it does not come from an f-string. Build exactly this output with an f-string: "
                               "an f before the quotation mark and the consumption inside curly braces { }.")

    forgot_f = _forgot_f(ctx)
    if not fstring:
        if forgot_f:
            format_msg = ctx.t('In deinem Text stehen geschweifte Klammern, aber vor dem Anführungszeichen fehlt das f. Erst f"…" macht daraus einen f-String.',
                               'Your text contains curly braces, but the f before the quotation mark is missing. Only f"…" makes it an f-string.')
            if not goal_calc:
                calc_msg = format_msg
        else:
            format_msg = ctx.t('Gib den Verbrauch mit einem f-String aus: ein f vor dem Anführungszeichen und die Variable in geschweiften Klammern { }.',
                               'Print the consumption with an f-string: an f before the quotation mark and the variable inside curly braces { }.')
    goal_format = fstring and format_ok

    if not asks:
        input_msg = ctx.t("Frage die Betriebsstunden mit input() ab – die Stunden ändern sich jeden Tag, deshalb darf die Zahl nicht fest im Code stehen.",
                          "Ask for the operating hours with input() – the hours change every day, so the number must not be fixed in the code.")
    elif _l5_converts(ctx, "float"):
        input_msg = ctx.t("Betriebsstunden sind hier ganze Zahlen: Wandle die Eingabe mit int() um statt mit float().",
                          "Operating hours are whole numbers here: convert the input with int() instead of float().")
    else:
        input_msg = ctx.t("input() liefert immer Text. Wandle die Eingabe mit int() in eine ganze Zahl um, damit Python damit rechnen kann.",
                          "input() always returns text. Convert the input to a whole number with int() so Python can calculate with it.")

    goals = [goal_input, goal_calc, goal_format]
    return ctx.result(goals, _first_message(goals, [input_msg, calc_msg, format_msg]))


# ---------------------------------------------------------------------------
# Level 6 – Bürgerregistrierung: mehrere Inputs, f-String
# ---------------------------------------------------------------------------

def level_06(ctx):
    """Vorname und Nachname mit zwei input() abfragen, Begruessung "Willkommen, Vorname Nachname!" per f-String."""
    goal_inputs = ctx.calls("input") >= 2
    goal_fstring = bool(_fstrings(ctx))

    goal_greeting = True
    greeting_msg = None
    for first, last in (("Mia", "Schulz"), ("Karim", "Öztürk"), ("Lena", "Berg")):
        res, crash = _hidden(ctx, inputs=[first, last])
        if crash:
            goal_greeting = False
            greeting_msg = _crash_message(ctx, f"mit den Eingaben »{first}« und »{last}«", f"with the inputs “{first}” and “{last}”", crash,
                                          asks=("In dieser Mission werden nur Vorname und Nachname abgefragt.", "This mission only asks for the first and the last name."))
            break
        expected = f"Willkommen, {first} {last}!"
        normalized = [_norm(line) for line in res.lines]
        if _norm(expected) in normalized:
            continue
        goal_greeting = False
        if any(f"{_norm(last)} {_norm(first)}" in line for line in normalized):
            greeting_msg = ctx.t("Fast! Die Reihenfolge stimmt noch nicht: Zuerst kommt der Vorname, dann der Nachname.",
                                 "Almost! The order is not right yet: first the first name, then the last name.")
        elif any(f"{_norm(first)} {_norm(last)}" in line for line in normalized):
            greeting_msg = ctx.t(f"Beide Namen sind da! Die Begrüßung soll aber genau so lauten: {_quote(ctx, expected)}. Dein Programm gibt {_shown(ctx, res.lines)} aus.",
                                 f"Both names are there! But the greeting should read exactly: {_quote(ctx, expected)}. Your program prints {_shown(ctx, res.lines)}.")
        else:
            greeting_msg = ctx.t(
                f"Mit den Eingaben {first} und {last} erwartet das Bürgerbüro {_quote(ctx, expected)}, dein Programm gibt {_shown(ctx, res.lines)} aus. "
                "Setze die Variablen mit den Eingaben ein, statt Namen fest einzutippen.",
                f"With the inputs {first} and {last} the citizens' office expects {_quote(ctx, expected)}, your program prints {_shown(ctx, res.lines)}. "
                "Insert the variables holding the inputs instead of typing names in.")
        break

    if not goal_inputs:
        inputs_msg = ctx.t("Frage Vorname und Nachname mit zwei getrennten input()-Befehlen ab – jede Antwort in einer eigenen Variable.",
                           "Ask for the first name and the last name with two separate input() commands – each answer in its own variable.")
    else:
        inputs_msg = None
    if _forgot_f(ctx):
        fstring_msg = ctx.t('In deinem Text stehen geschweifte Klammern, aber vor dem Anführungszeichen fehlt das f. Erst f"…" setzt die Werte ein.',
                            'Your text contains curly braces, but the f before the quotation mark is missing. Only f"…" inserts the values.')
    else:
        fstring_msg = ctx.t('Baue die Begrüßung mit einem f-String: ein f vor dem Anführungszeichen und jede Variable in eigene geschweifte Klammern { }.',
                            'Build the greeting with an f-string: an f before the quotation mark and each variable in its own curly braces { }.')

    goals = [goal_inputs, goal_fstring, goal_greeting]
    return ctx.result(goals, _first_message(goals, [inputs_msg, fstring_msg, greeting_msg]))


# ---------------------------------------------------------------------------
# Level 7 – Das Stadtbudget: float(), Berechnung, zwei Nachkommastellen
# ---------------------------------------------------------------------------

L7_LINE = re.compile(r"^verbleibend\s*:\s*(-?\d+(?:\.\d+)?)\s*(?:euro|€)$", re.IGNORECASE)


def level_07(ctx):
    """Budget und Ausgaben per float(input()), Rest = Budget - Ausgaben, Ausgabe "Verbleibend: N.NN Euro"."""
    asks = ctx.calls("input") >= 2
    converts = _converted(ctx, "float") >= 2
    goal_input = asks and converts

    goal_calc = True
    goal_format = True
    calc_msg = None
    format_msg = None
    default_lines = None  # Ausgabe beim ersten Test (Standard-Eingabe), wenn dort richtig gerechnet
    tests = (("2500", "1200.50"), ("1000", "999.9"), ("80.25", "100"), ("350", "0"))
    for index, (budget, spent) in enumerate(tests):
        res, crash = _hidden(ctx, inputs=[budget, spent])
        if crash:
            goal_calc = goal_format = False
            calc_msg = format_msg = _crash_message(ctx, f"mit Budget {budget} und Ausgaben {spent}",
                                                   f"with budget {budget} and expenses {spent}", crash,
                                                   asks=("In dieser Mission werden nur das Stadtbudget und die Ausgaben abgefragt.", "This mission only asks for the city budget and the expenses."))
            break
        expected = float(budget) - float(spent)
        expected_text = f"{expected:.2f}"
        if _shows_value(res.text, expected):
            if index == 0:
                default_lines = res.lines
        else:
            goal_calc = False
            if calc_msg is None:
                if default_lines is not None and res.lines == default_lines:
                    calc_msg = ctx.t(
                        f"Mit deinen Zahlen stimmt es – aber bei Budget {budget} und Ausgaben {spent} müssten {expected_text} Euro übrig bleiben, "
                        f"dein Programm zeigt {_shown(ctx, res.lines)}. Rechne mit den Variablen, statt das Ergebnis fest einzutippen.",
                        f"It works with your numbers – but with budget {budget} and expenses {spent}, {expected_text} euros should be left, "
                        f"your program shows {_shown(ctx, res.lines)}. Calculate with the variables instead of typing in the result.")
                else:
                    calc_msg = ctx.t(
                        f"Bei Budget {budget} und Ausgaben {spent} müssten {expected_text} Euro übrig bleiben (Budget minus Ausgaben), "
                        f"dein Programm zeigt {_shown(ctx, res.lines)}.",
                        f"With budget {budget} and expenses {spent}, {expected_text} euros should be left (budget minus expenses), "
                        f"your program shows {_shown(ctx, res.lines)}.")
        shown_values = []
        line_ok = False
        for line in res.lines:
            match = L7_LINE.match(_squash(line))
            if match:
                shown_values.append(match.group(1))
                if match.group(1) == expected_text:
                    line_ok = True
        if not line_ok:
            goal_format = False
            if format_msg is None:
                if shown_values and _close(shown_values[0], expected):
                    format_msg = ctx.t(
                        f"Gut gerechnet! Zeige den Betrag aber mit genau zwei Nachkommastellen: {expected_text} statt {shown_values[0]}. "
                        "Im f-String hilft dir :.2f hinter dem Variablennamen.",
                        f"Well calculated! But show the amount with exactly two decimal places: {expected_text} instead of {shown_values[0]}. "
                        "In an f-string, :.2f after the variable name does that.")
                else:
                    format_msg = ctx.t(
                        f"Die Ausgabe soll genau so aufgebaut sein: Verbleibend: {expected_text} Euro (bei Budget {budget} und Ausgaben {spent}). "
                        f"Dein Programm zeigt {_shown(ctx, res.lines)}.",
                        f"The output should look exactly like this: Verbleibend: {expected_text} Euro (budget {budget}, expenses {spent}). "
                        f"Your program shows {_shown(ctx, res.lines)}.")

    if not goal_calc and _forgot_f(ctx) and not _fstrings(ctx):
        calc_msg = format_msg = ctx.t('In deinem Text stehen geschweifte Klammern, aber vor dem Anführungszeichen fehlt das f. Erst f"…" setzt den Wert ein.',
                                      'Your text contains curly braces, but the f before the quotation mark is missing. Only f"…" inserts the value.')

    if not asks:
        input_msg = ctx.t("Frage zwei Werte mit input() ab: zuerst das Stadtbudget, dann die Ausgaben.",
                          "Ask for two values with input(): first the city budget, then the expenses.")
    else:
        input_msg = ctx.t("Wandle beide Eingaben mit float() in Kommazahlen um – Beträge wie 1200.50 sind keine ganzen Zahlen.",
                          "Convert both inputs to decimal numbers with float() – amounts like 1200.50 are not whole numbers.")

    goals = [goal_input, goal_calc, goal_format]
    return ctx.result(goals, _first_message(goals, [input_msg, calc_msg, format_msg]))


# ---------------------------------------------------------------------------
# Level 8 – Das Rathaus: Vergleich, if/else
# ---------------------------------------------------------------------------

READY, NOT_READY = "Rathaus bereit", "Noch nicht bereit"


def level_08(ctx):
    """Einwohnerzahl per int(input()), if/else mit Vergleich; versteckte Tests 12, 10 (Grenze), 9, 0, 250."""
    asks = ctx.calls("input") >= 1
    converts = _converted(ctx, "int") >= 1
    goal_input = asks and converts
    has_if = ctx.has(ast.If)
    goal_if = any(isinstance(node, ast.If) and node.orelse and any(isinstance(c, ast.Compare) for c in ast.walk(node.test))
                  for node in ctx.nodes)

    failures = []
    crash_msg = None
    for count in (12, 10, 9, 0, 250):
        res, crash = _hidden(ctx, inputs=[str(count)])
        if crash:
            crash_msg = _crash_message(ctx, f"mit der Einwohnerzahl {count}", f"with {count} residents", crash,
                                       asks=("In dieser Mission wird nur die Einwohnerzahl abgefragt.", "This mission only asks for the number of residents."))
            break
        expected = READY if count >= 10 else NOT_READY
        found = _found(res.lines, (READY, NOT_READY))
        if found != [expected]:
            failures.append((count, expected, found, res.lines))
    goal_logic = crash_msg is None and not failures

    logic_msg = crash_msg
    if logic_msg is None and failures:
        count, expected, found, lines = failures[0]
        if any(len(f[2]) == 2 for f in failures):
            logic_msg = ctx.t("Dein Programm gibt beide Meldungen aus. Es darf immer nur eine erscheinen – die zweite gehört eingerückt in den else-Block.",
                              "Your program prints both messages. Only one may appear – the second one belongs indented inside the else block.")
        elif _misspelled(ctx, lines, (READY, NOT_READY)):
            logic_msg = _misspelled(ctx, lines, (READY, NOT_READY))
        elif [f[0] for f in failures] == [10]:
            logic_msg = ctx.t("Fast! Prüfe die Grenze: Bei genau 10 Einwohnern ist das Rathaus schon bereit. »Mindestens 10« schreibt man mit >=.",
                              "Almost! Check the boundary: with exactly 10 residents the town hall is already ready. “At least 10” is written with >=.")
        else:
            logic_msg = ctx.t(f"Bei {count} Einwohnern muss das System {_quote(ctx, expected)} melden, dein Programm gibt {_shown(ctx, lines)} aus. "
                              "Vergleiche die eingegebene Einwohnerzahl mit 10.",
                              f"With {count} residents the system must report {_quote(ctx, expected)}, your program prints {_shown(ctx, lines)}. "
                              "Compare the entered number of residents with 10.")

    if not asks:
        input_msg = ctx.t("Frage die Einwohnerzahl mit input() ab – das System soll mit jeder Zahl funktionieren.",
                          "Ask for the number of residents with input() – the system has to work with any number.")
    elif _converted(ctx, "float"):
        input_msg = ctx.t("Einwohner zählt man in ganzen Zahlen: Wandle die Eingabe mit int() um statt mit float().",
                          "Residents are counted in whole numbers: convert the input with int() instead of float().")
    else:
        input_msg = ctx.t("Wandle die Eingabe mit int() in eine Zahl um – sonst kann Python sie nicht mit 10 vergleichen.",
                          "Convert the input to a number with int() – otherwise Python cannot compare it with 10.")
    if has_if:
        if_msg = ctx.t("Dein if ist da – jetzt fehlt noch ein else: für den Fall, dass es zu wenige Einwohner sind (und eine Bedingung mit einem Vergleich wie >=).",
                       "Your if is there – now an else: is missing for the case of too few residents (and a condition with a comparison like >=).")
    else:
        if_msg = ctx.t("Entscheide mit if und else: if prüft, ob genug Einwohner da sind, else regelt den anderen Fall.",
                       "Decide with if and else: if checks whether there are enough residents, else handles the other case.")

    goals = [goal_input, goal_if, goal_logic]
    return ctx.result(goals, _first_message(goals, [input_msg, if_msg, logic_msg]))


# ---------------------------------------------------------------------------
# Level 9 – Feueralarm: and, not
# ---------------------------------------------------------------------------

START, NO_START = "Einsatz starten", "Einsatz nicht möglich"


def level_09(ctx):
    """and + not im Code; versteckte Tests: alle vier Kombinationen von feuer und zufahrt_blockiert (overrides)."""
    goal_and = _has_boolop(ctx, ast.And)
    goal_not = _has_not(ctx)

    logic_msg = _variables_message(ctx, ("feuer", "zufahrt_blockiert"), "das Alarmsystem", "the alarm system")
    if logic_msg is None:
        for fire, blocked in ((True, False), (True, True), (False, False), (False, True)):
            res, crash = _hidden(ctx, overrides={"feuer": fire, "zufahrt_blockiert": blocked})
            situation_de = f"feuer = {fire} und zufahrt_blockiert = {blocked}"
            situation_en = f"feuer = {fire} and zufahrt_blockiert = {blocked}"
            if crash:
                logic_msg = _crash_message(ctx, f"mit {situation_de}", f"with {situation_en}", crash, asks=NO_INPUT)
                break
            expected = START if (fire and not blocked) else NO_START
            found = _found(res.lines, (START, NO_START))
            if found == [expected]:
                continue
            spelling = _misspelled(ctx, res.lines, (START, NO_START))
            if len(found) == 2:
                logic_msg = ctx.t("Dein Programm meldet beide Ergebnisse gleichzeitig. Es darf immer nur eine Meldung erscheinen – nutze if und else.",
                                  "Your program reports both results at once. Only one message may appear – use if and else.")
            elif spelling and not found:
                logic_msg = spelling
            else:
                logic_msg = ctx.t(f"Bei {situation_de} muss das System {_quote(ctx, expected)} melden, dein Programm gibt {_shown(ctx, res.lines)} aus.",
                                  f"With {situation_en} the system must report {_quote(ctx, expected)}, your program prints {_shown(ctx, res.lines)}.")
            break
    goal_logic = logic_msg is None

    and_msg = ctx.t("Beide Bedingungen müssen gleichzeitig stimmen: Verbinde sie in deinem if mit and.",
                    "Both conditions have to be true at the same time: connect them in your if with and.")
    not_msg = ctx.t("Der Einsatz braucht eine FREIE Zufahrt. Nutze not, um den Wert von zufahrt_blockiert umzudrehen.",
                    "The mission needs a CLEAR access road. Use not to flip the value of zufahrt_blockiert.")

    goals = [goal_and, goal_not, goal_logic]
    return ctx.result(goals, _first_message(goals, [and_msg, not_msg, logic_msg]))


# ---------------------------------------------------------------------------
# Level 10 – Verkehrssteuerung: if/elif/else, or
# ---------------------------------------------------------------------------

STOP, CAUTION, GO = "Stopp", "Achtung", "Weg frei"


def _has_if_elif_else(ctx):
    """Eine if-Kette mit mindestens einem elif und einem abschliessenden else."""
    elif_nodes = set()
    for node in ctx.nodes:
        if isinstance(node, ast.If) and len(node.orelse) == 1 and isinstance(node.orelse[0], ast.If):
            elif_nodes.add(id(node.orelse[0]))
    for node in ctx.nodes:
        if isinstance(node, ast.If) and id(node) not in elif_nodes:
            current, branches = node, 1
            while len(current.orelse) == 1 and isinstance(current.orelse[0], ast.If):
                current = current.orelse[0]
                branches += 1
            if branches >= 2 and current.orelse:
                return True
    return False


def level_10(ctx):
    """if/elif/else + or im Code; versteckte Tests: signal rot/gelb/grün mit und ohne stoerung (overrides)."""
    goal_chain = _has_if_elif_else(ctx)
    goal_or = _has_boolop(ctx, ast.Or)

    logic_msg = _variables_message(ctx, ("signal", "stoerung"), "die Verkehrszentrale", "the traffic control centre")
    if logic_msg is None:
        tests = (("rot", False), ("gelb", False), ("grün", False), ("gelb", True), ("grün", True), ("rot", True))
        for signal, fault in tests:
            res, crash = _hidden(ctx, overrides={"signal": signal, "stoerung": fault})
            situation_de = f'signal = "{signal}" und stoerung = {fault}'
            situation_en = f'signal = "{signal}" and stoerung = {fault}'
            if crash:
                logic_msg = _crash_message(ctx, f"mit {situation_de}", f"with {situation_en}", crash, asks=NO_INPUT)
                break
            expected = STOP if (signal == "rot" or fault) else (CAUTION if signal == "gelb" else GO)
            found = _found(res.lines, (STOP, CAUTION, GO))
            if found == [expected]:
                continue
            spelling = _misspelled(ctx, res.lines, (STOP, CAUTION, GO))
            if len(found) > 1:
                logic_msg = ctx.t(f"Bei {situation_de} zeigt dein Programm mehrere Signale gleichzeitig: {_shown(ctx, res.lines)}. "
                                  "Mit if, elif und else läuft immer nur ein Zweig.",
                                  f"With {situation_en} your program shows several signals at once: {_shown(ctx, res.lines)}. "
                                  "With if, elif and else only one branch runs.")
            elif spelling and not found:
                logic_msg = spelling
            elif fault and expected == STOP:
                logic_msg = ctx.t(f"Bei einer Störung muss immer Stopp gelten – auch bei signal = \"{signal}\". Dein Programm gibt {_shown(ctx, res.lines)} aus. "
                                  "Prüfe die Stopp-Bedingung zuerst.",
                                  f"During a fault it must always be Stopp – even with signal = \"{signal}\". Your program prints {_shown(ctx, res.lines)}. "
                                  "Check the stop condition first.")
            else:
                logic_msg = ctx.t(f"Bei {situation_de} muss das Signal {_quote(ctx, expected)} zeigen, dein Programm gibt {_shown(ctx, res.lines)} aus.",
                                  f"With {situation_en} the signal must show {_quote(ctx, expected)}, your program prints {_shown(ctx, res.lines)}.")
            break
    goal_logic = logic_msg is None

    if ctx.has(ast.If):
        chain_msg = ctx.t("Es gibt drei Fälle: Verbinde sie zu einer Kette aus if, elif und else – else fängt alles auf, was übrig bleibt.",
                          "There are three cases: join them into one chain of if, elif and else – else catches everything that is left.")
    else:
        chain_msg = ctx.t("Schalte das Signal mit if, elif und else: Jeder der drei Fälle bekommt einen eigenen Zweig.",
                          "Switch the signal with if, elif and else: each of the three cases gets its own branch.")
    or_msg = ctx.t("Stopp gilt in zwei Situationen: bei Rot oder bei einer Störung. Fasse beide Bedingungen mit or in einer Zeile zusammen.",
                   "Stopp applies in two situations: red or a fault. Combine both conditions with or in one line.")

    goals = [goal_chain, goal_or, goal_logic]
    return ctx.result(goals, _first_message(goals, [chain_msg, or_msg, logic_msg]))
