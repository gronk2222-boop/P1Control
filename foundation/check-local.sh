#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
python="${P1_PYTHON:-python3.12}"
mkdir -p .wrangler
runtime="$(mktemp -d "$PWD/.wrangler/p1-pilot-XXXXXX")"
umask 077
export XDG_CONFIG_HOME="$runtime/config"
export P1_CRM_URL="http://127.0.0.1:${P1_CRM_PORT:-15180}"
export P1_API_URL="http://127.0.0.1:${P1_API_PORT:-18091}"
export P1_DATABASE_URL="${P1_DATABASE_URL:-postgresql://p1:$(sed -n 's/^P1_DATABASE_PASSWORD=//p' "${P1_PILOT_ENV:-foundation/.env.pilot}")@127.0.0.1:${P1_POSTGRES_PORT:-15432}/p1}"
export P1_ERPNEXT_URL="${P1_ERPNEXT_URL:-http://127.0.0.1:${ERP_PORT:-18090}}"
export P1_ERPNEXT_SITE=pilot.localhost
if [[ "${P1_CHECK_PROCUREMENT:-0}" == 1 ]]; then
  export P1_PROCUREMENT_EXPORT="$runtime/procurement-approved.json"
  export P1_PROCUREMENT_EVIDENCE_FILE="$runtime/procurement-evidence.json"
fi
if [[ "${P1_CHECK_ERP:-0}" == 1 ]]; then
  export P1_ERPNEXT_TOKEN
  P1_ERPNEXT_TOKEN="$(bash foundation/pilot.sh exec -T backend env/bin/python - < foundation/erp/service_account.py | tail -n 1)"
fi
cleanup() {
  for pid in "${crm_pid:-}" "${api_pid:-}"; do
    if [[ -n "$pid" ]]; then kill -TERM -- "-$pid" 2>/dev/null || true; fi
  done
  rm -f -- "$runtime/accounts.json" "$runtime/crm.env"
}
trap cleanup EXIT
node_command=(node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js dev
              --config dist/server/wrangler.json --local --persist-to "$runtime" --ip 127.0.0.1
              --inspector-port 0 --port "${P1_CRM_PORT:-15180}")
start_crm() {
  setsid "${node_command[@]}" > "$runtime/crm.log" 2>&1 &
  crm_pid=$!
}
ready() {
  for _ in {1..45}; do
    if curl --fail --silent --max-time 2 --output /dev/null "$1"; then return; fi
    if ! kill -0 "$2"; then break; fi
    sleep 1
  done
  echo "Service failed to start, see $runtime" >&2
  return 1
}
if [[ "${P1_CHECK_CRM:-0}" == 1 ]]; then
  export P1_CRM_STORE_TOKEN="$(openssl rand -hex 32)"
  export P1_CRM_TELEGRAM_SECRET="$(openssl rand -hex 32)"
  export P1_CRM_AVITO_GATEWAY_TOKEN="$(openssl rand -hex 32)"
  export P1_CRM_MAIL_GATEWAY_TOKEN="$(openssl rand -hex 32)"
  printf 'P1_CRM_STORE_URL=%s\nP1_CRM_STORE_TOKEN=%s\n' "$P1_API_URL" "$P1_CRM_STORE_TOKEN" > "$runtime/crm.env"
  node_command+=(--env-file "$runtime/crm.env")
fi
start_crm
ready "$P1_CRM_URL/work" "$crm_pid"
# Trigger the D1 file creation through the actual application binding.
curl --silent --max-time 8 "$P1_CRM_URL/api/work/status" >/dev/null
kill -TERM -- "-$crm_pid"
wait "$crm_pid" || true
node foundation/seed-crm.mjs "$runtime" > "$runtime/accounts.json"
"$python" foundation/api/database.py
"$python" foundation/api/database.py
start_api() {
  setsid "$python" -m uvicorn app:app --app-dir foundation/api --host 127.0.0.1 --port "${P1_API_PORT:-18091}" > "$runtime/api.log" 2>&1 &
  api_pid=$!
  ready "$P1_API_URL/health" "$api_pid"
}
if [[ "${P1_CHECK_CRM:-0}" == 1 ]]; then
  "$python" foundation/api/import_crm.py foundation/crm-fixture.json
  "$python" foundation/api/import_crm.py foundation/crm-fixture.json --apply
  "$python" foundation/api/import_crm.py foundation/crm-fixture.json --apply
fi
start_api
start_crm
ready "$P1_CRM_URL/work" "$crm_pid"
if [[ "${P1_CHECK_CRM:-0}" == 1 ]]; then
  "$python" foundation/check-crm.py "$runtime/accounts.json" "$runtime/evidence.json"
  kill -TERM -- "-$api_pid" "-$crm_pid"
  wait "$api_pid" || true
  wait "$crm_pid" || true
  start_api
  start_crm
  ready "$P1_CRM_URL/work" "$crm_pid"
  "$python" foundation/check-crm.py "$runtime/accounts.json" "$runtime/evidence.json" --restarted
  if [[ "${P1_CHECK_PROCUREMENT:-0}" == 1 ]]; then
    bash foundation/procurement-evidence.sh
    "$python" foundation/check-procurement-ui.py "$runtime/accounts.json"
  fi
else
  "$python" foundation/check.py "$runtime/accounts.json"
fi

if [[ "${P1_KEEP_DEMO:-0}" == 1 ]]; then
  "$python" - "$runtime/accounts.json" "$P1_CRM_URL" <<'PY'
import json, sys
from pathlib import Path
actor = json.loads(Path(sys.argv[1]).read_text())["director"]
print(f"\nОткройте {sys.argv[2]}/work → Все разделы → Склад")
print(f"Логин: {actor['login']}\nПароль: {actor['password']}\nДля завершения: Ctrl+C", flush=True)
PY
  trap 'exit 130' INT
  trap 'exit 143' TERM
  wait "$crm_pid"
fi
