"""Regeln für Konten: Benutzernamen, Passwörter, Suche beim Anmelden, Abmelden auf allen Geräten.

Die Regeln für Namen und Passwörter gelten nur für neue Konten und neue Passwörter. Vorhandene
Konten melden sich weiter an, auch mit kurzen Namen, alten kurzen Passwörtern oder Namen, die
sich nur in Groß- und Kleinschreibung unterscheiden.
Benutzt von api/auth.py, reset_password.py, delete_account.py, demo.py und seed.py.
"""
import os
import re
import secrets
import time
import unicodedata
from functools import lru_cache

from sqlalchemy import func, or_

from models import db, User, SchoolClass, BuildingInstance, LevelProgress, DemoAccount, SessionCutoff

NAME_MIN = 3
NAME_MAX = 32
PASSWORD_MIN = 8
PASSWORD_MAX = 128

# Namen, mit denen sich niemand als Team, Admin oder Lehrkraft ausgeben soll. Nur genau diese
# Namen (ohne Groß- und Kleinschreibung); "lehrer_meier" bleibt erlaubt.
RESERVED_NAMES = frozenset({
    "admin", "administrator", "root", "system", "support", "lehrer", "lehrerin", "lehrkraft",
    "teacher", "cityofcode", "city-of-code", "moderator", "team",
})

COMMON_PASSWORDS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "common_passwords.txt")

_ASCII_LOWER = str.maketrans("ABCDEFGHIJKLMNOPQRSTUVWXYZ", "abcdefghijklmnopqrstuvwxyz")


def ascii_lower(text):
    """Kleinschreibung nur für A-Z, genau wie lower() in SQLite.

    SQLite lower() ändert nur ASCII-Buchstaben: "Lena" und "lena" gelten als gleich, "Äpfel" und
    "äpfel" nicht. Damit Python und Datenbank dasselbe vergleichen, wird hier genauso gerechnet.
    Für den Prototyp reicht das; später eine eigene Spalte mit NFKC + casefold und UNIQUE-Index.
    """
    return text.translate(_ASCII_LOWER)


# Zeichen ohne sichtbares Bild, die nicht in Unicode-Kategorie C* stehen (Default_Ignorable_Code_Point
# und leere Zeichen): "Lena" mit U+3164 dahinter sähe in der Klassenliste aus wie "Lena", "ㅤㅤㅤ" wie
# ein leerer Name. U+3164 und die anderen Hangul-Füllzeichen gelten sogar als Buchstaben (Lo).
BLANK_CHARS = frozenset(
    [chr(0x034F), chr(0x115F), chr(0x1160), chr(0x17B4), chr(0x17B5), chr(0x2800), chr(0x3164), chr(0xFFA0)]
    + [chr(c) for c in range(0x180B, 0x1810)]      # mongolische Variantenzeichen
    + [chr(c) for c in range(0xFE00, 0xFE10)]      # Variantenzeichen 1-16
    + [chr(c) for c in range(0xE0100, 0xE01F0)]    # Variantenzeichen 17-256
)

# Schriften mit Buchstaben, die wie lateinische aussehen ("Lеna" mit kyrillischem е, "Tοm" mit
# griechischem ο). Ein neuer Name darf nur eine davon benutzen; "Лена" allein ist erlaubt.
LOOKALIKE_SCRIPTS = ("LATIN", "CYRILLIC", "GREEK", "ARMENIAN", "CHEROKEE")


def letter_scripts(text):
    """Die Schriften aus LOOKALIKE_SCRIPTS, aus denen die Buchstaben in text stammen."""
    scripts = set()
    for ch in text:
        if ch.isalpha():
            script = unicodedata.name(ch, "").split(" ", 1)[0]
            if script in LOOKALIKE_SCRIPTS:
                scripts.add(script)
    return scripts


def normalize_name(name):
    """Form, in der ein neuer Name gespeichert wird: NFC (ä als ein Zeichen, egal wie getippt) und
    Leerzeichen innen nur einzeln. "Lena  Schmidt" sähe in der Klassenliste aus wie "Lena Schmidt"."""
    return " ".join(part for part in unicodedata.normalize("NFC", name).split(" ") if part)


def name_key(name):
    """Vergleichsschlüssel für reservierte Namen und die Endung .demo: NFKC (Vollbreite wie "ａｄｍｉｎ"
    wird "admin"), casefold und ohne Akzente ("ADMİN" wird "admin")."""
    key = unicodedata.normalize("NFKC", name).casefold()
    return "".join(ch for ch in unicodedata.normalize("NFD", key) if not unicodedata.combining(ch))


def is_demo_name(name):
    """Endet der Name auf .demo (auch in Vollbreite oder Großbuchstaben)? Diese Namen vergibt nur demo.py."""
    return name_key(name).endswith(".demo")


def name_problem(name):
    """(code, Text) für einen neuen Benutzernamen, der nicht erlaubt ist, sonst None.
    name ist schon getrimmt (clean_text in api/auth.py) und mit normalize_name vereinheitlicht."""
    # Steuer- und Formatzeichen (Kategorie C*): Zeilenumbrüche, unsichtbare Leerzeichen (U+200B),
    # Richtungswechsel (U+202E), private Zeichen. Dazu leere Zeichen außerhalb von C* (BLANK_CHARS),
    # andere Leerzeichen als das normale (U+00A0, U+3000, U+2028), Sonderformen von Buchstaben
    # (Vollbreite, mathematische Buchstaben: NFKC ändert sie) und gemischte Schriften.
    # Damit ließen sich Namen anderer oder ein leerer Name in der Klassenliste nachahmen.
    nfkc = unicodedata.normalize("NFKC", name)
    if (any(unicodedata.category(ch).startswith("C") or ch in BLANK_CHARS or (ch.isspace() and ch != " ")
            for ch in name)
            or nfkc != unicodedata.normalize("NFC", name)
            or len(letter_scripts(nfkc)) > 1):
        return ("name_invalid",
                "Der Benutzername enthält unsichtbare oder ungewöhnliche Zeichen oder mischt Alphabete. "
                "Bitte nur gewöhnliche Buchstaben, Ziffern und Satzzeichen verwenden.")
    if len(name) < NAME_MIN:
        return "name_too_short", f"Der Benutzername braucht mindestens {NAME_MIN} Zeichen."
    if len(name) > NAME_MAX:
        return "name_too_long", f"Der Benutzername darf höchstens {NAME_MAX} Zeichen haben."
    if name_key(name) in RESERVED_NAMES:
        return "name_reserved", "Dieser Benutzername ist reserviert. Bitte einen anderen wählen."
    return None


@lru_cache(maxsize=1)
def common_passwords():
    """Die lokale Liste häufiger Passwörter (common_passwords.txt), klein geschrieben."""
    words = set()
    with open(COMMON_PASSWORDS_PATH, encoding="utf-8") as file:
        for line in file:
            word = line.strip()
            if word and not word.startswith("#"):
                words.add(word.casefold())
    return frozenset(words)


def password_problem(password, name=None):
    """(code, Text) für ein neues Passwort, das nicht erlaubt ist, sonst None."""
    if len(password) < PASSWORD_MIN:
        return "password_too_short", f"Das Passwort braucht mindestens {PASSWORD_MIN} Zeichen."
    if len(password) > PASSWORD_MAX:
        return "password_too_long", f"Das Passwort darf höchstens {PASSWORD_MAX} Zeichen haben."
    if name and len(name) >= NAME_MIN and name.casefold() in password.casefold():
        return "password_contains_name", "Das Passwort darf den Benutzernamen nicht enthalten."
    if is_common_password(password):
        return ("password_common",
                "Dieses Passwort ist sehr verbreitet und leicht zu erraten. Bitte ein anderes wählen.")
    return None


# Ziffern und Zeichen am Ende: "Limburg1", "Schalke1904", "Daniel123", "Passwort!"
_TRAILING_DIGITS_AND_SIGNS = re.compile(r"[\d\W_]+$")
# Nur Ziffern und kürzer als 12: Geburtsdaten (01022010), Muster (11223344), Telefonnummern
DIGITS_ONLY_MIN = 12


def is_common_password(password):
    """Steht das Passwort in der Liste, oder ist es ein Wort aus der Liste mit Ziffern oder Zeichen
    dahinter, oder besteht es nur aus wenigen Ziffern?"""
    key = password.strip().casefold()
    words = common_passwords()
    if key in words:
        return True
    if key.isdigit() and len(key) < DIGITS_ONLY_MIN:
        return True
    base = _TRAILING_DIGITS_AND_SIGNS.sub("", key)
    return bool(base) and base != key and base in words


def name_taken(name):
    """Gibt es schon ein Konto mit diesem Namen, auch in anderer Groß- und Kleinschreibung (nur A-Z)?"""
    query = User.query.filter(or_(User.username == name, func.lower(User.username) == ascii_lower(name)))
    return query.first() is not None


def _find_login_account(name):
    user = User.query.filter_by(username=name).first()
    if user:
        return user
    matches = User.query.filter(func.lower(User.username) == ascii_lower(name)).limit(2).all()
    return matches[0] if len(matches) == 1 else None


def find_login_account(name):
    """Konto zum Anmelden: zuerst genau dieser Name. Sonst ohne Groß- und Kleinschreibung (nur A-Z),
    aber nur, wenn genau ein Konto passt. Ältere Konten wie "Lena" und "lena" melden sich so weiter
    mit ihrem genauen Namen an; "LENA" passt dann zu keinem der beiden.
    Passt nichts, noch einmal mit dem Namen in der Form, in der neue Namen gespeichert werden
    (normalize_name: ä als ein Zeichen, Leerzeichen innen einzeln)."""
    user = _find_login_account(name)
    normalized = normalize_name(name)
    if user is None and normalized != name:
        user = _find_login_account(normalized)
    return user


def find_accounts_for_reset(name):
    """Wie find_login_account, gibt aber alle Treffer zurück (für reset_password.py):
    [] = kein Konto, [user] = eindeutig, mehrere = mehrdeutig."""
    user = User.query.filter_by(username=name).first()
    if user:
        return [user]
    return User.query.filter(func.lower(User.username) == ascii_lower(name)).order_by(User.id).all()


def now_epoch():
    return int(time.time())


def end_all_sessions(user_id):
    """Beendet alle Anmeldungen des Kontos: Tokens mit iat vor jetzt gelten nicht mehr
    (Prüfung in app.py, account_still_matches). Nur vorgemerkt, speichern muss der Aufrufer.

    Ein Token aus derselben Sekunde gilt weiter: iat hat nur ganze Sekunden, und eine neue
    Anmeldung direkt nach dem Abmelden soll funktionieren."""
    now = now_epoch()
    cutoff = db.session.get(SessionCutoff, user_id)
    if cutoff:
        cutoff.valid_after = max(cutoff.valid_after, now)
    else:
        db.session.add(SessionCutoff(user_id=user_id, valid_after=now))
    return now


def token_still_valid(user_id, issued_at):
    """False, wenn das Konto sich nach der Ausstellung des Tokens abgemeldet hat (oder das Passwort
    zurückgesetzt wurde)."""
    cutoff = db.session.get(SessionCutoff, user_id)
    if cutoff is None:
        return True
    return isinstance(issued_at, (int, float)) and issued_at >= cutoff.valid_after


def readable_password():
    """Zufälliges Passwort wie in demo.py: 3 Gruppen aus 4 Hex-Zeichen (0-9, a-f), z. B. 3f9a-0c1d-77be.
    Keine verwechselbaren Zeichen wie O/0 oder l/1, leicht zu diktieren."""
    return "-".join(secrets.token_hex(2) for _ in range(3))


def delete_accounts(users, class_owner_ids=()):
    """Löscht genau diese Konten mit Fortschritt, Gebäuden und Abmelde-Zeitpunkt (Tabellen ohne
    ON DELETE CASCADE zuerst, sonst schlägt das Löschen mit PRAGMA foreign_keys fehl).

    class_owner_ids: Lehrkräfte aus users, deren Klassen mit gelöscht werden. Andere Konten in
    diesen Klassen verlieren nur die Klasse und behalten ihren Fortschritt. Eine Lehrkraft mit
    Klassen, die nicht in class_owner_ids steht, lässt sich nicht löschen (Fehler der Datenbank).
    Speichert selbst (commit). Rückgabe: Zahl der gelöschten Konten und der gelöschten Klassen.
    Benutzt von demo.py (remove_users) und delete_account.py."""
    ids = [u.id for u in users]
    if not ids:
        return 0, 0
    BuildingInstance.query.filter(BuildingInstance.user_id.in_(ids)).delete(synchronize_session=False)
    LevelProgress.query.filter(LevelProgress.user_id.in_(ids)).delete(synchronize_session=False)
    DemoAccount.query.filter(DemoAccount.user_id.in_(ids)).delete(synchronize_session=False)
    SessionCutoff.query.filter(SessionCutoff.user_id.in_(ids)).delete(synchronize_session=False)
    owners = [i for i in class_owner_ids if i in ids]
    classes = SchoolClass.query.filter(SchoolClass.teacher_id.in_(owners)).all() if owners else []
    class_ids = [c.id for c in classes]
    # Konten anderer Personen in diesen Klassen verlieren nur die Klasse
    if class_ids:
        User.query.filter(User.class_id.in_(class_ids), ~User.id.in_(ids)).update(
            {User.class_id: None}, synchronize_session=False)
    for user in users:
        user.class_id = None
    db.session.flush()
    for school_class in classes:
        db.session.delete(school_class)
    db.session.flush()
    for user in users:
        db.session.delete(user)
    db.session.commit()
    return len(users), len(classes)
