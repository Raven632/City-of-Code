"""Tests für Anmeldung, Registrierung, Zugriffsrechte, Löschen und Logs.

Ausführen (im Ordner backend):  venv\\Scripts\\python -m unittest discover -s tests -v
Nutzt eine eigene Datenbank und einen eigenen Log-Ordner im Temp-Verzeichnis.
"""
import json
import os
import shutil
import sys
import tempfile
import threading
import unittest
from datetime import timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from flask_jwt_extended import create_access_token  # noqa: E402
from werkzeug.security import generate_password_hash  # noqa: E402

from app import create_app  # noqa: E402
from models import db, Level, LevelProgress, SchoolClass, User  # noqa: E402
from throttle import login_limiter, teacher_key_limiter  # noqa: E402

TEACHER_KEY = "lehrer-schluessel-2026"
PASSWORD = "geheim123"


class SecurityTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="coc-test-")
        self.app = create_app({
            "SQLALCHEMY_DATABASE_URI": f"sqlite:///{Path(self.tmp, 'test.db').as_posix()}",
            "LOG_DIR": self.tmp,
            "TEACHER_REGISTRATION_KEY": TEACHER_KEY,
            "JWT_SECRET_KEY": "test-secret-0123456789-0123456789-abcdef",
            "TESTING": True,
        })
        self.client = self.app.test_client()
        login_limiter.clear()
        teacher_key_limiter.clear()

        with self.app.app_context():
            admin = User(username="admin_eins", password_hash=generate_password_hash(PASSWORD), role="admin")
            db.session.add(admin)
            db.session.add(Level(number=1, title="L1", chapter=1, python_week=1, validator_key="level_01",
                                 coin_reward=25))
            db.session.commit()

        self.teacher_a = self.register("lehrer_a", "teacher", access_key=TEACHER_KEY).get_json()
        self.teacher_b = self.register("lehrer_b", "teacher", access_key=TEACHER_KEY).get_json()
        self.class_a = self.post("/api/teacher/classes", self.teacher_a, {"name": "HBFI 12"}).get_json()
        self.class_b = self.post("/api/teacher/classes", self.teacher_b, {"name": "HBFI 13"}).get_json()
        self.student_a = self.register("schueler_a", "student", class_code=self.class_a["class_code"]).get_json()
        self.student_b = self.register("schueler_b", "student", class_code=self.class_b["class_code"]).get_json()
        self.admin = self.login("admin_eins").get_json()

    def tearDown(self):
        with self.app.app_context():
            db.session.remove()
            db.engine.dispose()
        shutil.rmtree(self.tmp, ignore_errors=True)

    # --- Hilfen ---------------------------------------------------------
    def register(self, name, role, password=PASSWORD, **extra):
        return self.client.post("/api/auth/register", json={"name": name, "password": password, "role": role, **extra})

    def login(self, name, password=PASSWORD):
        return self.client.post("/api/auth/login", json={"name": name, "password": password})

    @staticmethod
    def auth(who):
        return {"Authorization": f"Bearer {who['access_token']}"}

    def get(self, path, who=None):
        return self.client.get(path, headers=self.auth(who) if who else {})

    def post(self, path, who, body):
        return self.client.post(path, json=body, headers=self.auth(who))

    def delete(self, path, who):
        return self.client.delete(path, headers=self.auth(who))

    def log_entries(self):
        return [json.loads(line) for line in Path(self.tmp, "audit.log").read_text(encoding="utf-8").splitlines()]

    # --- Registrierung --------------------------------------------------
    def test_student_registration_needs_existing_class_code(self):
        self.assertEqual(self.register("neu1", "student", class_code="XXXXXX").status_code, 404)
        self.assertEqual(self.register("neu2", "student").status_code, 404)
        ok = self.register("neu3", "student", class_code=self.class_a["class_code"].lower() + " ")
        self.assertEqual(ok.status_code, 201)
        me = self.get("/api/auth/me", ok.get_json()).get_json()
        self.assertEqual(me["role"], "student")
        self.assertEqual(me["class"]["name"], "HBFI 12")
        teacher_me = self.get("/api/auth/me", self.teacher_a).get_json()
        self.assertEqual((teacher_me["managed_classes"], teacher_me["total_students"]), (1, 2))

    def test_teacher_registration_needs_key(self):
        self.assertEqual(self.register("lehrer1", "teacher").get_json()["code"], "teacher_key_invalid")
        self.assertEqual(self.register("lehrer2", "teacher", access_key="falsch").status_code, 403)
        self.assertEqual(self.register("lehrer3", "teacher", access_key=TEACHER_KEY).status_code, 201)

    def test_teacher_registration_disabled_without_configured_key(self):
        self.app.config["TEACHER_REGISTRATION_KEY"] = ""
        res = self.register("lehrer4", "teacher", access_key="")
        self.assertEqual((res.status_code, res.get_json()["code"]), (403, "teacher_registration_disabled"))

    def test_nobody_can_register_as_admin(self):
        for role in ("admin", None, "Teacher", 5):
            res = self.register("boss", role)
            self.assertEqual(res.status_code, 400, role)
        self.assertEqual(self.login("boss").status_code, 401)

    def test_registration_validation(self):
        self.assertEqual(self.register("ab", "student").get_json()["code"], "invalid_username")
        self.assertEqual(self.register("mit leerzeichen", "student").get_json()["code"], "invalid_username")
        self.assertEqual(self.register("<script>", "student").get_json()["code"], "invalid_username")
        self.assertEqual(self.register("kurzpw", "student", password="123").get_json()["code"], "invalid_password")
        bad = self.client.post("/api/auth/register", data="kein json", content_type="application/json")
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(self.client.post("/api/auth/register", json=[1, 2]).status_code, 400)

    def test_duplicate_username_case_insensitive(self):
        res = self.register("SCHUELER_A", "student", class_code=self.class_a["class_code"])
        self.assertEqual((res.status_code, res.get_json()["code"]), (409, "username_taken"))

    def test_double_click_registration_creates_one_account(self):
        barrier = threading.Barrier(2)
        results = []

        def worker():
            client = self.app.test_client()
            barrier.wait()
            results.append(client.post("/api/auth/register", json={
                "name": "doppelklick", "password": PASSWORD, "role": "student",
                "class_code": self.class_a["class_code"]}).status_code)

        threads = [threading.Thread(target=worker) for _ in range(2)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()

        self.assertEqual(sorted(results), [201, 409])
        with self.app.app_context():
            self.assertEqual(User.query.filter_by(username="doppelklick").count(), 1)

    # --- Anmeldung ------------------------------------------------------
    def test_login(self):
        res = self.login("lehrer_a")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.get_json()["user"]["role"], "teacher")
        self.assertEqual(self.login("LEHRER_A").status_code, 200)
        self.assertEqual(self.login("lehrer_a", "falsch123").get_json()["code"], "invalid_credentials")
        self.assertEqual(self.login("gibtsnicht").status_code, 401)
        self.assertEqual(self.client.post("/api/auth/login", json={}).status_code, 400)
        self.assertEqual(self.client.post("/api/auth/login", data="x").status_code, 400)

    def test_login_is_throttled_per_user(self):
        for _ in range(5):
            self.assertEqual(self.login("schueler_a", "falsch123").status_code, 401)
        blocked = self.login("schueler_a")  # sogar mit richtigem Passwort
        self.assertEqual(blocked.status_code, 429)
        self.assertGreater(blocked.get_json()["retry_after"], 0)
        self.assertEqual(self.login("schueler_b").status_code, 200)  # andere nicht betroffen

    def test_teacher_key_guessing_is_throttled(self):
        for i in range(5):
            self.register(f"rater{i}", "teacher", access_key=f"rate{i}")
        res = self.register("rater9", "teacher", access_key=TEACHER_KEY)
        self.assertEqual(res.status_code, 429)

    # --- Tokens ---------------------------------------------------------
    def test_tokens(self):
        self.assertEqual(self.get("/api/auth/me").get_json()["code"], "not_authenticated")
        self.assertEqual(self.client.get("/api/auth/me", headers={"Authorization": "Bearer abc"}).status_code, 401)
        with self.app.app_context():
            expired = create_access_token(identity=str(self.student_a["id"]), expires_delta=timedelta(seconds=-5))
        res = self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired}"})
        self.assertEqual((res.status_code, res.get_json()["code"]), (401, "session_expired"))

        other = create_app({"SQLALCHEMY_DATABASE_URI": "sqlite://", "LOG_DIR": self.tmp,
                            "JWT_SECRET_KEY": "anderes-geheimnis-0123456789-0123456789"})
        with other.app_context():
            forged = create_access_token(identity=str(self.admin["user"]["id"]), additional_claims={"role": "admin"})
        res = self.client.get("/api/admin/logs", headers={"Authorization": f"Bearer {forged}"})
        self.assertEqual(res.status_code, 401)

    def test_role_comes_from_database_not_token(self):
        with self.app.app_context():
            token = create_access_token(identity=str(self.student_a["id"]), additional_claims={"role": "admin"})
        res = self.client.get("/api/admin/logs", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(res.status_code, 403)

    # --- Zugriffsrechte -------------------------------------------------
    def test_student_cannot_use_teacher_or_admin_api(self):
        s = self.student_a
        self.assertEqual(self.get("/api/teacher/classes", s).status_code, 403)
        self.assertEqual(self.get(f"/api/teacher/classes/{self.class_a['id']}/students", s).status_code, 403)
        self.assertEqual(self.post("/api/teacher/classes", s, {"name": "x"}).status_code, 403)
        self.assertEqual(self.delete(f"/api/teacher/students/{self.student_b['id']}", s).status_code, 403)
        self.assertEqual(self.get("/api/admin/logs", s).status_code, 403)
        self.assertEqual(self.get("/api/admin/teachers", s).status_code, 403)
        self.assertEqual(self.get("/api/student/city", s).status_code, 200)

    def test_teacher_cannot_use_admin_or_student_api(self):
        self.assertEqual(self.get("/api/admin/logs", self.teacher_a).status_code, 403)
        self.assertEqual(self.get("/api/student/city", self.teacher_a).status_code, 403)

    def test_teacher_sees_only_own_classes(self):
        classes = self.get("/api/teacher/classes", self.teacher_a).get_json()
        self.assertEqual([c["name"] for c in classes], ["HBFI 12"])
        self.assertEqual(classes[0]["student_count"], 1)
        foreign = self.class_b["id"]
        self.assertEqual(self.get(f"/api/teacher/classes/{foreign}/students", self.teacher_a).status_code, 404)
        self.assertEqual(self.delete(f"/api/teacher/classes/{foreign}", self.teacher_a).status_code, 404)
        self.assertEqual(self.delete(f"/api/teacher/students/{self.student_b['id']}", self.teacher_a).status_code, 404)
        self.assertEqual(self.delete(f"/api/teacher/students/{self.teacher_b['id']}", self.teacher_a).status_code, 404)
        # nichts wurde gelöscht
        self.assertEqual(len(self.get(f"/api/teacher/classes/{foreign}/students", self.teacher_b).get_json()), 1)

    def test_admin_sees_everything(self):
        classes = self.get("/api/teacher/classes", self.admin).get_json()
        self.assertEqual({c["name"]: c["teacher"] for c in classes}, {"HBFI 12": "lehrer_a", "HBFI 13": "lehrer_b"})
        self.assertEqual(self.get(f"/api/teacher/classes/{self.class_b['id']}/students", self.admin).status_code, 200)
        teachers = self.get("/api/admin/teachers", self.admin).get_json()
        self.assertEqual([t["name"] for t in teachers], ["lehrer_a", "lehrer_b"])
        self.assertEqual(self.post("/api/teacher/classes", self.admin, {"name": "x"}).status_code, 403)

    # --- Löschen --------------------------------------------------------
    def test_delete_student_twice_and_token_dies(self):
        sid = self.student_a["id"]
        with self.app.app_context():
            db.session.add(LevelProgress(user_id=sid, level_id=1, attempts=1))
            db.session.commit()

        first = self.delete(f"/api/teacher/students/{sid}", self.teacher_a)
        second = self.delete(f"/api/teacher/students/{sid}", self.teacher_a)
        self.assertEqual((first.status_code, second.status_code), (200, 404))
        res = self.get("/api/student/city", self.student_a)
        self.assertEqual((res.status_code, res.get_json()["code"]), (401, "session_invalid"))
        self.assertEqual(self.login("schueler_a").status_code, 401)
        with self.app.app_context():
            self.assertEqual(LevelProgress.query.filter_by(user_id=sid).count(), 0)

    def test_delete_class_removes_students(self):
        cid = self.class_a["id"]
        first = self.delete(f"/api/teacher/classes/{cid}", self.teacher_a)
        self.assertEqual(first.get_json()["deleted_students"], 1)
        self.assertEqual(self.delete(f"/api/teacher/classes/{cid}", self.teacher_a).status_code, 404)
        self.assertEqual(self.get("/api/teacher/classes", self.teacher_a).get_json(), [])
        self.assertEqual(self.register("neu9", "student", class_code=self.class_a["class_code"]).status_code, 404)
        with self.app.app_context():
            self.assertIsNone(db.session.get(SchoolClass, cid))
            self.assertIsNone(db.session.get(User, self.student_a["id"]))
            self.assertIsNotNone(db.session.get(User, self.student_b["id"]))

    def test_double_click_create_class(self):
        res = self.post("/api/teacher/classes", self.teacher_a, {"name": " hbfi 12 "})
        self.assertEqual((res.status_code, res.get_json()["code"]), (409, "class_exists"))
        self.assertEqual(self.post("/api/teacher/classes", self.teacher_a, {"name": ""}).status_code, 400)

    # --- Logs -----------------------------------------------------------
    def test_logs(self):
        self.login("schueler_a", "falsches-pw-777")
        self.get("/api/admin/logs", self.student_a)
        self.delete(f"/api/teacher/students/{self.student_a['id']}", self.teacher_a)

        events = [e["event"] for e in self.log_entries()]
        for expected in ("register_success", "class_created", "login_success", "login_failed",
                         "access_denied", "student_deleted"):
            self.assertIn(expected, events)

        raw = Path(self.tmp, "audit.log").read_text(encoding="utf-8")
        for secret in (PASSWORD, "falsches-pw-777", TEACHER_KEY, self.admin["access_token"]):
            self.assertNotIn(secret, raw)

        logs = self.get("/api/admin/logs?event=login_failed", self.admin).get_json()
        self.assertEqual(len(logs), 1)
        self.assertEqual(logs[0]["details"]["username"], "schueler_a")
        newest = self.get("/api/admin/logs?limit=1", self.admin).get_json()
        self.assertEqual(newest[0]["event"], "student_deleted")

    # --- Sonstiges ------------------------------------------------------
    def test_errors_are_json(self):
        self.assertEqual(self.client.get("/api/gibtsnicht").get_json()["code"], "not_found")
        big = self.client.post("/api/auth/login", data="x" * 70_000, content_type="application/json")
        self.assertEqual(big.status_code, 413)


if __name__ == "__main__":
    unittest.main()
