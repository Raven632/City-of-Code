"""Bremse gegen Passwort-Raten: nach zu vielen Fehlversuchen kurz sperren.

Die Zähler liegen im Arbeitsspeicher des Prozesses (keine Datenbank nötig).
Neustart des Servers setzt sie zurück; bei mehreren Gunicorn-Workern zählt jeder
Worker für sich. Für die Schule reicht das.
"""
import threading
import time


class FailureLimiter:
    def __init__(self, max_failures, window_seconds, block_seconds):
        self.max_failures = max_failures
        self.window = window_seconds
        self.block = block_seconds
        self._failures = {}       # key -> [Zeitpunkte der Fehlversuche]
        self._blocked_until = {}  # key -> Zeitpunkt
        self._lock = threading.Lock()

    def blocked_for(self, key):
        """Restliche Sperrzeit in Sekunden (0 = nicht gesperrt)."""
        with self._lock:
            until = self._blocked_until.get(key, 0)
            remaining = until - time.monotonic()
            if remaining <= 0:
                self._blocked_until.pop(key, None)
                return 0
            return int(remaining) + 1

    def fail(self, key):
        """Fehlversuch zählen. Gibt True zurück, wenn der Schlüssel jetzt gesperrt ist."""
        now = time.monotonic()
        with self._lock:
            recent = [t for t in self._failures.get(key, []) if now - t < self.window]
            recent.append(now)
            if len(recent) >= self.max_failures:
                self._blocked_until[key] = now + self.block
                self._failures.pop(key, None)
                return True
            self._failures[key] = recent
            return False

    def reset(self, key):
        with self._lock:
            self._failures.pop(key, None)
            self._blocked_until.pop(key, None)

    def clear(self):
        with self._lock:
            self._failures.clear()
            self._blocked_until.clear()


# Anmeldung: 5 Fehlversuche in 10 Minuten pro (IP, Benutzername) -> 5 Minuten Sperre
login_limiter = FailureLimiter(max_failures=5, window_seconds=600, block_seconds=300)

# Lehrkraft-Schlüssel: 5 falsche Schlüssel in 10 Minuten pro IP -> 15 Minuten Sperre
teacher_key_limiter = FailureLimiter(max_failures=5, window_seconds=600, block_seconds=900)
