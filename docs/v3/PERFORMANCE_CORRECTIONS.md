# PERF-01A corrective measurements

## Impact inventory before reruns

Base 5af0997, same production application as 97c6d43. Checked the previous runner, saved baseline configs, archive and preload condition in tests/e2e/run-visit.mjs. Commands below abbreviate npm run perf:baseline --. A means direct probe exposure, B possible contention, C independent, D derived and E uncertain. Original traces measured acquisition duration but did not identify queue admission. Waiting is unknown for every probed row. No evidence that any particular historical request changed owners.

| Family and reproduction | Class | Probe / driver counts / added delay | Fixture, decision and use |
|---|---|---|---|
| --probe --iterations=30, also --member, follow-ups and recorded checkout | A | yes / yes / zero | Production new tables, staff tab. Repeat first, warm, waterfall, pool, routes and confirmation. Retain recordings only for appearance |
| --probe --cycles=10 | A | yes / yes / zero | Same Club fixture, repeat directory, profiles, periods, startup, Tables, Orders and session overlap |
| --matrix --iterations=3 --cycles=0 with and without --member | A | yes / yes / 0…100 | Repeat timer sensitivity with original Windows scheduling |
| Deadline variant of matrix plus operations and reward scripts | A | yes / yes / 0…100 | Repeat temporary controlled delay, member and guest, reward reservation and order, operations and settlement. Invalid earlier reward browser observation stays excluded |
| --probe --concurrency=5 --iterations=5 | B | yes / yes / zero | Repeat production guest burst and add forced one-client contention |
| --idle=300 --probe --cycles=0 --iterations=1, also --development --realtime | B | yes / yes / zero | Repeat both empty boards and add matched production simulation |
| --development --iterations=3 --cycles=0 with --realtime variants | C | no / no / provider only | Saved configs show no driver preload. Repeat with probe for synchronization costs, including disabled, healthy, suppressed, lag and failure |
| --iterations=30 --cycles=0 | C | no / no / zero | Unprobed browser control, repeat for overhead alongside original and corrected |
| React --profile, --cycles=50 memory and route delivery | C | no / no / zero | No preload in profiling and memory configs or ordinary recovery routes. Retain React, heap, bundle and browser evidence. Refresh delivery samples incidental to probed runs |
| M08 SQL plans, schema, recovery, pressure, capacity, checkout and ordinary commercial suites | C | no / no / zero | Separate fixtures. No perf profile means no preload even under contention. Retain SQL growth, 900.99 s M09-B, synchronized waves, financial audit, 553 checkout and 93 cross-engine. Connection pressure there cannot trigger this wrapper |
| Waterfall shares, amplification, priority, idle forecasts | D | inherited | Recompute from fresh samples. No new hosted inference |

No remaining uncertain family contributes quantitative evidence. Queueing is inapplicable to the probe for C. The original archive is historical, including its sections 17 and 18.

## Two confirmed findings

1. [Queued ownership](https://github.com/MA-Hosni/ClickMenu/pull/118#discussion_r5114300763) is a measurement defect. With Node 26.13.1, pg 8.23.1 and pg-pool 3.14.0, connect stores PendingItem callbacks in the pending queue when full. Release calls _pulseQueue, which shifts the waiter and can invoke its callback on the releasing stack. Both pool.query interfaces use callback checkout internally. A direct connect callback also inherits that context. Awaiting a connect Promise resumes the awaiting context, which explains why transaction ownership can still look correct. Query completion callbacks can arrive from a reused socket. Previously the nested query read the ambient store again, losing both owner and delay.
2. [Transport distinction](https://github.com/MA-Hosni/ClickMenu/pull/118#pullrequestreview-6580683124) is a documentation error. Only local pg uses both application pools for the two paths. Neon ordinary queries use HTTP, transactions a dedicated pool. See the [corrected diagram](PERFORMANCE_ROADMAP.md#database-transport-by-runtime). This supersedes the transport wording in original archive sections 17 and 18. Operational readiness already distinguished HTTP. Stage 1 PR prose made no two-pool assertion.

## Reproduction and trace contract

Run node --test tests/perf/driver.test.mjs and node tests/perf/driver.test.mjs --postgres. The latter provisions a labeled loopback PostgreSQL 17 container and checks its version. In a disposable copy run the same harness with the driver from 5af0997 for the negative control. The first eight tests failed on the old driver in both modes. The final ten pass in both. Four release cases use an explicit barrier and waitingCount = 1 before release. The timer spy checks exact delay identity separately from elapsed time.

| Holder / waiter delay | Release | Before | After |
|---|---|---|---|
| 0 / 15 | holder | holder got the query, no delay | waiter alone, 15 once |
| 5 / 15 | outside | neither trace, no delay | waiter alone, 15 once |
| 15 / 0 | third request at 15 | third received query and delay | waiter alone, no delay |
| 5 / 15 | holder | holder received query and 5 | waiter alone, 15 once |

[Probe](../../tests/perf/driver.mjs) restores the captured store, including absence, only at callback invocation. Node's run restores the previous store on return or throw. Receiver, arguments and release callback pass through. Only pool.connect and client.query are observed. Pool.query delegates to both. One ESM preload per child, no extra wrapper around pool.query. Client reuse, both pool.query interfaces, direct calls, immediate and timer continuations, BEGIN/COMMIT, rejected and callback errors, ended pool, aborted request, untraced waiter and distinct row counts across 24 queued requests have [regression coverage](../../tests/perf/driver.test.mjs). The controlled transport replaces socket behavior only in the isolated test process.

Close is the snapshot boundary. Acquisition runs from connect entry through client handoff and can include establishment. Native query time ends at driver completion. Injected delay affects only query completion. Rejected Promises previously left incomplete samples. Now errors are flagged without error content and unfinished spans at close are explicitly pending. A later completion cannot rewrite a response or start a new recorded span for it. Post-close dispatch is outside this measurement. No SQL text, parameters or request query strings are written. Browser status and server close are different observations. Replaced Tables reads remain counted cancellations. Some simulated development /me requests closed early on the server. Never use an aborted or pending span as a completed query timing.

## Corrected checkout

Same host and production fixture. First order and two warmups excluded. Separate 30-order series, two-frame display proxy. Means of disjoint intervals sum to mean confirmation before rounding. Server, pool and driver medians are nested. All times in ms.

| Metric | Guest | Member |
|---|---:|---:|
| First | 55.3 | 63.7 |
| Warm median / mean | 38.70 / 42.35 | 46.70 / 46.91 |
| p75 / maximum | 45.70 / 72.20 | 47.40 / 54.70 |
| Busy DOM median | 2.2 | 2.4 |
| Preparation mean and share | 7.880 (18.61%) | 7.833 (16.70%) |
| HTTP mean and share | 21.400 (50.53%) | 24.747 (52.76%) |
| Receipt DOM mean and share | 3.350 (7.91%) | 3.353 (7.15%) |
| Presentation mean and share | 9.723 (22.96%) | 10.973 (23.39%) |
| Server median | 18.186 | 21.938 |
| Acquisition sum median | 0.053 | 0.052 |
| Native driver sum median | 14.820 | 18.448 |
| Driver calls median | 22 | 28 |
| Independent follow-up median / max | 47.00 / 82.30 | 54.15 / 189.70 |

Each primary series had 29 ordinary counts and one extra rate-limit deletion. No saturated acquisition in either. Counts include transaction commands. Additional member checks and visit work remain visible. Original 38.95 / 46.50 follow-ups moved by +8.05 / +7.65. Browser elapsed measurements were independent observations but the driver can influence workload timing. Shared workstation activity, including overlapping disposable runs, makes these differences unsuitable as estimates of fix cost.

Separate --iterations=100 runs yielded the following warm distributions. These empirical p95 values describe this workstation only. No p99 estimate. Each series had 100 COMMIT samples, no saturated order checkout and one extra driver call on one request.

| Identity | First | Median | Mean | p75 | p95 | Maximum | Median server / native / acquisition |
|---|---:|---:|---:|---:|---:|---:|---|
| Guest | 54.6 | 47.0 | 47.94 | 47.2 | 54.7 | 70.9 | 21.53 / 18.83 / .040 |
| Member | 55.6 | 46.75 | 47.90 | 47.3 | 54.7 | 55.4 | 25.02 / 21.92 / .039 |

## Driver delay and operations

Each cell below is the median of five warm executions. Repeat the original deadline experiment in a temporary probe using the [Stage 1 recipe](PERFORMANCE_BASELINE.md#controlled-follow-up), then repeat each level five times in the same fixture. Keep the first observation separately. REST sequences reuse the authenticated staff request context, ticket revision and bill revision after each guest order. Reward fixture uses two warmups and 30 independent synthetic awards and tables. All 32 orders returned 201 and reconciled to 134,400 gross. HTTP reward timing excludes browser interaction. The earlier invalid reward UI series supplies no estimate.

| Path | Native | +5 | +15 | +30 | +50 | +100 |
|---|---:|---:|---:|---:|---:|---:|
| Guest frames | 45.8 | 163.9 | 379.7 | 721.2 | 1163.2 | 2263.0 |
| Member frames | 46.8 | 196.2 | 471.8 | 904.6 | 1471.4 | 2871.1 |
| Reward submission | 32 | 187 | 473 | 918 | 1493 | 2950 |
| Reward hold | 20 | 106 | 265 | 509 | 827 | 1627 |

| +50 path | Stage 1 single | First repeat | New median | Calls median |
|---|---:|---:|---:|---:|
| Guest | 1156 | 1163 | 1163.2 | 22 |
| Member | 1463 | 1471 | 1471.4 | 28 |
| Reward | 1495 | 1491 | 1493 | 29 |
| List / summary | 163 / 208 | 169 / 212 | 165 / 209 | 3 / 4 |
| Profile | 879 | 895 | 890 | 17 |
| Overview | 875 | 884 | 884 | 17 |
| Confirm | 1232 | 1246 | 1236 | 24 |
| Quote | 1183 | 1184 | 1185 | 23 |
| Settlement | 1854 | 1860 | 1860 | 36 |
| History | 311 | 312 | 314 | 6 |

The original timer mode also ran three per level. Guest medians were 38.6, 371.8, 687.9, 962.8, 1395.4 and 2413.6. Member medians were 46.5, 446.8, 846.6, 1221.7, 1737.8 and 3045.8. Windows delivered about 60 ms at nominal 50 and 29.5 at nominal 15. The deadline variant uses CPU and isolates this timer effect. All 11,591 query samples on nonzero-delay requests across the five sweeps showed an added interval, including background traffic. Delay identity and exactly-once execution are tested separately. Before/after context calls at +100 were 7/14 guest and 8/15 member. The corrective archive includes per-cell range, variation, HTTP or frame latency, acquisition, native and extra time and query totals. Do not project these local waits to Neon.

## Administration, synchronization and idle

Ten returns to Overview took 180.5 median. The prior report was absent 172.8. Fifteen analytics calls closed in 14.39 median. The 150 ms scheduling rule is unchanged. Directory took 30.4 across ten switches. Profile then reopen took 42.7 and 31.3 with 17 calls each. Today, yesterday, week and month reached useful frames at 189.1, 184.9, 176.6 and 177.4. Tables began two reads 9.25 ms apart. The first was cancelled and replaced with a successful read. The probe explicitly marked its unfinished query. This is a startup race, not a guaranteed number of cancellations.

Development delivery reruns used --development --probe --iterations=3 --cycles=0 and the original simulated transport flags. Customer medians exclude first and two warmups. Staff lag is response event to visible ticket, six observations where paired. Poll recovery is first observation only.

| Scenario | Customer | Staff | Stage 1 staff |
|---|---:|---:|---:|
| Off | 63.7 | 2719 | 2835 |
| Healthy | 63.4 | 59.8 | 49.8 |
| Safety suppressed | 66.3 | 58.8 | 48.9 |
| 100 ms | 145.7 | 175.5 | 179 |
| 300 ms | 63.5 | 353.8 | 348 |
| 1000 ms | 79.6 | 1058.3 | 1048 |
| HTTP 503 | 76.3 | 7771 | 7865 |

Each successful simulated series had six outbox inserts and six delivered events, followed by 18 staff reads and 48 driver calls. Session check (1) preceded list and summary (3 and 4). The enabled order median was 23 versus 22 disabled. The synchronous insert is visible. Lease, delivery and completion after close are outside the query snapshot. In the 503 case six inserts produced five observed publish attempts before teardown, no events. No claim about eventual retries. The slow customer observations in the 100 ms case did not scale with provider lag. Actual Ably latency remains unknown.

In a separate controlled overlap a list request was held across the next accepted invalidation. Releasing it exposed both new tickets and triggered one trailing read. Four delivered events produced four groups of three requests even though two updates appeared together. This confirms potential consolidation, without proving that each follow-up can safely be removed.

| Empty board, 300 s | Session / list / summary | HTTP / driver | Per minute HTTP / driver |
|---|---:|---:|---:|
| Production off, original start | 59 / 60 / 60 | 179 / 419 | 35.8 / 83.8 |
| Development connected, original start | 30 / 31 / 31 | 92 / 216 | 18.4 / 43.2 |
| Production connected, original start | 29 / 29 / 29 | 87 / 203 | 17.4 / 40.6 |
| Production off, matched | 60 / 60 / 60 | 180 / 420 | 36 / 84 |
| Production connected, matched | 30 / 30 / 30 | 90 / 210 | 18 / 42 |

For the matched pair the temporary runner retained one visible desktop Orders tab, same Chrome, fixture, login and Next build. It enabled the existing local socket fixture and redirected the production publisher via a loopback-only fetch preload. It collected another 12 seconds and selected seconds 10 through 310 from readiness, excluding setup. Intervals overlap the original windows. One connected staff page versus none subscribed when off. Exact physical database connection counts were not sampled. No other browser API activity, failed reads or short duplicate bursts in those matched windows. Median list spacing 5.026 versus 10.042 seconds. With the same empty-board cost multiply by visible tabs, e.g. five tabs project 180/420 versus 90/210 per minute. Visibility, new events, occupied lists and renewals change demand.

## Overhead and forced contention

Two runs per mode in forward then reverse order. For each run use 10 warmup and 100 measured waves on PostgreSQL 17. Hold a single client outside any trace, enqueue four request events on an HTTP Server with distinct normalized paths, assert waitingCount = 4, release and return one through four rows using generate_series. Close each response after release. Use performance.now around connect, query, response and synchronous append. This isolates the callback path without browser or socket transfer. Each run executes 400 known queries.

| Mode | Owned across two runs | Requests/s by run | Admission to handoff median | Query median | Through close median | Append median |
|---|---:|---|---|---|---|---|
| Off | unobserved | 1879 / 1557 | .703 / .859 | .441 / .533 | 1.192 / 1.463 | — |
| Original | 0/800 | 1580 / 1507 | .880 / .899 | .472 / .462 | 1.575 / 1.622 | .153 / .155 |
| Corrected | 800/800 | 1606 / 1530 | .875 / .868 | .447 / .466 | 1.592 / 1.626 | .151 / .154 |

The original missed every query in this deliberately forced untraced-release case. That fraction cannot be assigned to historical mixed traffic. Average throughput was about 1.6% higher corrected than original, within run variation, and 8.7% lower than off. Both instrumented modes pay synchronous file costs. Trace duration ends before append. Two runs cannot bound overhead under different I/O.

Production guest controls (30 warm per mode) returned 50.25 ms unprobed, 54.05 original, 38.70 corrected. Median HTTP 28.40 / 29.55 / 18.90. Server 28.56 / 18.19 and driver 24.97 / 14.82 for original / corrected. Both 22 calls, median checkout sums .062 / .053. Unprobed server spans unavailable by design. The original series reached 323.2 ms. Different background work and timer alignment preclude causal speedup claims.

Five concurrent guest submissions measured 46.4 / 54.1 / 49.5 ms median off / original / corrected. Original recorded 111 calls and five commits, corrected 110 calls and five commits. Each corrected order had 22 calls and no saturated admission. A five-way burst did not reproduce the forced one-client loss. The unprobed control has no driver count.

## Revised register

Deltas are signed ms unless stated. No severity or stage changed. High confidence applies to observed local behavior only. The earlier driver attribution was vulnerable on queued callbacks. No direct proof of an original misassignment exists for these application comparisons.

| Finding | Stage 1 → corrected | Change | Disposition and priority |
|---|---|---|---|
| 001 | Guest 38.60 → 38.70, member 47 → 46.70 | +0.10 (+0.26%), −0.30 (−0.64%) | Confirmed with revised measurements. P1 C. High sensitivity confidence. Counts unchanged at 22/28 |
| 002 | Overview 188.8 → 180.5, absence 175.1 → 172.8 | −8.3 (−4.4%), −2.3 (−1.3%) | Confirmed with revised measurements. P1 B. High. DOM evidence independent of ownership |
| 003 | Reopen 31.7 → 31.3, 17 → 17 calls | −0.4 (−1.3%), 0 | Confirmed with revised measurements. P2 B. High for repeat read, limited timing sample |
| 004 | Tables starts about 17 → 9.25 apart | about −7.75 (−46%) | Confirmed with revised measurements. P2 B/D. High for overlap, interval is race dependent |
| 005 | Off 179/419 → 179/419, dev 92/216 → 92/216 | 0 (0%) | Confirmed unchanged cadence. P2 D. High locally. Trailing work confirmed, safe removal remains a hypothesis |
| 006 | Empty 100k SQL 271.121 retained | no new sample | Confirmed unchanged independent plan. P2 B/C. High for fixture, hosted growth unknown |
| 007 | Development / production decoded JS 5.42 / 0.80 MB retained | no new sample | Partially supported observation B/E. Browser bytes independent. Bootstrap CPU attribution unresolved |

Keep B first for lifecycle, exact-key reuse and authorization boundaries. C then tackles serialized acceptance and settlement. D needs a known commit boundary to coalesce refreshes safely. E requires separately authorized hosted and physical-device acceptance.

## Verification and limits

- Clean isolated npm ci, 691 packages, npm ls depth zero, unchanged lockfile. Existing ESLint deprecation and esbuild install-script warning retained. Both audits zero. TypeScript, ESLint, 787/787 unit (56 suites, zero skipped), 26/26 focused performance and security tests within that count, 10/10 real contention cases separately. PostgreSQL transaction 5 and dine-in 37 passed. Production build and standalone private map check passed.
- Initial build without runtime configuration failed during page collection. Rebuilt using CI loopback configuration. Controlled client initially warned about ref on an unconnected socket. The fixture now stubs that socket operation. First held-read experiment waited for the intentionally blocked request during intermediate drain. In the disposable experiment only, defer that list drain until release, then require full completion and three visible tickets. No product timeout or acceptance change.
- Browser runs used headless Chrome and local disposable services. No production source, ordinary checkout, shared runner, dependency, security, migration, CI or skill changes. The only preload is conditional on the performance profile. Retain 553/553 ordinary checkout and 93/93 cross-engine from Stage 1. The sustained 6,936-request restaurant workload and pressure runs never loaded this probe. Retain 45 orders, 40 visits, ten conflict pairs and 189,000 = 84,000 open + 86,200 tender + 10,400 discount + 8,400 unpaid. No new sustained or hosted test.
- Temporary scripts for controlled deadlines, reward API, staff operations, held reconciliation, matched production delivery and overhead were isolated from the committed runner. Multiple fixtures shared the workstation. Timing changes do not establish a performance improvement. No actual provider, exact paint, remote tail latency, full browser reward waterfall, provider-side pool or long-term memory conclusion. This is measurement correction only.
