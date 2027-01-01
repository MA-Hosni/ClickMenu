# ClickMenu M09-B | Operational readiness

For the post-RC-01 repeat see [PERF-01A](PERFORMANCE_BASELINE.md). The historical workload now explicitly starts on the no-stamps policy before its planned five-stamp publication. The current fresh install still grants the starter card. Restore compares every migration name and checksum.

Historical D5 deferrals in this record describe the reviewed milestones. For current membership terms use the [approved D5 decision](DECISIONS.md#d5-protected-discounts).

[C3 reconciliation](RELEASE_READINESS.md#11-operational-evidence) retains the final sustained mix below and separates fresh recovery evidence from hosted and new endpoint performance.

## Final corrective rehearsal

From d021dc6 through a9baf11. The earlier runs below remain historical evidence.

- **Cart and receipt.** Five focused cases reproduced persistence or recovery failures. A denied marker left 5 persisted while the tab reported an unsaved change. The corrected writer acquires its marker first, checks the snapshot and commits synchronously. Rejection before commit now keeps 4 saved and 5 visible locally. A subsequent successful increment saves 6. A late lock error cannot undo a reservation or debit. [Operation boundaries](ARCHITECTURE.md#registered-cart-and-receipt-boundaries) separate exact replay and tracking from the verified cart reads required for writes. Browser storage loss, terminated renderers and expired leases still constrain recovery.
- **Test portability.** Default discovery included two real TLS checks. Both failed with external OpenSSL discovery denied. Both now run under `npm run test:integration:ingress` in CI. Normal and simulated missing-executable unit runs each passed 725 cases. Both explicit integration cases passed and failed with installation instructions when the executable was hidden. The meter now compares exact errors for fixed synthetic statuses. No scanner policy changes.
- **Recovery.** An injected setup 503 previously passed. The corrected runner rejected it with 59 setup admissions and no measured traffic. Both modes drain setup before measuring. Pause background pages before faults. Only the local ingress recognizes the tagged changed-body 409 and context outage 503 and strips the tags. Require 11 creations, one exact replay, clean final drain and a successful overview if Chrome reports cancelled overview requests during table navigation. Waiting for the Campaigns directory fixed an unrelated abort caught during rollback.
- **Fresh restart and compatible rollback.** Restart had 58 setup and 186 measured responses. Replacement with the 7a35b4f bundle had 71 and 189. Both matched two overview cancellations, retained the original receipt, recovered from database outage and restored matching inventories with eight migration records and 23,200 collected. Restore took 1,808 and 1,542 ms respectively.
- **Fresh sustained workload.** 30 tables, 80 customer and five staff contexts, 900.996 seconds, 123 setup, 6,927 measured and zero drain admissions. All 7,050 completed. Twenty overlapping submissions and ten payment races. Worst observed warm read p95 57 ms and write p95 93 ms. Nine groups below 20 warm observations remain descriptive. Zero deadlocks, viewer violations, unexpected failures or reconciliation errors. 45 orders across 40 visits and 16 payments. Closed gross 105,000 equals 86,200 collected plus 10,400 discounts and 8,400 unpaid. Open 84,000 brings the total to 189,000 millimes.
- **Commercial checks.** Guest, automatic, cashier, disabled association and explicit removal each settled at 23,200. Birthday 16,400, staff percentage 19,720, round-two tea 19,000 and interrupted voucher zero with no payment. The documented percentage fixture signs in automatically before staff selection. Combining cashier-only association with its initial wallet check failed because the customer was anonymous. Separate cashier and percentage journeys passed.
- **Local validation.** Clean installs, TypeScript, lint, 45 focused checks, schema, tracking, transactions, orders, accounting, commercial, production build, smoke, health and both dependency audits passed. Windows skipped the Linux interactive CLI. Disk exhaustion interrupted testing. After cleanup and local Docker restart the affected journeys passed. Checkout 548 plus one focused pass and workflows 81 plus three recovered Chromium cases give 549 and 84 distinct passes. No timeout or assertion changes. Historical pressure variability including the 615 ms wave remains unresolved. No new hosted evidence.

Stage 1 local evidence, 27 December 2026. Single restaurant, synthetic service only. Base `7a35b4f4fac35b90997332a12b06f86924ca9f57` merged [M09-A](https://github.com/MA-Hosni/ClickMenu/pull/102). Tested application and instrumentation `4930edcb9d14e47eac0210ec3c157b44eb2c4927` on `feat/v3-m09b-operational-readiness`. Documentation follows that revision. The capacity run used the same application and load path before a recovery-only diagnostic added explicit settlement timing. See [commercial acceptance](COMMERCIAL_ACCEPTANCE.md), [targets](../v2/ENGINEERING.md) and [operator guide](../DEPLOYMENT_AND_RUNBOOK.md#m09-b-service-incident-card).

The local sustained service and financial gates passed. Hosted commercial use remains blocked. This evidence does not grant product sign-off, security acceptance or activation.

## Corrective rehearsal

[PR 103](https://github.com/MA-Hosni/ClickMenu/pull/103) and [MR 102](https://gitlab.com/clickmenu-group/ClickMenu/-/merge_requests/102) started this pass at `6d0f031`. The Stage 1 measurements below remain historical. Local Chrome and PostgreSQL 17 evidence does not establish hosted capacity or commercial eligibility.

- **Security.** GitHub quality, PostgreSQL and Preview succeeded. GitLab 3253220799 correctly blocked one synthetic URL in the incremental history. Duo's malformed URL interpretation was caused by redaction. The [review register](../SECURITY_REVIEW.md) records the original artifact, correction and narrow exception. CodeRabbit's partial architecture review raised no open security defect. Synthetic member sessions remain disposable and authenticated views still require a session.
- **Restart.** [CodeRabbit](https://github.com/MA-Hosni/ClickMenu/pull/103#discussion_r5068593456) and Duo identified the same defect. Replaying exit code 1 or SIGTERM before restart left a listener waiting forever. Recovery and disable-after-link now reject premature death, subscribe before termination, limit shutdown to 20 seconds with bounded escalation and guard concurrent replacement. Startup retains the 90-second readiness bound. Cleanup tolerates an already stopped child. Nine lifecycle cases include an actual Windows process.
- **Measurement.** [CodeRabbit](https://github.com/MA-Hosni/ClickMenu/pull/103#discussion_r5068593455) correctly identified lost setup failures. Replaying HTTP 503 over local TLS before the transition printed a failure but allowed progress. A pending 503 finishing afterward vanished on the epoch change. Stage 1 recorded 123 successful setup responses. Its original evidence cannot prove completeness at that boundary.
- **Phase accounting.** The [meter](../../tests/e2e/load-meter.mjs) waits up to 15 seconds for setup traffic to clear and requires HTTP 200. Each API request belongs to its admission phase until completion. Only measured arrivals affect overlap, minute buckets and payment races. The final drain covers SQL reconciliation, ingress closure and admitted work. Aborts, incomplete requests, counts that do not balance and outstanding activity fail acceptance. Each attempted double payment must yield one success and one conflict. The summary independently requires 20 successful settlements and ten conflicts. All scripted operations have coverage minima. The first completion is excluded from warm ranks. Fewer than 20 subsequent completions provide insufficient percentile evidence. Keep functional counts and strict observed latency gates even for sparse successes.
- **Cart.** The Stage 1 observation was intermittent. Holding the real table lock until two edits queued reproduced a stored five instead of six and two same-dish additions collapsing to one. Diagnostic reads showed the next renderer reading six after another wrote seven, then saving five on decrement. Storage propagation can lag an exclusive lock grant. There is no debounced writer or BroadcastChannel here. React only reflects the resulting draft. This mechanism reproduces the symptom without proving the exact ordering of the original untraced run.
- **Cart correction.** While holding the existing table lock, publish a short-lived digest of the persisted cart through Web Locks. A sibling with a stale read waits for storage visibility, with a three-second deadline and the existing failure path. The first version exposed two receipt replacement regressions when one tab's clock was paused. Retire superseded markers, order writes independently of expiry and never wait for a renderer's own write. No new persistent store or cart format. This covers overlapping live tabs with Web Locks query support. Abrupt process loss, expired markers, storage denial and suspended devices remain limits. Only completed edits survive navigation. The submitted reservation and exact-once debit still determine the next round.

### Corrected local results

Source `5f3d211`. One isolated production Chrome run with 30 tables, 80 customer contexts and five staff contexts. All 123 setup requests returned 200. Over 900.994 seconds the runner recorded 6,923 measured responses, including 20 overlapping order submissions and ten separate payment races. No new API requests arrived during final reconciliation. All 7,046 admissions completed exactly once. No unexpected response, abort, outstanding request, viewer violation or unreadable viewer response was observed.

| Endpoint and status | Count | First ms | Warm p95 ms | Warm evidence |
|---|---:|---:|---:|---|
| `POST /api/dine-in/context 200` | 3706 | 23 | 21 | ≥20 |
| `POST /api/dine-in/orders 201` | 45 | 60 | 119 | ≥20 |
| `GET /api/catalog/name 200` | 10 | 36 | 34 | Insufficient |
| `GET /api/dine-in/tracking 200` | 270 | 78 | 25 | ≥20 |
| `GET /api/me 200` | 895 | 4 | 10 | ≥20 |
| `GET /api/admin/dine-in/orders 200` | 895 | 8 | 11 | ≥20 |
| `GET /api/admin/dine-in/orders/summary 200` | 895 | 8 | 13 | ≥20 |
| `POST /api/admin/operations 200` | 107 | 28 | 22 | ≥20 |
| `GET /api/club/session 200` | 8 | 19 | 9 | Insufficient |
| `GET /api/admin/settlement 200` | 32 | 20 | 17 | ≥20 |
| `POST /api/admin/settlement 200` | 20 | 36 | 38 | Insufficient |
| `POST /api/admin/settlement/member 200` | 4 | 18 | 19 | Insufficient |
| `POST /api/club/wallet 200` | 12 | 23 | 17 | Insufficient |
| `GET /api/admin/club/analytics 200` | 2 | 22 | 17 | Insufficient |
| `GET /api/admin/catalog 200` | 2 | 4 | 3 | Insufficient |
| `POST /api/dine-in/session 200` | 10 | 18 | 14 | Insufficient |
| `POST /api/admin/settlement 409` | 10 | 33 | 30 | Insufficient |

The highest observed read p95 was 34 ms on a sparse route, or 25 ms among reads with at least 20 warm samples. Highest write p95 was 119 ms. Limits remain strictly below 500 and 1,000 ms. The earlier 76 and 96 ms maxima are observations from another run. No trend is inferred.

SQL matched all 45 accepted IDs and tables across 40 visits. The 20 settlement records match 20 distinct command receipts and 20 assignments released. Closed gross 105,000 millimes equals 86,200 collected in 16 payments plus 10,400 discounts and 8,400 unpaid. Twenty open visits account for 84,000 more, giving 189,000 total. Ten member links (eight automatic, two cashier), four redemptions, four stamps, zero remaining holds. No duplicate payment, reconciliation mismatch, stranded transaction or deadlock. Peak 11 database connections and four sampled lock waiters.

Recovery measured 1,591 ms for restart through exact replay and changed payload refusal. A separate disposable run switched the launch directory on restart to the retained compatible `7a35b4f` build with a different build ID (1,678 ms). Both preserved the original receipt, rejected changed payloads, returned 503 on database outage and verified a local dump restored into an independent database. Each restored 11 orders, 44 command receipts and eight migration records.

Fresh checks passed on Windows. Two clean installs kept the lock digest below. TypeScript, ESLint, 716 unit tests, 36 focused checks, eight focused cart cases, 546 Chrome checkout cases including all original 542, 84 cross-engine workflows, production build, smoke 5/5 and health 1/1 passed. Full and production audits returned zero known vulnerabilities. PostgreSQL schema, transactions, dine-in and tracking recovery passed. Service runs covered guest, automatic, disable after cashier link, accounting, concurrent reward replacement, fully discounted interrupted recovery and commercial journeys. The Linux-only interactive CLI remains a remote check. The first schema invocation inherited the build ingress mode, which ignored the development test header and left a fixture without a cookie after limiter saturation. Use a fresh shell for database suites, separate from the build block. No limiter or test expectation changed.

Separate pressure diagnostics each returned 3,351 tracking and 791 context responses, all HTTP 200 with no Retry-After. The first run peaked at 615 ms tracking and 422 ms context wave p95. One of 45 tracking waves exceeded 500 ms at 567.628 s (first response 551 ms, median 584 ms). Adjacent tracking waves were 333 and 289 ms. An unchanged isolated repeat peaked at 343 and 425 ms respectively. The transient slowdown is unexplained. Keep this as an owner monitoring item. These are per-wave observations including first responses, separate from the sustained warm endpoint gates.

## Findings and priorities

| Priority | Observation and disposition |
|---|---|
| P0 for commercial launch | The observed Vercel team is on Hobby. Keep commercial service off until eligibility and costs are resolved. |
| P1 | No confirmed loss of committed orders, incorrect tender, duplicate reward, disclosure or persistent service outage in the local evidence. |
| P2 corrected | Desktop shell showed a full-width loading frame before session confirmation and inserted a 224 px grid column. A delayed-session regression failed at x=0 versus 224. Reserve the column on protected routes with a hidden placeholder. Regression passes at x=224 both times. |
| P2 corrected | The previous capacity runner covered guest service and printed timings but lacked mixed membership, percentile gates and independent overlap counts. Added tested nearest ranks, strict duration, counts, endpoint limits, per-table receipts and recovery probes. Invalid runs failed during regression development. No change to runtime policy. |
| P2 corrected | Installation step described only the first two ledger rows. Updated it to require all eight hashes. |
| P2 observe | An initial F2 concurrent-cart run stopped at quantity five instead of six after two simultaneous clicks. 30 unchanged focused repetitions passed. The failed runner cleaned its transient trace. The cause remains unconfirmed. Keep monitoring and retain click, lock and saved-quantity evidence on recurrence. No cart assertion was changed. |
| P3 observe | Temporary reporting blocks, five-second staff fallback and runner memory growth deserve production-specific measurement. Isolated pressure met target. Shared-host timing spikes remain documented below. |
| Accepted limitations | Local SQL, browser sessions and substitute providers cannot validate remote quotas, latency, real customer delivery, storage durability, field web vitals or disaster recovery guarantees. |

## Workload and interpretation

[Restaurant load](../../tests/e2e/restaurant-load.mjs) uses one launched Chrome browser with 85 independent contexts and pages. It does not count OS renderer processes or emulate 85 separate devices. Five signed-in Orders pages and 80 customer pages share a single synthetic ingress address. Seventy customers initially visit 30 QR tables, ten start on the public menu. Contexts remain open, including viewers. Browser-driven filtering, checkout drawer, private refresh, bill, offline and live staff views run alongside Playwright context request clients for deterministic API mutations. These calls use each browser's cookie jar. The burst is not 20 simultaneous pointer clicks.

After launch, fixture setup, login, navigations and synthetic member seeding, ingress starts a fresh monotonic clock. Schedule in seconds from that boundary:

- 0 — submit 20 first orders, verify viewer privacy and open ten private tracking screens.
- 45 — kitchen confirmation, mixed member service, reservation replacement, CRM lookup, stamps, analytics and configuration reads, cart changes, availability toggle and menu searches.
- 120 and 180 — preparation and explicit refresh, then five repeat orders on occupied tables.
- 240 — five browser contexts lose their network, show a warning and reconcile on reconnect.
- 360 and 420 — finish tickets, request ten bills and verify visible bill state.
- 540 — ten pairs of independent staff commands race, followed by receipt reads and ten successor visits. Verify the former owners now have viewer status.
- 660 through 901 — continue active staff, table and tracking reconciliation. Run independent database checks after the measured window.

Concurrency counts requests received before earlier responses closed, including overlapping races. The runner verifies actual payment outcomes and balances separately. Timings include local ingress through response close, excluding client rendering and setup. Each method, normalized route and status has a separate first completion and warm nearest-rank distribution in rounded-up milliseconds. First completion is a cold proxy only. Many routes were already touched in setup. Small samples cannot establish habitual tail latency. GET and context are reads. Mutation targets are strictly below 1,000 ms, reads below 500 ms at warm p95. The first item in each group is included in counts. The independent HTTP-only pressure script measures separate offered waves and never contributes sessions to capacity.

Capacity measured 900.993 s with 85 live pages at completion, 20 concurrent order submissions and ten overlapping payment pairs. 6,874 HTTP 200, 45 HTTP 201 and ten expected 409s gave 6,929 responses (7.69/s, 6,919 successful requests). No additional statuses, unexpected aborts, timeouts, retries for failed mutations or unreadable viewer responses were observed. The highest warm success p95 was 76 ms for reads and 96 ms for writes.

Five private pages showed offline warnings then recovered. Across the page observation including setup, context gaps were 15,008/15,021/15,045 ms and tracking gaps 15,007/15,017/15,023 ms (median/p95/max). Visible confirmation arrived 12,900 ms after starting the kitchen batch. Cart add through basket visibility took 277 ms. Context reads alone accounted for 3,707 calls. Five visible staff views accounted for 895 rounds of session, ticket list and summary requests. Fallback is bounded but not free.

PostgreSQL sampled every 250 ms peaked at 12 backends including diagnostics and one lock waiter. Zero deadlocks, ten rollbacks, 704 blocks read and 532,681 hits are database-wide counters including setup and probes. Zero idle transactions at final check. Ten-second system samples showed 2–33% busy CPU and 6,897–9,405 MiB available memory. Runner RSS was 319 MiB initially, ranged from 224 to 484 MiB and finished at 484. Request samples and Playwright responses are retained by the harness. This is not an application heap profile. Profile longer sessions before inferring a leak.

### Endpoint distributions

| Measured API and status | Count | First | p50 | p90 | p95 | p99 | Max warm |
|---|---:|---:|---:|---:|---:|---:|---:|
| POST /api/dine-in/context 200 | 3707 | 16 | 11 | 15 | 18 | 26 | 40 |
| POST /api/dine-in/orders 201 | 45 | 42 | 20 | 95 | 96 | 96 | 96 |
| GET /api/catalog/name 200 | 10 | 43 | 60 | 76 | 76 | 76 | 76 |
| GET /api/dine-in/tracking 200 | 275 | 99 | 6 | 10 | 14 | 104 | 107 |
| GET /api/me 200 | 895 | 4 | 4 | 7 | 9 | 15 | 23 |
| GET /api/admin/dine-in/orders 200 | 895 | 8 | 6 | 9 | 10 | 12 | 30 |
| GET /api/admin/dine-in/orders/summary 200 | 895 | 8 | 7 | 10 | 12 | 15 | 28 |
| POST /api/admin/operations 200 | 107 | 24 | 14 | 15 | 16 | 18 | 22 |
| GET /api/club/session 200 | 8 | 15 | 6 | 9 | 9 | 9 | 9 |
| GET /api/admin/settlement 200 | 32 | 22 | 12 | 14 | 16 | 17 | 17 |
| POST /api/admin/settlement 200 | 20 | 30 | 23 | 27 | 34 | 34 | 34 |
| POST /api/admin/settlement/member 200 | 4 | 14 | 14 | 15 | 15 | 15 | 15 |
| POST /api/club/wallet 200 | 12 | 17 | 12 | 14 | 29 | 29 | 29 |
| GET /api/admin/club/analytics 200 | 2 | 20 | 14 | 14 | 14 | 14 | 14 |
| GET /api/admin/catalog 200 | 2 | 3 | 3 | 3 | 3 | 3 | 3 |
| POST /api/dine-in/session 200 | 10 | 12 | 9 | 14 | 14 | 14 | 14 |
| POST /api/admin/settlement 409 | 10 | 27 | 22 | 35 | 35 | 35 | 35 |

| Separate setup and status | Count | First | p50 | p90 | p95 | p99 | Max warm |
|---|---:|---:|---:|---:|---:|---:|---:|
| POST /api/auth/login 200 | 5 | 91 | 35 | 119 | 119 | 119 | 119 |
| GET /api/me 200 | 15 | 18 | 5 | 72 | 104 | 104 | 104 |
| GET /api/admin/catalog 200 | 5 | 84 | 5 | 97 | 97 | 97 | 97 |
| GET /api/admin/dine-in/orders 200 | 14 | 12 | 9 | 90 | 93 | 93 | 93 |
| GET /api/admin/dine-in/orders/summary 200 | 14 | 12 | 11 | 86 | 98 | 98 | 98 |
| POST /api/dine-in/context 200 | 70 | 104 | 79 | 131 | 139 | 148 | 148 |

### Separate pressure diagnostic

[HTTP pressure](../../tests/e2e/restaurant-pressure.mjs) uses synthetic archive-shaped tickets, ramp waves of 1, 10, 20, 40 and 80, then 40 tracking and eight context bursts at 15 s cadence. Last tracking wave completed at 597.123 s on the isolated schedule. 3,351 tracking and 791 context calls, all 200, no Retry-After. Maximum wave p95 was 146 ms for tracking and 230 ms for context. This diagnostic includes the first call in each wave and reports wave percentiles, never a percentile of percentiles as overall latency.

The earlier concurrent-suite diagnostic returned all 200 but five tracking waves exceeded 500 ms, worst 1,413 ms, with context up to 466 ms. Running the same server paths alone removed the spike. The two builds differed only in the admin loading shell. This is evidence of sensitivity to shared machine load. It cannot identify the exact contending process. No threshold, retry or application timeout was changed.

## Execution paths and database evidence

| Path | Authority, bounded work and checks |
|---|---|
| Menu, QR, cart and checkout | Storefront reads the saved catalog. Only /t/[token] supplies table identity. Context discriminates available, owner and viewer. Scoped Web Locks coordinate cart edits and pending requests. Checkout, lost-order and table tests cover conflicts, price changes and retry. |
| First and later orders, tracking | The server prices saved items under the active assignment, binds the visit and commits before notifying staff. Command replay restores the original result. Private tracking polls until terminal. Recovery, turnover, transaction and pressure fixtures check same-key behavior, rotation, private reads and interruption. |
| Kitchen, tables, settlement, cancellation and History | Session and revision checks guard transitions and the locked bill. Receipt and payment lines preserve allocations. Unpaid closure, cancellation, reversal and successor generation have separate tests. Closed-visit History differs from the ticket archive. |
| Club login, association, wallet and earning | Keyed challenges, revocable sessions, seven competing association cases and two link sources. Checked holds and replacement, frozen versions, spend and optional stamps, release and compensation against PG rows. |
| CRM, campaigns, Overview | Protected, paged reads and immutable publication snapshots. Synthetic recipients and interrupted delivery, controlled all-period queries and cross-device reporting admission exercised independently. |
| Realtime, images, monitoring | Post-commit outbox, per-audience invalidation and authoritative reads. Private object metadata and bounded cleanup tested with substitutes. Event filtering and health are separate from business reconciliation. |

### Plans and contention

The [M08 benchmark](../../tests/integration/report-benchmark.mjs) shadows financial tables inside one disposable transaction and retains populated membership and rewards. It creates 100,000 visits, 200,000 tickets, 400,000 line rows, 98,000 paid visits, regular reversals and 2,000 exceptions. It executes the real Overview statement with EXPLAIN ANALYZE and BUFFERS three times per period, sorting execution times for the median. Block counts come from the final sample.

| Start through 2026-01-01 unless specified | Median ms | Shared hits | Temp blocks written |
|---|---:|---:|---:|
| 2026-01-01 | 312.376 | 360 | 1498 |
| 2025-12-26 | 312.420 | 360 | 1498 |
| 2025-12-03 | 343.453 | 360 | 1498 |
| 2025-08-01 | 345.510 | 360 | 1498 |
| All | 420.314 | 360 | 2693 |
| Empty future day | 399.587 | 360 | 1498 |

The empty date still pays for shared aggregates. Plans mix sequential scans, hash joins, indexed access, windows and sorts. At 8 KiB per block the all-time run writes about 21 MiB of temporary data. Keep user-triggered refresh and admission bounds. Re-profile actual cardinalities before changing memory or indexes. Separate schema checks measured CRM two pages at 10k in 47 ms, audience count plus sample in 18 ms, freeze in 338 ms. Table overview used five statements including transaction and session overhead for both one row and 50.

[Probes](../../tests/e2e/diagnostics.mjs) on the smaller service fixture exercise active assignment, kitchen, tracking, session digest, visit link, wallet, hold expiry, bill sum, payment sum, history sort, CRM, loyalty, mail and image cleanup read shapes. They took 0.008–0.032 ms each with 0–12 shared hits, zero shared reads and no temporary writes. Most tiny relations scan sequentially. The hold and cleanup probes are empty after release. The timings describe representative SELECTs only. Real writes, lock acquisition and settlement commit are measured via the API and rollback fixtures. No speculative index, caching of private reads or database tuning.

The local shared pg pool is capped at five with a 5 s connect deadline and 10 s idle timeout. Separate transaction, reporting and fixture connections contribute to server totals. Neon HTTP and pooled transactions need hosted verification. During report contention, acquisition took 0.71 ms, settlement 18.01 ms and revocation 5.30 ms. Injected statement and checkout deadlines completed at 12,024 and 2,015 ms. Successful next reads, revoked access, failed validation, cancellation, kill, restored acquisition and released locks check usability. Sampling cannot rule out transient waits or prove the absence of every possible leak.

## Commercial reconciliation

The [visit runner](../../tests/e2e/visit.mjs) and [reward checks](../../tests/e2e/rewards.mjs) independently verify saved rows. All amounts are integer millimes. Each row below starts with a separate seeded service. The paid guest run has two orders and one card payment. No part of this matrix is added to the capacity totals.

| Service | Gross | Discount | Tender | Outstanding |
|---|---:|---:|---:|---:|
| Ordinary guest | 23200 | 0 | 23200 | 0 |
| Automatic member | 23200 | 0 | 23200 | 0 |
| Cashier link | 23200 | 0 | 23200 | 0 |
| Birthday, payable extras | 23200 | 6800 | 16400 | 0 |
| Cashier percentage | 23200 | 3480 | 19720 | 0 |
| Round-two tea | 23200 | 4200 | 19000 | 0 |
| Oversized voucher | 23200 | 23200 | 0 | 0 |
| Explicit removal | 23200 | 0 | 23200 | 0 |
| Unpaid | 23200 | 0 | 0 | 23200 |

Full discount created no payment. Unpaid kept outstanding and did not consume a reward. Accounting covered lost acknowledgement, reverse and replay, historical discount and compensation. Seven locked association races and 20 origin/type cases passed. Annual birthday concurrency, duplicate origins, cancellation, competing workers, campaign grant replay and frozen terms use separate integration fixtures. The mixed load creates manual fixture grants and does not send birthday or campaign mail.

**Mixed load.** Checked all 45 returned identities and table mappings against order rows. 40 distinct visits, 35 completed orders, 20 open assignments and 20 closures. The 189,000 gross comprises 84,000 on still-open tickets and 105,000 closed. Closed gross balances to 86,200 tender plus 10,400 discount and 8,400 unpaid. The 16 payments span 16 distinct visits. Two other bills were fully discounted and two were unpaid. Every closed visit reconciled against line subtotals and payments. Ten races each produced one payment and one rejected contender. All ten original owners lost access to the successor and each new browser became owner.

Ten member visits comprised eight automatic and two cashier associations. Two earned spend before configuring stamps. Six replaced reservations. Four redemptions, four stamps, 23,200 member tender, no remaining holds and no extra loyalty rows. Assertions compare member identity, link source, loyalty and financial values by table. No observed viewer disclosure, wrong successor or duplicate accepted result.

## Failure and monitoring matrix

| Failure injected locally | Fresh evidence | Operator signal and response |
|---|---|---|
| Database admission closed, clients terminated, draft transaction killed | Recovery mode refuses connections only in its labelled PG17 container. Redacted context 503, recovery to owner, aborted campaign absent. Schema suite forces rollback at nine order and ten settlement stages. | Compare liveness and protected DB health. Escalate persistent 5xx, idle transactions or failed reads. Preserve the original operation. |
| Order accepted, response lost or browser interrupted | Lost-order and interruption journeys, two-tab races, delayed responses, reload, expired sessions and turnover. Same command after server replacement returns 200 with original identity, changed quantity returns 409. | Checkout and tracking reports cover unexpected exceptions. A missing acknowledgement needs an authoritative ticket check, independently of monitoring. |
| Payment lost or competing | Accounting, schema and reward runs test exact replay, revocation, race losers, payment reversal and compensation. | Unexpected operational errors can report. A 409 is a reason to re-read. Reconcile the receipt and physical tender before a new action. |
| Ably unavailable, missed frame or reconnect | Local SDK transport withheld a committed publication, then delivered the exact event. Five-second disconnected staff polling and one replacement socket passed. Controller tests cover failed renewal after revocation, repeated, stale and delayed invalidations, visibility pause/resume, coalescing, Retry-After and reconnect. | Staff sync indicator, refresh and Orders remain the recovery path. No provider guarantee. A healthy socket alone cannot confirm a ticket. |
| SMTP refused, greeting timeout, temporary or permanent refusal and lost acknowledgement | Local transport and schema fixtures verify pre-send refusal, safe retry, uncertain quarantine, expiry, supersession, single consumption and welcome recovery. Both OTP paths worked at promotional exhaustion. | Watch authentication failure rates and sender blocks without message content. Never automatically resend an uncertain attempt. |
| Worker interrupted, duplicated, expired or cancelled | Competing campaign workers, cancellation, stale leases, frozen audience, birthday uniqueness, expired holds, post-commit retry and image lifecycle tests passed. The mail runner defaults to five claims and handles up to 50 interrupted leases older than ten minutes. | Check oldest queued age, blocked and failed counts and scheduled completion. Inspect stale jobs separately. Cleanup counts exclude the independent background result. |
| Reporting contention, timeout or aborted request | Eight competing admissions rejected, other device and payment available. Timeout and subsequent use verified. Locale and throttling checked in browser. | Investigate report errors separately from cashier latency. Do not raise pool limits as the first response. |
| Session failure and repeated server faults | Revocation, validation, unknown user and authorization boundaries tested. SDK reconstructs events from an allowlist. | Alert on sustained authorization anomalies by route group and on persistent server faults. Review device grants privately. |

[Monitoring](../../lib/monitoring/sdk.ts) disables automatic integrations, breadcrumbs, user info, headers, cookies, bodies, query strings and database text. The [privacy filter](../../lib/monitoring/privacy.ts) reduces route labels and frames. Single error envelopes only, one per label/type per minute per runtime, three-second transport deadline. The SDK is optional. Expected business errors, uncertain external outcomes and job backlogs need separate aggregate observation. Check platform path redaction before using hosted access logs. Never copy raw logs, private links, request payloads, names, email, OTP, authentication, SMTP, database or order secrets into alerts or tickets.

Suggested owner alerts, currently unconfigured: page the shift lead on any unresolved till discrepancy or two consecutive database health failures. Notify technical support for repeated server errors in five minutes, unexpected authorization spikes, polling timestamps that stop advancing, growing mail or image backlog beyond two expected maintenance cycles, and sustained p95 regressions. Send only counts, time bucket, release, status class and route template. Test with local mocks first. Provider delivery, crash persistence, physical tab suspension and field notifications still need owner verification.

## Frontend laboratory

One Chrome process launched by Playwright, desktop 1440×900 and mobile 390×844. Same-origin interception disables normal cache reuse. The first session probe deliberately holds /api/me to measure layout before and after authentication. Before the fix the desktop workspace moved from x=0 to x=224. After the fix x=224 in both frames and the pre-authentication sidebar was absent. The real login route and mobile navigation stay unchanged.

The following paired runs use the original shell and the corrected production build with the same early paint sampling method. TTFB, LCP candidate and ready times are milliseconds. Ready means navigation and the chosen element, sometimes only the main shell. Shifts are cumulative observations through font readiness and two animation frames, not final field CLS. A dash means the observer had no candidate. JS is transferred script KiB. Constrained Arabic QR uses 4× CPU slowdown, 80 ms latency and 600/200 kB/s down/up.

| Page | Ready | TTFB | LCP | Shift before | Shift after | JS |
|---|---:|---:|---:|---:|---:|---:|
| en | 88 | 12 | 56 | 0.0002 | 0.0002 | 241 |
| fr | 83 | 8 | 48 | 0.0003 | 0.0003 | 241 |
| ar | 99 | 10 | 80 | 0.0003 | 0.0003 | 241 |
| QR constrained | 1402 | 84 | 1112 | 0.0018 | 0.0018 | 241 |
| tracking | 106 | 11 | – | 0.0003 | 0.0003 | 179 |
| wallet | 115 | 20 | 64 | 0.0001 | 0.0001 | 199 |
| orders | 79 | 8 | 48 | 0.1549 | 0.0000 | 249 |
| tables | 91 | 19 | 56 | 0.1549 | 0.0447 | 263 |
| history | 121 | 18 | 64 | 0.1549 | 0.0445 | 244 |
| club | 168 | 18 | 128 | 0.1655 | 0.0550 | 276 |

One 79 ms long task occurred on constrained QR. No repeated JS URL within these samples. Script volume peaks on Club. The shared shell and separately loaded screens do not justify speculative import changes. Approximate heap snapshots 10–24 MiB and 26–35 DOM mutation callbacks per navigation are diagnostic only. They cannot establish React render counts, sustained memory retention or real-user INP. The corrected build's cart add through visible basket took 291 ms. Tab click through successful Club response took 49 ms for Customers and 54 ms for Campaigns. Overview including visible report took 333 ms. These include browser automation. Early navigation cancelled several Tables and History reads in the initial lab. The extended probe waits for actual ticket, bill and History responses. In that run, navigation through visible ticket took 154 ms and Tables through visible service tile 152 ms. Opening the active table through a visible settlement line took 55 ms.

## Reproduction and verification

Windows build 26300, i5-14600KF, 20 logical CPUs, 31.85 GiB RAM, Docker Desktop engine 29.10.2 with Linux PostgreSQL 17, Node 26.13.1, npm 12.2.3, Next 16.4.6, local Chrome 159.0.8154.113. Loopback only. Work from a clean Git checkout for Git-dependent checks. Use separate disposable source archives for builds and integration with no .env files, inherited provider credentials or external services. No live sends, hosted load or hosted database changes.

```powershell
npm ci
npx tsc --noEmit
npm run lint
npm test
npm run test:integration:ingress
node --import ./tests/support/next-server-only.mjs --test tests/security-reports.test.mjs tests/dual-remote.test.mjs tests/e2e/operations.test.mjs
npm audit
npm audit --omit=dev
$env:M08_BENCH='1'
$env:CLICKMENU_TEST_CHROME='1'
npm run test:integration:schema
foreach ($suite in 'tracking-recovery','transactions','dine-in-orders','catalog-review','image-lifecycle') {
  npm run "test:integration:$suite"
  if ($LASTEXITCODE) { throw $suite }
}
npm run test:browser:checkout
npm run test:browser:checkout -- --workflows
npm run test:e2e:club
npm run test:e2e:club -- --administration
npm run test:e2e:club -- --administration --campaigns --analytics
npm run test:e2e:visit -- --commercial
npm run test:e2e:visit -- --realtime
npm run test:e2e:visit -- --member=automatic
npm run test:e2e:visit -- --member=cashier
npm run test:e2e:visit -- --member=cashier --disable-after-link
npm run test:e2e:visit -- --member=lookup
npm run test:e2e:visit -- --accounting
npm run test:e2e:visit -- --member=automatic --rewards --race --tabs --catalog
npm run test:e2e:visit -- --member=automatic --rewards --direct
npm run test:e2e:visit -- --member=automatic --rewards --later
npm run test:e2e:visit -- --member=automatic --rewards --remove
npm run test:e2e:visit -- --member=automatic --rewards --voucher --admin-issued --campaign-issued --lost-order
npm run test:e2e:visit -- --member=automatic --rewards --unpaid
npm run test:e2e:visit -- --member=automatic --rewards --voucher --lost-order --interrupt --barriers
npm run test:e2e:smoke
npm run test:e2e:app-health
git diff --check 7a35b4f
```

Build in a fresh archive in a separate shell with non-routable placeholders. Check each exit status before continuing. Run each load mode alone.

```powershell
$env:DATABASE_DRIVER='postgres'
$env:DATABASE_URL_POOLED=$null
$env:DATABASE_URL='postgres://127.0.0.1:5432/clickmenu'
$env:TRUSTED_INGRESS_MODE='vercel'
$env:TRUSTED_CLIENT_IP_HEADER='x-real-ip'
$env:SITE_URL='https://example.invalid'
$env:SECURITY_HEADERS_CSP_MODE='report-only'
$env:NEXT_TELEMETRY_DISABLED='1'
npm run build
npm run test:e2e:visit -- --recovery
npm run test:e2e:visit -- --capacity
npm run test:e2e:visit -- --pressure
```

| Verification | Evidence boundary |
|---|---|
| Install, TypeScript, ESLint, unit, focused tests, build | Passed. npm ci retained lock SHA-256 1c485794fb87d95b78f13effa9a173dd03ebf7137a95bac3f24a555fc0cc38a6. npm blocked the esbuild postinstall and warned about ESLint support. No overrides. 697/697 unit tests with zero skips, 17 focused tests including report enforcement, dual remote and instrumentation. Full and production audit reported zero known vulnerabilities. |
| Database and email | All six integration commands passed on the unchanged domain implementation, including schema, Drizzle, SMTP, association, earning, compensation, 20 reward combinations, annual uniqueness, campaign, analytics, rollback and cleanup. See CLI exception below. |
| Application | Smoke 5/5 and isolated health 1/1. Health exercises only the test health route. Club portal, admin, campaign and reporting passed. Commercial ran independently with Arabic service, keyboard, Firefox and WebKit. Cross-engine workflows 84/84. |
| Service | Every listed visit mode passed. Portal, accounting and individual visits were measured before the desktop shell correction. The commercial and campaign/analytics suites also passed on the corrected shell. Financial checks use database rows. |
| Checkout | Initial run 541/542. See F2 above. 30/30 unchanged focused repetitions passed using `npm run test:browser:checkout -- '--grep=F2 review concurrent edits' --repeat-each=30`. Final unchanged suite on the corrected shell passed 542/542 in 15.2 minutes. |
| Unverified | Physical devices, live providers, real mail, hosted backups, billing headroom, hosted traffic, external alerts and remote security acceptance. No production action or M09-C was attempted. |

## Installation and recovery

Use a clean checkout without local environment files and an isolated shell. Never copy secrets from a working installation. Start Docker, install Node 26 and Chrome, and provide OpenSSL and the Playwright browsers. Use a fresh local PG17 container bound to loopback. Before the CLI verify the disposable container, address, mapped port, role and empty public schema. Set DATABASE_DRIVER to postgres, DATABASE_URL to its temporary direct URL and remove DATABASE_URL_POOLED. Keep providers disabled. Run `npm run db:migrate`, `npm run admin:password` in a private interactive terminal, then repeat migration. In this run the interactive CLI created exactly one credential and an initialized audit event. Reapply retained eight rows. The schema runner's Linux-only interactive step was skipped on Windows and covered separately this way.

Compare public.__drizzle_migrations in order with these SHA-256 values computed over LF SQL. The entire drizzle Git tree is `c98d83b48a7b32c2053ad6fabc9249f8359f5339`. The guarded schema suite tested populated upgrades, preservation of allocations, payments, triggers and awards, repeat execution, failure rollback, unrelated schemas, inconsistent ledgers and generation drift.

```text
20261218191950_commercial_baseline 87a7bfc0f5cf23d5233e3c4d8f096f3f5dceabfead90ec9b84c7d10b96aac9bc
20261224204816_member_foundation a3095366b5c6ece3d1ca78fba329eea28477d4b36127c8c4296d55c74163fa46
20261225092600_visit_members 2ddd9e583b741ae2817b83a1497f116a36de37bd6f4d127b8c419a501403d0a4
20261225184611_settlement_loyalty 8bdc4a090707b9fae3836f0d3da9c33dc0cb4b05ec60acb7c2c7c0753113d8ab
20261226103822_rewards 6308b28072c7df631c3e1afc63af61304739d6510d6acae69af86895c9a402e5
20261226104952_reward_targets b66f840675738a63cb80d4084b90a67cbdc3de99ad4b98dfef495a45e6242185
20261226153705_club_administration 6639605383644ecd37b6a470715d89d12b043a958fb4dd16acfa53c544987964
20261226210212_communications eb4182e63b0755a8983fff837937b658d9a0af2fab49ea3b72b93c0abb1a5a5e
```

Service runners create their own administrator and seed an open test catalog, separate from the CLI database. They verify saved availability, table entry, orders, kitchen, settlement, History, Club and successor ownership. The same-build restart took 1,789 ms through replay, mismatch refusal and ownership check. For compatible rollback we saved the original production bundle before rebuilding, then directed only the replacement server in an isolated copy to that prior bundle. Confirmed distinct build IDs. The same eight migrations, keys, origin and accepted command survived. The replay and rejection sequence took 1,950 ms. No application downgrade across schema versions was attempted.

In [recovery mode](../../tests/e2e/rehearsal.mjs) the Docker label, loopback host and PG major are checked. Quiesce test clients, inventory counts and sorted row fingerprints, pg_dump in custom format, create a different local database and pg_restore with exit-on-error. Compare 20 relations independently and assert eight migrations, one open visit and 23,200 tender. The corrected build took 212 ms to dump, 1,638 ms to create and restore, and 477 ms to verify. The synthetic sample contains 30 tables, catalog and settings, 11 visits and orders, 10 settlements and links, six payments, six loyalty entries, 12 issued rewards, four redemption events, one campaign, 13 mail records and 44 command receipts. The sent row is synthetic. No mail left the machine.

These row checks detect accidental drift in this fixture. They do not cover all relations, object bytes, hosted secrets, point-in-time recovery, full production size or restore cutover. Use [recovery boundaries](../DEPLOYMENT_AND_RUNBOOK.md#recovery-boundary). Old read-only clients that tolerate additive columns may still read existing records. Writers lacking the current visit, reward or compensation invariants are incompatible. Pause writers and workers, reconcile commands, confirm exact schema and business compatibility, prefer forward correction when uncertain, and preserve the current ledger and new sales.

## Deployment and owner gates

**Commercial stop.** Read-only metadata tied the main revision to a READY Vercel production deployment in cdg1 and its team to Hobby. [Vercel terms](https://vercel.com/legal/terms) restrict Hobby to personal or non-commercial use. Keep restaurant sales off this setup. The owner must establish eligible commercial hosting and approve any cost separately. No plan was changed. No live endpoint was exercised. A GitHub main SHA lookup returned no Actions runs. PR checks and Vercel status are different signals.

Public limits checked on 27 December 2026 are planning inputs. Except for the team and GitLab observations, account-specific entitlements, remaining capacity, region, data handling, support and spending controls are unverified. Confirm current terms before sale.

| Dependency | Evidence and decision |
|---|---|
| Vercel | [Hobby cron](https://vercel.com/docs/cron-jobs/usage-and-pricing) allows daily frequency with hour-level precision. The repository schedules one UTC midnight GET for image cleanup. Its after-response work and the protected communications route require separate execution evidence. Check actual registrations, runtimes, bandwidth and job completion before promising delivery times. |
| Neon | [Free pricing](https://neon.com/pricing) lists 100 CU-hours, 1 GB storage and 5 GB egress per project. Even 0.25 CU continuously for 30 days would consume 180 CU-hours. [Pooling](https://neon.com/docs/connect/connection-pooling) supports up to 10,000 client connections, with fewer active transactions. Confirm plan, caps, region, cold resume, history window, backup export, restore and commercial terms separately. |
| Ably | [Free](https://ably.com/docs/platform/pricing) is positioned for evaluation with 500 monthly active users. [Limits](https://ably.com/docs/platform/pricing/limits) include 500 concurrent connections on that package. Check actual package, identities and connection churn. [Trial terms](https://ably.com/terms-v2) give no SLA. Retain polling until commercial rights, quotas and failure recovery are confirmed. |
| Gmail | [Personal Gmail](https://support.google.com/mail/answer/22839?hl=en) may interrupt above 500 messages/day. The application partitions 400 OTP, 50 welcome and 40 other attempts with at most 25 bulk in the latter, using fixed windows. A provider may count differently. Confirm account type, app-password eligibility, [sender requirements](https://support.google.com/a/answer/81126?hl=en), legal consent and unsubscribe. Keep real delivery disabled. |
| Sentry | [Developer pricing](https://sentry.io/pricing/) lists 5,000 errors. Verify actual retention, volume, redaction and notification recipients. Throttled delivery is incomplete by design. No synthetic external event was sent. |
| Storage | Private S3-compatible object reads, storage, cleanup operations and transfer each need pricing and a hard spending boundary. The repository identifies no guaranteed free host. For comparison only, [R2 Standard](https://developers.cloudflare.com/r2/pricing/) lists 10 GB-month free and free Internet egress. Do not assume this bucket uses R2. |
| CI | [GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions) varies by visibility, plan, runner and artifacts. Use ordinary PR jobs and check billing controls. GitLab group showed 12/400 shared minutes left and 1.50/24 trial credits consumed. Reserve for a single incremental web run, compare the exact SHA first and stop at included limits. Trial availability is temporary. |

### Owner checklist

1. Inspect both draft heads, Actions, Preview, GitLab reports and independent review on explicit continuation. Treat findings by evidence. The M09-A comparison had 47 Semgrep findings and zero secret detections. A passing job alone cannot clear them.
2. Complete M09-A owner/device review, including physical QR scans, real kitchen visibility, the cashier handoff, shared Wi-Fi and Arabic input. Practise [paper service and till reconciliation](../DEPLOYMENT_AND_RUNBOOK.md#m09-b-service-incident-card).
3. Obtain commercial eligibility, provider budgets and protected account access. Separately authorize hosted configuration, privacy, alerts, scheduled execution, regional latency and recovery validation. Set acceptable data loss and recovery time with the restaurant. Never replace hosted data with the lab fixture.
4. Keep D5 pending. M09-C is a subsequent comprehensive security acceptance milestone requiring distinct authorization. Only the owner can merge. Release, intake, association, notifications and campaigns require separate decisions.
