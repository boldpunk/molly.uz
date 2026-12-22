#!/usr/bin/env bash
# Installs the nightly backup on the server and makes the first, verified copy.
# Safe to run again. Run by .github/workflows/backup.yml.
set -euo pipefail

DIR=/opt/molly-uz/backup
chmod 700 "$DIR/backup.sh"
command -v rsync >/dev/null || { apt-get update -qq && apt-get install -y -qq rsync >/dev/null; }

# R2 keys come from the GitHub secrets. Without them the backup stays local.
if [ -n "${R2_URL:-}${R2_ACCESS_KEY_ID:-}${R2_SECRET_ACCESS_KEY:-}" ]; then
  for name in R2_URL R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY; do
    [ -n "${!name:-}" ] || { echo "secret $name is empty"; exit 1; }
  done
  (umask 077; printf '%s=%q\n' R2_URL "$R2_URL" R2_ACCESS_KEY_ID "$R2_ACCESS_KEY_ID" R2_SECRET_ACCESS_KEY "$R2_SECRET_ACCESS_KEY" > "$DIR/r2.env")
else
  echo "Cloudflare R2: no secrets yet, backups stay on the server"
fi

cat > /etc/systemd/system/molly-backup.service <<UNIT
[Unit]
Description=molly.uz backup (database and uploads)
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=$DIR/backup.sh
Nice=10
IOSchedulingClass=idle
TimeoutStartSec=3600
UNIT

cat > /etc/systemd/system/molly-backup.timer <<'UNIT'
[Unit]
Description=Nightly molly.uz backup

[Timer]
OnCalendar=*-*-* 03:30:00 Asia/Tashkent
Persistent=true

[Install]
WantedBy=timers.target
UNIT

systemctl daemon-reload
systemctl enable --now molly-backup.timer
# Whoever runs this sees a failure here; the staff chat is for the nightly runs.
QUIET=1 "$DIR/backup.sh" --verify
echo "next run: $(systemctl show molly-backup.timer -p NextElapseUSecRealtime --value)"
