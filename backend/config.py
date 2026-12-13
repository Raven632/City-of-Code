"""Einstellungen aus Umgebungsvariablen bzw. der Datei backend/.env.

Die .env-Datei steht nicht im Git (siehe .gitignore). Vorlage: .env.example.
Bereits gesetzte Umgebungsvariablen (z. B. aus docker-compose) haben Vorrang.
"""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent


def load_env_file(path=BASE_DIR / ".env"):
    """Liest einfache KEY=VALUE-Zeilen. Kommentare (#) und Leerzeilen werden ignoriert."""
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        os.environ.setdefault(key, value)
