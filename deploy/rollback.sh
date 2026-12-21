#!/usr/bin/env bash
# Zurück zur vorigen Version: das Archiv, das update.sh als /opt/city-of-code.old.tgz aufgehoben hat.
# Die beiden Archive werden getauscht, ein zweiter Aufruf geht also wieder vor.
# Die Datenbank bleibt, wie sie ist. Eine Sicherung zurückspielen: bash deploy/restore.sh backups/...
# Aufruf: deploy.ps1 -Rollback (Windows) oder auf dem Server:   sudo bash ~/rollback.sh
set -euo pipefail

APP=/opt/city-of-code
CURRENT=/opt/city-of-code.tgz
OLD=/opt/city-of-code.old.tgz

[ "$(id -u)" -eq 0 ] || { echo "Bitte mit sudo starten: sudo bash $0"; exit 1; }
[ -f "$OLD" ] || { echo "Keine vorige Version gefunden: $OLD"; exit 1; }
cd "$APP"

echo "== Archive tauschen"
if [ -f "$CURRENT" ]; then
    mv -f "$CURRENT" /opt/city-of-code.swap.tgz
    mv -f "$OLD" "$CURRENT"
    mv -f /opt/city-of-code.swap.tgz "$OLD"
else
    mv -f "$OLD" "$CURRENT"
fi

echo "== Entpacken"
tar --no-same-permissions --no-same-owner --warning=no-unknown-keyword -xzf "$CURRENT" -C "$APP"

echo "== Bauen und starten"
docker compose build
docker compose up -d --wait --wait-timeout 240
docker compose restart caddy
docker compose ps

echo
echo "Fertig: vorige Version läuft. Im Browser mit Strg+F5 neu laden."
