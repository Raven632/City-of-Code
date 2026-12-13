"""Startet das Flask-Backend für `npm run dev` (siehe flask-dev-plugin.js).

Beendet sich von selbst, sobald npm/Vite beendet ist (Strg+C, Terminal
geschlossen, Absturz): ein Hintergrund-Thread prüft jede Sekunde, ob der
Vite-Prozess (COC_VITE_PID) noch läuft. Das gilt auch für den zweiten Prozess,
den der Debug-Reloader von Flask startet.
"""
import os
import sys
import threading
import time
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2] / "backend"
sys.path.insert(0, str(BACKEND))
os.chdir(BACKEND)


def process_alive(pid):
    if os.name == "nt":
        import ctypes
        kernel32 = ctypes.windll.kernel32
        handle = kernel32.OpenProcess(0x00100000, False, pid)  # SYNCHRONIZE
        if not handle:
            return False
        try:
            return kernel32.WaitForSingleObject(handle, 0) == 0x102  # WAIT_TIMEOUT = läuft noch
        finally:
            kernel32.CloseHandle(handle)
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def exit_with_vite(pid):
    while process_alive(pid):
        time.sleep(1)
    os._exit(0)


vite_pid = int(os.environ.get("COC_VITE_PID", "0"))
if vite_pid:
    threading.Thread(target=exit_with_vite, args=(vite_pid,), daemon=True).start()

from app import create_app  # noqa: E402

# debug=True: Fehlerseiten + automatischer Neustart bei Änderungen im Backend
create_app().run(port=5000, debug=True)
