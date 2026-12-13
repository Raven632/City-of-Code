"""Legt die Admin-Konten aus .env an, OHNE die Datenbank zu leeren.

Aufruf im Ordner backend:  venv\\Scripts\\python add_admins.py
Vorhandene Konten werden nie verändert oder gelöscht. Mehrfach ausführen ist unproblematisch.
(seed.py löscht dagegen alle Daten und legt alles neu an.)
"""
import os

from sqlalchemy import func
from werkzeug.security import generate_password_hash

from models import db, User

ADMIN_PASSWORD_MIN = 10


def admins_from_env():
    """Drei Admin-Konten aus .env: ADMIN_1_NAME / ADMIN_1_PASSWORD ... ADMIN_3_*."""
    admins = []
    for i in range(1, 4):
        name = os.environ.get(f"ADMIN_{i}_NAME", "").strip()
        password = os.environ.get(f"ADMIN_{i}_PASSWORD", "")
        if not name:
            print(f"Hinweis: ADMIN_{i}_NAME fehlt in .env -> Admin {i} wird nicht angelegt")
            continue
        if len(password) < ADMIN_PASSWORD_MIN:
            print(f"Hinweis: ADMIN_{i}_PASSWORD fehlt oder ist kuerzer als {ADMIN_PASSWORD_MIN} Zeichen "
                  f"-> Admin {name} wird nicht angelegt")
            continue
        admins.append((name, password))
    return admins


def add_admins():
    """Fehlende Admins anlegen. Gibt die Namen der neuen Konten zurück."""
    created = []
    for name, password in admins_from_env():
        existing = User.query.filter(func.lower(User.username) == name.lower()).first()
        if existing:
            print(f"{name}: existiert bereits (Rolle: {existing.role}) -> unveraendert")
            continue
        db.session.add(User(username=name, password_hash=generate_password_hash(password), role="admin"))
        created.append(name)
    db.session.commit()
    return created


if __name__ == "__main__":
    from app import create_app

    app = create_app()
    with app.app_context():
        print("Neu angelegte Admins:", ", ".join(add_admins()) or "keine")
