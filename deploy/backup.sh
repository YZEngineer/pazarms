#!/usr/bin/env bash
# Copies the three databases and the pictures to deploy/backups, and keeps seven days. Copy them to another machine too.
# Every night: crontab -e, then: 50 3 * * * /path/to/bulut-app/deploy/backup.sh
set -euo pipefail
cd "$(dirname "$0")"
export MSYS_NO_PATHCONV=1 # Git Bash on Windows would change /storage
umask 077
mkdir -p backups
t=$(date +%F)
for d in bulut_simple bulut_catalog bulut_pazar; do docker compose exec -T bulut-db pg_dump -U bulut -Fc "$d" > "backups/$t-$d.dump.part"; mv "backups/$t-$d.dump.part" "backups/$t-$d.dump"; done
docker compose exec -T bulut-api tar -C /storage -cz . > "backups/$t-images.tgz.part"; mv "backups/$t-images.tgz.part" "backups/$t-images.tgz"
find backups -type f -mtime +7 \( -name '*.dump' -o -name '*.tgz' -o -name '*.part' \) -delete
