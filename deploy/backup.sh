#!/usr/bin/env bash
# Sicherung der Datenbank (SQLite) aus dem laufenden Backend, ältere als 14 Tage werden gelöscht.
# Aufruf im Projektordner:   bash deploy/backup.sh
# Täglich um 3 Uhr per Cron (crontab -e):
#   0 3 * * * cd /opt/city-of-code && mkdir -p backups && bash deploy/backup.sh >> backups/backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups
stamp=$(date +%F-%H%M)

# sqlite3-Backup-API: konsistente Kopie, auch während Schüler spielen
docker compose exec -T backend python - <<'PY'
import sqlite3
src = sqlite3.connect("/app/instance/codequest.db")
dst = sqlite3.connect("/app/instance/backup.db")
src.backup(dst)
dst.close()
src.close()
PY

docker compose cp backend:/app/instance/backup.db "backups/codequest-$stamp.db"
docker compose exec -T backend rm -f /app/instance/backup.db
find backups -name 'codequest-*.db' -mtime +14 -delete
echo "Gesichert: backups/codequest-$stamp.db"
