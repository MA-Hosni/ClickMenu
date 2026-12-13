# Engineering plan | ClickMenu V2

[Requirements](REQUIREMENTS.md) govern product behavior. [Handoff](HANDOFF.md) governs sequencing. This is a design contract, not a claim that these tables or endpoints exist. The [approved C01 contract](CONTRACTS.md) specifies schema, routes and default limits. Keep both legacy tables and their current separate access patterns without data import (C1). Preserve existing contracts unless an approved change explicitly replaces one.

## Architecture and data dictionary

Use Next.js App Router, TypeScript, existing React, Tailwind and shadcn Base UI, Drizzle/PostgreSQL, Neon or explicit pg, S3-compatible private images, Node tests and Playwright. Follow root AGENTS.md. Route handlers validate and delegate to features. Features own policies, services, transaction-aware stores and translations. Keep presentation in components/admin and components/customer and reusable primitives in components/ui. No Next.js code before consulting installed guides. Keep the existing catalog revision gate, AdminProvider draft behavior, saved QR settings, localization, tracking recovery, rate limiting, image lifecycle and server intake guard. Preserve existing code paths until explicitly retired. Fresh data does not imply permission to remove functionality.

Existing schema source is db/schema.ts. Keep restaurant_catalogs, menu_images, restaurant_tables, image_upload_capacity, admin_credentials, admin_audit_events, sessions and rate_limits responsibilities. Sessions are admin browser sessions. Extend with device metadata as needed. Existing orders and legacy_orders_archive remain isolated from normalized history pending explicit retirement decision. Do not fabricate visits or copy previous records.

| V2 relation | Keys, links and invariants |
|---|---|
| table_visits | id, lifecycle open/bill_requested/closed/exceptional, ordering gate, revision, timestamps, requestor, closure reason and amount. Closed never reactivates. |
| visit_tables | visit, physical table, assigned/released times. Unique active assignment per table via partial unique index. Preserve released rows. |
| visit_join_requests | table, device proof digest, intended occupancy generation, temporary match reference, state, expires at. Unique pending device/table and unambiguous active reference. Expire stale rows before retry. |
| visit_participants | id, visit, guest number unique within visit, optional nickname, revoked at. Staff-created guests may lack a device. |
| participant_credentials | participant, credential digest, issued/revoked times. Replace atomically. Never persist raw secret. |
| dine_in_orders | existing ticket snapshots plus visit, participant, origin and explicit revision. Enforce guest belongs to visit. Keep original table label and resolve current destination from assignments. |
| dine_in_order_items | original line, product, options, unit price, quantity, subtotal and station routing. Snapshot values remain unchanged. |
| order_item_fulfillments | line, positive quantity, state, revision and transition times. Split groups transactionally. Enforce sum = original quantity at commit under line lock and validate with invariant tests. |
| order_item_events | append-only movement, quantity, old/new state, time, actor and reason. |
| cancellation_requests | fulfillment, quantity, requester, status, decision, times. Bound outstanding requests by available quantity. |
| payments | visit, command key, method, amount, time, device, bill revision and detail row count. Immutable. Count and total must match at commit, including zero-price lines. |
| payment_items | payment, original line, settled quantities and price/option snapshots. Sum equals payment. No double allocation of settled units. |
| payment_reversals | unique original payment, full amount, reason, actor and timestamp. No deletion or second reversal. |
| assistance_requests | visit, type, origin, state, acknowledgement and reminder times. Unique active visit/type. Bill request projected from same transaction. |
| preparation_stations | configurable station identity and product mapping. Preserve unassigned visibility. |
| restaurant_settings | singleton operational settings and revision. Do not duplicate catalog-owned values. Device preferences scoped to device. |
| activity_events | append-only action, target, actor/device reference, time, safe reason and correlation ID. Keep credential audit separate. |
| realtime_outbox | unique event ID, aggregate, version, audience, event type, attempts, next attempt, lease and delivered time. Index pending work. |
| command_receipts | Actor, operation and key digest identify a non-order command. Persist request digest and safe outcome references for replay. |

Relationship paths are physical table → assignment → visit → participant → credential, visit → orders → lines → fulfillment groups → events, and visit → payments → payment items → original lines. A visit can hold multiple physical tables and multiple successive full settlements. Use foreign keys, explicit checks and unique indexes. Avoid cascading removal of financial or historical rows.

## Transaction and billing contracts

1. Authenticate and canonicalize before mutation. Validate origin and request limits. Scope idempotency to authorized operation, visit and actor. Preserve existing tracking recovery and review the current request hash before changing it. Matching retry returns original authorized result without new effects. Changed payload under same key conflicts. Revocation blocks new privileged reads even on replay. Never use an old key to join a new party.
2. Extend the existing order-service sequence of idempotency lock, replay lookup, shared catalog then table locks. Document one lock order across writers before coding. Lock order is command key → catalog when needed → affected physical tables sorted by ID → visit → participant/credential → tickets and lines sorted → settlement records. Recheck assignment after locking. If the target changed, abort and retry from the beginning. Use compatible locks for transfers and release. Never call a push provider inside a transaction.
3. Check visit, authorization, exact server intake flag, operational mode, availability, catalog revision, expected version and allowed transition. No client-provided totals. Write dependent changes, audit, command result and any enabled delivery events atomically. No partial changes after failure. Explicitly handle unique conflicts and stale versions.
4. Preserve all original quantities. A five-unit order at 15,000 millimes with two served, one preparing, one confirmed and one cancelled owes 60,000. Show pending amounts separately before settlement. Billable states are confirmed, preparing, ready and served. Due = billable line sums − recorded payments + reversals. Account separately for exceptional unpaid closures. Never count both ticket totals and fulfillment subtotals.
   - C2 locks the requested confirmed quantity during cancellation review. If preparation commits first, reject the stale request. A staff correction from preparing to confirmed requires confirmation, reason and an audit event. Allow it only for a mistaken tap before actual cooking.
   - C3 allows preparing or ready → discarded only during exceptional closure with a physical discard and audit event. Retain the charge once in the closure record. Exclude discarded units from served and cancelled counts. No ordinary release via discard.
5. Lock the visit for payment and every bill-changing command. Recalculate from snapshots. Require current bill version and renewed warning acknowledgement after changes. Block pending quantities and unresolved cancellation decisions. Reversing a settled confirmed item precedes cancelling it. A closed historical correction never reassigns a table. Prevent ordinary release on unfinished work even at zero balance.
6. After staff-approved recovery invalidate old access, subscriptions and cached protected data. After transfer keep authorized participants attached to the visit. On release clear visit-specific client state. Revalidate membership on every protected read/write. Stale join requests must never attach to another occupancy generation.

## HTTP contract summary

Use existing paths where available. Follow C01 for concrete routes, payload schemas, error codes and compatibility. Every write carries a command key for retryable effects and expected revision for mutable aggregates. Server derives actor, restaurant and amounts. Return updated revision and safe resource projection. Do not serialize internal records wholesale.

| Surface | Operations and results |
|---|---|
| Public table | GET /t/[token] for saved active QR. POST /api/dine-in/join-requests with device-bound request proof. GET own request status with proof. Return only match reference, expiry and own state until approved. |
| Guest | GET /api/dine-in/visit for own rounds and allowed actions. GET /api/dine-in/bill for anonymous lines. POST /api/dine-in/orders with canonical cart and existing idempotency header. Return one receipt. |
| Guest mutations | POST under /api/dine-in/ for own item cancellation or cancellation request with quantity, assistance with type, bill request and request to order again. No customer-set guest, price or status authority. |
| Staff access | Admin join-request approve/reject, participant revoke/recover and manual activation. Bind to displayed table and expected visit. No number-only credential exchange. |
| Staff floor | Admin visit list/detail and combine, transfer, reopen, release, exceptional-close commands. Require target table IDs and expected occupancy. Return updated assignments. |
| Staff orders | Existing protected orders plus staff create, item transition, bulk transition, cancellation decision and availability. Include quantities, versions and reasons when required. |
| Cashier | Admin visit bill, pay, pay-and-release and payment reversal. Include method, revision, warning acknowledgment and reversal reason as applicable. Return immutable receipt and refreshed balance. |
| Operations | Admin assistance acknowledge/resolve, history, overview, settings, devices, stations and revoke-all. Guard password actions with current password. |
| Realtime | POST /api/realtime/auth authorizes exact private audience from current session or participant. No public subscription to operational data. |

Validate input shape and bounds, return localized error keys. Distinguish invalid input, missing authentication, forbidden actions, stale revision or state, expired access and throttling. Never leak visit existence to unapproved devices. Protect cookies against script access and cross-site submission. No raw tokens in logs, channel names or new URLs. Do not broaden existing tracking link privileges.

Use private staff views for kitchen, bills and assistance, participant-specific updates for personal changes, visit-level invalidations for shared changes and request-scoped approval results. Send event ID, type, authorized aggregate reference and version only. Deduplicate, ignore stale versions, refetch on reconnect and foreground. Apply the [zero-cost C7 proposal](CONTRACTS.md#c7-zero-cost-operation). Vercel hosts the app. I03 integrates Ably Free from the start with scoped grants, server-only publishing, quota fallback and a kill switch. Poll for reconciliation and outages. No dedicated scheduler. Verify opportunistic retry, lease expiry, crash recovery and duplicate delivery. No paid activation or automatic overage.

## Fresh baseline and device rehearsal • 72A

Owner amendment 2026-12-13 supersedes the parallel baseline. Preserve the three historical migration directories. Append 20261213205758_visit_fulfillment_settlement and its incremental snapshot. Every database starts from the same chain or its verified prefix. Use db/schema.ts and drizzle.config.ts with npm run db:generate and npm run db:migrate. Review the handwritten SQL after generated DDL on every change. Snapshots omit triggers. The production deployment is for owner device testing only.

D02 consumer review found explicit projections in admin auth, table management, checkout, tracking, dashboard, detail, list and status stores. Their existing inserts omit new context. db/relational-schema.ts already loads the canonical exports. Catalog, image, rate-limit, credential bootstrap and legacy readers retain their tables. The image migration seeds the catalog singleton. Preserve C1 and separate legacy reads. See [staged constraints](CONTRACTS.md#cutover-and-compatibility). Do not enable visit writes with old readers.

D02 requires no clearing. At T17, before the first reviewed migration requiring device or visit links, old sessions and checkout fixtures cannot supply authentic relationships. Follow C8 for the owner-led clean rehearsal below. If the timing or reset scope must change, stop for owner review. Never erase a migration ledger independently of its schema.

1. Inventory schema consumers, credentials, required seed data, private image references, migration runner and environment mapping. Explicitly decide legacy code retirement separately. Review generated SQL and metadata together.
2. Test from empty disposable PostgreSQL 17 twice on independent databases. Provision admin through existing CLI, seed synthetic catalog with reviewed prices, two tables and test stations. Verify browsing, QR, approval, ordering, tracking, payment, release and rate limits. No secrets in fixtures.
3. Keep the existing hosted database usable through D02–Q16. D02 uses disposable local PostgreSQL only. At T17, after clean rehearsals and owner-reviewed SQL, verify the intended Neon project, branch, database, application schemas and migration ledger. Confirm direct and pooled connections agree without logging secrets. Resolve OPS-1 by isolating or disabling other writers including old Vercel deployments, Preview, schedules and cleanup jobs. Pause intake. Keep a separate object scope for V2. Do not delete bucket contents or credentials.
4. Notify the owner only when ready to switch. Supply the verified target, exact application-owned schema and migration metadata scope, expected loss of test records, and recovery plan. Clearing rows alone cannot prepare a fresh schema. The owner performs the reset personally. Stop and wait for confirmation. Never drop the database service or reset it from an agent, build, CI or application startup.
5. Verify the expected empty application schema and migration state read-only. Stop on mismatch. Apply the full reviewed canonical chain, bootstrap admin and synthetic catalog, regenerate QR codes and test with intake initially off. If setup fails, keep writers paused. Reverting a deployment cannot restore erased rows. Use a compatible verified restore if available or arrange an owner-led clean rebuild from the matching baseline and test seeds. Keep incompatible writers disabled.
