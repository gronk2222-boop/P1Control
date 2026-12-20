#!/usr/bin/env bash
# Builds and opens an isolated preview. Run from WSL with Docker Desktop started.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
docker info --format '{{.ServerVersion}}' >/dev/null
npm exec --yes --package=pnpm@11.25.0 -- bash -c 'bash scripts/install-pnpm.sh && pnpm build'
python3.12 -m venv .venv
.venv/bin/python -m pip install -r foundation/api/requirements.txt -r foundation/requirements-crm-test.txt
.venv/bin/python -m playwright install --with-deps chromium

mkdir -p .wrangler
demo="$(mktemp -d "$PWD/.wrangler/p1-demo-run-XXXXXX")"
export P1_PILOT_PROJECT="p1-demo-$BASHPID"
export P1_PILOT_ENV="$demo/env"
export P1_CRM_PORT=15181 P1_API_PORT=18092 P1_POSTGRES_PORT=15433 ERP_PORT=18093
export P1_PYTHON="$PWD/.venv/bin/python"
export P1_CHECK_CRM=1 P1_CHECK_PROCUREMENT=1 P1_KEEP_DEMO=1
unset P1_DATABASE_URL P1_OPEN_CABINETS
cleanup() {
  bash foundation/pilot.sh down -v --remove-orphans || true
  rm -f -- "$P1_PILOT_ENV"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
bash foundation/pilot.sh init up -d --wait postgres
bash foundation/check-local.sh
