#!/usr/bin/env bash
# Isolated demo for Linux/WSL. The ordinary ERPNext/PostgreSQL launcher is separate.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
port="${P1_PARTNER_DEMO_PORT:-15182}"
[[ "$port" =~ ^[0-9]{2,5}$ ]] || { echo 'Укажите корректный P1_PARTNER_DEMO_PORT' >&2; exit 1; }
url="http://127.0.0.1:$port"
if curl --silent --max-time 1 --output /dev/null "$url"; then
  echo "Порт $port уже занят. Задайте другой P1_PARTNER_DEMO_PORT." >&2
  exit 1
fi

if [[ "${P1_PARTNER_SKIP_BUILD:-0}" != 1 ]]; then
  npm exec --yes --package=pnpm@11.25.0 -- bash -c 'bash scripts/install-pnpm.sh && pnpm build'
fi
[[ -f dist/server/wrangler.json ]] || { echo 'Сначала соберите P1Control.' >&2; exit 1; }

umask 077
runtime="$PWD/.wrangler/p1-pilot-partner-demo"
mkdir -p "$runtime"
exec 9>"$runtime/launcher.lock"
flock -n 9 || { echo 'Этот учебный контур уже запущен.' >&2; exit 1; }
export XDG_CONFIG_HOME="$runtime/config"
printf 'P1_PARTNER_DEMO=1\n' > "$runtime/demo.env"
unset P1_OPEN_CABINETS P1_TEST_ADMIN_PASSWORD
cleanup() {
  if [[ -n "${pid:-}" ]]; then kill -TERM -- "-$pid" 2>/dev/null || true; wait "$pid" || true; fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
start() {
  setsid node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js dev \
    --config dist/server/wrangler.json --local --persist-to "$runtime" --ip 127.0.0.1 \
    --port "$port" --inspector-port 0 --env-file "$runtime/demo.env" >> "$runtime/server.log" 2>&1 &
  pid=$!
  for _ in {1..60}; do
    if curl --fail --silent --max-time 2 --output /dev/null "$url/api/work/status"; then return; fi
    if ! kill -0 "$pid" 2>/dev/null; then break; fi
    sleep 1
  done
  echo "Демонстрация не запустилась. Журнал: $runtime/server.log" >&2
  return 1
}
schema=$(node --input-type=module -e "import {partnerCaseVersion} from './lib/partner-case.ts'; console.log(partnerCaseVersion)")
if [[ ! -f "$runtime/.seeded-case-$schema" ]]; then
  if [[ ! -f "$runtime/.seeded" ]]; then
    start
    cleanup
    pid=
  fi
  node foundation/seed-crm.mjs "$runtime" --partner-demo
  touch "$runtime/.seeded"
  touch "$runtime/.seeded-case-$schema"
fi
start
printf '\nP1 Control · ДЕМО\nАдрес: %s/work?section=sales\nЛогин: p1-demo\nПароль: P1-demo-2026!\nЗаказ: ДЕМО-001 · Панорамное остекление\nОстановка: Ctrl+C\n' "$url"
wait "$pid"
