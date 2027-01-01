# PERF-01A findings and verification register

The timings below preserve the original investigation. Use the [corrective register](PERFORMANCE_CORRECTIONS.md#revised-register) for current evidence and dispositions.

Use the [baseline](PERFORMANCE_BASELINE.md) for population sizes and the [roadmap](PERFORMANCE_ROADMAP.md) for dependencies. References describe the merged application at 97c6d43. Severity is engineering priority. No hosted P0 or financial defect is established. All opportunities below are hypotheses until evaluated against a matched candidate.

## PERF-001 · P1 · Sequential order acceptance

High confidence in local delay sensitivity, unknown owner network. Reproduce on /t/[token] using both matrix commands. features/storefront/useDineInCheckout.ts:636–688 coordinates Web Locks, reconciliation, draft and pending operation before send. features/storefront/dine-in-order.ts:829–863 posts and parses the receipt. features/orders/order-api.ts:61–77 charges IP and table, and order-service.ts:139–303 serializes ownership and writes inside db/transaction.ts:48–87. Every first-order sample crossed a long command chain. With realtime off, 22 guest and 28 member calls produced roughly 2.43 and 3.09 seconds at about 107 ms added per completion. Native medians stayed below 50 ms.

C, high complexity and commercial risk. A removed serialized exchange can save up to its non-overlapping wait under similar load. Compare a grouped evidence write with the current transaction. Increasing pool size cannot shorten a single sequential dependency chain. Require exact replay, conflicting key, party turnover, two-tab cart, held reward, zero tender, lost acknowledgement and rollback checks. Keep financial validation, activity, outbox and receipt evidence atomic. Never acknowledge before commit.

## PERF-002 · P1 · Report disappears on return

High confidence. On /admin/club?section=overview change period or visit Customers then return. components/admin/club/Overview.tsx:109–110,133–183,257–275 ties readiness to query and request version, delays 150 ms, replaces results with a skeleton and keys results by query. Workspace.tsx:532–534 conditionally removes Overview. Ten returns took 189 ms median to useful frames. Old content was absent about 175 ms to new DOM, despite a 16 ms median API. Even repeated identical selections pay cold view cost.

B, medium complexity. Preserve the exact authorized current key across re-entry and revalidation. Apply debounce to supersedable edits. Avoid reusing a chart under new dates. Memoizing an unmounted result does not restore it. Require same-key display within 100 ms, stable axes and focus, different-key placeholders, expiration, midnight, pageshow, cold cache, throttling and out-of-order response tests. Depends on session-generation ownership.

## PERF-003 · P2 · Directory and profile re-entry refetch

High confidence on the small fixture. Workspace.tsx:131–145,199–225,573–608 aborts the previous read, clears section data and POSTs a fresh read except on Overview. Opening a profile leaves the directory and clears toolbar state. Returning restores the submitted search and row target. Directory-only edits have a toolbar fallback. The first and second profile reads cost 17 driver calls each, 41 and 32 ms to presentation. Ten directory switches cost ten more reads. Staff can see loading even when the last view is seconds old. The session shell need not reload.

B, medium complexity, high privacy risk. Reuse matching private results only for the same identity and filter. Keep bounded entries and an in-flight owner per key. Avoid mounting every hidden section. Verify re-entry request counts, rapid filter cancellation, paging, profile identity, Back and Forward, scroll, keyboard focus, dirty dialogs, logout and revocation.

## PERF-004 · P2 · Overlapping initial operational reads

Confirmed in production. Sign in, land on Tables and inspect simultaneous session and overview read starts. components/admin/tables/ServiceGrid.tsx:39–55,104–113 starts a timer and registers a read. SessionSync.tsx:19–45 verifies the session then invokes registered reads. The first request can be aborted and replaced while server work is underway. One captured pair started about 17 ms apart, before navigation. DineInOrdersPanel.tsx:132–180 instead waits for the busy controller to finish and starts another list/summary pair. A repeated path by itself does not prove identical data.

B then D, medium complexity. Join reads for identical view and freshness requirements. If invalidated during the first read, permit one trailing reconciliation. Replacing the timer with no fallback risks stale orders. Test delayed mount, event during read, mutation plus echo, concurrent cursors and permission change. Require counted reads and current revision after quiescence.

## PERF-005 · P2 · Polling cost and staff convergence

High confidence on the local controller and fixture. features/realtime/reconcile.ts:13–54, staff-client.ts:14–94, components/admin/layout/SessionSync.tsx:19–65 and DineInOrdersPanel.tsx:132–165. One visible disconnected Orders tab admitted 179 reads in five minutes. The staff refresh waits for /me before parallel list and summary. A valid invalidation also reaches that controller. The connected safety timer runs ten seconds after a successful read, fallback five. Serialized trailing refresh is possible. Customer context and private tracking have separate 15-second cadences. The capacity run observed a kitchen change at 13.8 seconds on the customer side.

D, high complexity. Coalesce equivalent operational reads after session verification. Preserve reauthorization, no-input monitoring and bounded recovery. Test a withheld, stale or duplicate event, disconnection, failed publish, one replacement connection, hidden and visible transitions and cross-tab logout. A longer timer alone increases the missed-event window. No evidence that paid provider capacity is necessary.

## PERF-006 · P2 · Historical work for narrow reports

High confidence on the synthetic plan, unknown production cardinality. Run the schema rehearsal with M08_BENCH=1. features/admin/operations/analytics.ts:145–184 aggregates payments, historical bills, customer activity and lifetime credits before or independently of the period filter. At 100k visits even the empty interval took 271 ms median and wrote 1,498 temporary blocks. A missing index has not been demonstrated.

B should prevent unnecessary repeats. C can compare period-only and lifetime subplans, preserving a consistent snapshot. Medium to high complexity. A precomputed financial cache would add reconciliation risk. Require parity on reversals, unpaid visits, local-day boundaries, prior period, empty data and late settlements. Check the full plan against both small and large fixtures.

## PERF-007 · OBS · Global staff bootstrap and development cost

features/admin/AdminProvider.tsx:143–178,369–442 sets loading, reads /me then catalog and replaces the snapshot. app/admin/layout.tsx:8 keeps the provider above children. A broad context value and inline copy provider can invalidate consumers. Their total cost has not been isolated. Development guest checkout loaded about 5.42 MB decoded JS in one sample versus 0.80 MB production. This cannot explain the production report wait by itself. Cold startup and Strict Mode are separate from production navigation.

B, medium complexity. Profile consumer commits before splitting contexts. Prefer targeted refresh to re-running the entire bootstrap after a local mutation. Keep saved snapshots, price review rules, dirty state, in-flight edits and expiry tests. Recheck shared dictionaries, dynamic imports and hydration in E. No arbitrary bundle removal.

## Boundaries

No finding proves provider-side latency, a permanent memory leak, lost financial evidence or a need to change pool sizes. The priority is the measurable user wait. Separate issues in historical benchmark setup and the restore expectation are documented in the verification ledger. They do not authorize a production change.

## PERF-01B1 | Finding 002

Confirmed and addressed for Club Overview. [100 matched returns per build](PERFORMANCE_BASELINE.md#perf-01b1-results) show the fixed wait and request were avoidable. SQL cost on a miss is unchanged. Rendering CPU and retained heap deserve monitoring before a wider rollout.

## PERF-01B1 Stage 3

The [sidebar reproduction](PERF-01B1-STAGE3.md) isolated route disposal as the reason a matching period reloaded. Keeping one authenticated owner eliminated the per-return analytics read and 17 driver calls. Settings, operational reconciliation, catalog review and route loading remain independent costs.
