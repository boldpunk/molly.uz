#!/usr/bin/env bash
# Installs the nightly backup on the server and makes the first, verified copy.
# Safe to run again. Run by .github/workflows/backup.yml.
set -euo pipefail

DIR=/opt/molly-uz/backup
chmod 700 "$DIR/backup.sh"
command -v rsync >/dev/null || { apt-get update -qq && apt-get install -y -qq rsync >/dev/null; }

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
