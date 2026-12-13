#!/usr/bin/env bash
# Stellt eine Sicherung wieder her. ACHTUNG: ersetzt alle aktuellen Spielstände.
# Aufruf im Projektordner:   bash deploy/restore.sh backups/codequest-2026-12-13-0300.db
# Die Datei darf irgendwo auf dem Server liegen (z. B. per scp hochgeladen).
set -euo pipefail

if [ -z "${1:-}" ] || [ ! -f "$1" ]; then
    echo "Aufruf: bash deploy/restore.sh backups/codequest-DATUM.db"
    ls -1 "$(dirname "$0")"/../backups/codequest-*.db 2>/dev/null || true
    exit 1
fi
# vollständigen Pfad merken, bevor in den Projektordner gewechselt wird
file=$(realpath -e -- "$1")
if [ "$(head -c 15 "$file")" != "SQLite format 3" ]; then
    echo "Das ist keine SQLite-Datenbank: $file"
    exit 1
fi
cd "$(dirname "$0")/.."

docker compose stop backend
# was auch passiert: das Backend danach wieder starten
trap 'docker compose start backend' EXIT

# root liest die Datei hier und reicht sie per stdin in einen kurzen Container mit demselben
# Volume (so stören die Dateirechte der Sicherung nicht). Erst wenn die Kopie vollständig ist,
# ersetzt sie die Datenbank; danach müssen die alten WAL-Dateien weg, sonst mischt SQLite sie hinein.
docker compose run --rm --no-deps -T backend sh -c '
    tmp=/app/instance/restore.tmp
    if cat > "$tmp" && [ -s "$tmp" ] && mv "$tmp" /app/instance/codequest.db; then
        rm -f /app/instance/codequest.db-wal /app/instance/codequest.db-shm
    else
        rm -f "$tmp"
        exit 1
    fi' < "$file"

echo "Wiederhergestellt: $file"
