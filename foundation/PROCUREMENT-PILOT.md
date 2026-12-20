# Stage 4: isolated procurement pilot

On the isolated branch, a director approves a manually prepared, immutable material
specification on an existing CRM order through the authenticated FastAPI endpoint.
The CRM check verifies invalid/unauthorized sessions, stale revisions, changed or repeated
submissions, and a single audit action. No calculator, dispatch, or supplier message runs.

The GitHub Actions CRM job serializes only the synthetic approved fixture and hands it to
an isolated ERPNext v15.129.3 instance. The ERP records carry the CRM order ID as a reference.
For one six-unit item with two units already on hand, the pilot verifies four units needed,
a linked Material Request, Purchase Order and Purchase Receipt for four units, and a Stock
Reservation Entry against the Sales Order. Six units remain physically on hand in the ledger,
six are reserved, zero remain available. Replaying the same approval returns the same
document IDs without new transactions.

This fixture handoff is a test operator transport, not an always-on integration, live CRM
UI, general-material catalog mapping, physical count, or permission to issue real purchases.
The production calculations, supplier outreach, payments, real data, and manufacturing are
not connected. The test only runs against the disposable pilot site.
