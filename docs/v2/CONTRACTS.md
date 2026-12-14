# C01 | ClickMenu V2 contract review

**Owner-approved C01 contract • 2026-12-13.** C1–C8 accepted. This records design decisions, not implemented features. [Baseline](https://github.com/MA-Hosni/ClickMenu/commit/26728bde9293fe31aedab3962ffc4deeed90bfad) for the current inventory. Read [requirements](REQUIREMENTS.md), [engineering](ENGINEERING.md) and [checkpoint](HANDOFF.md) together. D02 follows verified merge of PR #46. No hosted reset is authorized.

## Budget constraint • owner decision 2026-12-13

**0 TND total infrastructure spend during development and device testing.** This applies to hosting, builds, databases, object storage, bandwidth, realtime, background jobs, monitoring and optional integrations. No paid plans, metered overage, temporary trials that convert to billing, automatic upgrades or additional purchases. Traffic growth prompts a review, never consent to spend. Check plan eligibility, hard caps and usage before enabling any hosted workload. If unverified or exhausted, pause that workload and use isolated local development. No claim that existing accounts have been audited. Never drop or duplicate accepted orders to save quota.

Vercel hosts ClickMenu and Ably Free is the primary realtime transport from the outset. The owner has created an Ably account. App configuration and integration remain unverified. No agent may switch providers or enable billing independently.

## Decision sheet

| ID | Approved contract | Operational consequence |
|---|---|---|
| C1 | Keep both legacy tables and separate archive reader for now. Skip old data import. | No retirement by implication. Review DEAD-3 in D02 with consumer and migration evidence. |
| C2 | A pending cancellation holds only the requested confirmed quantity. First committed change wins. Allow staff to correct an accidental preparation start back to confirmed only if cooking never began, with reason, confirmation and audit. | Audited exception to BR-04. No direct preparing → cancelled. Real preparation stays irreversible. |
| C3 | Exceptional closure with unfinished work requires staff to resolve food first. Allow a distinct audited discard outcome only for physically discarded preparing or ready food on exceptional closure. | Audited exception to BR-04. Count discarded food as a charge in the closure record, never as served or cancelled. |
| C4 | Paused permits staff-approved joining for service, billing and recovery only. Closed rejects new joins but permits recovery of existing guests. | No new orders by guests or staff in either mode. No empty table activation while paused or closed. |
| C5 | Bind approved access to the visit using a server-issued device cookie. After a transfer use the current visit assignment for new rounds. | Guests keep access without rescanning. The old QR alone cannot order. Existing single-order tracking remains read-only. |
| C6 | Use the defaults in the limits section, including 10/20 minute warnings and 60-second assistance reminders. | Use these configurable defaults and validate workload targets locally. |
| C7 | **Owner selected Vercel and Ably Free from the start.** Integrate Ably in I03 and connect each feature as it ships. | 0 TND. PostgreSQL is authoritative. Polling is for recovery and degraded operation. No minute cron or paid worker. |
| C8 | **Owner will personally reset the existing hosted test database at cutover.** | Use disposable local databases until T17. No second hosted database, automatic reset, import or object deletion. Follow the [reset procedure](ENGINEERING.md#fresh-baseline-and-device-rehearsal--72a). |

## Current routes and owners

All paths below are under `/api`. Keep [existing contracts](../API_REFERENCE.md) unless a V2 change is explicitly described. The application currently has 22 route files. Planned endpoints in the next section do not exist yet.

| Current route | Methods | Existing owner and V2 treatment |
|---|---|---|
| /catalog | GET | features/catalog/catalog-store, public projection only |
| /admin/catalog | GET PUT | catalog-store and admin-catalog-handlers, preserve shared draft and revision |
| /admin/catalog/review | GET POST | catalog review gate remains independent of guest approval |
| /admin/images | POST | features/catalog/images, keep provisional upload and capacity checks |
| /admin/images/cleanup | GET POST | dedicated scheduled and authenticated handlers, no outbox reuse |
| /images/[id] | GET | image-store, preserve attachment visibility |
| /admin/tables | GET POST | features/tables/table-store, include occupancy through visit projection |
| /admin/tables/[id] | PATCH DELETE | refuse destructive change to assigned table, retain historical FK |
| /admin/tables/[id]/rotate | POST | invalidate old QR and outstanding old-version joins, retain approved visit access |
| /admin/tables/[id]/recover | GET | preserve authorized QR recovery |
| /auth/login | POST | features/admin/auth, retain shared credential and limits |
| /auth/signout | POST | revoke current staff session only |
| /me | GET | app/auth and auth-store, retain user summary |
| /dine-in/orders | POST | features/orders/order-api → order-service → order-persistence. Add approved membership gate before new writes |
| /dine-in/orders/[id]/tracking | GET | order-tracking-api and order-tracking. Existing bearer may read this ticket only |
| /admin/dine-in/orders | GET | order-list-store. Add visit, destination and quantity breakdown |
| /admin/dine-in/orders/summary | GET | order-dashboard-summary-store. Distinguish ticket count and item quantities |
| /admin/dine-in/orders/[id] | GET PATCH | order-detail-store and order-status-store. Preserve GET. Reject legacy whole-ticket PATCH for visit tickets, use fulfillment commands |
| /admin/orders | GET | features/orders/legacy/order-store reads orders, separate from normalized tickets and legacy_orders_archive |
| /orders | POST | retain 410 |
| /health/live | GET | public database-free liveness |
| /health/db | GET | scoped credential, disabled by default, independent of admin and guest access |

### Cutover and compatibility

**Owner amendment 2026-12-13, D02 / BR-72 / C8.** The separate schema, metadata, runner and migration selection strategy is superseded. Keep db/schema.ts, db/relational-schema.ts, drizzle.config.ts and drizzle/ as the sole path. Use npm run db:generate and npm run db:migrate with public.__drizzle_migrations. Preserve existing validators and both history paths. Keep ARCH-7 pinned. See [compatibility and cutover](ENGINEERING.md#fresh-baseline-and-device-rehearsal--72a).

The dictionary below describes the final requirements. Temporary D02 exceptions for owner review follow the existing workflow sequence.

- I03 issues a random device reference for each authenticated browser session on migrated databases. Device labels stay optional. The fifth migration enforces IDs on new rows without assigning historical IDs. See the [handoff](HANDOFF.md) for rollout.
- O06 must supply visit, assignment, participant and origin together, bind every line to that visit and create conserving fulfillment groups atomically. Until then checkout omits the entire context. Partial links, unscoped lines on visit tickets and fulfillment on unscoped lines fail. Require these links with the writer switch and removal of incompatible fixtures. Never infer membership from order or table IDs.
- Keep the six existing summary states until the fulfillment projection and its readers support ready in K07. Group state already supports ready. Switch stale-write checks to explicit revision with the corresponding commands (ARCH-3). No workflow or decision is retired.

Keep current order IDs, tracking credentials and price snapshots. V2 clients send a contract version of 2 on new submissions. Reject old cached clients with an upgrade-required conflict before any V2 write. Membership is validated independently of that version. When a feature is unavailable, preserve read and recovery paths allowed by the current deployment. Never use a feature flag to grant permission. Use the approved schema, flags, limits, routes and test targets below.

### Wire rules for new surfaces

V2 commands use bounded same-origin JSON, Idempotency-Key (32 random bytes, unpadded Base64URL) and expectedRevision on existing mutable resources. Encode bigint revisions as decimal strings. Stable opaque IDs in URLs identify resources, never grant authority. Timestamps are epoch milliseconds. Money is safe integer millimes. Use 201 for creation, 200 for updates and authorized replay, 202 for pending approval. Reads are private and no-store. Respond with a stable code, localized by clients. Use 400 invalid_request, 401 authentication_required, 403 forbidden, 404 not_found for concealed resources, 409 stale_revision, invalid_transition, idempotency_conflict, bill_changed, pending_items, unfinished_items, approval_expired or ordering_paused, 413 body_too_large, 429 rate_limited and 503 unavailable. Preserve existing V1 error mappings. Never expose rows or credentials in error payloads.

Replays recheck actor authority. A fresh guest submission requires a current approved visit. Preserve the V1 Idempotency-Key, items[{productId,quantity,optionIds}], notes and optional customerName, catalog review and original receipt fields. In V2 add visitId and assignmentRevision. The server validates them against device membership. The table token gates joining. For V2, replace the order body tableToken with the approved device context. Keep a separate canonicalizer for old V1 requests on the old deployment only. Do not reassign an already approved guest based on a stale page token. Record the currently assigned physical table for routing. On a transfer return stale_revision for an outdated assignment on a new submission. Refetch destination and confirm before resubmission. Replays of committed requests return the same receipt even after transfer or payment while authorized. After release, deny visit access and never submit an old cart into the new party. A private tracking bearer remains scoped to that single ticket, with no recovery by public ID.

### V2 operations

Paths use /api. Brackets indicate a path parameter. A comma-separated action list expands to individual POST routes. Staff routes always authenticate the shared admin session. Guests have no staff permissions. No role selection.

| Actor and method | Path | Payload and response |
|---|---|---|
| Public POST | /dine-in/join-requests | tableToken, optional nickname. Validate active QR. Return requestId, matching number and expiresAt plus device-bound cookie. Never disclose occupants. |
| Requester GET | /dine-in/join-requests/[id] | Device proof required. Return own pending, rejected, expired or approved state. Approval binds this device to a participant. Never return another guest's secret. |
| Staff GET, POST | /admin/join-requests and /admin/join-requests/[id]/{approve,reject} | List pending by table. Compare displayed reference in person. Include observed occupancy generation. Create first visit and guest atomically or join the same verified party. |
| Staff POST | /admin/participants/[id]/{revoke,recover} | Recovery takes a fresh physically verified requestId. Revoke old credential in the same transaction. No ownership transfer by nickname. |
| Guest GET | /dine-in/visit | Return visit, assignment, own rounds, quantities, prices, allowed actions, service requests and ordering gate. |
| Guest GET | /dine-in/bill | Only anonymous lines with product, option labels, quantity, unit and line totals, pending amount, settled amount and balance. No person, ticket IDs, notes or timestamps. |
| Guest POST | /dine-in/items/[id]/cancel | Own fulfillment ID and quantity. Cancel pending immediately or create confirmed cancellation request. |
| Guest POST | /dine-in/visit/{request-bill,request-reopen} | Shared bill command or staff notification. Reopen requires staff. Repeated requests collapse. |
| Guest POST | /dine-in/assistance and /dine-in/assistance/[id]/cancel | Type or owned request. Bill type delegates to request-bill. Cancelling assistance cannot reopen a bill. |
| Staff GET, POST | /admin/visits | Filter by live, history or needs attention with cursor. Create from available tableIds. Return current assignments. |
| Staff GET | /admin/visits/[id] and /admin/visits/[id]/bill | Operational detail and itemized cashier view with billRevision, due, unsettled items and warnings. |
| Staff POST | /admin/visits/[id]/{combine,transfer,reopen,release,exceptional-close} | Combine before orders only. Transfer whole visit with target tableIds and expected generations. Exceptional closure requires reason, classification and explicit disposition of unfinished items. |
| Staff POST | /admin/visits/[id]/orders | Existing participantId or create unnamed guest. Lines and initial state confirmed by default or pending. No caller prices. |
| Staff POST | /admin/dine-in/orders/[id]/transitions | Explicit selection of fulfillment IDs, quantities and revisions, action and applicable reason. All or none. Return refreshed ticket. |
| Staff POST | /admin/cancellations/[id]/{approve,deny} | Check held quantity, paid allocation and revision. Return decision and new bill revision. |
| Staff POST | /admin/visits/[id]/{pay,pay-and-release} | billRevision, method, optional cashReceivedMillimes and acknowledged unfinished IDs with revisions. Return receipt, change and remaining balance. Combined action validates release first. |
| Staff POST | /admin/payments/[id]/reverse | Reason and confirmation. Return reversal receipt. Historical correction never reactivates a table. |
| Staff GET, POST | /admin/assistance and /admin/assistance/[id]/{acknowledge,resolve} | Filter active queue, return updated request. |
| Staff GET | /admin/overview, /admin/activity, /admin/sessions | Summaries, paged activity and safe device labels. No raw tokens, image audit or quota. |
| Staff POST | /admin/sessions/revoke-all and /admin/auth/change-password | Current password required. Change also requires new password. Invalidate prior credential version. |
| Staff GET PUT | /admin/settings and /admin/stations | Revisioned operational settings and station definitions. Catalog values stay in catalog. |
| Staff PATCH | /admin/catalog/items/[id]/availability | Boolean plus catalog revision. Reuse catalog concurrency and price review rules. |
| Authorized POST | /realtime/auth | Vercel checks the active staff session, pending request or guest credential. Issue short-lived Ably subscribe-only access to the exact permitted channels. Recheck on renewal. Never expose the server key. |
| Internal delivery | No public drain route | With free push enabled, use a bounded internal dispatcher. No scheduler, worker secret or browser-triggered privileged endpoint. |

## D02 schema contract

Use [engineering dictionary](ENGINEERING.md#architecture-and-data-dictionary) for responsibilities. These are logical columns and constraints for reviewed Drizzle SQL. Existing IDs retain their actual types. New entity IDs are text UUIDs. Unless marked optional (?), columns are required. Use bigint milliseconds, bigint millimes and positive bigint revisions starting at 1. Check enumerated text values. Protect cross-visit references with composite keys. History is retained with restrictive deletes. Append-only records cannot be edited through application commands. Each entity has id and createdAt unless keyed as a singleton or join. Store only secret digests. No passwords or raw tokens in JSON snapshots.

### Existing 12 relations

- restaurant_catalogs remains the source of saved catalog, settings and review revisions. Keep menu_images and image_upload_capacity under features/catalog/images. No staff diagnostics. Preserve admin draft behavior.
- restaurant_tables retains unique label, QR version, digests and recovery. Add occupancyGeneration independent of qrVersion. Increment on party turnover, transfer away and assignment changes. A first activation can bind outstanding requests from its empty generation to that single party under lock. Never attach stale requests across release. For combined tables retain the participant's originating assignment for delivery. A whole transfer to one target maps all participants there. Multiple targets require explicit destination mapping in the staff command.
- dine_in_orders gains visitId, participantId, origin, revision and assignmentId for new tickets. Keep tableId, label snapshot, immutable submitted totals and recovery fields. Separate updatedAt from revision (ARCH-3). dine_in_order_items retains original line and prices plus stationIdSnapshot?. Keep original header status as compatibility summary only. Derive active stage from earliest outstanding quantity (pending, confirmed, preparing, ready). When none remain use completed if any served, otherwise rejected if all rejected, otherwise cancelled. Expose actual breakdown alongside summary. Never use this summary to authorize transitions or calculate a bill.
- orders and legacy_orders_archive remain separate under C1. Verify deployed counts and schema history before any future retirement. Do not combine histories.
- admin_credentials, admin_audit_events and rate_limits retain current roles. sessions gains deviceId and optional label. Apply the approved absolute 12-hour TTL at issuance. Enforce the shorter limit on existing sessions via createdAt. Browser expiry cannot extend server validity.

### New relations and required indexes

| Relation | Columns and rules |
|---|---|
| table_visits | state, orderingGate, revision, billRevision, requestedAt?, requestedBy?, closedAt?, closureKind?, reason?, unresolvedMillimes?. State open, bill_requested, closed or exceptional. Paid locks ordering independently of fulfillment. Index live state and last activity. |
| visit_tables | visitId, tableId, generation, assignedAt, releasedAt?. Unique tableId where releasedAt is null. Index visitId and time. |
| visit_join_requests | tableId, qrVersion, generation, deviceDigest, matchNumber, nickname?, state, expiresAt, decidedAt?, participantId?, encryptedExchange?, exchangeExpiresAt?. Unique pending table/device and table/number. Expire under lock before number reuse. |
| visit_participants | visitId, guestNumber, nickname?, assignmentId, revokedAt?. Unique visit and guestNumber. Staff guests need no device. |
| participant_credentials | participantId, digest, issuedAt, revokedAt?. One active credential per guest, unique active digest. Pending device proof is server-generated. Rotate on approved exchange and recovery. Bind replacement to requesting device, make lost-response retries recoverable and invalidate prior access. |
| order_item_fulfillments | lineId, quantity, state, revision, changedAt. Index line and active state. Lock line, split positive counts and validate conservation at commit. |
| order_item_events | lineId, fulfillmentId, fromState?, toState, quantity, actorRef, reason?, commandId. Index line and time. Preserve every movement. |
| cancellation_requests | fulfillmentId, requesterId, quantity, status, revision, decidedAt?, reason?. Unique pending request per split group. |
| payments | visitId, billRevision, itemCount (number of payment_items rows including free lines), method, amountMillimes, cashReceivedMillimes?, deviceId, commandId. Unique visit and settled revision. Record actual due only. |
| payment_items | paymentId, lineId, quantity, unitMillimes, totalMillimes, snapshot. Unique payment and line. Sum equals payment. Track net allocated units per original line under visit lock. |
| payment_reversals | paymentId unique, amountMillimes, reason, deviceId, commandId. Equal full payment only. Prior receipts stay intact. |
| assistance_requests | visitId, participantId, type, state, revision, acknowledgedAt?, lastReminderAt?, resolvedAt?. Unique active visit/type. Bill request shares visit command. |
| preparation_stations | name, enabled, revision. Store product mapping in the revisioned catalog. No duplicate availability source. |
| restaurant_settings | singleton id 1, revision, mode, timezone, thresholds, assistancePolicy, limits. Validate structured values. No secrets. |
| activity_events | actorKind, deviceRef?, action, targetKind, targetId, outcome, reason?, commandId. Index target/time. Never infer employee identity from a shared session. |
| realtime_outbox | eventType, aggregateId, version, audience, attempts, nextAttemptAt, leaseUntil?, deliveredAt?. Index due undelivered rows. Event ID is stable on redelivery. |
| command_receipts | Non-order retries. Unique actorScope, operation and keyDigest tuple. requestDigest, resourceId, resultRevision, responseCode. Store safe references only. Never cache a guest bearer. Retain payment and correction deduplication for the record lifetime. |

### Invariants and concurrency

Use the existing db/transaction.ts runner. Acquire locks consistently in command-key, catalog, sorted physical table, visit, participant/credential, sorted ticket/line, settlement order. Include all source and destination tables. Recheck generation after locking. If the set changed, abort before effects. Store receipt, activity and outbox in the same commit. Never wait for network delivery in a transaction. Use version comparisons for edits. A stale UI receives a conflict and fresh state, never a silent destructive retry.

- Capture original item quantities and prices once. Positive fulfillment counts sum to original quantity. Only pending reductions release units immediately. C2 holds a split group so other units continue. Never change an already paid financial allocation by changing a kitchen state.
- Due = accepted chargeable units at snapshot prices minus payments plus reversals. Pending, cancelled and rejected quantities contribute zero. Show pending separately. C3 discard preserves the previously accepted charge for exceptional accounting. Waivers and losses are distinct closed amounts, never revenue. No negative due or duplicate charge. Guard integer overflow. Zero due with all items rejected or cancelled permits release without inventing a payment.
- Increment billRevision on every change to settlement inputs or warnings. Pending quantities or unresolved cancellations block settlement. Lock bill during payment. A payment closing an open balance locks new orders until staff reopen. Do not unlock because a payment was reversed. Reversal affects only the original visit ledger. No automatic refund or transfer of funds.
- A paid confirmed item requires reversal before cancellation approval. Protect the held units during correction. Re-settle the corrected total before ordinary release. Kitchen may finish previously paid food without reopening. Reject Pay & Release before writing money if any item is unfinished.
- C5 requires a separate opaque HttpOnly, Secure, SameSite=Lax host-only cookie for guest access with server-side revocation. Never use admin sessions as guest proof. Use a durable cookie with rolling renewal during an active visit. Match references are never secrets. Enforce revocation on every read, write and channel grant. Invalidate caches on release. A browser that loses proof must reverify physically. UX-5 recovery is for live visits only.
- Keep existing normalized order idempotency and encrypted tracking recovery. For other writes replay the recorded outcome only after reauthorizing. For an approved join whose response was lost, allow the same pending device proof to recover the same exchange through a short encrypted recovery record bound to that request. Delete it on acknowledgement, revocation or expiry. Never return credentials to a different device.

## Limits, flags and delivery

Approved defaults (C6 and C7). Preserve existing order limits from order-api and order-domain: 20,000-byte order body, 100 lines, 99 units per merged selection, 12 option IDs per line, 100-character name and 500-character notes. Retain existing stricter limits on other routes. Apply 8 KiB to new small commands, 64 KiB to bulk commands with 100 selections maximum. Cap nickname at 40 characters and reasons at 500. Use 4-digit matching references unique within a table, five-minute request expiry, 30-second retry cooldown, five requests per device/table per 10 minutes and 120 per IP per 10 minutes with shared Wi-Fi monitoring. One active assistance request per type, reminders after 60 seconds. Warn at 10 minutes and mark critical at 20, measured since entering current stage. Confirm new values in settings with positive ordered thresholds.

| Gate | Default and behavior |
|---|---|
| DINE_IN_ORDER_INTAKE_ENABLED | Existing exact true required for any new order. Paused and closed override it. Existing service continues. |
| CLICKMENU_V2_ENABLED | Server-only default off. Until cutover, old deployment and database remain paired. V2 routes inaccessible when off. A V2 database must never fall back to V1 QR-only writes. Disable intake first during rollback. |
| REALTIME_ENABLED | Server-side kill switch. Enable Ably on configured V2 environments from the first realtime slice. If disabled, disconnected, misconfigured or quota-limited, show degraded status and use bounded polling. Never block a committed order on delivery. |

### C7 zero-cost operation

1. Use Ably for staff, approved guests and join-request updates from their first implementation. Share a connection within each active client. Fetch authoritative data on initial load, relevant invalidation, foreground and reconnect. While connected, reconcile active screens every 60 seconds. On disconnect use one in-flight read per active view. Default fallback intervals are 5 seconds for staff queues and pending approvals, 15 seconds for active food tracking and on demand for settled screens. Pause hidden or idle screens. Back off with jitter, honor Retry-After and show last sync, degraded state and manual refresh.
2. Budget every endpoint, connection, active user, channel and message fan-out across environments. During fallback, 80 active guests and five staff at these intervals generate 22,800 polling requests per hour before other traffic. Run bulk tests locally with simulated delivery. Use a few real devices for Ably smoke tests. Check actual free quotas before activation and monitor compute, database wake time, storage and egress. Back off before caps and retain explicit refresh. Preserve uncertain submissions and original keys.
3. I03 introduces server-only ABLY_API_KEY, scoped authorization, outbox and delivery tests. Keep credentials and channel namespaces isolated across environments. Use mocks in CI. Write minimal invalidations in the business transaction. Attempt bounded delivery after commit and retry due events during later authenticated staff activity. Do not mutate from polling GETs or queue unlimited disabled-mode events. Reconcile by authorized reads after inactivity. No scheduled worker or guaranteed background delivery.
4. Lease up to 50 due events with skip-locked claims for 30 seconds. Retry after 5/15/60/300 seconds at the next eligible opportunity. Deduplicate by event ID and version, coalesce superseded invalidations, expire stale visit events after closure and flag repeated failures. Remove delivered rows in bounded batches. No sensitive payloads. Keep periodic reconciliation for connected active screens. Test a lost callback, crash after delivery, expired lease, quota rejection and reconnect. Never couple settlement success to notification delivery.
5. V04–U14 attach Ably events to each workflow as it becomes available. N15 hardens the existing integration. Test private audience isolation, reconnect, revoked participants, quota rejection and provider outage. Do not send orders, names, bills or secrets in events. Keep the separate daily image cleanup schedule.

Vercel remains the chosen host. Verify [Vercel permitted use](https://vercel.com/legal/terms) and [Ably Free terms and limits](https://ably.com/docs/platform/pricing/free) before commercial operation, independent of traffic. If eligibility or zero spend cannot be maintained, flag it for the owner. No automatic upgrade or provider substitution.

## Test matrix and gates

| Stage | Required evidence |
|---|---|
| D02 | Generate reviewed SQL and metadata from db/schema.ts. Rehearse setup twice on different empty disposable PostgreSQL 17 databases. Validate all FKs, checks, active uniqueness, price snapshots, command replay and exact quantity conservation. Smoke existing boot paths. Defer end-to-end V2 operations until implemented. |
| I03–V05 | Missing auth, cross-visit reads, cookie rotation, expiry, stolen match number alone, wrong device, duplicate approval, release during approval, transfer and simultaneous recovery. Assert no stale access or cross-party data. |
| O06–K07 | Retry lost receipt, pizza then dessert, stale QR on transfer, staff-created ticket, bulk stale version, cancellation versus kitchen start and mixed quantities. Five pizzas at 15 DT with one cancelled total 60 DT. |
| B08–P09 | Concurrent bill requests, payment versus submit, refreshed warnings, double pay/reverse, anonymous bill fields, zero due, early payment and later coffee. Paid 60 plus coffee 4 leaves exactly 4 DT. Closed reversal leaves next party untouched. |
| A10–U14 | Paused and closed service, assistance deduplication, availability during draft save, keyboard, touch and RTL. Two guests, waiter, kitchen and cashier in five independent browser contexts. |
| N15–Q16 | Offline retry, dispatcher interruption after publish, duplicate and stale events, polling-only fallback. Target synthetic load: 30 tables, 80 guests, 5 staff for 15 minutes, 20 concurrent submits and 10 repeated double-pay races. Require zero duplicates, lost confirmed writes or cross-guest disclosures. Target p95 reads under 500 ms and writes under 1 s on a warmed isolated local environment. Record region, latency and cold starts separately. |
| T17 | Verify OPS-1, stop conflicting deployments and writers, identify existing hosted database and wait for the owner reset. Verify clean schema and migration state before V2 setup. Test devices, recovery and OPS-2/3 separately. |

Use existing CI and [handoff checks](HANDOFF.md#gates-and-acceptance) for every relevant slice. No approval of this design implies a successful test run. Owner answers, contradictions, changes to the planned sequence and implementation evidence must be recorded before dependent work.
