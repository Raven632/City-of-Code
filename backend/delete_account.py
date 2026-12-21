"""Ein Konto mit allen Spieldaten löschen, wenn jemand das verlangt (Datenschutzerklärung, Abschnitt 10).

Auf dem Server (im Projektordner), zuerst ohne --ja: zeigt nur, was gelöscht würde.
    docker compose exec backend python delete_account.py <benutzername>
    docker compose exec backend python delete_account.py <benutzername> --ja
Lokal im Ordner backend: python delete_account.py <benutzername> [--ja]

Das Skript sucht das Konto wie reset_password.py (genauer Name, sonst ohne Groß- und Kleinschreibung,
wenn nur ein Konto passt). Gelöscht werden das Konto, der Fortschritt je Mission, die Gebäude der
Stadt und der Abmelde-Zeitpunkt. Bei einer Lehrkraft werden auch ihre Klassen gelöscht; die
Schülerinnen und Schüler darin behalten ihr Konto und ihren Fortschritt, nur ohne Klasse.
Das lässt sich nicht rückgängig machen (außer über ein Backup, deploy/restore.sh).

Exit-Codes: 0 = gelöscht, 2 = Aufruf falsch, 3 = kein Konto mit diesem Namen,
4 = mehrere Konten passen (dann den genauen Namen angeben), 5 = ohne --ja nichts gelöscht.
"""
import sys

from accounts import delete_accounts, find_accounts_for_reset
from app import create_app
from models import BuildingInstance, LevelProgress, SchoolClass, User

EXIT_USAGE = 2
EXIT_NOT_FOUND = 3
EXIT_AMBIGUOUS = 4
EXIT_NOT_CONFIRMED = 5

CONFIRM_FLAG = "--ja"


def summary(user):
    """Was zum Konto gehört, als kurzer Text (für die Vorschau ohne --ja)."""
    lines = [f"Konto: {user.username} (Nummer {user.id}, "
             f"{'Lehrkraft' if user.role == 'teacher' else 'Schülerin oder Schüler'})",
             f"Fortschritt: {LevelProgress.query.filter_by(user_id=user.id).count()} Missionen, "
             f"Gebäude: {BuildingInstance.query.filter_by(user_id=user.id).count()}"]
    if user.role == "teacher":
        classes = SchoolClass.query.filter_by(teacher_id=user.id).order_by(SchoolClass.id).all()
        for school_class in classes:
            students = User.query.filter_by(class_id=school_class.id).count()
            lines.append(f"Klasse „{school_class.name}“ wird gelöscht; {students} Schülerkonten darin "
                         "bleiben, nur ohne Klasse")
        if not classes:
            lines.append("Keine Klassen.")
    return "\n".join(lines)


def delete_account(app, name, confirmed):
    """(exit_code, Text für die Ausgabe)."""
    with app.app_context():
        users = find_accounts_for_reset(name)
        if not users:
            return EXIT_NOT_FOUND, f"Kein Konto mit dem Namen {name!r} gefunden. Nichts gelöscht."
        if len(users) > 1:
            names = ", ".join(u.username for u in users)
            return EXIT_AMBIGUOUS, (f"Mehrere Konten passen zu {name!r}: {names}. Nichts gelöscht.\n"
                                    "Bitte den genauen Namen angeben (Groß- und Kleinschreibung zählt).")
        user = users[0]
        text = summary(user)
        if not confirmed:
            return EXIT_NOT_CONFIRMED, (f"{text}\n\nNichts gelöscht. Zum Löschen denselben Befehl mit "
                                        f"{CONFIRM_FLAG} am Ende ausführen. Das lässt sich nicht rückgängig machen.")
        user_id, role, username = user.id, user.role, user.username
        owners = [user_id] if role == "teacher" else []
        _, classes = delete_accounts([user], class_owner_ids=owners)
        # ins Log nur Nummer und Rolle: der Name gehört zu den Daten, die gelöscht werden sollen
        app.logger.info("auth.account_deleted user=%s role=%s classes=%s via=delete_account.py",
                        user_id, role, classes)
        return 0, f"{text}\n\nGelöscht: {username}."


def main(argv=None, app=None):
    args = sys.argv[1:] if argv is None else argv
    confirmed = CONFIRM_FLAG in args
    names = [a for a in args if a != CONFIRM_FLAG]
    if len(names) != 1 or not names[0].strip():
        print(f"Aufruf: python delete_account.py <benutzername> [{CONFIRM_FLAG}]", file=sys.stderr)
        return EXIT_USAGE
    app = app or create_app()
    code, text = delete_account(app, names[0].strip(), confirmed)
    print(text, file=sys.stdout if code in (0, EXIT_NOT_CONFIRMED) else sys.stderr)
    return code


if __name__ == "__main__":
    sys.exit(main())
