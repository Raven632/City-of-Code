"""Kapitel IV - Die intelligente Stadt (Level 15-20): def, Parameter, return, Listen, Dictionaries, Transfer."""

import ast
import re


# ---------------------------------------------------------------------------
# Hilfsfunktionen
# ---------------------------------------------------------------------------

def _norm(text):
    """Leerzeichen am Rand weg, mehrere Leerzeichen zu einem."""
    return re.sub(r"\s+", " ", str(text)).strip()


def _loose(text):
    """Fuer freundliche Textvergleiche: klein, ohne Satzzeichen am Ende, ae/oe/ue wie Umlaute."""
    text = _norm(text).lower()
    text = text.replace("ae", "ä").replace("oe", "ö").replace("ue", "ü")
    return re.sub(r"[.!]+$", "", text).strip()


def _error_dict(exc):
    error = getattr(exc, "error", None)
    if isinstance(error, dict):
        return error
    return {"title": type(exc).__name__, "text": str(exc)}


def _safe_call(ctx, name, *args):
    """ctx.call ohne Absturz des Validators: (ok, rueckgabe, zeilen, fehler)."""
    try:
        value, lines = ctx.call(name, *args)
        return True, value, lines, None
    except Exception as exc:  # noqa: BLE001 - TestCrash oder Unerwartetes
        return False, None, [], _error_dict(exc)


def _safe_run(ctx, overrides=None, inputs=None):
    """ctx.run_with ohne Absturz des Validators: (result oder None, fehler)."""
    try:
        return ctx.run_with(inputs=inputs, overrides=overrides), None
    except Exception as exc:  # noqa: BLE001
        return None, _error_dict(exc)


def _execute(ctx, overrides):
    """Versteckter Test, der auch bei einem Absturz die Ausgaben bis dahin liefert: (zeilen, fehler)."""
    try:
        import engine  # noqa: WPS433 - im Worker und im Test bereits geladen
        result = engine.execute(ctx.tree, overrides=overrides, lang=ctx.lang)
        return result.lines, result.error
    except Exception:  # noqa: BLE001 - Fallback ueber die offizielle Schnittstelle
        result, error = _safe_run(ctx, overrides=overrides)
        return (result.lines if result else []), error


def _crash(ctx, error, intro_de=None, intro_en=None):
    intro = ctx.t(intro_de or "Bei einem versteckten Test ist dein Programm abgestürzt: ",
                  intro_en or "Your program crashed in a hidden test: ")
    return intro + f"{error.get('title', '')}. {error.get('text', '')}".strip()


def _accepts(fn, n):
    """Laesst sich die Funktion mit n Werten (Argumenten) aufrufen?"""
    a = fn.args
    positional = len(a.posonlyargs) + len(a.args)
    required = positional - len(a.defaults)
    if any(default is None for default in a.kw_defaults):
        return False
    return required <= n and (n <= positional or a.vararg is not None)


def _param_count(fn):
    a = fn.args
    return len(a.posonlyargs) + len(a.args) + (1 if a.vararg is not None else 0)


def _returns_value(fn):
    return any(isinstance(node, ast.Return) and node.value is not None for node in ast.walk(fn))


def _calls_to(ctx, name):
    return [node for node in ctx.nodes
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == name]


def _called_outside(ctx, fn):
    """Wird die Funktion irgendwo ausserhalb ihres eigenen Rumpfs aufgerufen?"""
    inner = {id(node) for node in ast.walk(fn)}
    return any(id(call) not in inner for call in _calls_to(ctx, fn.name))


def _calls_itself(fn):
    return any(isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == fn.name
               for node in ast.walk(fn) if node is not fn)


def _top_assign(ctx, name):
    """Erste Zuweisung `name = ...` auf oberster Ebene (genau die, die versteckte Tests ersetzen)."""
    for stmt in ctx.tree.body:
        if isinstance(stmt, ast.Assign) and len(stmt.targets) == 1 \
                and isinstance(stmt.targets[0], ast.Name) and stmt.targets[0].id == name:
            return stmt
        if isinstance(stmt, ast.AnnAssign) and isinstance(stmt.target, ast.Name) \
                and stmt.target.id == name and stmt.value is not None:
            return stmt
    return None


def _literal(node, default=None):
    try:
        return ast.literal_eval(node)
    except Exception:  # noqa: BLE001
        return default


def _is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _show(value):
    """Wert fuer eine Meldung kurz darstellen."""
    text = repr(value) if not isinstance(value, str) else f"„{value}“"
    return text if len(text) <= 80 else text[:77] + "..."


def _print_at_top_with(ctx, fn, predicate):
    """Gibt es ein print(...) ausserhalb der Funktion fn, dessen Textargument predicate erfuellt?"""
    inner = {id(node) for node in ast.walk(fn)} if fn is not None else set()
    for node in ctx.nodes:
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == "print" \
                and id(node) not in inner:
            for arg in node.args:
                if isinstance(arg, ast.Constant) and isinstance(arg.value, str) and predicate(arg.value):
                    return True
    return False


# ---------------------------------------------------------------------------
# Level 15 - Die Produktionsroutine: def + Aufruf
# ---------------------------------------------------------------------------

def level_15(ctx):
    """Funktion produktion_starten() definieren, die "Produktion gestartet" ausgibt, und aufrufen."""
    name = "produktion_starten"

    def is_target(line):
        return _loose(line) == "produktion gestartet"

    fn = ctx.function(name)
    any_fn = ctx.function()

    # Ziel 1: Funktion mit def unter dem richtigen Namen, ohne Pflicht-Parameter
    defined = fn is not None and _accepts(fn, 0)

    # Ziel 2: Testaufruf der Funktion gibt "Produktion gestartet" aus (print steht in der Funktion)
    works = False
    crash = None
    test_lines = []
    if defined:
        ok, _value, test_lines, crash = _safe_call(ctx, name)
        works = ok and any(is_target(line) for line in test_lines)

    # Ziel 3: die Funktion wird im Programm aufgerufen und die Meldung erscheint
    called = defined and _called_outside(ctx, fn) and any(is_target(line) for line in ctx.run.lines)

    goals = [defined, works, called]
    message = None
    if not defined:
        if fn is not None:
            message = ctx.t("produktion_starten braucht in dieser Mission keine Parameter. Lass die Klammern leer: def produktion_starten():",
                            "produktion_starten needs no parameters in this mission. Leave the parentheses empty: def produktion_starten():")
        elif any_fn is not None:
            message = ctx.t(f"Deine Funktion heißt {any_fn.name}. Karim ruft sie aber unter dem Namen produktion_starten auf – benenne sie um.",
                            f"Your function is called {any_fn.name}, but Karim calls it produktion_starten – rename it.")
        else:
            message = ctx.t("Baue zuerst den neuen Befehl: Eine Funktion beginnt mit def, dann der Name produktion_starten, leere Klammern und ein Doppelpunkt.",
                            "First build the new command: a function starts with def, then the name produktion_starten, empty parentheses and a colon.")
    elif not works:
        if _calls_itself(fn):
            message = ctx.t("Der Aufruf produktion_starten() steht eingerückt in der Funktion – dann ruft sie sich immer wieder selbst auf. Schreibe den Aufruf ohne Einrückung unter die Funktion.",
                            "The call produktion_starten() is indented inside the function – so it keeps calling itself. Write the call without indentation below the function.")
        elif crash is not None:
            message = _crash(ctx, crash, "Beim Testaufruf von produktion_starten() ist ein Fehler aufgetreten: ",
                             "Calling produktion_starten() in a test caused an error: ")
        elif _print_at_top_with(ctx, fn, is_target):
            message = ctx.t("Der print-Befehl steht außerhalb der Funktion. Rücke ihn unter def produktion_starten(): ein, damit er zur Funktion gehört.",
                            "The print command is outside the function. Indent it below def produktion_starten(): so that it belongs to the function.")
        elif test_lines:
            message = ctx.t(f"Die Funktion gibt {_show(test_lines[0])} aus. Die Fabrik wartet aber auf den Text „Produktion gestartet“.",
                            f"The function prints {_show(test_lines[0])}, but the factory waits for the text „Produktion gestartet“.")
        else:
            message = ctx.t("Wenn man produktion_starten() aufruft, passiert noch nichts. Schreibe eingerückt in die Funktion einen print-Befehl mit „Produktion gestartet“.",
                            "Calling produktion_starten() does nothing yet. Write an indented print command with „Produktion gestartet“ inside the function.")
    elif not called:
        if not _called_outside(ctx, fn):
            message = ctx.t("Die Funktion ist fertig – aber noch läuft keine Maschine. Eine Funktion arbeitet erst, wenn man sie aufruft: Schreibe den Aufruf unter die Funktion (nicht eingerückt).",
                            "The function is ready – but no machine is running yet. A function only works when it is called: write the call below the function (not indented).")
        else:
            message = ctx.t("Der Aufruf von produktion_starten() wird nicht ausgeführt. Steht er vielleicht in einem Block, der nie läuft?",
                            "The call of produktion_starten() is never executed. Is it inside a block that never runs?")
    return ctx.result(goals, message)


# ---------------------------------------------------------------------------
# Level 16 - Das grüne Herz: Funktion mit Parameter
# ---------------------------------------------------------------------------

TREE_LINE = re.compile(r"^(\d+) bäume werden gepflanzt$")


def level_16(ctx):
    """park_planen(baeume) gibt "<baeume> Bäume werden gepflanzt" aus; versteckte Tests mit 7 und 35."""
    name = "park_planen"
    fn = ctx.function(name)
    any_fn = ctx.function()

    # Ziel 1: Funktion park_planen mit (genau einem nötigen) Parameter
    has_param = fn is not None and _param_count(fn) >= 1 and _accepts(fn, 1)

    # Ziel 2: versteckte Tests - die Ausgabe haengt vom Parameter ab
    works = False
    failure = None  # (argument, zeilen, rueckgabe) des ersten fehlgeschlagenen Tests
    crash = None
    if has_param:
        works = True
        for number in (7, 35):
            ok, value, lines, error = _safe_call(ctx, name, number)
            if not ok:
                works, crash = False, error
                break
            if not any(_loose(line) == f"{number} bäume werden gepflanzt" for line in lines):
                works, failure = False, (number, lines, value)
                break

    # Ziel 3: Aufruf im Programm, die Ausgabe "<Zahl> Bäume werden gepflanzt" erscheint
    called = has_param and _called_outside(ctx, fn) and any(TREE_LINE.match(_loose(line)) for line in ctx.run.lines)

    goals = [has_param, works, called]
    message = None
    if not has_param:
        if fn is None and any_fn is not None:
            message = ctx.t(f"Deine Funktion heißt {any_fn.name}. Jonas sucht sie unter dem Namen park_planen – benenne sie um.",
                            f"Your function is called {any_fn.name}, but Jonas looks for it under the name park_planen – rename it.")
        elif fn is None:
            message = ctx.t("Definiere die Funktion park_planen mit def. In ihre Klammern gehört ein Parameter für die Anzahl der Bäume.",
                            "Define the function park_planen with def. Its parentheses need a parameter for the number of trees.")
        elif _param_count(fn) == 0:
            message = ctx.t("Die Klammern von park_planen() sind noch leer. Schreibe einen Parameter hinein, z. B. baeume – er nimmt die Anzahl der Bäume entgegen.",
                            "The parentheses of park_planen() are still empty. Put a parameter inside, e.g. baeume – it receives the number of trees.")
        else:
            message = ctx.t("park_planen soll genau einen Wert bekommen: die Anzahl der Bäume. Lass nur einen Parameter in den Klammern.",
                            "park_planen should receive exactly one value: the number of trees. Keep only one parameter in the parentheses.")
    elif not works:
        if crash is not None:
            message = _crash(ctx, crash, "Beim Testaufruf park_planen(7) ist ein Fehler aufgetreten: ",
                             "The test call park_planen(7) caused an error: ")
        else:
            number, lines, value = failure
            expected = f"{number} Bäume werden gepflanzt"
            if not lines and isinstance(value, str):
                message = ctx.t(f"Deine Funktion gibt den Satz mit return zurück. Hier soll sie ihn direkt mit print() ausgeben: „{expected}“.",
                                f"Your function returns the sentence with return. Here it should print it directly with print(): „{expected}“.")
            elif not lines:
                message = ctx.t(f"Beim Test park_planen({number}) gibt deine Funktion nichts aus. Erwartet wird die Zeile „{expected}“.",
                                f"In the test park_planen({number}) your function prints nothing. Expected is the line „{expected}“.")
            else:
                message = ctx.t(f"Test: park_planen({number}) sollte „{expected}“ ausgeben, deine Funktion gibt {_show(lines[0])} aus. Setze den Parameter in den Text ein, statt eine feste Zahl zu schreiben.",
                                f"Test: park_planen({number}) should print „{expected}“, but your function prints {_show(lines[0])}. Put the parameter into the text instead of a fixed number.")
    elif not called:
        if not _called_outside(ctx, fn):
            message = ctx.t("Die Funktion funktioniert! Jetzt plane den Park: Rufe park_planen unter der Funktion mit einer Anzahl auf, z. B. 20.",
                            "The function works! Now plan the park: call park_planen below the function with a number, e.g. 20.")
        else:
            message = ctx.t("Rufe park_planen mit einer ganzen Zahl auf, z. B. 20 – dann erscheint „20 Bäume werden gepflanzt“.",
                            "Call park_planen with a whole number, e.g. 20 – then „20 Bäume werden gepflanzt“ appears.")
    return ctx.result(goals, message)


# ---------------------------------------------------------------------------
# Level 17 - Die Notrufzentrale: return
# ---------------------------------------------------------------------------

def level_17(ctx):
    """einsatz_erstellen(ort) gibt "Einsatz nach <ort>" mit return zurueck; Ergebnis in meldung speichern und ausgeben."""
    name = "einsatz_erstellen"
    fn = ctx.function(name)
    any_fn = ctx.function()

    # Ziel 1: Funktion mit Parameter und return (mit Wert)
    shape = fn is not None and _param_count(fn) >= 1 and _accepts(fn, 1) and _returns_value(fn)

    # Ziel 2: versteckte Tests - richtiger Rueckgabewert fuer andere Orte
    works = False
    failure = None
    crash = None
    if shape:
        works = True
        for ort in ("Hafen", "Südviertel"):
            ok, value, lines, error = _safe_call(ctx, name, ort)
            if not ok:
                works, crash = False, error
                break
            if not (isinstance(value, str) and _loose(value) == _loose(f"Einsatz nach {ort}")):
                works, failure = False, (ort, value, lines)
                break

    # Ziel 3: Rueckgabe in einer Variable (meldung) speichern und diese ausgeben
    stored_names = []
    for node in ctx.nodes:
        if isinstance(node, ast.Assign) and isinstance(node.value, ast.Call) \
                and isinstance(node.value.func, ast.Name) and node.value.func.id == name:
            stored_names.extend(t.id for t in node.targets if isinstance(t, ast.Name))
    printed = [_norm(line) for line in ctx.run.lines]
    stored = False
    for var in stored_names:
        value = ctx.run.var(var)
        if isinstance(value, str) and _norm(value) and ctx.uses_name(var) \
                and any(_norm(value) in line for line in printed):
            stored = True
            break
    stored = shape and stored

    goals = [shape, works, stored]
    message = None
    if not shape:
        if fn is None and any_fn is not None:
            message = ctx.t(f"Deine Funktion heißt {any_fn.name}. Die Zentrale ruft aber einsatz_erstellen auf – benenne sie um.",
                            f"Your function is called {any_fn.name}, but the control centre calls einsatz_erstellen – rename it.")
        elif fn is None:
            message = ctx.t("Definiere die Funktion einsatz_erstellen mit einem Parameter für den Ort.",
                            "Define the function einsatz_erstellen with a parameter for the location.")
        elif _param_count(fn) == 0 or not _accepts(fn, 1):
            message = ctx.t("einsatz_erstellen braucht genau einen Parameter: den Ort, z. B. def einsatz_erstellen(ort):",
                            "einsatz_erstellen needs exactly one parameter: the location, e.g. def einsatz_erstellen(ort):")
        else:
            message = ctx.t("Deine Funktion zeigt die Meldung höchstens an – die Zentrale braucht sie aber als Rückgabewert. Gib den Text mit return zurück, statt ihn mit print() auszugeben.",
                            "Your function at most displays the message – but the control centre needs it as a return value. Give the text back with return instead of printing it.")
    elif not works:
        if crash is not None:
            message = _crash(ctx, crash, "Beim Testaufruf einsatz_erstellen(\"Hafen\") ist ein Fehler aufgetreten: ",
                             "The test call einsatz_erstellen(\"Hafen\") caused an error: ")
        else:
            ort, value, lines = failure
            expected = f"Einsatz nach {ort}"
            if value is None and lines:
                message = ctx.t(f"Test: einsatz_erstellen(\"{ort}\") zeigt die Meldung mit print() an, gibt aber None zurück. Schreibe den Text selbst hinter return – ohne print.",
                                f"Test: einsatz_erstellen(\"{ort}\") displays the message with print() but returns None. Put the text itself after return – without print.")
            elif value is None:
                message = ctx.t(f"Test: einsatz_erstellen(\"{ort}\") liefert None – es kommt nichts zurück. Steht return vielleicht in einem Zweig, der nicht läuft?",
                                f"Test: einsatz_erstellen(\"{ort}\") returns None – nothing comes back. Is return maybe in a branch that does not run?")
            elif isinstance(value, str) and "nordviertel" in value.lower():
                message = ctx.t(f"Test: einsatz_erstellen(\"{ort}\") sollte „{expected}“ zurückgeben, deine Funktion liefert {_show(value)}. Der Ort steht fest im Text – setze stattdessen den Parameter ein.",
                                f"Test: einsatz_erstellen(\"{ort}\") should return „{expected}“, but your function returns {_show(value)}. The location is fixed in the text – use the parameter instead.")
            elif not isinstance(value, str):
                message = ctx.t(f"Test: einsatz_erstellen(\"{ort}\") sollte einen einzigen Text zurückgeben („{expected}“), deine Funktion liefert {_show(value)}. Baue den Text z. B. mit einem f-String zusammen.",
                                f"Test: einsatz_erstellen(\"{ort}\") should return a single text („{expected}“), but your function returns {_show(value)}. Build the text e.g. with an f-string.")
            else:
                message = ctx.t(f"Test: einsatz_erstellen(\"{ort}\") sollte „{expected}“ zurückgeben, deine Funktion liefert {_show(value)}.",
                                f"Test: einsatz_erstellen(\"{ort}\") should return „{expected}“, but your function returns {_show(value)}.")
    elif not stored:
        if not stored_names:
            if _calls_to(ctx, name) and any(_loose(line).startswith("einsatz nach") for line in ctx.run.lines):
                message = ctx.t("Die Meldung erscheint schon! Die Zentrale will sie aber erst speichern, um sie weiterzuleiten: Speichere den Rückgabewert in der Variable meldung und gib dann meldung aus.",
                                "The message already appears! But the control centre wants to store it first to pass it on: store the return value in the variable meldung and then print meldung.")
            else:
                message = ctx.t("Rufe einsatz_erstellen für das Nordviertel auf und speichere das Ergebnis in der Variable meldung.",
                                "Call einsatz_erstellen for the Nordviertel and store the result in the variable meldung.")
        else:
            message = ctx.t(f"Die Meldung ist in {stored_names[0]} gespeichert – jetzt gib die Variable mit print() aus.",
                            f"The message is stored in {stored_names[0]} – now print the variable with print().")
    return ctx.result(goals, message)


# ---------------------------------------------------------------------------
# Level 18 - Krankenhausbetrieb: Liste, append, Index, len
# ---------------------------------------------------------------------------

HIDDEN_PATIENTS = ["Lea", "Ben", "Kemal", "Sara", "Tom"]


def _line_with(lines, token):
    """Gibt es eine Zeile, in der token als eigenes Wort vorkommt (z. B. "Mia" oder "Erster: Mia")?
    Ausgaben der ganzen Liste ("['Mia', ...]") zaehlen nicht."""
    pattern = re.compile(r"(?<!\w)" + re.escape(str(token)) + r"(?!\w)")
    return any(pattern.search(line) and not line.lstrip().startswith(("[", "(")) for line in lines)


def level_18(ctx):
    """Liste patienten, .append(), patienten[0] und len(); versteckter Test mit einer anderen Liste."""
    first = _top_assign(ctx, "patienten")
    final = ctx.run.var("patienten")
    literal_size = len(first.value.elts) if first is not None and isinstance(first.value, ast.List) else 0
    lines = [_norm(line) for line in ctx.run.lines]

    # Ziel 1: Liste mit mindestens drei Namen
    is_list = literal_size >= 3 and isinstance(final, list)

    # Versteckter Test: dieselbe Programmlogik mit einer anderen Patientenliste
    hidden_lines, hidden_final, crash = [], None, None
    if is_list:
        hidden, crash = _safe_run(ctx, overrides={"patienten": list(HIDDEN_PATIENTS)})
        if hidden is not None:
            hidden_lines = [_norm(line) for line in hidden.lines]
            hidden_final = hidden.var("patienten")

    # Ziel 2: .append() auf patienten, die Liste wird hinten laenger
    uses_append = any(isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr == "append"
                      and isinstance(node.func.value, ast.Name) and node.func.value.id == "patienten"
                      for node in ctx.nodes)
    hidden_ok = isinstance(hidden_final, list) and hidden_final[:len(HIDDEN_PATIENTS)] == HIDDEN_PATIENTS \
        and len(hidden_final) > len(HIDDEN_PATIENTS)
    appended = is_list and uses_append and len(final) > literal_size and hidden_ok

    # Ziel 3: erster Patient ueber den Index
    uses_index = any(isinstance(node, ast.Subscript) and isinstance(node.value, ast.Name) and node.value.id == "patienten"
                     and isinstance(node.ctx, ast.Load) for node in ctx.nodes)
    first_ok = is_list and len(final) > 0 and _line_with(lines, _norm(final[0]))
    first_hidden = _line_with(hidden_lines, HIDDEN_PATIENTS[0])
    indexed = is_list and uses_index and first_ok and first_hidden

    # Ziel 4: Anzahl mit len() nach dem append
    uses_len = ctx.calls("len") > 0
    count_ok = is_list and _line_with(lines, len(final))
    count_hidden = isinstance(hidden_final, list) and _line_with(hidden_lines, len(hidden_final))
    counted = is_list and uses_len and count_ok and count_hidden

    goals = [is_list, appended, indexed, counted]
    message = None
    if not is_list:
        if first is None and ctx.assigned("patienten"):
            message = ctx.t("Lege die Liste patienten ganz oben im Programm an (nicht eingerückt), z. B. patienten = [\"Mia\", ...].",
                            "Create the list patienten at the top of the program (not indented), e.g. patienten = [\"Mia\", ...].")
        elif first is None:
            message = ctx.t("Lege eine Liste mit dem Namen patienten an. Listen stehen in eckigen Klammern [ ], die Namen werden mit Kommas getrennt.",
                            "Create a list called patienten. Lists use square brackets [ ], the names are separated by commas.")
        elif not isinstance(first.value, ast.List):
            message = ctx.t("patienten soll eine Liste sein: eckige Klammern [ ] mit Namen darin, getrennt durch Kommas.",
                            "patienten should be a list: square brackets [ ] with names inside, separated by commas.")
        else:
            message = ctx.t("Die Liste braucht am Anfang mindestens drei Namen: Mia, Jonas und Aylin.",
                            "The list needs at least three names at the start: Mia, Jonas and Aylin.")
    elif not appended:
        if crash is not None:
            message = _crash(ctx, crash)
        elif not uses_append:
            message = ctx.t("Noah wird gerade eingeliefert. Hänge ihn mit patienten.append(...) hinten an die Liste an – schreib ihn nicht direkt in die erste Zeile.",
                            "Noah is just being admitted. Add him to the end of the list with patienten.append(...) – don't write him into the first line directly.")
        else:
            message = ctx.t("append wird zwar geschrieben, aber die Liste patienten wird nicht länger. Hängst du wirklich an patienten an – und wird die Liste danach nicht wieder überschrieben?",
                            "append is written, but the list patienten does not get longer. Do you really append to patienten – and is the list not overwritten afterwards?")
    elif not indexed:
        if crash is not None:
            message = _crash(ctx, crash)
        elif not uses_index:
            message = ctx.t("Gib den ersten Patienten über seinen Platz in der Liste aus: Der erste Platz hat den Index 0 – in eckigen Klammern hinter dem Listennamen.",
                            "Print the first patient using their position in the list: the first position has index 0 – in square brackets after the list name.")
        elif not first_ok:
            message = ctx.t(f"Der erste Patient ist {_show(final[0])}, aber diese Zeile fehlt in der Ausgabe. Denk daran: Gezählt wird ab 0.",
                            f"The first patient is {_show(final[0])}, but this line is missing in the output. Remember: counting starts at 0.")
        else:
            message = ctx.t(f"Versteckter Test: Mit der Liste {HIDDEN_PATIENTS} müsste „{HIDDEN_PATIENTS[0]}“ ausgegeben werden. Gib den Namen über den Index aus, statt ihn fest hinzuschreiben.",
                            f"Hidden test: with the list {HIDDEN_PATIENTS} „{HIDDEN_PATIENTS[0]}“ should be printed. Print the name via the index instead of writing it directly.")
    elif not counted:
        if crash is not None:
            message = _crash(ctx, crash)
        elif not uses_len:
            message = ctx.t("Wie viele Patienten sind jetzt im Krankenhaus? Lass Python zählen: len(...) liefert die Anzahl der Elemente einer Liste.",
                            "How many patients are in the hospital now? Let Python count: len(...) gives the number of elements in a list.")
        elif not count_ok and _line_with(lines, len(final) - 1):
            message = ctx.t("Du gibst die Anzahl aus, bevor Noah dazukommt. Gib len(...) erst nach dem append aus.",
                            "You print the count before Noah is added. Print len(...) only after the append.")
        elif not count_ok:
            message = ctx.t(f"Nach dem append sind {len(final)} Patienten in der Liste – diese Zahl soll mit len() ausgegeben werden.",
                            f"After the append there are {len(final)} patients in the list – print this number with len().")
        else:
            expected = len(hidden_final) if isinstance(hidden_final, list) else len(HIDDEN_PATIENTS) + 1
            message = ctx.t(f"Versteckter Test: Mit {len(HIDDEN_PATIENTS)} Patienten am Anfang müsste nach dem append {expected} ausgegeben werden. Lass len() zählen, statt die Zahl fest hinzuschreiben.",
                            f"Hidden test: starting with {len(HIDDEN_PATIENTS)} patients, {expected} should be printed after the append. Let len() count instead of writing the number directly.")
    return ctx.result(goals, message)


# ---------------------------------------------------------------------------
# Level 19 - Das Bildungszentrum: Dictionary + Funktion
# ---------------------------------------------------------------------------

def _report(data):
    return f"Schüler: {data['schueler']}, Klassen: {data['klassen']}"


def _report_key(text):
    return _loose(text).replace(" ,", ",")


def level_19(ctx):
    """Dictionary schule, schule["schueler"] += 5, schulbericht(daten) mit return, Bericht ausgeben; versteckte Tests."""
    first = _top_assign(ctx, "schule")
    school = ctx.run.var("schule")
    initial = _literal(first.value) if first is not None else None
    lines = {_report_key(line) for line in ctx.run.lines}

    # Ziel 1: Dictionary mit den Schluesseln "schueler" und "klassen" (Zahlen)
    is_dict = first is not None and isinstance(first.value, ast.Dict) and isinstance(school, dict) \
        and _is_number(school.get("schueler")) and _is_number(school.get("klassen"))

    base = dict(initial) if isinstance(initial, dict) else {"schueler": 30, "klassen": 2}

    def variant(schueler, klassen):
        data = dict(base)
        data["schueler"] = schueler
        data["klassen"] = klassen
        return data

    # Versteckter Test: das ganze Programm mit einer anderen Schule
    hidden, crash = (None, None)
    if is_dict:
        hidden, crash = _safe_run(ctx, overrides={"schule": variant(12, 1)})
    hidden_school = hidden.var("schule") if hidden is not None else None

    # Ziel 2: Schuelerzahl ueber den Schluessel um 5 erhoehen
    def key_target(node):
        return isinstance(node, ast.Subscript) and isinstance(node.value, ast.Name) and node.value.id == "schule" \
            and isinstance(node.slice, ast.Constant) and node.slice.value == "schueler"

    writes_key = any((isinstance(node, ast.AugAssign) and key_target(node.target))
                     or (isinstance(node, ast.Assign) and any(key_target(t) for t in node.targets))
                     for node in ctx.nodes)
    if is_dict and isinstance(initial, dict) and _is_number(initial.get("schueler")):
        plus_five_base = school.get("schueler") == initial["schueler"] + 5
    else:
        plus_five_base = is_dict  # Startwert nicht als Literal lesbar: der versteckte Test entscheidet
    plus_five_hidden = isinstance(hidden_school, dict) and hidden_school.get("schueler") == 17
    increased = is_dict and writes_key and plus_five_base and plus_five_hidden

    # Ziel 3: Funktion schulbericht(daten) gibt den Bericht mit return zurueck (versteckte Tests)
    fn = ctx.function("schulbericht")
    any_fn = ctx.function()
    fn_shape = fn is not None and _param_count(fn) >= 1 and _accepts(fn, 1)
    reports = False
    failure = None
    call_crash = None
    if fn_shape:
        reports = True
        for test in (variant(48, 3), variant(7, 1)):
            ok, value, _lines, error = _safe_call(ctx, "schulbericht", dict(test))
            if not ok:
                reports, call_crash = False, error
                break
            if not (isinstance(value, str) and _report_key(value) == _report_key(_report(test))):
                reports, failure = False, (test, value, _lines)
                break

    # Ziel 4: der Bericht fuer schule wird ausgegeben (auch mit anderen Daten)
    printed_base = is_dict and _report_key(_report(school)) in lines
    printed_hidden = False
    if hidden is not None and isinstance(hidden_school, dict) and "schueler" in hidden_school and "klassen" in hidden_school:
        printed_hidden = _report_key(_report(hidden_school)) in {_report_key(line) for line in hidden.lines}
    printed = is_dict and fn is not None and _called_outside(ctx, fn) and printed_base and printed_hidden

    goals = [is_dict, increased, reports, printed]
    message = None
    if not is_dict:
        if first is None:
            message = ctx.t("Lege ganz oben das Dictionary schule an – in geschweiften Klammern { } mit den Schlüsseln \"schueler\" und \"klassen\".",
                            "At the top, create the dictionary schule – in curly braces { } with the keys \"schueler\" and \"klassen\".")
        elif not isinstance(first.value, ast.Dict):
            message = ctx.t("schule soll ein Dictionary sein: geschweifte Klammern { } mit Paaren aus Schlüssel und Wert, z. B. \"klassen\": 2.",
                            "schule should be a dictionary: curly braces { } with key-value pairs, e.g. \"klassen\": 2.")
        else:
            message = ctx.t("Im Dictionary schule fehlen noch Einträge: \"schueler\" mit 30 und \"klassen\" mit 2 (jeweils als Zahl).",
                            "The dictionary schule is still missing entries: \"schueler\" with 30 and \"klassen\" with 2 (as numbers).")
    elif not increased:
        if crash is not None:
            message = _crash(ctx, crash)
        elif not writes_key:
            message = ctx.t("Fünf neue Kinder kommen an die Schule. Erhöhe den Wert im Dictionary über den Schlüssel \"schueler\" um 5 – ändere nicht die erste Zeile.",
                            "Five new children join the school. Increase the value in the dictionary via the key \"schueler\" by 5 – don't change the first line.")
        elif not plus_five_base:
            message = ctx.t("Die Schülerzahl soll um genau 5 steigen. Prüfe deine Rechnung beim Schlüssel \"schueler\".",
                            "The number of students should rise by exactly 5. Check your calculation for the key \"schueler\".")
        else:
            message = ctx.t("Versteckter Test: Bei einer Schule mit 12 Schülern müssten es danach 17 sein. Rechne mit dem alten Wert (+= 5), statt die neue Zahl fest einzutragen.",
                            "Hidden test: a school with 12 students should have 17 afterwards. Calculate with the old value (+= 5) instead of writing the new number directly.")
    elif not reports:
        if fn is None and any_fn is not None:
            message = ctx.t(f"Deine Funktion heißt {any_fn.name}. Mira ruft sie unter dem Namen schulbericht auf – benenne sie um.",
                            f"Your function is called {any_fn.name}, but Mira calls it schulbericht – rename it.")
        elif fn is None:
            message = ctx.t("Definiere die Funktion schulbericht mit einem Parameter (z. B. daten), die den Bericht als Text zurückgibt.",
                            "Define the function schulbericht with one parameter (e.g. daten) that returns the report as text.")
        elif not fn_shape:
            message = ctx.t("schulbericht braucht genau einen Parameter – darin kommt das Dictionary der Schule an.",
                            "schulbericht needs exactly one parameter – the school's dictionary arrives in it.")
        elif call_crash is not None:
            message = _crash(ctx, call_crash, "Beim Testaufruf von schulbericht mit einer anderen Schule ist ein Fehler aufgetreten: ",
                             "Calling schulbericht with another school caused an error: ")
        else:
            test, value, test_lines = failure
            expected = _report(test)
            shown = {"schueler": test["schueler"], "klassen": test["klassen"]}
            if value is None and test_lines:
                message = ctx.t("Deine Funktion gibt den Bericht mit print() aus. Mira braucht ihn aber als Rückgabewert: Gib den Text mit return zurück.",
                                "Your function prints the report with print(). But Mira needs it as a return value: give the text back with return.")
            elif value is None:
                message = ctx.t("schulbericht gibt noch nichts zurück (None). Gib den Bericht mit return zurück.",
                                "schulbericht does not return anything yet (None). Give the report back with return.")
            elif isinstance(value, str) and isinstance(school, dict) and _report_key(value) == _report_key(_report(school)):
                message = ctx.t(f"Test: schulbericht({shown}) sollte „{expected}“ liefern, deine Funktion liefert {_show(value)}. Sie benutzt die Werte von schule statt die des Parameters – lies die Werte aus dem Parameter.",
                                f"Test: schulbericht({shown}) should return „{expected}“, but your function returns {_show(value)}. It uses the values of schule instead of the parameter – read the values from the parameter.")
            else:
                message = ctx.t(f"Test: schulbericht({shown}) sollte „{expected}“ liefern, deine Funktion liefert {_show(value)}. Lies die Werte mit daten[\"schueler\"] und daten[\"klassen\"] aus.",
                                f"Test: schulbericht({shown}) should return „{expected}“, but your function returns {_show(value)}. Read the values with daten[\"schueler\"] and daten[\"klassen\"].")
    elif not printed:
        if crash is not None:
            message = _crash(ctx, crash)
        elif not _called_outside(ctx, fn):
            message = ctx.t("Die Funktion ist fertig! Rufe sie jetzt mit dem Dictionary schule auf und gib den Bericht mit print() aus.",
                            "The function is ready! Now call it with the dictionary schule and print the report with print().")
        elif not printed_base:
            message = ctx.t(f"Der Bericht für die Stadtschule fehlt in der Ausgabe. Erwartet: „{_report(school)}“ – rufe schulbericht mit schule auf und gib das Ergebnis aus.",
                            f"The report for the city school is missing in the output. Expected: „{_report(school)}“ – call schulbericht with schule and print the result.")
        else:
            message = ctx.t("Versteckter Test: Mit anderen Schuldaten erscheint trotzdem der alte Bericht. Gib das Ergebnis von schulbericht(schule) aus, statt den Text fest hinzuschreiben.",
                            "Hidden test: with other school data the old report still appears. Print the result of schulbericht(schule) instead of writing the text directly.")
    return ctx.result(goals, message)


# ---------------------------------------------------------------------------
# Level 20 - Der Systemcheck: CITY SYSTEM CONTROL (Transfer)
# ---------------------------------------------------------------------------

CITY_DEFAULT = {"einwohner": 120, "wohnplaetze": 110, "strom": True, "verkehr": "hoch", "lager": 40, "freie_betten": 20}
DISTRICTS_DEFAULT = ["Nord", "Mitte", "Sued"]

# Versteckte Tests: jede Regel kippt mindestens einmal, inklusive Grenzfaellen (gleich viele, genau 30, 0 Betten)
CITY_TESTS = [
    ({"einwohner": 80, "wohnplaetze": 100, "strom": False, "verkehr": "niedrig", "lager": 10, "freie_betten": 5},
     ["Hafen", "Altstadt"]),
    ({"einwohner": 200, "wohnplaetze": 200, "strom": True, "verkehr": "mittel", "lager": 30, "freie_betten": 0},
     ["West", "Ost", "Zentrum", "Ufer"]),
    ({"einwohner": 50, "wohnplaetze": 40, "strom": True, "verkehr": "hoch", "lager": 29, "freie_betten": 3},
     ["Nord"]),
]

# (Zeile, Regel -> True = OK, beteiligte Schluessel, Regeltext de, Regeltext en)
SYSTEMS = [
    ("ENERGIE", lambda s: bool(s["strom"]), ("strom",),
     "OK, wenn strom True ist, sonst WARNUNG.", "OK if strom is True, otherwise WARNUNG."),
    ("WOHNRAUM", lambda s: s["einwohner"] <= s["wohnplaetze"], ("einwohner", "wohnplaetze"),
     "WARNUNG, wenn es mehr Einwohner als Wohnplätze gibt, sonst OK.",
     "WARNUNG if there are more inhabitants than housing places, otherwise OK."),
    ("VERKEHR", lambda s: s["verkehr"] != "hoch", ("verkehr",),
     "WARNUNG, wenn verkehr \"hoch\" ist, sonst OK.", "WARNUNG if verkehr is \"hoch\", otherwise OK."),
    ("PRODUKTION", lambda s: s["lager"] >= 30, ("lager",),
     "OK, wenn lager mindestens 30 ist (30 zählt auch), sonst WARNUNG.",
     "OK if lager is at least 30 (30 counts too), otherwise WARNUNG."),
    ("GESUNDHEIT", lambda s: s["freie_betten"] > 0 and bool(s["strom"]), ("freie_betten", "strom"),
     "OK, wenn freie_betten größer als 0 ist und strom True ist, sonst WARNUNG.",
     "OK if freie_betten is greater than 0 and strom is True, otherwise WARNUNG."),
]

SYSTEM_LINE = re.compile(r"^([^\s:]+) ?: ?(.*)$")


def _colon(text):
    """Normalisierte Zeile: einfache Leerzeichen, genau ein Leerzeichen nach dem Doppelpunkt."""
    return re.sub(r"\s*:\s*", ": ", _norm(text)).strip()


def _system_statuses(lines, label):
    """Alle Status-Angaben aus Zeilen der Form LABEL: STATUS (Gross-/Kleinschreibung egal)."""
    found = []
    for line in lines:
        match = SYSTEM_LINE.match(_norm(line))
        if match and match.group(1).upper() == label:
            found.append(match.group(2).strip().upper().rstrip(".!").strip() or "?")
    return found


def _district_lines(lines):
    return [_colon(line).lower() for line in lines if _norm(line).lower().startswith("stadtteil ")]


def _describe_data(city, keys):
    return ", ".join(f"{key} = {city[key]!r}" for key in keys)


def level_20(ctx):
    """CITY SYSTEM CONTROL: 6 Zeilen = 6 Ziele, jede mit Verhaltens- und Konzeptpruefung; versteckte Tests mit anderen Daten."""
    nodes = ctx.nodes
    city_assign = _top_assign(ctx, "stadt")
    districts_assign = _top_assign(ctx, "stadtteile")
    city_literal = _literal(city_assign.value) if city_assign is not None else None
    districts_literal = _literal(districts_assign.value) if districts_assign is not None else None

    data_ok = isinstance(city_literal, dict) and all(key in city_literal for key in CITY_DEFAULT) \
        and isinstance(districts_literal, list) and isinstance(ctx.run.var("stadtteile"), list) \
        and isinstance(ctx.run.var("stadt"), dict)
    base_city = dict(city_literal) if data_ok else dict(CITY_DEFAULT)
    base_districts = list(districts_literal) if data_ok else list(DISTRICTS_DEFAULT)

    # --- Konzepte (AST) ---
    functions = [node for node in nodes if isinstance(node, ast.FunctionDef)]
    f_func = any(_param_count(fn) >= 1 and _returns_value(fn) and _called_outside(ctx, fn) for fn in functions)
    f_if = any(isinstance(node, (ast.If, ast.IfExp)) for node in nodes)
    f_key = any(isinstance(node, ast.Subscript) and isinstance(node.slice, ast.Constant) and isinstance(node.slice.value, str)
                for node in nodes) or ctx.calls("get") > 0
    compares = [op for node in nodes if isinstance(node, ast.Compare) for op in node.ops]
    f_order = any(isinstance(op, (ast.Lt, ast.LtE, ast.Gt, ast.GtE)) for op in compares)
    f_equal = any(isinstance(op, (ast.Eq, ast.NotEq, ast.In, ast.NotIn)) for op in compares)
    f_bool = any(isinstance(node, ast.BoolOp) for node in nodes)
    f_loop = any(isinstance(node, (ast.For, ast.While)) and any(isinstance(sub, ast.Name) and sub.id == "stadtteile"
                                                               for sub in ast.walk(node))
                 for node in nodes)

    # --- Testlaeufe: eigene Daten + versteckte Tests ---
    runs = [(base_city, base_districts, ctx.run.lines, None)]
    if data_ok:
        for city_values, districts in CITY_TESTS:
            city = dict(base_city)
            city.update(city_values)
            lines, error = _execute(ctx, {"stadt": city, "stadtteile": list(districts)})
            runs.append((city, list(districts), lines, error))

    goals = []
    reasons = []  # je Zeile: None (ok) oder Meldung

    # Zeilen 1-5: Systeme
    concept_rows = {
        "ENERGIE": [],
        "WOHNRAUM": [("order", f_order)],
        "VERKEHR": [("equal", f_equal)],
        "PRODUKTION": [("order", f_order)],
        "GESUNDHEIT": [("bool", f_bool)],
    }
    for label, rule, keys, rule_de, rule_en in SYSTEMS:
        reason = None
        if not data_ok:
            reason = ("data",)
        else:
            for index, (city, districts, lines, error) in enumerate(runs):
                expected = "OK" if rule(city) else "WARNUNG"
                statuses = _system_statuses(lines, label)
                if not statuses:
                    reason = ("crash", city, districts, error) if error else ("missing",)
                    break
                if any(status != expected for status in statuses):
                    got = ", ".join(dict.fromkeys(statuses))
                    reason = ("wrong", index, city, expected, got)
                    break
        if reason is None:
            for kind, present in [("func", f_func), ("if", f_if), ("key", f_key)] + concept_rows[label]:
                if not present:
                    reason = ("concept", kind)
                    break
        goals.append(reason is None)
        reasons.append((label, keys, rule_de, rule_en, reason))

    # Zeile 6: Stadtteile
    reason = None
    if not data_ok:
        reason = ("data",)
    else:
        for index, (city, districts, lines, error) in enumerate(runs):
            expected = sorted(_colon(f"STADTTEIL {name}: verbunden").lower() for name in districts)
            actual = _district_lines(lines)
            if sorted(actual) != expected:
                if error and len(actual) < len(expected):
                    reason = ("crash", city, districts, error)
                elif not actual and index == 0:
                    reason = ("missing",)
                else:
                    reason = ("wrong", index, districts, len(expected), len(actual), actual)
                break
        if reason is None and not f_loop:
            reason = ("concept", "loop")
    goals.append(reason is None)
    reasons.append(("STADTTEILE", (), "", "", reason))

    message = None
    for label, keys, rule_de, rule_en, reason in reasons:
        if reason is None:
            continue
        message = _level_20_message(ctx, label, keys, rule_de, rule_en, reason)
        break
    return ctx.result(goals, message, board=list(goals))


def _level_20_message(ctx, label, keys, rule_de, rule_en, reason):
    kind = reason[0]
    rule = ctx.t(rule_de, rule_en)
    if kind == "data":
        return ctx.t("Die Stadtdaten fehlen oder sind unvollständig. Lass stadt (Dictionary mit allen sechs Schlüsseln) und stadtteile (Liste) ganz oben im Code stehen.",
                     "The city data is missing or incomplete. Keep stadt (dictionary with all six keys) and stadtteile (list) at the very top of the code.")
    if label == "STADTTEILE":
        if kind == "missing":
            return ctx.t("STADTTEILE: Gib für jeden Stadtteil eine Zeile im Format STADTTEIL Nord: verbunden aus.",
                         "STADTTEILE: print one line per district in the format STADTTEIL Nord: verbunden.")
        if kind == "crash":
            _city, districts, error = reason[1], reason[2], reason[3]
            return ctx.t(f"STADTTEILE: Bei einem versteckten Test mit stadtteile = {districts} ist dein Programm abgestürzt: {error.get('title', '')}. {error.get('text', '')} Nutze eine Schleife über die Liste, dann passt es zu jeder Länge.",
                         f"STADTTEILE: in a hidden test with stadtteile = {districts} your program crashed: {error.get('title', '')}. {error.get('text', '')} Use a loop over the list, then it fits any length.")
        if kind == "wrong":
            index, districts, n_expected, n_actual, actual = reason[1:]
            example = f"STADTTEIL {districts[0]}: verbunden" if districts else ""
            if index == 0:
                return ctx.t(f"STADTTEILE: Erwartet werden {n_expected} Zeilen wie „{example}“ – eine für jeden Eintrag in stadtteile. Dein Programm gibt {n_actual} passende Zeile(n) aus. Prüfe das Format.",
                             f"STADTTEILE: {n_expected} lines like „{example}“ are expected – one for each entry in stadtteile. Your program prints {n_actual} matching line(s). Check the format.")
            return ctx.t(f"STADTTEILE stimmt noch nicht mit anderen Daten: Bei stadtteile = {districts} erwartet die Zentrale {n_expected} Zeile(n) wie „{example}“, dein Programm gibt {n_actual} aus. Gehe mit einer Schleife durch die Liste stadtteile, statt die Namen fest hinzuschreiben.",
                         f"STADTTEILE does not work with other data yet: with stadtteile = {districts} the control centre expects {n_expected} line(s) like „{example}“, your program prints {n_actual}. Loop through the list stadtteile instead of writing the names directly.")
        return ctx.t("STADTTEILE: Die Zeilen stimmen – nutze dafür aber eine Schleife über die Liste stadtteile (for ... in stadtteile).",
                     "STADTTEILE: the lines are right – but use a loop over the list stadtteile (for ... in stadtteile).")

    if kind == "missing":
        return ctx.t(f"{label}: Diese Zeile fehlt noch. Gib sie im Format {label}: OK oder {label}: WARNUNG aus. Regel: {rule}",
                     f"{label}: this line is still missing. Print it in the format {label}: OK or {label}: WARNUNG. Rule: {rule}")
    if kind == "crash":
        city, districts, error = reason[1], reason[2], reason[3]
        return ctx.t(f"{label}: Bei einem versteckten Test mit anderen Stadtdaten ({_describe_data(city, keys)}) ist dein Programm abgestürzt: {error.get('title', '')}. {error.get('text', '')}",
                     f"{label}: in a hidden test with other city data ({_describe_data(city, keys)}) your program crashed: {error.get('title', '')}. {error.get('text', '')}")
    if kind == "wrong":
        index, city, expected, got = reason[1:]
        if index == 0:
            return ctx.t(f"{label}: Dein Programm meldet {got}, nach den Stadtdaten müsste es {expected} sein. Regel: {rule}",
                         f"{label}: your program reports {got}, but according to the city data it should be {expected}. Rule: {rule}")
        return ctx.t(f"{label} stimmt mit deinen Daten, aber nicht mit anderen: Bei {_describe_data(city, keys)} erwartet die Zentrale {label}: {expected}, dein Programm meldet {got}. Regel: {rule} Lies die Werte aus stadt, statt das Ergebnis fest hinzuschreiben.",
                     f"{label} works with your data but not with other data: with {_describe_data(city, keys)} the control centre expects {label}: {expected}, your program reports {got}. Rule: {rule} Read the values from stadt instead of writing the result directly.")
    concept = reason[1]
    texts = {
        "func": ("Die Werte stimmen! Jetzt fehlt noch deine Funktion: Schreibe eine Funktion mit Parameter, die \"OK\" oder \"WARNUNG\" mit return zurückgibt, und nutze sie für die Systemzeilen.",
                 "The values are right! Now your function is missing: write a function with a parameter that returns \"OK\" or \"WARNUNG\" with return, and use it for the system lines."),
        "if": ("Die Entscheidung zwischen OK und WARNUNG soll mit einer Bedingung fallen (if/else).",
               "The decision between OK and WARNUNG should be made with a condition (if/else)."),
        "key": ("Lies die Werte über ihre Schlüssel aus dem Dictionary, z. B. stadt[\"strom\"].",
                "Read the values from the dictionary by their keys, e.g. stadt[\"strom\"]."),
        "order": ("Vergleiche die Zahlen mit einem Vergleichsoperator (<, <=, > oder >=).",
                  "Compare the numbers with a comparison operator (<, <=, > or >=)."),
        "equal": ("Vergleiche den Text in stadt[\"verkehr\"] mit == oder !=.",
                  "Compare the text in stadt[\"verkehr\"] with == or !=."),
        "bool": ("Hier müssen zwei Bedingungen gleichzeitig stimmen – verbinde sie mit dem logischen Operator and.",
                 "Here two conditions must be true at the same time – combine them with the logical operator and."),
    }
    de, en = texts.get(concept, ("Prüfe die Anforderungen der Mission.", "Check the mission requirements."))
    return f"{label}: " + ctx.t(de, en)
