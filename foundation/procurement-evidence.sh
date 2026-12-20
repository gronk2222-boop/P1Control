#!/usr/bin/env bash
set -euo pipefail
: "${P1_PROCUREMENT_EXPORT:?Expected CRM pilot approval path}"
: "${P1_PROCUREMENT_EVIDENCE_FILE:?Expected private evidence path}"
test -s "$P1_PROCUREMENT_EXPORT"
bash foundation/pilot.sh up -d backend
for i in {1..120}; do
  if curl -fsS -H 'X-Frappe-Site-Name: pilot.localhost' "http://127.0.0.1:${ERP_PORT:-18090}/api/method/frappe.ping" >/dev/null 2>&1; then break; fi
  sleep 2
done
curl -fsS -H 'X-Frappe-Site-Name: pilot.localhost' "http://127.0.0.1:${ERP_PORT:-18090}/api/method/frappe.ping" >/dev/null
for attempt in 1 2; do
  bash foundation/pilot.sh exec -T -e P1_PROCUREMENT_PILOT=1 -e "P1_PROCUREMENT_CRM_APPROVAL=$(cat "$P1_PROCUREMENT_EXPORT")" backend env/bin/python - < foundation/erp/procurement_scenario.py | tee "$P1_PROCUREMENT_EVIDENCE_FILE.$attempt.log"
done
"${P1_PYTHON:-python3.12}" - <<'PY'
import json, os
from pathlib import Path
file = Path(os.environ["P1_PROCUREMENT_EVIDENCE_FILE"])
approval = json.loads(Path(os.environ["P1_PROCUREMENT_EXPORT"]).read_text())
first, second = [json.loads(Path(f"{file}.{i}.log").read_text().splitlines()[-1]) for i in (1, 2)]
assert first.pop("replay") is False
assert second.pop("replay") is True
assert first == second and first["deal_ref"].endswith(":" + approval["deal_id"])
assert (first["required"], first["initial"], first["shortage"], first["on_hand"], first["reserved"], first["available"]) == (6, 2, 4, 6, 6, 0)
temp = file.with_suffix(".tmp")
temp.write_text(json.dumps({"specification_id": approval["id"], "crm_order_id": approval["deal_id"], "erpnext": first}))
temp.replace(file)
print("Verified linked CRM order to ERPNext procurement and reserved stock via isolated fixture handoff")
PY
