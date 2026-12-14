# MVP contracts | 14 December 2026

These are implementation requirements for M02–M07. M02 covers initial ownership and reset only. See the [live checkpoint](HANDOFF.md) for review status. The [API reference](../API_REFERENCE.md) describes existing behavior. Do not infer a deployed endpoint from this plan. The [owner specification](REQUIREMENTS.md) supersedes conflicting [C01 contracts](https://github.com/MA-Hosni/ClickMenu/blob/487b193545e754cf85fcfebf4494b0c1dede3000/docs/v2/CONTRACTS.md).

## Decision continuity

C1 keeps separate legacy readers and archive pending DEAD-3 review. C2 quantity holds and preparation correction and C3 discard accounting move to [V3](V3_BACKLOG.md). Resolve work explicitly with whole-ticket actions. C4 becomes one ordering switch. C5 retains a revocable visit credential without joins or transfers. C6 retains applicable request bounds below. C7 keeps zero-cost delivery. C8 remains owner-only at M07. See [engineering](ENGINEERING.md) for storage mapping.

## Authorization

| Caller | Allowed access | Never sufficient |
| --- | --- | --- |
| Public browser | Menu and cart. Valid active table QR adds current shared reads and eligibility to attempt a fresh unowned checkout. | Menu query, public ID or scan cannot create a session or take ownership. |
| Current owner | Submit new products, cancel a pending ticket in this session and request the bill. | QR alone, expired or revoked proof, another session or private tracking link. |
| Private tracking holder | Existing single-order read and existing protected recovery rules. | No shared history, write or ownership rights from tracking. |
| Authenticated staff | Reset ownership, operate tickets and availability, inspect sessions, settle, close and manage settings within milestone scope. | Device reference, stale cookie, event grant or prior receipt. |

Resolve shared reads through the active table assignment each time. Return only current round/time, safe product and option snapshots, quantities, prices, statuses and bill data. Exclude private notes, names, customer and device references, tracking credentials and previous occupants. Separate owner controls from shared data. Clear stale views and discard late responses on session change. After release use a safe confirmation for the departing customer without restoring live access. No history lookup by stale visit ID. Keep existing private tracking separate.

## Ownership and recovery

M02 establishes a server-generated 32-byte browser secret before submission. Use POST /api/dine-in/context with the active QR. Per-table cookie names carry a 128-bit HMAC tag derived using HKDF-SHA256 with the existing QR recovery key, table ID and a separate ordering label. Distinct concurrent candidates cannot overwrite each other. The lifetime is 30 days from issuance. HTTPS uses the __Host- prefix, Path=/ and Secure. Plain HTTP is for isolated development only. Use a host-only Secure HttpOnly SameSite=Lax cookie. A candidate secret grants no access until its digest is bound in the successful transaction. Scope proof to the observed table and visit. Do not reuse a revoked or previous-session credential for fresh claims. No raw proof in URLs, logs, receipts, events or shared data.

Bind the submitted intent to the observed table, QR validity, generation, expected vacancy or visit, and ownership state and revision. Distinguish first claim, explicit fresh claim after reset and owner round. Recheck under lock. Never downgrade a failed owner write into a claim. On conflict preserve cart, reconcile and require a fresh deliberate action for different context. Disable submission when another browser owns the table. No automatic rebind of queued work on refresh.

The first-claim or reclaim fingerprint is a non-authorizing SHA-256 fingerprint of table ID, QR hash, occupancy generation, observed vacancy or visit, revision, claim kind and candidate digest. Bind the order request hash to the normalized business hash, QR hash, original claim and proof digest. A new owner of the same slot cannot recover an earlier owner's receipt. An authorized identical staff reset replay returns its original result before checking the fresh-mutation revision. It cannot revoke a newly bound credential.

Keep existing order idempotency key hash, canonical request hash, unique insert and protected tracking recovery. Include observed context in the normalized intent. Reauthorize exact actor and request on replay before returning a committed result, including a first claim whose own commit changed vacancy. Check replay before applying new-write preconditions. A changed payload conflicts. Lost responses retry the same payload and key, never create a second ticket or claim the next session. Revocation and closure override replay. No recovery through public IDs.

## M03 rounds and combined bill

- The owner round fingerprint binds an explicit round operation, physical table, QR hash, assignment generation, active visit, assignment and current credential reference. Generation and credential replacement version ownership independently of status and bill revisions. A new ticket never rebinds ownership. The dedicated order protocol checks matching replay before new-write eligibility.
- Lock the physical table, visit and slot while resolving shared context and projecting the bill. Aggregate all lines and paginate only the detail read. Require exactly one full group per line matching the ticket (completed maps to served). Verify immutable unit × quantity = submitted subtotal. Sum pending separately, include confirmed/preparing/served in accepted, leave rejected and cancelled in history only. Reject inconsistent groups or unsafe amounts. Never merge variants or persist derived totals.
- Owner commands lock the operation/key and claim namespace before table and visit authorization. Scope receipts to the locked visit and credential reference, independent of staff scope. Check replay after authorization and before fresh mutation checks. Cancel under ticket, sorted line and sorted group locks. Update every group and header, revisions, events, audit and receipt atomically. Appending or cancelling changes bill and operational revisions.
- Keep notification fields on the open visit. The first bill request records timestamp, safe credential reference, operational revision and activity. Further requests return success without another notification. Staff can read the indicator on the protected table list. M04 delivers staff invalidations for newly recorded requests.
- Keep one context read in flight per view. Load initially and refresh on foreground, reconnect and every 15 seconds while visible and active. Coalesce automatic events during reads and for two seconds after completion. Pause hidden, offline or after five idle minutes. Explicit navigation and mutation reconciliation may supersede older reads under the existing table lock. Respect Retry-After across automatic and explicit reads with up to three seconds of added jitter. Clear shared data on hidden or failed reads. Retain the previous claim only for comparison after failure and require deliberate review on change. Always reauthorize writes and replay on the server.
- Keep the frozen submission distinct from the mutable draft. Consume submitted quantities once under the browser table lock, retaining additions made by another tab. See [shared network budget](../DEPLOYMENT_AND_RUNBOOK.md#shared-wi-fi-context-budget) before enabling polling.

## M04 restaurant processing

The existing board uses [staff operations](../API_REFERENCE.md#post-apiadminoperations) for session tickets and keeps the detail sheet read-only for them. Accept or reject pending. Start preparation only from confirmed. Complete only from preparing. Staff can cancel pending, confirmed, preparing or completed tickets while the visit is open and unpaid, with confirmation and a nonblank reason. Rejected and cancelled tickets have no outgoing transitions. The owner phone still cancels only pending tickets. Keep the session, slot, ownership, request indicator and all history after rejection or cancellation.

- Lock the command key and staff credential/session. Resolve immutable ticket routing, then lock the physical table, current visit, slot and credential. Require the original assignment. Reauthorize before receipt lookup. A fresh move refuses a payment on the visit, locks the ticket and compares its expected revision. Ownership reset and new rounds serialize on the same visit but do not change the ticket revision. Only one command can advance a given ticket revision.
- Lock lines and groups in ID order, verify exactly one matching full group per line and move all together. Completed maps to served only inside fulfillment and movement storage. Advance group, ticket, visit and bill revisions on each move. Preserve the submitted unit amounts, quantities, options and notes. Write movements with the device and command references, activity, receipt and configured staff invalidation in the same transaction. The M03 bill projection remains authoritative.
- Quick availability locks the singleton catalog after staff authorization. Compare its exact revision and change only the specified saved availability plus revision, timestamp and review metadata. No-op requests have no second effect. Full saves retain their own revision check and image lifecycle. Dirty menu edits stay in the normal draft flow. Every changed saved revision requires explicit TND review. Checkout locks and validates the current catalog. No draft or client price can override it.

## Command and transaction rules

- Keep existing validation, trusted ingress, same-origin mutation guards, rate limits, no-store private responses and safe localized errors. Retain 20,000-byte order limit, 100 lines, 99 units per merged selection, 12 option IDs per line, 500-character notes and existing stricter bounds. No required customer identity. New small JSON commands at most 8 KiB, reasons at most 500 characters and nonblank when required.
- New retryable commands use Idempotency-Key (32 random bytes, unpadded Base64URL). Require expectedRevision on existing mutable resources and reviewed bill revision for settlement. Use decimal strings for bigint revisions, epoch milliseconds for timestamps and safe integer millimes for money. Opaque identifiers are references only.
- Reuse runStaffCommand for staff mutations. Scope by admin:1, server operation and key digest. SHA-256 the JSON array of target kind, normalized reason or null, and ordered canonical non-secret fields including target, amounts and revisions as applicable. For owner non-order commands bind scope to visit and current credential reference and reauthorize every attempt. Keep auth and order protocols separate.
- In db/transaction.ts acquire command-key lock first where applicable, then staff credential and session for staff, catalog/settings, sorted physical tables, visit, participant/credential, sorted tickets/lines and settlement. Recheck authorization and context before effects. Same authorized retry returns the saved safe resource and result revision with 200. Store original status and no secrets. No receipt expiry. Never rerun changed input under the same key.
- Commit business writes, required receipt, activity and relevant configured outbox entries together. Record timestamp, actor kind, safe device reference, action, target kind and ID, outcome, required reason and command correlation. No employee attribution, credentials, connection strings or confidential bodies. Roll back everything on failure. Keep bounded authentication counters and admin_audit_events.
- For new surfaces use 201 creation, 200 update, 400 invalid_request, 401 authentication_required, 403 forbidden, 404 not_found for concealed resources, 409 stale_revision, invalid_transition, idempotency_conflict, bill_changed, pending_items or unfinished_items, 413 body_too_large, 429 rate_limited and 503 unavailable. Preserve existing routes' error mappings.
- Increment bill revision whenever composition, amounts or settlement eligibility change, including a new pending round. Recheck under lock even if total looks unchanged. Require explicit review after conflict. No automatic payment retry with refreshed inputs. Require confirmation for QR rotation, payment and unpaid closure. Require current password for revoke-all and password changes.

## Delivery

PostgreSQL is authoritative. Retain [I03 delivery limits](HANDOFF.md#i03-foundations). M04 adds operations.changed alongside sessions.changed on the existing staff channel. The event contains only id, type, aggregateId (opaque visit UUID or catalog) and decimal version. Enqueue on new rounds including first claim, whole-ticket changes, first bill request, quick availability and catalog saves. Claim and acknowledge with the I03 lease protocol, coalescing by aggregate within the claimed batch. The same controller rechecks staff authority, list and summary or saved menu review state. M05 owns closure events. Use stable IDs, aggregate revision and isolated audience. No orders, bills, personal data or secrets in events. Only server publishing. Keep grants short-lived, exact-channel and subscribe-only with authorization on renewal. Current grants cover staff only. Never issue staff grants to QR viewers. Any future customer invalidation requires independent current-session scope and turnover isolation. No join grants.

Use one connection per active client. Refetch authorized state on initial load, invalidation, foreground and reconnect. Deduplicate by ID and revision, ignore stale events and retire obsolete visit notifications. Reconcile every 60 seconds connected. On failure use one in-flight read per active view, 5 seconds for staff queues, 15 for active tracking, settled screens on demand. Pause hidden or idle views. Honor Retry-After with jittered backoff. Show degraded status, last sync and manual refresh. Test lost callbacks, duplicate publication, expired leases and quota failures locally. Budget connections, fan-out, database wake time, requests and egress before activation. Never require delivery to commit.

## Acceptance scenarios

Use separate browser contexts A and B on the same valid QR and an authenticated staff session. Inspect durable results as well as screens. Isolate fixtures between cases.

1. Scan on both phones and browse. No visit, assignment or owner exists.
2. Fail checkout validation, then submit a valid cart. Only the second attempt creates one session, owner, ticket and conserved lines.
3. Submit simultaneously from vacancy with distinct keys. Exactly one wins. The other retains its cart and receives a conflict.
4. B reads A's active rounds and bill without notes or secrets. B sees an explanation. Direct submit, cancel and bill-request attempts fail.
5. Reload A, restart the browser and reconnect with its credential intact. A still controls the same session.
6. Submit coffee, then cake while coffee is pending. Ticket two contains only cake. Repeat through each active stage.
7. Staff reject the first committed ticket. Same session and owner remain. A can order again.
8. Cancel an entire pending round as A. Pending lines disappear from bill exposure, accepted charges remain correct and history retains cancellation. Race confirmation and allow only one transition.
9. Staff reset an occupied table. Verify audit, identical orders, session and balance, and no current owner.
10. Replay A's stale writes after reset. Reject them before and after B claims with a fresh submission. A's old credential stays invalid.
11. Request bill as owner. Staff see the indicator and another round succeeds without reopening.
12. Change the bill after staff review. Old confirmation creates no payment and requires updated review.
13. Attempt payment with pending, confirmed and preparing work in turn. Block each and block zero/unpaid closure with unfinished work too.
14. Race payment confirmations with different keys, then retry the winner. Verify one payment and one immutable allocation set.
15. Confirm payment for completed tickets. Verify closed visit, revoked authority, released assignment and immediate same-QR availability in one commit.
16. Scan after release and start another party. Neither shared reads nor cached UI show earlier data. Old queued writes fail.
17. From thanks choose Order Again. Verify no activation until successful submission, then a distinct session and bill.
18. Reject unpaid close without a reason. Confirm with reason and verify outstanding amount, unpaid history and zero collections from that session.
19. Close a finished zero balance including a rejected-only case. Verify no payment and immediate release.
20. Drop the response after first and later commits. Reconcile with original keys. Verify one ticket each, retained ownership and protected tracking recovery.
21. Disconnect or exhaust mocked Ably. Submit and pay successfully, verify polling and reconcile on reconnect without duplicate writes.
22. Disable both new flags at migration prefixes three, four and five. Verify admin login, table and QR management, catalog, checkout with intake enabled, tracking, recovery, status updates and logout. With intake disabled retain browsing and deny checkout.
