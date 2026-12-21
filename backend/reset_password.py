"""Neues Passwort für ein Konto, wenn eine Schülerin, ein Schüler oder eine Lehrkraft das alte vergessen hat.

Auf dem Server (im Projektordner):
    docker compose exec backend python reset_password.py <benutzername>
Lokal im Ordner backend: python reset_password.py <benutzername>

Das Skript sucht das Konto (genauer Name, sonst ohne Groß- und Kleinschreibung, wenn nur ein Konto
passt), setzt ein zufälliges Passwort, meldet das Konto auf allen Geräten ab und zeigt das neue
Passwort genau einmal an. Gespeichert wird nur der Hash. Fortschritt, Klasse und Stadt bleiben.
Das neue Passwort bitte nur an die Lehrkraft geben, die nach dem Konto gefragt hat.

Exit-Codes: 0 = erledigt, 2 = Aufruf falsch, 3 = kein Konto mit diesem Namen,
4 = mehrere Konten passen (dann den genauen Namen angeben).
"""
import sys

from werkzeug.security import generate_password_hash

from accounts import end_all_sessions, find_accounts_for_reset, password_problem, readable_password
from app import create_app
from models import db

EXIT_USAGE = 2
EXIT_NOT_FOUND = 3
EXIT_AMBIGUOUS = 4


def new_password_for(name):
    """Zufälliges Passwort, das auch die Regeln für neue Passwörter erfüllt (accounts.py)."""
    while True:
        password = readable_password()
        if not password_problem(password, name):
            return password


def reset_password(app, name):
    """(exit_code, Konto oder Liste der Kandidaten, neues Passwort oder None)."""
    with app.app_context():
        users = find_accounts_for_reset(name)
        if not users:
            return EXIT_NOT_FOUND, [], None
        if len(users) > 1:
            return EXIT_AMBIGUOUS, [u.username for u in users], None
        user = users[0]
        password = new_password_for(user.username)
        user.password_hash = generate_password_hash(password)
        # alte Anmeldungen (auch die einer fremden Person mit dem alten Passwort) enden sofort
        end_all_sessions(user.id)
        db.session.commit()
        app.logger.info("auth.password_reset user=%s role=%s via=reset_password.py", user.id, user.role)
        return 0, user.username, password


def teacher_note(username, password):
    return f"""
Neues Passwort für {username}: {password}

Text für die Lehrkraft:
------------------------------------------------------------------------
Das Konto „{username}“ hat ein neues Passwort: {password}
Alle bisherigen Anmeldungen dieses Kontos sind beendet. Fortschritt,
Klasse und Stadt bleiben erhalten. Bitte geben Sie das Passwort nur der
Person, der das Konto gehört. Ein eigenes Passwort lässt sich im
Prototyp noch nicht wählen.
------------------------------------------------------------------------
Das Passwort wird nur hier angezeigt und nirgends gespeichert.
"""


def main(argv=None, app=None):
    args = sys.argv[1:] if argv is None else argv
    if len(args) != 1 or not args[0].strip():
        print("Aufruf: python reset_password.py <benutzername>", file=sys.stderr)
        return EXIT_USAGE
    name = args[0].strip()
    app = app or create_app()
    code, result, password = reset_password(app, name)
    if code == EXIT_NOT_FOUND:
        print(f"Kein Konto mit dem Namen {name!r} gefunden. Nichts geändert.", file=sys.stderr)
    elif code == EXIT_AMBIGUOUS:
        print(f"Mehrere Konten passen zu {name!r}: {', '.join(result)}. Nichts geändert.\n"
              "Bitte den genauen Namen angeben (Groß- und Kleinschreibung zählt).", file=sys.stderr)
    else:
        print(teacher_note(result, password))
    return code


if __name__ == "__main__":
    sys.exit(main())
