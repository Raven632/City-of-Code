"""Kapitel III - Die Stadt waechst (Level 11-14): for, range(), Akkumulator, while, Schleife + if.

Pruefebenen je Level (Production Master, Abschnitt 45):
  - Konzept (AST): Schleifenart, range(), += in der Schleife, if in der Schleife
  - Hidden Tests: anderer Startwert per overrides (Level 12 holz, Level 13 lampen)
  - Verhalten: exakte Zeilen dort, wo das Spiel die Ausgabe liest ("Wohnhaus N geplant",
    "Lampe N aktiviert", "Behälter N geleert")
Gegen fest einprogrammierte Ausgaben (neun print-Befehle statt Schleife) hilft in Level 11 und 14,
dass die Zeilen aus einem print in der Schleife kommen muessen und hoechstens MAX_PRINTS print-Befehle
im Programm stehen.
"""

import ast
import re

MAX_PRINTS = 4  # Musterloesungen brauchen 2; Platz fuer 2 zusaetzliche hilfreiche Ausgaben


# ---------------------------------------------------------------------------
# Hilfsfunktionen
# ---------------------------------------------------------------------------

def _is_print(node):
    return isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == "print"


def _is_range(node):
    return isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == "range"


def _loops(ctx, kinds=(ast.For, ast.While)):
    return [node for node in ctx.nodes if isinstance(node, kinds)]


def _range_loops(ctx):
    return [node for node in ctx.nodes if isinstance(node, ast.For) and _is_range(node.iter)]


def _body_nodes(loop):
    """Alle Knoten im Rumpf einer Schleife (ohne Kopfzeile und ohne else-Block)."""
    for stmt in loop.body:
        yield from ast.walk(stmt)


def _prints_in(loop):
    return [node for node in _body_nodes(loop) if _is_print(node)]


def _texts(node):
    """Alle String-Konstanten in einem Knoten (auch Teile von f-Strings), kleingeschrieben."""
    return " ".join(n.value for n in ast.walk(node)
                    if isinstance(n, ast.Constant) and isinstance(n.value, str)).casefold()


def _clean(lines):
    return [str(line).strip() for line in lines]


def _norm(text):
    """Toleranter Vergleich fuer Abschlusszeilen: Leerzeichen zusammenfassen, Satzzeichen am Ende egal."""
    return " ".join(str(text).split()).rstrip("!.").strip().casefold()


def _first_number(text):
    match = re.search(r"-?\d+", text)
    return int(match.group()) if match else None


def _numbered(lines, prefixes):
    """Zeilen, die mit einem der Praefixe beginnen und eine Zahl enthalten: [(index, zeile), ...]."""
    found = []
    for index, line in enumerate(lines):
        low = line.casefold()
        if any(low.startswith(prefix) for prefix in prefixes) and re.search(r"\d", line):
            found.append((index, line))
    return found


def _unnumbered(lines, prefixes):
    """Zeilen mit dem Praefix, aber ohne Zahl (z. B. "Wohnhaus geplant")."""
    return [line for line in lines
            if any(line.casefold().startswith(prefix) for prefix in prefixes) and not re.search(r"\d", line)]


def _top_assign(ctx, name):
    """Wert der ersten Zuweisung name = ... auf oberster Ebene (genau dieser Wert wird in Hidden Tests ersetzt)."""
    for stmt in ctx.tree.body:
        if isinstance(stmt, ast.Assign) and len(stmt.targets) == 1 and isinstance(stmt.targets[0], ast.Name) \
                and stmt.targets[0].id == name:
            return stmt.value
        if isinstance(stmt, ast.AnnAssign) and isinstance(stmt.target, ast.Name) and stmt.target.id == name \
                and stmt.value is not None:
            return stmt.value
    return None


def _int_constant(node):
    if isinstance(node, ast.Constant) and isinstance(node.value, int) and not isinstance(node.value, bool):
        return node.value
    return None


def _is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _grows(node, name):
    """Erhoeht node die Variable name?  name += x  oder  name = name + x"""
    if isinstance(node, ast.AugAssign) and isinstance(node.target, ast.Name) and node.target.id == name:
        return isinstance(node.op, ast.Add)
    if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == name for t in node.targets):
        value = node.value
        return isinstance(value, ast.BinOp) and isinstance(value.op, ast.Add) and any(
            isinstance(side, ast.Name) and side.id == name for side in (value.left, value.right))
    return False


def _shows(line, value):
    """Steht der Zahlenwert value als eigene Zahl in der Zeile? ("50", "Holz: 50", aber nicht "150")"""
    return re.search(r"(?<![\d.])" + re.escape(str(value)) + r"(?![\d.])", line) is not None


def _numbered_message(ctx, actual, expected, start_hint=None, count_hint=None, output=None):
    """Erklaert den ersten Unterschied zwischen nummerierten Zeilen (z. B. "Lampe 1 aktiviert").

    actual/expected sind Listen von Zeilen; start_hint/count_hint sind (de, en)-Paare mit einem Tipp;
    output = alle Ausgabezeilen (um zu zeigen, was stattdessen erscheint).
    """
    if actual == expected:
        return None
    sample = expected[0]
    if not actual:
        other = next((line for line in (output or []) if re.search(r"\d", line)), None)
        if other:
            return ctx.t(f"Dein Programm gibt z. B. „{other}“ aus. Jede Zeile soll genau so aussehen: „{sample}“.",
                         f'Your program prints e.g. "{other}". Every line must look exactly like this: "{sample}".')
        return ctx.t(f"Es erscheint noch keine Zeile wie „{sample}“.", f'No line like "{sample}" appears yet.')
    if [" ".join(line.split()) for line in actual] == expected:
        return ctx.t(f"Fast! Achte auf genau ein Leerzeichen zwischen den Wörtern, z. B. „{sample}“.",
                     f'Almost! Use exactly one space between the words, e.g. "{sample}".')
    numbers = [_first_number(line) for line in actual]
    wanted = [_first_number(line) for line in expected]
    if numbers == wanted:
        bad, good = next((a, e) for a, e in zip(actual, expected) if a != e)
        return ctx.t(f"Die Zahlen stimmen, aber die Schreibweise nicht: Statt „{bad}“ muss die Zeile genau „{good}“ lauten.",
                     f'The numbers are right, but the wording is not: instead of "{bad}" the line must read exactly "{good}".')
    if len(actual) > 1 and len(set(numbers)) == 1:
        return ctx.t("Alle Zeilen haben dieselbe Nummer. Setze die Schleifenvariable (oder den Zähler) in den Text ein, "
                     "damit sich die Nummer bei jedem Durchlauf ändert.",
                     "All lines have the same number. Put the loop variable (or the counter) into the text "
                     "so that the number changes in every pass.")
    if numbers[0] != wanted[0]:
        text = ctx.t(f"Deine Zählung beginnt bei {numbers[0]}, sie soll aber bei {wanted[0]} beginnen („{sample}“).",
                     f'Your count starts at {numbers[0]}, but it should start at {wanted[0]} ("{sample}").')
        if start_hint:
            text += " " + ctx.t(*start_hint)
        return text
    twice = next((line for i, line in enumerate(actual) if line in actual[:i]), None)
    if twice:
        return ctx.t(f"Die Zeile „{twice}“ erscheint mehrmals – jede Nummer soll nur einmal vorkommen. "
                     "Stehen noch einzelne print-Befehle neben der Schleife?",
                     f'The line "{twice}" appears more than once – every number should appear only once. '
                     "Are there still single print commands next to the loop?")
    if len(actual) != len(expected):
        text = ctx.t(f"Es sollen genau {len(expected)} Zeilen sein ({wanted[0]} bis {wanted[-1]}), dein Programm gibt {len(actual)} aus.",
                     f"There should be exactly {len(expected)} lines ({wanted[0]} to {wanted[-1]}); your program prints {len(actual)}.")
        if count_hint:
            text += " " + ctx.t(*count_hint)
        return text
    bad, good = next((a, e) for a, e in zip(actual, expected) if a != e)
    return ctx.t(f"Prüfe die Zeile „{bad}“ – an dieser Stelle wird „{good}“ erwartet.",
                 f'Check the line "{bad}" – "{good}" is expected at this point.')


def _first_message(pairs):
    """Meldung zum ersten nicht erfuellten Ziel. pairs = [(erfuellt, meldung_oder_funktion), ...]"""
    for done, message in pairs:
        if not done:
            return message() if callable(message) else message
    return None


# ---------------------------------------------------------------------------
# Level 11 - Wohnungsnot: for, range()
# ---------------------------------------------------------------------------

def level_11(ctx):
    """9 Wohnhaeuser (Nr. 2-10) mit einer for-Schleife planen, danach einmal den Wohnkomplex."""
    lines = _clean(ctx.run.lines)
    loops = _range_loops(ctx)
    loop_prints = any(_prints_in(loop) for loop in loops)
    prints = ctx.calls("print")

    # Ziel 1: for-Schleife mit range(), der print steht in der Schleife (keine neun einzelnen print-Befehle)
    goal_loop = bool(loops) and loop_prints and prints <= MAX_PRINTS

    # Ziel 2: genau die Zeilen "Wohnhaus 2 geplant" ... "Wohnhaus 10 geplant" (das Spiel liest dieses Format)
    expected = [f"Wohnhaus {n} geplant" for n in range(2, 11)]
    houses = _numbered(lines, ("wohnhaus",))
    house_lines = [line for _, line in houses]
    goal_houses = house_lines == expected

    # Ziel 3: "Wohnkomplex geplant" genau einmal, nach dem letzten Wohnhaus
    complex_idx = [i for i, line in enumerate(lines) if _norm(line) == "wohnkomplex geplant"]
    last_house = houses[-1][0] if houses else None
    goal_complex = len(complex_idx) == 1 and last_house is not None and complex_idx[0] > last_house

    def loop_message():
        if not ctx.has(ast.For):
            if ctx.has(ast.While):
                return ctx.t("Nutze in dieser Mission eine for-Schleife mit range() – sie zählt die Durchläufe für dich.",
                             "Use a for loop with range() in this mission – it counts the passes for you.")
            return ctx.t("Lass eine for-Schleife die Arbeit machen: Sie wiederholt einen eingerückten print-Befehl für jedes Haus. "
                         "range(9) sorgt für neun Durchläufe.",
                         "Let a for loop do the work: it repeats an indented print command for every house. "
                         "range(9) gives you nine passes.")
        if not loops:
            return ctx.t("Deine for-Schleife soll mit range() laufen, z. B. range(9) – so entstehen die Hausnummern von selbst.",
                         "Your for loop should use range(), e.g. range(9) – that way the house numbers come by themselves.")
        if not loop_prints:
            return ctx.t("Der print für die Wohnhäuser muss eingerückt in der Schleife stehen, damit er bei jedem Durchlauf ausgeführt wird.",
                         "The print for the houses must be indented inside the loop so that it runs in every pass.")
        return ctx.t(f"Du brauchst keine {prints} print()-Befehle: Ein einziger print in der Schleife plant alle neun Wohnhäuser.",
                     f"You don't need {prints} print() commands: a single print inside the loop plans all nine houses.")

    def houses_message():
        if not houses and _unnumbered(lines, ("wohnhaus",)):
            return ctx.t("Jedes Wohnhaus braucht seine Nummer, z. B. „Wohnhaus 2 geplant“. Setze die Zahl mit einem f-String in den Text ein.",
                         'Every house needs its number, e.g. "Wohnhaus 2 geplant". Put the number into the text with an f-string.')
        return _numbered_message(
            ctx, house_lines, expected,
            start_hint=("Wohnhaus 1 steht schon. Tipp: range(9) liefert 0 bis 8 – wie viel musst du dazuzählen?",
                        "House 1 already exists. Tip: range(9) gives 0 to 8 – how much do you have to add?"),
            count_hint=("Prüfe die Zahlen in range().", "Check the numbers in range()."),
            output=lines)

    def complex_message():
        if len(complex_idx) > 1:
            return ctx.t(f"Der Wohnkomplex wird {len(complex_idx)}-mal geplant, es gibt aber nur einen. "
                         "Steht sein print noch eingerückt in der Schleife?",
                         f"The residential complex is planned {len(complex_idx)} times, but there is only one. "
                         "Is its print still indented inside the loop?")
        if complex_idx:
            return ctx.t("Der Wohnkomplex kommt erst nach den Wohnhäusern – setze seinen print hinter die Schleife (ohne Einrückung).",
                         "The residential complex comes after the houses – put its print after the loop (not indented).")
        similar = [line for line in lines if "wohnkomplex" in line.casefold()]
        if similar:
            return ctx.t(f"Fast: Statt „{similar[0]}“ soll die Zeile genau „Wohnkomplex geplant“ lauten.",
                         f'Almost: instead of "{similar[0]}" the line should read exactly "Wohnkomplex geplant".')
        return ctx.t("Plane nach der Schleife noch einmal den Wohnkomplex („Wohnkomplex geplant“) – ohne Einrückung, damit es nur einmal passiert.",
                     'After the loop, plan the residential complex once ("Wohnkomplex geplant") – not indented, so it happens only once.')

    goals = [goal_loop, goal_houses, goal_complex]
    message = _first_message([(goal_loop, loop_message), (goal_houses, houses_message), (goal_complex, complex_message)])
    return ctx.result(goals, message)


# ---------------------------------------------------------------------------
# Level 12 - Holzversorgung: Schleife + Akkumulator
# ---------------------------------------------------------------------------

# Hidden Test: das Lager startet schon mit 50 Holz -> erwartet 50 + 50 = 100 (eine feste Ausgabe "50" faellt auf).
# Der Hidden Test laeuft nur, wenn die eigene Ausfuehrung 50 ergibt. Eine while-Schleife, die nur holz prueft,
# war bei holz == 50 schon fertig - mit Startwert 50 endet sie also sofort (keine Endlosschleife im Hidden Test).
HOLZ_HIDDEN_START = 50


def level_12(ctx):
    """holz = 0, fuenf Lieferungen zu je 10 in einer Schleife (holz += 10), am Ende den Bestand ausgeben."""
    lines = _clean(ctx.run.lines)
    loops = _loops(ctx)
    holz = ctx.run.var("holz")
    numeric = _is_number(holz)
    grows_in_loop = any(_grows(node, "holz") for loop in loops for node in _body_nodes(loop))
    start = _top_assign(ctx, "holz")

    # Hidden Test: gleicher Code, aber im Lager liegen schon 50 Holz
    hidden = None
    hidden_holz = None
    if numeric and holz == 50:
        hidden = ctx.run_with(inputs=ctx.inputs, overrides={"holz": HOLZ_HIDDEN_START})
        hidden_holz = hidden.var("holz")
    hidden_ok = _is_number(hidden_holz) and hidden_holz == HOLZ_HIDDEN_START + 50

    # Ziel 1: eine Schleife wiederholt die Lieferungen
    goal_loop = bool(loops)
    # Ziel 2: in der Schleife wird zu holz dazugezaehlt; ergibt 50 (und 100 im Hidden Test)
    goal_add = grows_in_loop and numeric and holz == 50 and hidden_ok
    # Ziel 3: die letzte Ausgabe zeigt den Bestand - auch im Hidden Test (also keine feste Zahl)
    own_shown = bool(lines) and numeric and _shows(lines[-1], holz)
    hidden_lines = _clean(hidden.lines) if hidden is not None else []
    hidden_shown = bool(hidden_lines) and _is_number(hidden_holz) and _shows(hidden_lines[-1], hidden_holz)
    # ohne Hidden Test (Bestand falsch) kann Ziel 2 ohnehin nicht erfuellt sein
    goal_print = own_shown and (hidden_shown if hidden is not None else True)

    def loop_message():
        return ctx.t("Lass eine for-Schleife die fünf Lieferungen durchlaufen – range(5) sorgt für fünf Durchläufe.",
                     "Let a for loop go through the five deliveries – range(5) gives you five passes.")

    def add_message():
        if holz is None:
            return ctx.t("Nutze die Variable holz für den Holzbestand – das Lager startet mit holz = 0.",
                         "Use the variable holz for the wood stock – the store starts with holz = 0.")
        if not numeric:
            return ctx.t("holz soll eine Zahl sein, kein Text: Schreibe die 0 ohne Anführungszeichen.",
                         "holz should be a number, not text: write the 0 without quotation marks.")
        if not grows_in_loop:
            overwritten = any(isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == "holz" for t in node.targets)
                              for loop in loops for node in _body_nodes(loop))
            if overwritten:
                return ctx.t("In der Schleife wird holz bei jeder Lieferung überschrieben. Mit += zählst du zum bisherigen Bestand dazu.",
                             "Inside the loop, holz is overwritten with every delivery. With += you add to the current stock.")
            if any(_grows(node, "holz") for node in ctx.nodes):
                return ctx.t("Das Dazuzählen steht außerhalb der Schleife und passiert nur einmal. Rücke es ein, damit es bei jeder Lieferung passiert.",
                             "The adding is outside the loop and happens only once. Indent it so it happens with every delivery.")
            return ctx.t("Zähle in der Schleife bei jeder Lieferung 10 Holz zum Bestand dazu – mit +=.",
                         "Inside the loop, add 10 wood to the stock with every delivery – using +=.")
        start_value = _int_constant(start)
        if start_value is not None and start_value != 0:
            return ctx.t("Das Lager ist am Anfang leer – starte mit holz = 0.",
                         "The store is empty at the start – begin with holz = 0.")
        if holz != 50:
            return ctx.t(f"Nach fünf Lieferungen zu je 10 Holz sollten 50 Holz im Lager sein, bei dir sind es {holz}. "
                         "Prüfe die Zahl in range() und die Menge pro Lieferung.",
                         f"After five deliveries of 10 wood each there should be 50 wood in the store; yours has {holz}. "
                         "Check the number in range() and the amount per delivery.")
        if any(isinstance(loop, ast.While) and any(isinstance(n, ast.Name) and n.id == "holz" for n in ast.walk(loop.test))
               for loop in loops):
            return ctx.t("Deine Schleife läuft, bis 50 Holz im Lager sind. Sie soll aber die fünf Lieferungen zählen – "
                         "egal, wie viel Holz schon im Lager liegt.",
                         "Your loop runs until there are 50 wood in the store. But it should count the five deliveries – "
                         "no matter how much wood is already in the store.")
        return ctx.t("Startet das Lager mit einem anderen Bestand, stimmt deine Rechnung nicht mehr. "
                     "Zähle in der Schleife immer zum aktuellen Wert von holz dazu.",
                     "If the store starts with a different stock, your calculation no longer works. "
                     "Inside the loop, always add to the current value of holz.")

    def print_message():
        if not lines:
            return ctx.t("Gib am Ende den Holzbestand aus – mit print nach der Schleife, ohne Einrückung.",
                         "Print the wood stock at the end – with print after the loop, not indented.")
        if lines[-1].strip("\"'").casefold() == "holz":
            return ctx.t("Du gibst das Wort „holz“ aus. Ohne Anführungszeichen gibt print den Wert der Variable aus.",
                         'You are printing the word "holz". Without quotation marks, print shows the value of the variable.')
        if not own_shown:
            return ctx.t("Die letzte Ausgabe soll den Holzbestand zeigen, also den Wert von holz nach allen Lieferungen.",
                         "The last output should show the wood stock, i.e. the value of holz after all deliveries.")
        return ctx.t(f"Dein Programm gibt immer „{lines[-1]}“ aus – auch wenn das Lager mit einem anderen Bestand startet. "
                     "Gib die Variable holz aus statt einer festen Zahl.",
                     f'Your program always prints "{lines[-1]}" – even when the store starts with a different stock. '
                     "Print the variable holz instead of a fixed number.")

    goals = [goal_loop, goal_add, goal_print]
    message = _first_message([(goal_loop, loop_message), (goal_add, add_message), (goal_print, print_message)])
    return ctx.result(goals, message)


# ---------------------------------------------------------------------------
# Level 13 - Die Nachtschicht: while
# ---------------------------------------------------------------------------

LAMP_SHIFT = 2  # Hidden Test: zwei Lampen leuchten schon -> nur noch Lampe 3 bis 5


def _step(loops, name):
    """Schrittweite des Zaehlers (name += k oder name = name + k mit fester Zahl k > 0), sonst 1."""
    for loop in loops:
        for node in _body_nodes(loop):
            value = None
            if isinstance(node, ast.AugAssign) and isinstance(node.target, ast.Name) and node.target.id == name \
                    and isinstance(node.op, ast.Add):
                value = _int_constant(node.value)
            elif isinstance(node, ast.Assign) and _grows(node, name):
                left, right = node.value.left, node.value.right
                other = right if isinstance(left, ast.Name) and left.id == name else left
                value = _int_constant(other)
            if value is not None and value > 0:
                return value
    return 1


def level_13(ctx):
    """while-Schleife mit Zaehler lampen: "Lampe 1 aktiviert" ... "Lampe 5 aktiviert"."""
    lines = _clean(ctx.run.lines)
    whiles = _loops(ctx, ast.While)
    checks_counter = [loop for loop in whiles
                      if any(isinstance(node, ast.Name) and node.id == "lampen" for node in ast.walk(loop.test))]
    start_node = _top_assign(ctx, "lampen")
    start = _int_constant(start_node)
    grows = any(_grows(node, "lampen") for loop in whiles for node in _body_nodes(loop))
    print_in_while = any(_prints_in(loop) for loop in whiles)

    expected = [f"Lampe {n} aktiviert" for n in range(1, 6)]
    lamps = [line for _, line in _numbered(lines, ("lampe",))]
    own_ok = lamps == expected

    # Hidden Test: der Zaehler startet zwei Schritte weiter (zwei Lampen leuchten schon) -> es fehlen die ersten
    # zwei Meldungen. Der neue Startwert kam auch in der eigenen Ausfuehrung vor, die Schleife endet also wieder.
    hidden_ok = False
    if own_ok and start is not None:
        shift = LAMP_SHIFT * _step(whiles, "lampen")
        hidden = ctx.run_with(inputs=ctx.inputs, overrides={"lampen": start + shift})
        hidden_lamps = [line for _, line in _numbered(_clean(hidden.lines), ("lampe",))]
        hidden_ok = hidden_lamps == expected[LAMP_SHIFT:]

    # Ziel 1: while-Schleife, deren Bedingung den Zaehler lampen prueft (Zaehler vorher mit einer Zahl angelegt)
    goal_while = bool(checks_counter) and start is not None
    # Ziel 2: lampen wird in der Schleife erhoeht
    goal_count = grows
    # Ziel 3: genau Lampe 1..5, gemeldet in der Schleife, abhaengig vom Zaehler (Hidden Test)
    goal_lamps = own_ok and print_in_while and hidden_ok

    def while_message():
        if not whiles:
            if ctx.has(ast.For):
                return ctx.t("Diesmal ist die while-Schleife gefragt: Sie wiederholt, solange eine Bedingung wahr ist – "
                             "zum Beispiel, solange weniger als 5 Lampen leuchten.",
                             "This time you need a while loop: it repeats as long as a condition is true – "
                             "for example, as long as fewer than 5 lamps are on.")
            text = ctx.t("Schalte die Lampen mit einer while-Schleife ein: Sie wiederholt ihren Block, solange die Bedingung wahr ist.",
                         "Switch the lamps on with a while loop: it repeats its block as long as the condition is true.")
            if start_node is None:
                text += " " + ctx.t("Den Zähler lampen = 0 legst du vorher an.", "Create the counter lampen = 0 before it.")
            return text
        if start_node is None:
            if not ctx.assigned("lampen") and any(isinstance(n, ast.Name) for w in whiles for n in ast.walk(w.test)):
                return ctx.t("Der Zähler soll lampen heißen: Lege vor der Schleife lampen = 0 an und prüfe lampen in der while-Bedingung.",
                             "The counter should be called lampen: create lampen = 0 before the loop and check lampen in the while condition.")
            return ctx.t("Lege vor der Schleife den Zähler an: lampen = 0 – noch leuchtet keine Lampe.",
                         "Create the counter before the loop: lampen = 0 – no lamp is on yet.")
        if start is None:
            return ctx.t("Starte den Zähler mit einer ganzen Zahl, z. B. lampen = 0.",
                         "Start the counter with a whole number, e.g. lampen = 0.")
        return ctx.t("Die Bedingung der while-Schleife soll den Zähler prüfen, z. B. lampen < 5 – dann hört die Schleife von selbst auf.",
                     "The condition of the while loop should check the counter, e.g. lampen < 5 – then the loop stops by itself.")

    def count_message():
        if any(_grows(node, "lampen") for node in ctx.nodes):
            return ctx.t("Das Erhöhen von lampen muss eingerückt in der while-Schleife stehen, damit bei jedem Durchlauf eine Lampe dazukommt.",
                         "Increasing lampen must be indented inside the while loop so that one more lamp comes on in every pass.")
        return ctx.t("Erhöhe in der Schleife den Zähler um 1 (lampen += 1) – sonst bleibt die Bedingung immer wahr.",
                     "Increase the counter by 1 inside the loop (lampen += 1) – otherwise the condition stays true forever.")

    def lamps_message():
        if not own_ok:
            if not lamps and _unnumbered(lines, ("lampe",)):
                return ctx.t("Jede Meldung braucht die Nummer der Lampe, z. B. „Lampe 1 aktiviert“. Setze lampen mit einem f-String in den Text ein.",
                             'Every message needs the lamp number, e.g. "Lampe 1 aktiviert". Put lampen into the text with an f-string.')
            if not lines:
                return ctx.t("Melde in der Schleife jede Lampe, z. B. „Lampe 1 aktiviert“.",
                             'Report every lamp inside the loop, e.g. "Lampe 1 aktiviert".')
            return _numbered_message(
                ctx, lamps, expected,
                start_hint=("Die erste Lampe ist Lampe 1: Erhöhe den Zähler, bevor du die Meldung ausgibst.",
                            "The first lamp is lamp 1: increase the counter before you print the message."),
                count_hint=("Prüfe die Bedingung der while-Schleife: Sie soll genau 5 Durchläufe erlauben.",
                            "Check the condition of the while loop: it should allow exactly 5 passes."),
                output=lines)
        if not print_in_while:
            return ctx.t("Die Meldung gehört eingerückt in die while-Schleife, damit jede Lampe einzeln gemeldet wird.",
                         "The message belongs indented inside the while loop so that every lamp is reported on its own.")
        return ctx.t("Deine Meldungen hängen nicht vom Zähler ab: Leuchten schon 2 Lampen, darf das Programm nur noch Lampe 3 bis 5 melden. "
                     "Gib den aktuellen Wert von lampen im print aus.",
                     "Your messages don't depend on the counter: if 2 lamps are already on, the program may only report lamps 3 to 5. "
                     "Print the current value of lampen.")

    goals = [goal_while, goal_count, goal_lamps]
    message = _first_message([(goal_while, while_message), (goal_count, count_message), (goal_lamps, lamps_message)])
    return ctx.result(goals, message)


# ---------------------------------------------------------------------------
# Level 14 - Der Muellkreislauf: Schleife + if
# ---------------------------------------------------------------------------

BIN_PREFIXES = ("behälter", "behaelter", "behalter")


def level_14(ctx):
    """for-Schleife ueber Behaelter 1-5, darin ein if, das nach dem letzten "Tour abgeschlossen" meldet."""
    lines = _clean(ctx.run.lines)
    loops = _range_loops(ctx)
    loop_prints = any(_prints_in(loop) for loop in loops)
    prints = ctx.calls("print")

    expected = [f"Behälter {n} geleert" for n in range(1, 6)]
    bins = _numbered(lines, BIN_PREFIXES)
    bin_lines = [line for _, line in bins]

    # Ziel 1: for-Schleife mit range(), ein print in der Schleife meldet genau "Behälter 1 geleert" ... "Behälter 5 geleert"
    goal_loop = bool(loops) and loop_prints and prints <= MAX_PRINTS and bin_lines == expected

    # Ziel 2: ein if in der for-Schleife loest die Abschlussmeldung aus
    if_prints = set()
    has_if = False
    for loop in _loops(ctx, ast.For):
        for node in _body_nodes(loop):
            if isinstance(node, ast.If):
                has_if = True
                if_prints.update(id(p) for p in ast.walk(node) if _is_print(p))
    tour_prints = [node for node in ctx.nodes if _is_print(node)
                   and ("tour" in _texts(node) or "abgeschlossen" in _texts(node))]
    if tour_prints:
        goal_if = any(id(p) in if_prints for p in tour_prints)
    else:
        goal_if = bool(if_prints)

    # Ziel 3: "Tour abgeschlossen" genau einmal, nach dem letzten Behaelter
    tour_idx = [i for i, line in enumerate(lines) if _norm(line) == "tour abgeschlossen"]
    last_bin = bins[-1][0] if bins else None
    goal_tour = len(tour_idx) == 1 and last_bin is not None and tour_idx[0] > last_bin

    def loop_message():
        if not ctx.has(ast.For):
            if ctx.has(ast.While):
                return ctx.t("Nutze hier eine for-Schleife mit range() – sie zählt die Behälter für dich.",
                             "Use a for loop with range() here – it counts the containers for you.")
            return ctx.t("Leere die Behälter mit einer for-Schleife: Ein einziger print in der Schleife meldet jeden Behälter.",
                         "Empty the containers with a for loop: a single print inside the loop reports every container.")
        if not loops:
            return ctx.t("Lass die for-Schleife mit range() laufen – range(1, 6) liefert 1, 2, 3, 4, 5.",
                         "Let the for loop use range() – range(1, 6) gives 1, 2, 3, 4, 5.")
        if not loop_prints:
            return ctx.t("Der print für die Behälter muss eingerückt in der Schleife stehen.",
                         "The print for the containers must be indented inside the loop.")
        if prints > MAX_PRINTS:
            return ctx.t("Du brauchst nicht für jeden Behälter einen eigenen print – ein print in der Schleife reicht für alle.",
                         "You don't need a separate print for every container – one print inside the loop is enough for all of them.")
        if not bins and _unnumbered(lines, BIN_PREFIXES):
            return ctx.t("Jeder Behälter braucht seine Nummer, z. B. „Behälter 1 geleert“. Setze die Schleifenvariable mit einem f-String ein.",
                         'Every container needs its number, e.g. "Behälter 1 geleert". Insert the loop variable with an f-string.')
        if not lines:
            return ctx.t("Melde in der Schleife jeden Behälter mit einer Zeile wie „Behälter 1 geleert“.",
                         'Report every container inside the loop with a line like "Behälter 1 geleert".')
        return _numbered_message(
            ctx, bin_lines, expected,
            start_hint=("Tipp: range(1, 6) liefert 1, 2, 3, 4, 5.", "Tip: range(1, 6) gives 1, 2, 3, 4, 5."),
            count_hint=("Prüfe die Zahlen in range().", "Check the numbers in range()."),
            output=lines)

    def if_message():
        if tour_prints and has_if:
            return ctx.t("Die Meldung „Tour abgeschlossen“ gehört in den Block deines if – eine Stufe weiter eingerückt.",
                         'The message "Tour abgeschlossen" belongs in the block of your if – indented one level further.')
        return ctx.t("Prüfe in der Schleife mit if, ob gerade der letzte Behälter geleert wurde – nur dann ist die Tour abgeschlossen.",
                     "Inside the loop, use if to check whether the last container was just emptied – only then is the round finished.")

    def tour_message():
        if len(tour_idx) > 1:
            return ctx.t(f"„Tour abgeschlossen“ erscheint {len(tour_idx)}-mal. Die Bedingung im if soll nur beim letzten Behälter wahr sein.",
                         f'"Tour abgeschlossen" appears {len(tour_idx)} times. The condition of the if should only be true for the last container.')
        if tour_idx:
            return ctx.t("„Tour abgeschlossen“ kommt zu früh – erst nach „Behälter 5 geleert“. "
                         "Prüfe die Bedingung im if und ob das if unter dem print für den Behälter steht.",
                         '"Tour abgeschlossen" comes too early – only after "Behälter 5 geleert". '
                         "Check the condition of the if and whether the if comes after the print for the container.")
        similar = [line for line in lines if "tour" in line.casefold() or "abgeschlossen" in line.casefold()]
        if similar:
            return ctx.t(f"Fast: Statt „{similar[0]}“ soll die Zeile „Tour abgeschlossen“ lauten.",
                         f'Almost: instead of "{similar[0]}" the line should read "Tour abgeschlossen".')
        return ctx.t("Nach dem letzten Behälter fehlt noch die Meldung „Tour abgeschlossen“. Prüfe die Bedingung deines if.",
                     'The message "Tour abgeschlossen" is still missing after the last container. Check the condition of your if.')

    goals = [goal_loop, goal_if, goal_tour]
    message = _first_message([(goal_loop, loop_message), (goal_if, if_message), (goal_tour, tour_message)])
    return ctx.result(goals, message)
