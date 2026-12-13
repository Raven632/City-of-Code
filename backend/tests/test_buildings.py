"""Tests für den Spielablauf: Code richtig -> Gebäude -> platzieren -> nächstes Level.

Ausführen (im Ordner backend):  venv\\Scripts\\python -m unittest discover -s tests -v
Nutzt eine eigene Datenbank im Temp-Verzeichnis.
"""
import shutil
import sys
import tempfile
import threading
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from flask_jwt_extended import create_access_token  # noqa: E402

from app import create_app  # noqa: E402
from models import db, BuildingInstance, BuildingType, Level, LevelUnlock, User  # noqa: E402


class BuildingTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="coc-test-")
        self.app = create_app({
            "SQLALCHEMY_DATABASE_URI": f"sqlite:///{Path(self.tmp, 'test.db').as_posix()}",
            "LOG_DIR": self.tmp,
            "JWT_SECRET_KEY": "test-secret-0123456789-0123456789-abcdef",
            "TESTING": True,
        })
        self.client = self.app.test_client()
        with self.app.app_context():
            for code, size in (("bauamt", 3), ("ortsschild", 1), ("wohnhaus", 2)):
                db.session.add(BuildingType(code=code, name=code, category="main", width=size, height=size,
                                            max_count=10, asset_key=code))
            for number, code, count in ((1, "bauamt", 1), (2, "ortsschild", 1), (3, "wohnhaus", 2), (4, "wohnhaus", 1)):
                level = Level(number=number, title=f"L{number}", chapter=1, python_week=1,
                              validator_key=f"level_{number:02d}", coin_reward=25)
                db.session.add(level)
                db.session.flush()
                db.session.add(LevelUnlock(level_id=level.id, building_code=code, count=count))
            self.tokens = {}
            for name, role in (("anna", "student"), ("ben", "student"), ("lehrer", "teacher")):
                user = User(username=name, password_hash="x", role=role)
                db.session.add(user)
                db.session.flush()
                self.tokens[name] = create_access_token(identity=str(user.id))
            db.session.commit()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.engine.dispose()
        shutil.rmtree(self.tmp, ignore_errors=True)

    def call(self, method, path, body=None, user="anna"):
        return self.app.test_client().open(f"/api/student{path}", method=method, json=body,
                                           headers={"Authorization": f"Bearer {self.tokens[user]}"})

    def solve(self, number, body=None, **kw):
        return self.call("POST", f"/levels/{number}/solve", body, **kw)

    def place(self, building_id, x, y, **kw):
        return self.call("PATCH", f"/buildings/{building_id}", {"tile_x": x, "tile_y": y}, **kw)

    def city(self, **kw):
        return self.call("GET", "/city", **kw).get_json()

    def owned(self, **kw):
        return self.call("GET", "/buildings", **kw).get_json()["buildings"]

    def finish_level_1(self):
        building = self.solve(1).get_json()["buildings"][0]
        return self.place(building["id"], 0, 0).get_json()

    def test_new_city_is_empty_and_has_catalogue(self):
        data = self.call("GET", "/buildings").get_json()
        self.assertEqual(data["buildings"], [])
        self.assertEqual({row["code"]: row["width"] for row in data["building_types"]},
                         {"bauamt": 3, "ortsschild": 1, "wohnhaus": 2})

    def test_solving_unlocks_building_but_level_stays_open_until_placed(self):
        data = self.solve(1).get_json()
        self.assertFalse(data["level_completed"])
        self.assertEqual([(b["building_code"], b["tile_x"]) for b in data["buildings"]], [("bauamt", None)])
        self.assertEqual((self.city()["level"], self.city()["coins"]), (1, 0))
        self.assertEqual(self.solve(2).get_json()["code"], "level_locked")

        placed = self.place(data["buildings"][0]["id"], 5, 6).get_json()
        self.assertTrue(placed["level_completed"])
        self.assertEqual((self.city()["level"], self.city()["coins"]), (2, 25))
        self.assertEqual([(b["tile_x"], b["tile_y"]) for b in self.owned()], [(5, 6)])

    def test_solving_and_placing_again_gives_nothing_twice(self):
        self.finish_level_1()
        again = self.solve(1).get_json()
        self.assertEqual(len(again["buildings"]), 1)
        moved = self.place(again["buildings"][0]["id"], 10, 10).get_json()
        self.assertFalse(moved["level_completed"])
        self.assertEqual((self.city()["coins"], len(self.owned())), (25, 1))

    def test_level_with_several_buildings_needs_all_of_them(self):
        self.finish_level_1()
        self.place(self.solve(2).get_json()["buildings"][0]["id"], 4, 0)
        first, second = self.solve(3).get_json()["buildings"]
        self.assertFalse(self.place(first["id"], 10, 10).get_json()["level_completed"])
        self.assertEqual(self.city()["level"], 3)
        self.assertTrue(self.place(second["id"], 12, 10).get_json()["level_completed"])
        self.assertEqual(self.solve(4).get_json()["buildings"][0]["instance_number"], 3)

    def test_place_is_checked(self):
        self.finish_level_1()  # bauamt: 0..2 x 0..2
        sign = self.solve(2).get_json()["buildings"][0]["id"]
        for x, y, code in ((2, 2, "tiles_occupied"), (40, 0, "outside_map"), (-1, 0, "outside_map"),
                           ("5", 0, "invalid_position"), (None, None, "invalid_position"), (True, 0, "invalid_position")):
            self.assertEqual(self.place(sign, x, y).get_json()["code"], code, (x, y))
        self.assertEqual(self.city()["level"], 2)
        self.assertEqual(self.place(sign, 3, 2).status_code, 200)
        bauamt = self.owned()[0]["id"]
        self.assertEqual(self.place(bauamt, 1, 0).get_json()["code"], "tiles_occupied")  # 1..3 trifft das Schild
        self.assertEqual(self.place(bauamt, 0, 1).status_code, 200)  # überlappt nur sich selbst
        self.assertEqual(self.place(bauamt, 37, 37).status_code, 200)
        self.assertEqual(self.place(bauamt, 38, 37).get_json()["code"], "outside_map")

    def test_city_name_from_level_2(self):
        self.finish_level_1()
        self.assertEqual(self.solve(2, {"city_name": "x" * 41}).get_json()["code"], "invalid_city_name")
        self.assertEqual(self.owned()[1:], [])
        self.assertEqual(self.solve(2, {"city_name": " Nova City "}).status_code, 200)
        self.assertEqual(self.city()["name"], "Nova City")

    def test_only_own_buildings(self):
        building = self.solve(1).get_json()["buildings"][0]["id"]
        self.assertEqual(self.owned(user="ben"), [])
        self.assertEqual(self.place(building, 0, 0, user="ben").status_code, 404)
        self.assertEqual(self.call("GET", "/buildings", user="lehrer").status_code, 403)
        self.assertEqual(self.solve(1, user="lehrer").status_code, 403)
        self.assertEqual(self.place(building, 0, 0, user="lehrer").status_code, 403)
        self.assertEqual(self.client.get("/api/student/buildings").status_code, 401)
        self.assertEqual(self.solve(99).status_code, 404)

    def test_double_click_creates_buildings_once(self):
        statuses = []
        threads = [threading.Thread(target=lambda: statuses.append(self.solve(1).status_code)) for _ in range(4)]
        [thread.start() for thread in threads]
        [thread.join() for thread in threads]
        self.assertEqual(statuses, [200] * 4)
        with self.app.app_context():
            self.assertEqual(BuildingInstance.query.count(), 1)


if __name__ == "__main__":
    unittest.main()
