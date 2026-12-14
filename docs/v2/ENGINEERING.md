# Engineering plan | Restaurant MVP

The [14 December amendment](REQUIREMENTS.md) replaces the [former plan](https://github.com/MA-Hosni/ClickMenu/blob/487b193545e754cf85fcfebf4494b0c1dede3000/docs/v2/ENGINEERING.md). D00 planning, R00 remediation review, C01 original contracts, D02 canonical database and I03 foundations are complete. See [checkpoint and rollout](HANDOFF.md). M01 changed documentation only. M02 through M05 and [M06-A](M06_PLAN.md) have merged. Maintain the [visual register](M06_REGISTER.md) at each M06 checkpoint.

## Delivery sequence

Work in order, one reviewable draft at a time. Dates are December 2026 targets. Never skip review, financial safety or verification for a date. Use the [numbered scenarios](CONTRACTS.md#acceptance-scenarios) as cumulative gates. Where later functionality is needed, use isolated fixtures first and repeat end to end when integrated.

| Target | Scope and exit evidence |
| --- | --- |
| 14 · M01 | Active specification, contracts, traceability, backlog and handoff. Check links, all 74 dispositions, scenario coverage, complete diff, whitespace and CI. |
| 14 · M02 | Automatic first ticket, persistent exclusive ownership, explicit staff reset, fresh reclaim and stale protection. Test 1–5, 9–10 and first-response loss in 20. Race distinct browsers, inject rollback after each write and prove invalid checkout leaves the table free. No repeat-round UI, joins, billing or kitchen features. |
| 15 · M03 | New rounds, shared current QR reads, round history, combined bill, owner pending cancellation and notification, network recovery. Test 4, 6–8, 11, 16 and 20 including redaction, altered retries and offline carts. |
| 16 · M04 | Whole-ticket staff transitions, rejection, reasoned cancellation, availability, elapsed time, operational invalidations, optional audio and fallback. Repeat 7–8 and ordering in 21. Race confirm against cancel and stock edits against checkout. Verify conservation and stale revisions. |
| 17 · M05 | Full manual payment, all three closure outcomes, immediate reuse and immutable financial history. Test 12–19 and 21 including free lines, simultaneous submissions, distinct payment keys and rollback. |
| 18 · M06 | Integrate single-page customer actions, read-only and thank-you states, five admin sections, cards, detail drawer, history and ordering control. Exercise 4–6, 11, 15–17 and 22 across mobile and desktop, keyboard, EN/FR/AR, RTL and both switch positions. |
| 19–20 · M07 | Run all 22 end to end, real concurrency, network interruption, regressions, migration compatibility, owner-led preparation, real-device rehearsal and release checklist below. |

## Reuse and implementation boundaries

Keep Next.js App Router and TypeScript on Vercel, Neon PostgreSQL via Drizzle, Ably Free and polling. One modular application. Reuse app handlers, features, existing UI, lib guards and db/transaction.ts. No parallel schemas, version-specific clients, synthetic relationships, Redis, services, workers or paid additions. **0 TND total** for development and testing. Preserve existing constraints, unused advanced tables, security and test infrastructure. Never expose deferred features because storage exists.

**M02.** Inspect features/tables/table-store.ts, features/orders/order-persistence.ts, their validators, recovery and status writers before changing checkout. Keep table token hashing, rotation, active status and current assignment checks. Lock restaurant_tables even when empty. Compare the observed occupancy_generation and expected vacancy or visit under lock. Use table_visits, visit_tables and its one_active_visit_per_table index. Enforce the reverse direction in the writer too. One assignment per session. Advance the table generation on occupancy changes and release. Refuse conflicting table lifecycle edits that would strand active work.

Use one real technical visit_participants row for the ordering slot. Its required positive guest_number stays internal. No nickname, simulated person or join request. Bind participant_credentials by unique digest, one active per slot. Reset revokes the active credential and advances visit revision even though occupancy remains. Require the observed unowned state and current revision for a fresh reclaim. Keep the same slot and original ticket links. Never reactivate a revoked digest. See [proof and retry rules](CONTRACTS.md#ownership-and-recovery).

Write all four ticket fields together (visit, assignment, participant, guest origin), matching line visit IDs, server snapshots and fulfillment. Preserve conflict handling and recovery in the existing order transaction. Prevent legacy intake and header-only status writers from touching session tickets, including combined shortcuts. Keep incomplete workflows disabled on hosted targets.

**M03–M04.** Use an explicit shared projection, separate from private tracking and admin reads. Store bill notification with requested_at and safe requested_by on an open visit. D02 visit_gate forces a lock for state bill_requested, so do not enter that state or require reopening. Advance the operational revision and notify staff. A request alone changes no charge.

Create one pending order_item_fulfillments group per submitted line for its entire original quantity. Move every group, append order_item_events with command and actor, and update header and revisions together. Pending, confirmed, preparing, rejected and cancelled map directly. Map completed to internal served. No ready step in the interface. Never delete units, split for user actions or bypass deferred conservation. Preserve fixed ticket and line triggers. Move session writers and readers together to dedicated revision comparisons instead of updatedAt (ARCH-3). Ensure legacy confirm_and_prepare cannot skip the new state machine.

**M05.** Lock and recompute from preserved lines and groups. D02 permits allocations before completion in some states, so enforce the stricter terminal rule in the command. For a positive bill create payments with the reviewed bill revision and one payment_items allocation per completed line, full quantity, exact unit and total, same visit and immutable snapshot. Include free lines. item_count counts allocation rows, never units. Validate sum, safe integer range and net quantity. Preserve late-insert, update, delete and reversal protections. No reversal command. Unique visit plus bill revision alone cannot stop payment at a later revision. Serialize on the visit, reject existing payment or terminal state and close in that transaction.

Use closed for paid and zero outcomes, distinguished by payment presence. Use exceptional with reason and unresolved_millimes for unpaid. The existing generic closure_kind value other can encode unpaid without a classification UI. Set closed_at, lock ordering, revoke proof, release assignment and advance generations and revisions atomically. Compute collections from payment history accounting for reversals, never completed order counts or unpaid losses.

M05 uses the existing staff receipt runner and common ledger. Staff history reads a closed visit by ID with a payment and its full reversal if present. The order dashboard shows operational completed-order value, which can include unpaid items. Only payment amount less reversal contributes to collections. M06 owns the history list and integrated presentation. Keep legacy history separate.

**M06-C, owner approved for later implementation.** Explicitly initialize a missing restaurant_settings row once with id 1, revision 1, mode closed, timezone Africa/Tunis and empty objects for thresholds, assistance_policy and limits. Make concurrent attempts idempotent without overwriting existing configuration. Never initialize from a customer request or GET. Never automatically enable ordering. Reuse restaurant_settings mode with open for on and closed for off, treating any non-open value as disabled for intake. Retain required configuration and revision checks without exposing advanced modes. Preserve catalog draft conflicts, image lifecycle, private operator diagnostics and separate normalized and legacy history.

### M04 review amendments approved 14 December 2026

M04-A keeps the shared staff controller running on visible Orders without an idle timer. Test passive monitoring past 30 minutes, disconnect, reconnect, visibility, navigation cleanup and loss of authority. M04-B carries verified review metadata on the locked single-flag path only. Race checkout and full edits against it. Prove both dishes orderable after restoring availability without intervening review, and verify rollback, immutable history and audit provenance.

M07 release gate. Rehearse 80 active customers sharing one public IP. At 15-second intervals they generate 320 scheduled context reads/minute against 240/minute, before foreground and retry traffic. Resolve legitimate capacity within the free budget before release. No limiter changes in M04. Also fix the separate app-health.spec.ts smoke-runner discovery issue in M07.

## Schema review boundary

No blocking storage gap identified for the above mapping. D02 permits more than the MVP. Neither the active credential index per participant nor the payment index per revision guarantees exclusivity across a visit by itself. Test every writer under lock. If separate database enforcement becomes necessary, propose single-slot or single-settlement uniqueness separately with compatibility and deferred-use analysis. Do not silently restrict historical data or disable triggers. Before tightening nullable checkout links or device constraints, prove all writers supply genuine data and old fixtures are handled at cutover. No migration in M01.

## Budget and verification targets

**0 TND total infrastructure spend during development and device testing.** This applies to hosting, builds, databases, object storage, bandwidth, realtime, background jobs, monitoring and optional integrations. No paid plans, metered overage, temporary trials that convert to billing, automatic upgrades or additional purchases. Traffic growth prompts a review, never consent to spend. Check plan eligibility, hard caps and usage before enabling any hosted workload. If unverified or exhausted, pause that workload and use isolated local development. No claim that existing accounts have been audited. Never drop or duplicate accepted orders to save quota.

Vercel remains the chosen host. Verify [Vercel permitted use](https://vercel.com/legal/terms) and [Ably Free terms and limits](https://ably.com/docs/platform/pricing/free) before commercial operation, independent of traffic. If eligibility or zero spend cannot be maintained, flag it for the owner. No automatic upgrade or provider substitution.

Retain the local rehearsal target of 30 tables, 80 customer browsers (including viewers) and five staff for 15 minutes, 20 simultaneous submissions and ten double-payment races. Require zero duplicates, lost confirmed writes or unauthorized disclosures. Target warmed local p95 below 500 ms for reads and one second for writes. Record latency, region and cold starts separately. Simulate provider traffic locally.

## M07 release checklist

1. Keep db/schema.ts, drizzle.config.ts and drizzle/ canonical. Preserve all five committed migrations. Review any future append, metadata and handwritten checks together. Run npm run db:generate for drift on implementation changes. Use npm run db:migrate only against verified targets. Never reset a ledger independently.
2. Use disposable PostgreSQL 17 for two clean rehearsals, empty upgrade, replay, migration stages 3/4/5 with flags off and full current schema enabled. Bootstrap via CLI, synthetic reviewed catalog and two tables. Exercise auth, rotation, rate limits, transactions, constraints, history, recovery and concurrent devices. Mock Ably. Run unit, all integrations, isolated Chrome checkout, multi-browser scenarios, TypeScript, lint, build, audit, whitespace and CI. Record actual results and skipped checks.
3. Verify free quotas, environment isolation and rollback with the owner. Follow [safe rollout](HANDOFF.md#safe-rollout-and-rollback) and [runbook](../DEPLOYMENT_AND_RUNBOOK.md). Rehearse ordering, reconnect, closure and immediate reuse on real phones after authorized preparation. Check mobile accessibility, languages, secrets, intake off/on and degraded operation.
4. Record exact candidate, checks, remaining findings, monitoring owner, rollback and explicit go/no-go. OPS-1 gates hosted preparation. OPS-2 and OPS-3 gate commercial launch. Device rehearsal does not authorize launch.
