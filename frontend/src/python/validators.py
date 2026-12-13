"""
Validatoren aller 20 Level (A03). Ein Validator heisst wie validator_key in der Datenbank (level_01 ... level_20),
bekommt einen engine.Context und liefert ctx.result(goals=[...], message=...).

Vier Pruefebenen (Production Master, Abschnitt 45):
  1. Syntax        -> erledigt engine.run_level vor dem Validator
  2. Konzept       -> AST: ctx.has(ast.For), ctx.calls("print"), ctx.function("name") ...
  3. Hidden Tests  -> ctx.run_with(inputs=[...], overrides={...}), ctx.call("funktion", ...)
  4. Verhalten     -> ctx.run.lines / ctx.run.printed("...") / ctx.run.var("name")
Grundsatz: so streng wie didaktisch noetig, so offen wie moeglich.

Die Validatoren stehen je Kapitel in eigenen Dateien und werden hier zusammengefuehrt.
Ein Fehler in einer Kapiteldatei legt nicht alle anderen Level lahm (IMPORT_ERRORS).
"""

import importlib
import traceback

IMPORT_ERRORS = {}

for _module_name in ("validators_ch1", "validators_ch2", "validators_ch3", "validators_ch4"):
    try:
        _module = importlib.import_module(_module_name)
    except Exception:  # noqa: BLE001
        IMPORT_ERRORS[_module_name] = traceback.format_exc()
        continue
    for _name in dir(_module):
        if _name.startswith("level_"):
            globals()[_name] = getattr(_module, _name)
