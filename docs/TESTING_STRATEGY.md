# Testing strategy

## Commands

| Purpose | Command |
| --- | --- |
| Lint | `npm run lint` |
| Unit tests | `npm test` |
| Checkout browser recovery | Currently unavailable; runner is blocked by the safe-copy policy described below |
| Tracking recovery PostgreSQL integration | `npm run test:integration:tracking-recovery` |
| TND catalog review PostgreSQL integration | `npm run test:integration:catalog-review` |
| PostgreSQL transaction semantics integration | `npm run test:integration:transactions` |
| Normalized order production-path PostgreSQL integration | `npm run test:integration:dine-in-orders` |
| TypeScript check | `npx tsc --noEmit` |
| Production build | `npm run build` |

Unit tests use Node's built-in `node:test` and strict assertions. `npm test` discovers the repository's `*.test.mjs` files and preloads `tests/support/next-server-only.mjs`, which maps Next's `server-only` marker to the existing no-op test support module. It needs installed project dependencies, but no Neon connection or production fixture. `tests/support/register-types.mjs` uses the installed TypeScript compiler to load actual TypeScript modules.

The four `test:integration:*` scripts run one explicitly named PostgreSQL integration harness each. They require Docker Engine, permission to start containers, and the `postgres:17` image (or permission/network access to pull it). Each harness creates a disposable database/container using generated test credentials and cleans it up. They are intentionally separate from `npm test`; do not point them at the application database.

The Playwright spec and runner remain in `tests/browser/`, but there is no runnable browser test command. `tests/browser/run-checkout.mjs` calls `copyBrowserWorkspace()`, and `tests/browser/copy-policy.mjs` currently rejects workspace copying on every platform because it cannot guarantee race-safe no-follow traversal. The runner therefore exits before creating a workspace, starting Next, or launching Playwright. The Playwright package/spec alone do not make this workflow runnable. Do not bypass this policy or report browser coverage as passing until a safe isolation mechanism is implemented and reviewed. `tests/browser/*.test.mjs` are ordinary Node tests and are included in `npm test`.

The tracking recovery PostgreSQL integration command requires Docker Engine and the `postgres:17` image. It starts a disposable PostgreSQL 17 container with generated test-only credentials, binds a random host port to localhost, and loads the tracked initial migration identified from Drizzle snapshot metadata. The harness removes its container and temporary credential file in a `finally` cleanup path. It never reads project database environment variables.

The catalog review PostgreSQL integration command uses the same disposable-container safeguards. It executes the complete initial schema, verifies the fresh image-capacity seed and administrator setup tables, then checks price-review constraints and failed-write rollback. It never reads project database environment variables.

The transaction integration command uses the same isolated PostgreSQL 17 safeguards. It verifies multi-write commit, rollback after a deliberate statement failure, visibility before and after commit, advisory-lock serialization, post-lock visibility under `READ COMMITTED`, and lock release after rollback. It uses no Neon or project database configuration. Adapter lifecycle tests use a transaction-client/command double to check explicit `BEGIN` isolation, commit/rollback commands, failure aggregation, client discard/release, rejection of a returned handle, post-completion query blocking, and separate clients for overlapping callbacks. One test uses the installed Drizzle query builder against the fake client to verify the guard at the actual driver query boundary. These tests do not open Neon's WebSocket driver and do not establish hosted Neon connectivity.

The normalized order integration command starts a disposable PostgreSQL 17 container on a dynamically allocated localhost-only port with generated credentials. It executes the complete initial schema in that disposable database and runs the actual TypeScript order service with the same Drizzle persistence implementation used in production. The injected boundary is only the transaction runner: tests use the guarded READ COMMITTED runner with a node-postgres client, while production supplies the Neon WebSocket runner. PostgreSQL therefore executes the production persistence statements and service decisions, but the test does not execute Neon's WebSocket transport. Coverage includes concurrent idempotency, retries after mutable state changes, rollback after item failures and verification mismatches, real recovery-envelope persistence/decryption, and shared-lock/update behavior. Container, pool, and generated credentials are removed in `finally`. This does not prove hosted Neon/Vercel connectivity, runtime configuration, or serverless pool behavior.

## Current coverage

Unit tests are grouped by domain. The files below are the whole `*.test.mjs` suite.

- tests/db/: `driver-config.test.mjs` (driver selection and conflicting URL rejection), `database-clients.test.mjs` (Neon and local client construction), `pool.test.mjs` (process-scoped pool reuse and close), `transaction.test.mjs` (Neon transaction lifecycle) and `postgres-transaction.test.mjs` (local READ COMMITTED commit, rollback, and statement failure).
- tests/features/admin/: `catalog.test.mjs` (singleton catalog validation, legacy tenant-slug stripping, empty public catalog, save-response reconciliation), `catalog-review.test.mjs` (exact-revision TND review, invalid-price rejection, review invalidation on save, audit recording), `password-auth.test.mjs` (password hashing, singleton initialization, login, reset, session revocation, rate limiting), `images.test.mjs` (upload validation, capacity reservation, placeholder handling), `dine-in-orders-list.test.mjs` (the board controller: filtering, cursor pagination, date scope, background merge, dropped filtered rows, queued manual refresh, polling), `dine-in-orders-summary.test.mjs` (summary payload validation and pending-order ordering), `historical-orders-archive.test.mjs` (the past-order archive controller: search term, date range, pagination), `dine-in-order-detail.test.mjs` (selected order detail, allowed transitions, conflict reload), `dine-in-order-card-actions.test.mjs` (the request shape and error mapping for the actions on a ticket).
- tests/features/orders/: `order-domain.test.mjs` (request canonicalization and rejected price fields), `order-service.test.mjs` (catalog-derived pricing and idempotent retries), `order-api.test.mjs` (the customer POST handler), `order-list.test.mjs` (list query, cursor, date scope, and the archive search parameters), `order-detail.test.mjs` (saved snapshot projection), `order-status.test.mjs` (transition rules and the PATCH handler), `order-status-store.test.mjs` (atomic confirm-and-prepare), `order-dashboard-summary.test.mjs` (board counters), `order-tracking.test.mjs` (customer tracking capability), `order-schema.test.mjs` (recovery envelope columns), `tracking-token-recovery.test.mjs` (envelope encryption and binding).
- tests/features/storefront/: `cart.test.mjs` (cart operations and dine-in totals), `currency.test.mjs` (integer millime parsing and formatting), `dine-in-order.test.mjs` (registered-table submission, retry, acknowledgment, and cleanup), `orders.test.mjs` (retired legacy endpoint, WhatsApp non-triggering behavior, historical record decoding).
- tests/features/tables/: `table-management.test.mjs` (token generation, hashing, label uniqueness, rotation, and recovery).
- tests/lib/auth.test.mjs: hashed session tokens, cookie protections, expiration, and sign-out using an in-memory store.
- tests/scripts/admin-password-database.test.mjs: the password CLI against a local database.
- tests/browser/: `checkout-test-transport.test.mjs`, `copy-policy.test.mjs`, `request-guard.test.mjs`, `runner-arguments.test.mjs`, and `runner-lifecycle.test.mjs` cover the harness transport, the fixture allowlist, the loopback guard, and the runner lifecycle. `checkout-recovery.spec.mjs` is the Playwright browser recovery spec.

None of these unit tests connects to the application database.

The registered-table unit tests exercise cart/request helpers, storage-record parsing, response validation, explicit receipt acknowledgment, terminal fallback reconciliation, conditional cleanup markers, and an injectable in-memory Web Locks-style coordinator. Cleanup tests cover promoted fallback tombstones, repeated interruption, malformed or mismatched pairs, unsupported versions, mismatched completed order IDs, and primary-removal failure for `new-order`. These unit tests do not establish browser API behavior. Hydration and storage-event reconciliation acquire the table lock before reading and applying pending state; submission and record resolution fail closed if required storage or Web Locks are unavailable.

The normalized dine-in browser harness uses synthetic table data and a mocked transport; it does not verify database persistence. PostgreSQL integration suites verify persistence separately. The legacy WhatsApp checkout UI has been removed; customer order tracking is covered by tracking API/client and persistence tests.

## Coverage boundaries

The catalog review PostgreSQL test verifies the catalog review constraints against PostgreSQL; its conditional application operation is covered with an in-memory persistence double, not the Neon adapter. The tracking recovery PostgreSQL test covers its database constraint and the dine-in order test executes the real TypeScript service and persistence statements against local PostgreSQL using node-postgres, but not the Neon-specific transaction transport. The browser recovery suite uses a mocked request and does not verify server persistence. A disposable Neon Preview verification is still required for Neon WebSocket connectivity and hosted Vercel behavior; do not point local tests at an application database. Manual customer/admin journeys need a safe test restaurant. Never submit real customer orders during routine verification.

Pending customer request details are retained in localStorage until the customer explicitly confirms saving the tracking code. A successful response alone does not retire the record: reopening before acknowledgment replays the same key and payload to recover the same receipt. Acknowledgment verifies the exact operation under the table lock and then replaces the personal request payload with a minimal order-ID marker. Abandonment and new-order cleanup first verify the exact expected operation/completed order and write a cleanup marker. The marker stays blocking until both localStorage and IndexedDB cleanup has been reconciled; partial cleanup must not appear as an empty state. If writing an idempotency-conflict disposition to localStorage fails, IndexedDB is used as a fallback and takes precedence over a matching retryable localStorage record. If both terminal writes fail, the current page stays blocked and does not automatically retry, but the terminal disposition is not durable and may be lost on reload. In that case, reload may restore only the exact persisted key and payload as retryable; an explicit retry uses that same pair, with server-side idempotency as the final duplicate safeguard. Browser storage may also be cleared or evicted. Explicit abandonment warns that an uncertain order may already have been accepted. These storage and locking tests use in-memory doubles, not browser integration tests.

## CI

The checked-in GitHub Actions workflow uses Node.js 26, installs the lockfile dependencies with `npm ci`, and runs `npm test`. It does not run the Docker-backed integration suites or the blocked Playwright workflow.

## Adding tests

Keep tests under tests/ grouped by domain. Prefer pure validation and state-transition tests. For stores, supply an in-memory implementation of the existing interface where possible. Database integration tests must require an explicitly isolated test database and must not run against production.
