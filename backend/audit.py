"""Protokoll (Logs) sicherheitsrelevanter Ereignisse.

Es gibt keine Log-Tabelle in der Datenbank, deshalb schreibt der Server eine
Datei logs/audit.log: eine JSON-Zeile pro Ereignis, Rotation bei 1 MB (5 alte
Dateien bleiben). Administratoren lesen sie über GET /api/admin/logs.

Niemals protokolliert werden: Passwörter, Lehrkraft-Schlüssel, Tokens.

Hinweis: Mit mehreren Gunicorn-Workern schreiben mehrere Prozesse in dieselbe
Datei. Für die Schule reicht das; bei der Rotation können einzelne Zeilen in der
falschen Datei landen.
"""
import json
import logging
from datetime import datetime, timezone
from logging.handlers import RotatingFileHandler
from pathlib import Path

from flask import has_request_context, request

LOG_FILE_NAME = "audit.log"
MAX_BYTES = 1_000_000
BACKUP_COUNT = 5

_logger = logging.getLogger("city_of_code.audit")
_logger.setLevel(logging.INFO)
_logger.propagate = False
_log_path = None


def init_audit(app):
    """Richtet die Log-Datei ein (Ordner LOG_DIR aus der App-Konfiguration)."""
    global _log_path
    log_dir = Path(app.config["LOG_DIR"])
    log_dir.mkdir(parents=True, exist_ok=True)
    path = log_dir / LOG_FILE_NAME

    if path == _log_path:
        return
    for handler in list(_logger.handlers):
        _logger.removeHandler(handler)
        handler.close()

    handler = RotatingFileHandler(path, maxBytes=MAX_BYTES, backupCount=BACKUP_COUNT, encoding="utf-8")
    handler.setFormatter(logging.Formatter("%(message)s"))
    _logger.addHandler(handler)
    _log_path = path


def log(event, level="info", user=None, **details):
    """Ein Ereignis protokollieren.

    event: kurzer Name, z. B. "login_failed"
    level: "info" | "warning" | "error"
    user:  User-Objekt (optional) -> id, Name und Rolle werden übernommen
    details: weitere Felder (keine Geheimnisse!)
    """
    entry = {
        "time": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "level": level,
        "event": event,
    }
    if user is not None:
        entry["user_id"] = user.id
        entry["username"] = user.username
        entry["role"] = user.role
    if has_request_context():
        entry["ip"] = request.remote_addr
        entry["method"] = request.method
        entry["path"] = request.path
    if details:
        entry["details"] = details

    _logger.log(logging.getLevelName(level.upper()), json.dumps(entry, ensure_ascii=False, default=str))


def read_logs(limit=200, event=None, level=None):
    """Neueste Einträge zuerst. Liest die aktuelle und die letzte rotierte Datei."""
    if _log_path is None:
        return []

    for handler in _logger.handlers:
        handler.flush()

    entries = []
    for path in (_log_path, _log_path.with_name(LOG_FILE_NAME + ".1")):
        if not path.exists():
            continue
        lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
        for line in reversed(lines):
            try:
                entry = json.loads(line)
            except ValueError:
                continue
            if event and entry.get("event") != event:
                continue
            if level and entry.get("level") != level:
                continue
            entries.append(entry)
            if len(entries) >= limit:
                return entries
    return entries
