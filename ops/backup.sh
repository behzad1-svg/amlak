#!/bin/bash
# SAJ CRM nightly backup: pg_dump -> local rotation (7 days) + rclone to Google Drive
# نسخه مخزن: بدون راز. DATABASE_URL و CRON_SECRET از /opt/saj-crm/.env.local
# خوانده می‌شوند (همان فایلی که داخل خزانه بازیابی است). روی سرور در
# /opt/saj-crm/backup.sh نصب می‌شود و کرون root ساعت ۰۳:۰۰ تهران اجراش می‌کند.
set -euo pipefail
BACKUP_DIR=/opt/saj-crm/backups
LOG=/var/log/saj-backup.log
ENV_FILE=/opt/saj-crm/.env.local
mkdir -p "$BACKUP_DIR"
DATE=$(date +%Y-%m-%d_%H%M)
FILE="$BACKUP_DIR/saj-crm-$DATE.dump.gz"
echo "[$(date '+%Y-%m-%d %H:%M:%S')] backup start" >> "$LOG"
DATABASE_URL=$(grep -m1 '^DATABASE_URL=' "$ENV_FILE" | cut -d= -f2- | tr -d '"')
CRON_SECRET=$(grep -m1 '^CRON_SECRET=' "$ENV_FILE" | cut -d= -f2- | tr -d '"')
export DATABASE_URL
if pg_dump "$DATABASE_URL" -Fc 2>>"$LOG" | gzip > "$FILE"; then
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] dump ok: $FILE ($(du -h "$FILE" | cut -f1))" >> "$LOG"
else
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] DUMP FAILED" >> "$LOG"
  curl -s -o /dev/null -X POST http://localhost:3000/api/admin/backup-log \
    -H "x-cron-secret: $CRON_SECRET" \
    -H 'Content-Type: application/json' \
    -d "{\"fileName\":\"saj-crm-$(date +%F_%H%M).dump.gz\",\"destination\":\"سرور + Google Drive\",\"status\":\"FAILED\",\"note\":\"pg_dump ناموفق بود\"}" || true
  rm -f "$FILE"
  exit 1
fi
chmod 600 "$FILE"  # بکاپ فقط برای root خواندنی باشد
# keep newest 7 dumps on the server
ls -t "$BACKUP_DIR"/saj-crm-*.dump.gz 2>/dev/null | tail -n +8 | xargs -r rm -f
# off-site: Google Drive via rclone (remote kabir-drive), if configured
if command -v rclone >/dev/null 2>&1 && rclone listremotes 2>/dev/null | grep -q '^kabir-drive:'; then
  if rclone copy "$FILE" kabir-drive:saj-crm-backups/ >>"$LOG" 2>&1; then
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] drive upload ok" >> "$LOG"
  else
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] DRIVE UPLOAD FAILED (local copy kept)" >> "$LOG"
  fi
else
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] rclone remote not configured yet, skipping drive upload" >> "$LOG"
fi
# --- ثبت پشتیبان شبانه در سوابق CRM (BackupLog) ---
FILE_SIZE="$(stat -c%s "$FILE" 2>/dev/null || echo 0)"
curl -s -o /dev/null -X POST http://localhost:3000/api/admin/backup-log \
  -H "x-cron-secret: $CRON_SECRET" \
  -H 'Content-Type: application/json' \
  -d "{\"fileName\":\"$(basename "$FILE")\",\"sizeBytes\":$FILE_SIZE,\"destination\":\"سرور + Google Drive\",\"status\":\"OK\"}" || true
# --- کپی عکس‌های فایل‌ها — آینه محلی + آپلود Drive (به دستور بهزاد ۲۶ آذر) ---
# copy عمداً sync نیست: حذف عکس روی سرور نسخه Drive را پاک نمی‌کند.
UPLOADS_SRC=/opt/saj-crm/uploads
UPLOADS_DST=/opt/saj-crm/uploads-backup
if [ -d "$UPLOADS_SRC" ]; then
  mkdir -p "$UPLOADS_DST"
  if rsync -a --delete "$UPLOADS_SRC/" "$UPLOADS_DST/" >>"$LOG" 2>&1; then
    UPLOADS_SIZE="$(du -sh "$UPLOADS_DST" 2>/dev/null | cut -f1 || echo "?")"
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] uploads backup ok ($UPLOADS_SIZE)" >> "$LOG"
  else
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] UPLOADS BACKUP FAILED (local copy may be stale)" >> "$LOG"
  fi
else
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] uploads dir missing, skipping uploads backup" >> "$LOG"
fi
# --- آپلود عکس‌ها به Google Drive (خارج از سرور) ---
if [ -d "$UPLOADS_SRC" ]; then
  if [ -z "$(find "$UPLOADS_SRC" -type f -print -quit 2>/dev/null)" ]; then
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] uploads empty, skipping uploads drive upload" >> "$LOG"
  elif command -v rclone >/dev/null 2>&1 && rclone listremotes 2>/dev/null | grep -q '^kabir-drive:'; then
    if rclone copy "$UPLOADS_SRC" kabir-drive:saj-crm-backups/uploads/ >>"$LOG" 2>&1; then
      echo "[$(date '+%Y-%m-%d %H:%M:%S')] uploads drive upload ok" >> "$LOG"
    else
      echo "[$(date '+%Y-%m-%d %H:%M:%S')] UPLOADS DRIVE UPLOAD FAILED (db backup unaffected; local mirror kept)" >> "$LOG"
    fi
  else
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] rclone remote not configured, skipping uploads drive upload" >> "$LOG"
  fi
else
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] uploads dir missing, skipping uploads drive upload" >> "$LOG"
fi
echo "[$(date '+%Y-%m-%d %H:%M:%S')] backup done" >> "$LOG"
