#!/usr/bin/env bash
# Spielt eine neue Version auf dem Server ein. deploy/deploy.ps1 (Windows) lädt dieses Skript zusammen
# mit dem Archiv hoch und startet es mit sudo. Von Hand:   sudo bash ~/update.sh ~/city-of-code.tgz
#
# Ablauf: Datenbank sichern, Archive tauschen (das vorige bleibt als Rückweg), entpacken,
# .env prüfen, Container neu bauen und starten, prüfen, ob die Seite antwortet.
# .env, Datenbank und Zertifikate bleiben unverändert.
set -euo pipefail

APP=/opt/city-of-code
CURRENT=/opt/city-of-code.tgz
OLD=/opt/city-of-code.old.tgz
NEW=${1:-/home/ubuntu/city-of-code.tgz}

step() { printf '\n== %s\n' "$*"; }
trap 'echo; echo "FEHLER in Schritt oben. Zurück zur vorigen Version: deploy.ps1 -Rollback (Windows)"; echo "oder hier: sudo bash ~/rollback.sh"' ERR

[ "$(id -u)" -eq 0 ] || { echo "Bitte mit sudo starten: sudo bash $0 $NEW"; exit 1; }
[ -f "$NEW" ] || { echo "Neues Archiv fehlt: $NEW"; exit 1; }
[ -d "$APP" ] || { echo "Projektordner fehlt: $APP (erste Einrichtung: docs/deploy.ru.md)"; exit 1; }
[ -f "$APP/.env" ] || { echo "$APP/.env fehlt (erste Einrichtung: docs/deploy.ru.md, Schritt 5)"; exit 1; }
cd "$APP"

step "1/6 Datenbank sichern"
if docker compose ps --status running --services 2>/dev/null | grep -qx backend; then
    bash deploy/backup.sh
else
    echo "Backend läuft nicht, Sicherung übersprungen"
fi

step "2/6 Archive tauschen (das vorige bleibt als $OLD)"
if [ -f "$CURRENT" ]; then mv -f "$CURRENT" "$OLD"; fi
mv -f "$NEW" "$CURRENT"

step "3/6 Entpacken nach $APP"
tar --no-same-permissions --no-same-owner --warning=no-unknown-keyword -xzf "$CURRENT" -C "$APP"

step "4/6 Einstellungen prüfen (.env)"
env_value() { grep -E "^$1=" .env | tail -n 1 | cut -d= -f2- | tr -d '[:space:]"'"'" || true; }
code=$(env_value ACCESS_CODE)
[ -n "$code" ] || code=$(env_value TEACHER_CODE)
if [[ "$code" =~ ^[A-Za-z0-9-]{10,}$ ]]; then
    echo "Code für Lehrkräfte: gesetzt"
else
    echo "WARNUNG: ACCESS_CODE fehlt oder ist zu kurz, Lehrkräfte können sich nicht registrieren (docs/deploy.ru.md, Schritt 5)"
fi
if [ "$(env_value STUDENT_REGISTRATION)" = "closed" ]; then
    echo "Hinweis: Registrierung für Schüler ist geschlossen (STUDENT_REGISTRATION=closed)"
fi

step "5/6 Bauen und starten (auf dem kleinen Server einige Minuten)"
docker compose build --pull
docker compose pull caddy
docker compose up -d --wait --wait-timeout 240
docker compose restart caddy

step "6/6 Prüfen"
docker compose ps
domain=$(env_value SITE_ADDRESS | cut -d, -f1)
if [ -n "$domain" ] && [ "$domain" != ":80" ] && command -v curl >/dev/null; then
    ok=0
    for _ in 1 2 3 4 5 6 7 8; do
        if curl -fsS -o /dev/null --max-time 10 "https://$domain/api/health"; then ok=1; break; fi
        sleep 5
    done
    if [ "$ok" = 1 ]; then
        echo "OK: https://$domain antwortet"
    else
        echo "WARNUNG: https://$domain/api/health antwortet nicht. Logs: docker compose logs --tail=50"
    fi
fi

trap - ERR
echo
echo "Fertig. Im Browser mit Strg+F5 neu laden."
