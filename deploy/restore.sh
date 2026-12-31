#!/usr/bin/env bash
# Puts a backup back: deploy/restore.sh 2026-12-30
# It REPLACES the databases of this server with the ones in deploy/backups. A backup without Pazar is fine: Pazar starts empty.
set -euo pipefail
cd "$(dirname "$0")"
export MSYS_NO_PATHCONV=1 # Git Bash on Windows would change /storage
t="${1:?Write the date of the backup, for example: restore.sh 2026-12-30}"
for f in bulut_simple.dump bulut_catalog.dump images.tgz; do [ -f "backups/$t-$f" ] || { echo "backups/$t-$f is missing"; exit 1; }; done
if [ "${2:-}" != yes ]; then read -r -p "Everything on this server will be replaced by the backup of $t. Write yes to go on: " ok; [ "$ok" = yes ] || exit 1; fi
docker compose up -d --wait bulut-db
docker compose stop bulut-shop bulut-owner bulut-admin bulut-pazar bulut-api
for d in bulut_simple bulut_catalog bulut_pazar; do
  docker compose exec -T bulut-db dropdb -U bulut --if-exists --force "$d"
  [ -f "backups/$t-$d.dump" ] || continue
  docker compose exec -T bulut-db createdb -U bulut "$d"
  docker compose exec -T bulut-db pg_restore -U bulut -d "$d" --exit-on-error < "backups/$t-$d.dump"
done
docker compose up -d --wait
docker compose exec -T bulut-api tar -C /storage -xz < "backups/$t-images.tgz"
echo "Done. The admin and the sellers sign in with the passwords they had in the backup."
