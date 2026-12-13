"""Prüft Levelinhalte und Validatoren: python frontend/tests/test_validators.py"""
import json
import sys
import unittest
from pathlib import Path

STUDENT = Path(__file__).resolve().parents[1] / "src/modules/student"
sys.path.insert(0, str(STUDENT / "sandbox"))
sys.dont_write_bytecode = True
from validators import check_solution  # noqa: E402

LEVELS = json.loads((STUDENT / "tasks/levels.json").read_text(encoding="utf-8"))
ENGLISH = json.loads((STUDENT / "tasks/levels.en.json").read_text(encoding="utf-8"))

# Falsche Lösungen, die NICHT durchgehen dürfen (Level, Code).
WRONG = [
    (1, 'print("Leon")\nstadt = "CITY OF CODE"\nprint(stadt)'),
    (2, 'stadtname = "Nova"\nprint("Nova")'),
    (2, 'stadtname = "' + "x" * 41 + '"\nprint(stadtname)'),
    (3, "erwachsene = 2\nkinder = 2\neinwohner = 4\nprint(einwohner)"),
    (4, "holz = 100\nholz += 50\nprint(150)"),
    (5, 'a = int(input())\nprint(f"Verbrauch: {1000} Wh")'),
    (6, 'a = input()\nprint(f"Willkommen, {a} Schulz!")'),
    (7, 'a = float(input())\nb = float(input())\nprint(f"{a - b}")'),
    (8, 'e = int(input())\nif e > 10:\n    print("Rathaus bereit")\nelse:\n    print("Noch nicht bereit")'),
    (9, 'feuer = True\nzufahrt_blockiert = False\nif feuer and not False:\n    print("Einsatz starten")\n'
        'else:\n    print("Einsatz nicht möglich")'),
    (10, 'verkehr = "hoch"\nnotfall = False\nif verkehr == "hoch":\n    print("Ampel rot")\n'
         'elif verkehr == "mittel" or False:\n    print("Ampel gelb")\nelse:\n    print("Ampel grün")'),
    (11, 'for h in range(9):\n    print(f"Wohnhaus {h + 1} geplant")\nprint("Wohnkomplex geplant")'),
    (12, "holz = 0\nfor i in range(5):\n    holz += 10\n    print(holz)"),
    (13, 'for i in range(5):\n    print(f"Lampe {i + 1} aktiviert")'),
    (14, 'for b in range(1, 6):\n    print(f"Behälter {b} geleert")\nprint("Tour abgeschlossen")'),
    (15, 'def produktion_starten():\n    print("Produktion gestartet")'),
    (16, 'def park_planen(baeume):\n    print("20 Bäume werden gepflanzt")\npark_planen(20)'),
    (17, 'def einsatz_erstellen(ort):\n    print(f"Einsatz nach {ort}")\neinsatz_erstellen("Nordviertel")'),
    (18, 'patienten = ["Mia", "Jonas", "Aylin"]\npatienten.append("Noah")\nprint(patienten[1])\n'
         'print(len(patienten))'),
    (19, 'schule = {"schueler": 35, "klassen": 2}\ndef schulbericht(daten):\n'
         '    return "Schüler: 35, Klassen: 2"\nprint(schulbericht(schule))'),
    (20, "\n".join(LEVELS[19]["solution"]).replace(">= 20", "> 20")),
]

# Andere, aber richtige Lösungen müssen durchgehen.
ALTERNATIVE = [
    (1, 'print("Ich heiße Mia")\nprint("Alter:", 16)\nstadt = "CITY OF CODE"\nprint(stadt)'),
    (3, 'erwachsene = 2\nkinder = 2\neinwohner = kinder + erwachsene\nprint("Einwohner:", einwohner)'),
    (8, 'n = int(input())\nif n < 10:\n    print("noch nicht bereit")\nelse:\n    print("Rathaus bereit!")'),
    (11, 'for n in range(2, 11):\n    print("Wohnhaus", n, "geplant")\nprint("Wohnkomplex geplant")'),
    (13, 'lampen = 1\nwhile lampen <= 5:\n    print("Lampe", lampen, "aktiviert")\n    lampen += 1'),
]


class Validators(unittest.TestCase):
    def assert_passes(self, number, code):
        with self.subTest(level=number, code=code):
            result = check_solution(number, code)
            self.assertTrue(result["passed"], result["message"])

    def test_levels_complete(self):
        self.assertEqual([level["number"] for level in LEVELS], list(range(1, 21)))

    def test_english_matches_german(self):
        self.assertEqual(sorted(map(int, ENGLISH)), list(range(1, 21)))
        for level in LEVELS:
            english = ENGLISH[str(level["number"])]
            with self.subTest(level=level["number"]):
                for field in ("title", "story", "learn", "task", "hints"):
                    self.assertTrue(english[field])
                self.assertEqual(len(english["task"]), len(level["task"]))
                self.assertEqual(len(english["hints"]), len(level["hints"]))
                self.assertEqual(english["hints"][-1], level["hints"][-1])  # code skeleton
                self.assertLessEqual(set(english), {"title", "story", "learn", "task", "starter", "hints"})

    def test_model_solutions_pass(self):
        for level in LEVELS:
            self.assert_passes(level["number"], "\n".join(level["solution"]))

    def test_alternatives_pass(self):
        for number, code in ALTERNATIVE:
            self.assert_passes(number, code)

    def test_wrong_solutions_fail(self):
        for number, code in WRONG:
            with self.subTest(level=number, code=code):
                result = check_solution(number, code)
                self.assertFalse(result["passed"])
                self.assertTrue(result["message"])
                english = check_solution(number, code, "en")["message"]
                self.assertTrue(english)
                self.assertNotEqual(english, result["message"])

    def test_starter_code_is_not_a_solution(self):
        for level in LEVELS:
            with self.subTest(level=level["number"]):
                self.assertFalse(check_solution(level["number"], "\n".join(level["starter"]))["passed"])

    def test_city_name_is_returned(self):
        self.assertEqual(check_solution(2, 'stadtname = "Nova City"\nprint(stadtname)')["data"],
                         {"city_name": "Nova City"})


if __name__ == "__main__":
    unittest.main()
