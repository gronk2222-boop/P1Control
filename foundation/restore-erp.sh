#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
order="${1:?Pass the sales order ID from scenarios.py}"
[[ "$order" =~ ^[A-Za-z0-9-]+$ ]]
source_project="${P1_PILOT_PROJECT:-p1-pilot}"
work="$(mktemp -d)"
project="$source_project-erp-restore-$(openssl rand -hex 4)"
restore() {
  P1_PILOT_PROJECT="$project" P1_PILOT_ENV="$work/.env" ERP_PORT="${P1_RESTORE_ERP_PORT:-18092}" bash pilot.sh "$@"
}
cleanup() {
  restore down --volumes >&2 || true
  rm -rf -- "$work"
}
trap cleanup EXIT
backup_dir="$(bash pilot.sh exec -T backend mktemp -d)"
bash pilot.sh exec -T backend bench --site pilot.localhost backup --with-files \
  --backup-path-db "$backup_dir/database.sql.gz" --backup-path-files "$backup_dir/public.tar" \
  --backup-path-private-files "$backup_dir/private.tar" --backup-path-conf "$backup_dir/site_config_backup.json" >&2
for file in database.sql.gz public.tar private.tar site_config_backup.json; do
  bash pilot.sh cp "backend:$backup_dir/$file" "$work/$file"
done
bash pilot.sh exec -T backend rm -rf -- "$backup_dir"
restore init up -d backend >&2
# Stop HTTP while the separate restore database is replaced.
restore stop backend >&2
pack="$work/backup.tar"
tar -cf "$pack" -C "$work" database.sql.gz public.tar private.tar site_config_backup.json
password="$(sed -n 's/^ERP_DB_ROOT_PASSWORD=//p' "$work/.env")"
admin="$(sed -n 's/^ERP_ADMIN_PASSWORD=//p' "$work/.env")"
export RESTORE_PASSWORD="$password" RESTORE_ADMIN="$admin"
restore run --rm --no-deps -T -e RESTORE_PASSWORD -e RESTORE_ADMIN --entrypoint bash backend -ec '
  mkdir -p /tmp/p1-restore
  tar -xf - -C /tmp/p1-restore
  env/bin/python -c "import json; from pathlib import Path; p=Path(\"sites/pilot.localhost/site_config.json\"); s=json.loads(p.read_text()); old=json.loads(Path(\"/tmp/p1-restore/site_config_backup.json\").read_text()); s.update({k: old[k] for k in (\"encryption_key\",) if k in old}); p.write_text(json.dumps(s))"
  bench --site pilot.localhost restore /tmp/p1-restore/database.sql.gz --force \
    --db-root-username root --db-root-password "$RESTORE_PASSWORD" --admin-password "$RESTORE_ADMIN" \
    --with-public-files /tmp/p1-restore/public.tar --with-private-files /tmp/p1-restore/private.tar
' < "$pack" >&2
restore run --rm --no-deps -T --entrypoint env backend "P1_RESTORED_ORDER=$order" env/bin/python - <<'PY'
import os
import frappe

os.chdir("sites")
frappe.init(site="pilot.localhost", sites_path=".")
frappe.connect()
try:
    order = frappe.get_doc("Sales Order", os.environ["P1_RESTORED_ORDER"])
    assert order.docstatus == 1 and order.items[0].item_code.startswith("P1-WINDOW-")
    print(f"ERPNext restore read: {order.name} | {order.items[0].item_code} | quantity={order.items[0].qty}")
finally:
    frappe.destroy()
PY
