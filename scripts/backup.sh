#!/usr/bin/env bash
# Nightly backup of molly.uz, run on the server by molly-backup.timer.
#
#   backup.sh           copy, and on Sundays also prove the copy restores
#   backup.sh --verify  copy and prove it restores now
#
# Each day gets its own folder: db.dump (whole Neon database, pg_dump custom
# format) and uploads/ (photos and videos; unchanged files are hard links to
# the previous day, so they take no extra space).
#
# If r2.env sits next to this script, the copy also goes to Cloudflare R2:
# db/<day>.dump for 180 days, and uploads/, where nothing is ever deleted.
#
# The setup workflow's log is public: print results only, never data.
set -euo pipefail
umask 077

APP=${APP:-/opt/molly-uz}
OUT=${OUT:-/var/backups/molly-uz}
IMAGE=postgres:18-alpine
RCLONE_IMAGE=rclone/rclone:1
R2_ENV=${R2_ENV:-$APP/backup/r2.env}
KEEP_DAYS=14
KEEP_MONTHS=6
MIN_FREE_MB=${MIN_FREE_MB:-2048}
TEST_DB=molly-restore-test
STEP="start"

# Values in .env are unquoted and contain "&", so the file can't be sourced.
env_value() { sed -n "s/^$1=//p" "$APP/.env" | tail -1; }
urldecode() { local s=${1//\\/\\\\}; printf '%b' "${s//%/\\x}"; }

cleanup() {
  local code=$?
  docker rm -fv "$TEST_DB" >/dev/null 2>&1 || true
  if [ $code -ne 0 ]; then
    echo "BACKUP FAILED at: $STEP"
    local token chat text="🔴 Резервная копия molly.uz не сделана (этап: $STEP)"
    [ "$STEP" != "Cloudflare R2" ] || text="🟠 Копия molly.uz сделана на сервере, но не ушла в Cloudflare R2"
    token=$(env_value TELEGRAM_BOT_TOKEN || true); chat=$(env_value TELEGRAM_STAFF_CHAT_ID || true)
    if [ -z "${QUIET:-}" ] && [ -n "$token" ] && [ -n "$chat" ]; then
      # Through stdin, so the token never shows up in the process list.
      printf 'url = "https://api.telegram.org/bot%s/sendMessage"\n' "$token" |
        curl -s -o /dev/null --max-time 20 -K - --data-urlencode "chat_id=$chat" \
          --data-urlencode "text=$text" || true
    fi
  fi
  exit $code
}

mkdir -p "$OUT"
exec 9>"$OUT/.lock"
flock -n 9 || { echo "another backup is running"; exit 0; }
trap cleanup EXIT

today=$(TZ=Asia/Tashkent date +%F)
work="$OUT/.partial"
rm -rf "$work"; mkdir -p "$work/uploads"
prev=$(find "$OUT" -mindepth 1 -maxdepth 1 -type d -name '20??-??-??' ! -name "$today" | sort | tail -1)

STEP="disk space"
need=$MIN_FREE_MB
[ -n "$prev" ] || need=$((need + $(du -sm "$APP/uploads" | cut -f1)))
free=$(df -Pm "$OUT" | awk 'NR==2 {print $4}')
[ "$free" -ge "$need" ] || { echo "only ${free} MB free, need ${need} MB"; exit 1; }

STEP="database"
url=$(env_value DATABASE_URL)
[[ $url =~ ^postgres(ql)?://([^:/@]+):([^@]*)@([^:/?]+)(:([0-9]+))?/([^?]+) ]] || { echo "unexpected DATABASE_URL shape"; exit 1; }
PGUSER=$(urldecode "${BASH_REMATCH[2]}"); PGPASSWORD=$(urldecode "${BASH_REMATCH[3]}")
# pg_dump needs a real session: Neon's direct host, not the pooled one.
PGHOST=${BASH_REMATCH[4]/-pooler./.}; PGPORT=${BASH_REMATCH[6]:-5432}; PGDATABASE=$(urldecode "${BASH_REMATCH[7]}")
PGSSLMODE=${PGSSLMODE:-require}
export PGUSER PGPASSWORD PGHOST PGPORT PGDATABASE PGSSLMODE
docker run --rm -e PGUSER -e PGPASSWORD -e PGHOST -e PGPORT -e PGDATABASE -e PGSSLMODE \
  "$IMAGE" pg_dump --format=custom --no-owner --no-privileges > "$work/db.dump"
unset PGUSER PGPASSWORD PGHOST PGPORT PGDATABASE PGSSLMODE
[ -s "$work/db.dump" ]
echo "database: saved"

STEP="photos"
# 24 = a file vanished while copying (someone deleted it in the admin): fine.
rsync -a ${prev:+--link-dest="$prev/uploads"} "$APP/uploads/" "$work/uploads/" || [ $? -eq 24 ]
echo "photos: saved"

STEP="saving"
saved="$OUT/$today"
rm -rf "${OUT:?}/$today"; mv "$work" "$saved"

# After saving, so a hiccup in the test never costs us the copy itself; before
# the clean-up, so nothing old goes until the new copy is known to be good.
if [ "${1:-}" = "--verify" ] || [ "$(TZ=Asia/Tashkent date +%u)" = 7 ]; then
  STEP="test restore"
  docker rm -fv "$TEST_DB" >/dev/null 2>&1 || true
  # No network, capped memory: a throwaway database next to the live site.
  docker run -d --name "$TEST_DB" --network none --memory 384m -e POSTGRES_HOST_AUTH_METHOD=trust "$IMAGE" >/dev/null
  # Over TCP: the image's first-boot server only listens on the socket.
  for _ in $(seq 60); do docker exec "$TEST_DB" pg_isready -q -h 127.0.0.1 -U postgres && break; sleep 1; done
  docker exec -i "$TEST_DB" pg_restore -h 127.0.0.1 -U postgres -d postgres -n public --no-owner --exit-on-error < "$saved/db.dump"
  want=$(docker exec -i "$TEST_DB" pg_restore --list < "$saved/db.dump" | grep -c ' TABLE DATA public ')
  got=$(docker exec "$TEST_DB" psql -h 127.0.0.1 -U postgres -Atc "select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")
  if [ "$want" -eq 0 ] || [ "$want" != "$got" ]; then echo "tables: $got restored of $want"; exit 1; fi
  for t in products categories pages admin_users; do
    [ "$(docker exec "$TEST_DB" psql -h 127.0.0.1 -U postgres -Atc "select exists(select 1 from $t)")" = t ] || { echo "$t came back empty"; exit 1; }
  done
  # Every photo and video the restored database points at is in the copy.
  missing=0; seen=0
  while read -r path; do
    seen=$((seen + 1)); [ -f "$saved/$path" ] || missing=$((missing + 1))
  done < <(docker exec "$TEST_DB" pg_dump -h 127.0.0.1 -U postgres -a postgres | grep -oE 'uploads/[A-Za-z0-9._/-]+\.[A-Za-z0-9]+' | sort -u)
  echo "test restore: OK, all $got tables; photo links checked: $seen, without a file: $missing"
fi

STEP="old copies"
all=$(find "$OUT" -mindepth 1 -maxdepth 1 -type d -name '20??-??-??' -printf '%f\n' | sort -r)
keep=$( { head -n $KEEP_DAYS <<<"$all"; sort <<<"$all" | awk '!m[substr($0,1,7)]++' | sort -r | head -n $KEEP_MONTHS; } | sort -u)
for d in $all; do grep -qx "$d" <<<"$keep" || rm -rf "${OUT:?}/$d"; done

if [ -f "$R2_ENV" ]; then
  STEP="Cloudflare R2"
  # shellcheck disable=SC1090
  . "$R2_ENV"
  # The bucket's "S3 API" address; with only the account address, use the
  # bucket name from the instructions.
  [[ ${R2_URL%/} =~ ^(https?://[^/]+)(/([^/]+))?$ ]] || { echo "unexpected R2_URL shape"; exit 1; }
  bucket=${BASH_REMATCH[3]:-molly-backups}
  export RCLONE_CONFIG_R2_TYPE=s3 RCLONE_CONFIG_R2_PROVIDER=Cloudflare RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true \
    RCLONE_CONFIG_R2_ENDPOINT="${BASH_REMATCH[1]}" \
    RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
  r2() {
    docker run --rm --memory 256m -v "$saved:/b:ro" -e RCLONE_CONFIG_R2_TYPE -e RCLONE_CONFIG_R2_PROVIDER \
      -e RCLONE_CONFIG_R2_NO_CHECK_BUCKET -e RCLONE_CONFIG_R2_ENDPOINT -e RCLONE_CONFIG_R2_ACCESS_KEY_ID \
      -e RCLONE_CONFIG_R2_SECRET_ACCESS_KEY "$RCLONE_IMAGE" --log-level ERROR --retries 3 "$@"
  }
  r2 copyto /b/db.dump "r2:$bucket/db/$today.dump"
  r2 copy /b/uploads "r2:$bucket/uploads"
  # Prove it by reading back: the dump byte for byte, the files by checksum.
  r2 cat "r2:$bucket/db/$today.dump" | cmp - "$saved/db.dump"
  r2 check --one-way /b/uploads "r2:$bucket/uploads"
  r2 delete --min-age 180d "r2:$bucket/db"
  echo "Cloudflare R2: copied and read back OK"
fi

echo "backup $today done: $(du -sh "$OUT/$today" | cut -f1), all copies $(du -sh "$OUT" | cut -f1), free $(df -Ph "$OUT" | awk 'NR==2 {print $4}')"
