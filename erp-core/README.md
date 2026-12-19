# P1 ERP Core

Apache OFBiz is the selected transactional core. Existing P1Control UI and CRM remain unchanged. This branch is an isolated integration track, not a production deployment.

## Phase 1
1. Pin a supported OFBiz release and verify upstream build and security advisories.
2. Configure PostgreSQL and persistent storage; use isolated test data.
3. Run upstream tests and verify order, reservation, procurement and production transactions.
4. Implement authenticated P1Control API adapter and map identifiers without duplicating inventory balances.
5. Integrate components in components.json incrementally; verify licenses, versions and contracts.

## Acceptance
A sales order must reserve inventory, generate procurement or manufacturing demand, record fulfillment and preserve an auditable financial trail. Test rollback, concurrent reservations, authorization, backups and restoration before merging. No demo credentials or secrets in Git. No production data migration until rehearsed.
