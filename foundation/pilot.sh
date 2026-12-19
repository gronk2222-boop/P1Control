#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
settings="${P1_PILOT_ENV:-$PWD/.env.pilot}"
if [[ "${1:-}" == init ]]; then
  umask 077
  if [[ ! -e "$settings" ]]; then
    (set -o noclobber
     printf 'ERP_DB_ROOT_PASSWORD=%s\nERP_ADMIN_PASSWORD=%s\nP1_DATABASE_PASSWORD=%s\n' \
       "$(openssl rand -hex 24)" "$(openssl rand -hex 24)" "$(openssl rand -hex 24)" > "$settings")
  fi
  shift
fi
if [[ ! -f "$settings" ]]; then
  echo 'Run foundation/pilot.sh init first' >&2
  exit 1
fi
if [[ $# -eq 0 ]]; then
  exit 0
fi
exec docker compose --env-file "$settings" -p "${P1_PILOT_PROJECT:-p1-pilot}" -f compose.yaml "$@"
