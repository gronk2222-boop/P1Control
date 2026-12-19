# P1 ERP stages 0 and 1

This pilot runs with synthetic data in a separate Docker Compose project. ERPNext
15.129.3 and its bundled Frappe use MariaDB 10.11 and Redis 7. P1 uses Python
3.12, FastAPI and PostgreSQL 16. The official ERPNext image runs without core
patches. The images are pinned by digest.

## Start and verify the pilot

From the repository root on Linux, with Docker Compose, Node 24, Corepack and Python 3.12:

```bash
bash scripts/install-pnpm.sh
corepack pnpm build
python3.12 -m venv .wrangler/p1-python
.wrangler/p1-python/bin/pip install -r foundation/api/requirements.txt
bash foundation/pilot.sh init up -d backend postgres
curl -fsS -H 'X-Frappe-Site-Name: pilot.localhost' \
  http://127.0.0.1:18090/api/method/frappe.ping
bash foundation/pilot.sh exec -T backend bench version
bash foundation/pilot.sh exec -T backend env/bin/python - < foundation/erp/scenarios.py
P1_PYTHON="$PWD/.wrangler/p1-python/bin/python" P1_CHECK_ERP=1 bash foundation/check-local.sh
node --test tests/*.test.ts tests/*.test.mjs
```

Site creation runs before the API container starts. The ERP scenario prints
actual document IDs and balances after posting an order, purchase receipt, and
manufacturing Stock Entry. The HTTP check starts a separate local P1Control
instance with synthetic director and engineer accounts. It uses the existing
password login route, applies migrations twice, verifies role enforcement, reads
the record written to PostgreSQL, and checks audit events. With `P1_CHECK_ERP=1`,
it invokes the Item adapter three times to verify create, replay, and conflict.
Only the dedicated pilot ERPNext service account uses a token. The check
rotates that token before use and stores CRM passwords in a temporary local
file during execution.

Supply the IDs printed by the checks to restore into new Compose projects and
re-read the same records:

```bash
bash foundation/restore-postgres.sh RECORD_UUID
bash foundation/restore-erp.sh SALES_ORDER_ID
```

The PostgreSQL dump includes the audit and ERP adapter state. The ERPNext backup
includes its site database and public and private files. Both restore projects
are removed after the check. The original pilot volumes persist across restarts.

## Service boundary

FastAPI resolves the P1 identity through the existing authenticated P1Control
session. The bridge excludes revoked, inactive, external and open-cabinet
sessions. Directors and managers can create records. Directors can read across
these pilot records and use the ERPNext Item adapter. Other internal roles
can read their own records if any exist. The journal stores actor, operation,
target and timestamp. The adapter reserves its idempotency key before the HTTP
call and uses a deterministic ERPNext Item Code for retry reconciliation.

The Compose file binds only to loopback. Keep test and production in separate
projects with separate volumes, identities, configuration and backups. Real
data is reserved for an approved Russian host. Production access, master-data
rights and acceptance on live orders require external validation. This pilot
does not move the CRM or connect «СПК Производство 1 ЦУНО».

## Stage 2 CRM and channels pilot

Use a fresh pilot PostgreSQL project for CRM checks. Run the P1Control build and
install the Python dependencies as above, also adding the browser tests:

```bash
.wrangler/p1-python/bin/pip install -r foundation/requirements-crm-test.txt
.wrangler/p1-python/bin/python -m playwright install chromium
bash foundation/pilot.sh init up -d --wait postgres
P1_PYTHON="$PWD/.wrangler/p1-python/bin/python" P1_CHECK_CRM=1 bash foundation/check-local.sh
```

The check uses PostgreSQL, the ordinary P1Control password login, and the
existing sales board and chat in Chromium. It tests Telegram and Avito with
synthetic HTTP events, and mail through a loopback SMTP listener forwarding an
RFC 822 message. It verifies repeated delivery, denied actions, concurrent
updates from a director and a manager, a new lead appearing in an open sales
board, and a read after restarting both application processes. It also checks
that an incoming lead converts into one order and keeps the original chat.

### Import and storage

Export one approved `work_records` snapshot as a JSON bundle with `version`
and `payload`. The latter can be the original JSON string or its parsed
object. Include optional `card_messages` in the legacy
`work_client_messages` row format. See `crm-fixture.json` for the expected
shape. Attachments stay in their existing storage. Keep the export outside Git.

```bash
python foundation/api/import_crm.py /path/to/approved-export.json
python foundation/api/database.py
python foundation/api/import_crm.py /path/to/approved-export.json --apply
```

The first command validates IDs and relationships without connecting to
PostgreSQL. Apply runs in one transaction on an empty CRM and checks the
reconstructed snapshot against the source. It records the export fingerprint
and revision. A repeat with identical input reports the previous import.
Legacy JSON is never deleted. Clients are kept separate unless the original
inquiry explicitly links them to a deal.

The pilot worker uses `P1_CRM_STORE_URL` and `P1_CRM_STORE_TOKEN` to access
FastAPI. Browser sessions and role checks remain in P1Control. FastAPI stores
clients, deals, card notes, inquiry history and channel deliveries in
PostgreSQL. ERPNext receives none of that CRM data. Keep the internal storage
API private and enable this configuration only on the pilot worker. Existing
P1Control runs its legacy storage path without those settings. Auxiliary legacy
jobs and attachment stores have their own cutover requirements before production.

### Inbound connections

- Telegram sends private-message updates to `POST /crm/ingress/telegram`. The
  configured `P1_CRM_TELEGRAM_SECRET` must match the Bot API secret header.
- An authenticated Avito gateway sends `thread_id`, `message_id`, `client` and
  `text` to `POST /crm/ingress/avito` using `P1_CRM_AVITO_GATEWAY_TOKEN`. This is
  the gateway contract. Production connector registration and account scoping
  require access to the authorized Avito account.
- A trusted mail gateway submits RFC 822 messages to `POST /crm/ingress/mail`
  using `P1_CRM_MAIL_GATEWAY_TOKEN`. The gateway is responsible for mailbox
  authorization and mail authentication. CRM supports plain-text bodies.

Only the isolated pilot uses these routes. This stage verifies inbound text
and card notes. Live credentials, inbound attachments and delivery to external
recipients require separate provider acceptance. The pilot makes no outbound
provider requests.
