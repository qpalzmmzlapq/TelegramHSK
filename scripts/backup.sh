#!/usr/bin/env bash
# scripts/backup.sh — резервная копия БД (оставляем 7 последних), запускать по cron.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="${DATA_DIR:-$ROOT/data}"
BACKUP_DIR="${BACKUP_DIR:-$ROOT/backups}"
DB="${DB_PATH:-$DATA_DIR/bot.db}"
mkdir -p "$BACKUP_DIR"
if [ ! -f "$DB" ]; then echo "backup: нет БД $DB" >&2; exit 1; fi
STAMP="$(date -u +%Y%m%d-%H%M%S)"
cp "$DB" "$BACKUP_DIR/bot-$STAMP.db"
ls -1t "$BACKUP_DIR"/bot-*.db | tail -n +8 | xargs -r rm -f
echo "backup: $BACKUP_DIR/bot-$STAMP.db (храним 7)"
