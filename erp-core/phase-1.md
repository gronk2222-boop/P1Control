# Phase 1 — isolated core validation

Pinned candidate: Apache OFBiz 24.09.09, Java 17. Official release: https://ofbiz.apache.org/download

Run test-upstream.sh on an isolated Linux runner with Java 17, curl and unzip. It downloads the official release, verifies SHA-512 and runs upstream integration tests with disposable demo data. This is not a production installation; verify release signatures independently before deployment.

Preservation contract: existing P1Control pages, navigation, Kanban, card conversations, authentication and current business functions remain intact. Introduce server-side adapters incrementally; never silently fall back to demo data for transactional writes. Existing data remains authoritative until each migration is reconciled and approved. No direct writes into OFBiz tables from the UI.

Gate 1: upstream integration tests pass. Gate 2: PostgreSQL configuration and restore test. Gate 3: authenticated adapter and regression tests of existing P1Control functions. No merge to main before gates pass.
