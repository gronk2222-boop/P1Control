#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
record="${1:?Pass the UUID from the HTTP acceptance check}"
python3 -c 'from uuid import UUID; import sys; assert str(UUID(sys.argv[1])) == sys.argv[1]' "$record"
source_project="${P1_PILOT_PROJECT:-p1-pilot}"
work="$(mktemp -d)"
project="$source_project-pg-restore-$(openssl rand -hex 4)"
restore() {
  P1_PILOT_PROJECT="$project" P1_PILOT_ENV="$work/.env" P1_POSTGRES_PORT="${P1_RESTORE_PG_PORT:-15433}" bash pilot.sh "$@"
}
cleanup() {
  restore down --volumes >&2 || true
  rm -rf -- "$work"
}
trap cleanup EXIT
restore init up -d --wait postgres >&2
bash pilot.sh exec -T postgres pg_dump -U p1 -d p1 --format=custom > "$work/p1.dump"
restore exec -T postgres pg_restore -U p1 -d p1 --exit-on-error < "$work/p1.dump"
query="SELECT id::text || '|' || label FROM pilot_record WHERE id = '$record';"
expected="$(bash pilot.sh exec -T postgres psql -U p1 -d p1 -At -c "$query")"
actual="$(restore exec -T postgres psql -U p1 -d p1 -At -c "$query")"
[[ -n "$expected" && "$expected" == "$actual" ]]
echo "PostgreSQL restore read: $actual"
