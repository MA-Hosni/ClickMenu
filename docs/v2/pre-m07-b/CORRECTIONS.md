# Batch B review corrections

**Historical evidence.** Independently accepted and merged through [#82](https://github.com/MA-Hosni/ClickMenu/pull/82) at 764eeefa9692d136662fc78ebbf256e09e1d32a6, including the two local stress exceptions and final accounting correction. The earlier review instructions below are superseded by the [current inventory](../m06-g5/ACCEPTANCE.md#current-inventory).

[Draft PR #82](https://github.com/MA-Hosni/ClickMenu/pull/82) · [Independent review](https://github.com/MA-Hosni/ClickMenu/pull/82#pullrequestreview-6423073475) · [Original evidence and 11 screenshots](README.md)

The reviewed head was `189ae56ee9ad170e8367d37ac61c8c1d66782e8e`. The corrected application and measurement runners are at `c727efc524e0783a2c71120601f51b53e436cedd`. Only this PR branch was used. No hosted testing, owner service changes, paid capacity, schema changes, release acceptance or merge.

## B-01 · Explicit terminal checks

Before production edits, a deterministic clock drove the actual watcher through an authorized terminal status, manual 503 and the first five-second deadline (zero jitter). The original observation and sync time survived but the warning went from temporary to absent without a third read. Completed, rejected and cancelled all reproduced. The card would say “Current status”. On a nonterminal 503, focus after three seconds followed by hide/show produced three total reads before the first five-second deadline instead of one. Only server cooldowns had been retained across lifecycle events.

The correction distinguishes a failed explicit terminal check from periodic tracking. One retry is eligible after the later of backoff and any server cooldown. A second failure retains the previous observation and time and switches to localized manual recovery. A second cooldown has a timer only to enable manual refresh. It cannot certify the old status. Hidden/offline pages pause, interruption cancels pending reads and a disposed scope cannot commit. Nonterminal automatic triggers respect the temporary backoff deadline. A deliberate check may supersede local backoff, never Retry-After. A definitive denial still clears the observation and matching saved recovery token.

[Seven clock-driven watcher tests](../../../tests/features/orders/watch-tracking.test.mjs) include all terminal statuses, a second 429, exact cooldown boundaries, pause/restore, retirement, 404 and continued nonterminal polling. The [browser workflow](../../../tests/browser/checkout-recovery.spec.mjs) checks Enter and Space, unchanged last-check text, disabled cooldown, authorized recovery and ten minutes with no further reads. During development WebKit exposed an early clock freeze before hydration. The test now waits for the authoritative terminal render before freezing time.

## B-02 · Mixed-build PostgreSQL counters

The [PostgreSQL regression](../../../tests/integration/dine-in-orders-postgres.mjs) freezes the original hash input and ten-minute start and alternates real store hits with the current limiter on one synthetic trusted subject. This exercises the differing policy inputs without running two web servers. At minute two, old/new/old/new returned **1, 1, 1, 1** before the correction. The single-row upsert resets count on every start mismatch. The corrected result is **1, 1, 2, 2**. The 481st minute request returns 429 with a 60-second wait. The old count reaches 601 independently, above its 600 ceiling. The minute reset and matching starts at the next ten-minute boundary do not merge counts.

- **Selected** a constant internal minute namespace for aggregate tracking only. At most one additional hashed row per trusted IP for this transition. Neither the subject nor the window start creates an unbounded series of per-request keys. QR context already used one-minute windows. Invalid, fingerprint, identity, authentication, mutation and settlement policies stay unchanged.
- A shared ten-minute window with 600 admissions cannot serve the reference tracking load. A larger ten-minute allowance would enlarge the possible burst, change the measured reset contract and let a newer fleet exhaust the old fleet's budget. Reverting to a one-minute window on the original row recreates the reset defect.
- Routing isolation alone would require proof that no old request or alternate deployment can reach the same store. Local checks cannot establish that guarantee. The selected fix does not depend on that guarantee to preserve each build’s counter.

Overlap still exposes **two independent budgets**. With one pre-B and one corrected fleet, up to 600 + 10 × 480 = 5,400 aggregate admissions per aligned ten minutes are possible before secondary checks. A fixed-window boundary can admit bursts on both sides. The earlier draft and pre-B must not be paired because they still conflict. An earlier one-minute draft and the corrected build would each have their own 480/minute budget. Drain outgoing traffic, including direct URLs. Old counts remain effective for their own fixed window, and unused rows older than 24 hours by window start are eligible for sampled removal. A rollback may throttle clients still requesting every 15 seconds. See the [operator instructions](../../DEPLOYMENT_AND_RUNBOOK.md#tracking-counter-transition-and-rollback).

## B-03 through B-05

- [Cancellation tests](../../../tests/e2e/restaurant-pressure.test.mjs) use an ephemeral loopback HTTP server. Abort before tracking headers and during a partial context body rejects both operations and closes the responses. Interrupting a scheduled wait initiates zero requests. Seeding checks the same signal, and a failed wave aborts siblings. An isolated production runner interruption injected SIGINT through the Node event handler after the first tracking probe. It exited 1, reported interruption, emitted no success, and the before/after container ID sets matched. The existing cleanup targets the owned application process tree and uniquely labeled disposable container.
- The register and plan now record A1 as accepted through #81 at b3854bc and direct the next review to Batch B. The live handoff links these corrections.
- The capacity runner checks absolute PATH entries for openssl.exe on Windows or openssl on Unix, then tries C:/Program Files/Git/usr/bin/openssl.exe on Windows. A missing executable reports the prerequisite. Certificate arguments stay separate through execFile. No installs or shell interpolation. Windows was exercised locally. Linux capacity mode was not run.

## Performance method

Run the [original local production setup](README.md#reproduce-locally) in a clean worktree. Run `npm run test:e2e:visit -- --pressure` twice sequentially and `npm run test:e2e:visit -- --capacity` once afterward. Each command creates a new loopback server and PostgreSQL 17 container. The pressure runner uses the same single available QR, 80 distinct private capabilities and synthetic IP composition as the original. The distributed rehearsal uses the original 30-table protocol. No competing project suites during the three measurements. Owner applications were left running. No attribution to background processes or hosted performance.

[All synchronized waves](pressure.md) include the initial scale probes. Grouping is per endpoint and HTTP status/Retry-After. Times use rounded milliseconds through body consumption, first completion in that group and nearest-rank p50/p95/max over **all** samples in the wave. Initial route probes show cold behavior separately. The restaurant runner retains its ingress-to-close timings and excludes the first completion per operation and outcome from warmed percentiles. These are different measurement boundaries. Keep the [historical 767 ms hot-table miss and earlier contention diagnostics](README.md#final-pressure-run) in the record.

### Two sequences on the corrected build

| Sequence | Endpoint | 80-client waves | HTTP 200 | 429 | Wave p95 range (ms) | Worst max (ms) |
|---|---|---:|---:|---:|---:|---:|
| A | Single-table context | 8 | 640 | 0 | 189–200 | 211 |
| A | Tracking | 40 | 3,200 | 0 | 120–159 | 160 |
| B | Single-table context | 8 | 640 | 0 | 187–206 | 220 |
| B | Tracking | 40 | 3,200 | 0 | 121–568 | 570 |

All 604 additional scale-probe reads succeeded across both sequences. No rejections or missing waves. Host free memory at the start of each sequence was 15,114,540 and 15,144,792 KiB respectively. Windows, Core i5-14600KF, 20 logical processors and about 32 GiB host RAM, local Docker and PostgreSQL 17.12. No attempt to stop other applications. No claim of exclusive host CPU or disk use.

**The 767 ms context outlier did not repeat. One tracking wave failed the strict latency target.** In B wave 13, first/p50/p95/max were 420/492/568/570 ms. Adjacent first responses were 103 and 122 ms, p95 130 and 152 ms. A large part of the delay preceded the first completion. Private tracking never locks a table, and context waves had finished at 119 s. This excludes the hot seat as a direct dependency of the 192 s wave. No rejected-response times are mixed into success latencies.

### Corrected restaurant rehearsal

Full [900-second protocol](README.md#restaurant-protocol) after both sequences, with a fresh isolated production server and database. One common trusted IP, 30 tables, 80 Chrome customer contexts plus five actual staff contexts. API commands use the associated Playwright request clients. Twenty simultaneous order submissions, peak 23 API requests overall. Five of five interrupted trackers recovered. All 6,913 successful API responses and ten expected settlement conflicts are listed below. Zero other outcomes, including zero 429s. All warmed endpoint p95 targets passed. One individual context read reached 538 ms.

| Method / endpoint / HTTP | n | First ms | Warm p50 | Warm p95 | Warm max |
|---|---:|---:|---:|---:|---:|
| POST /api/auth/login 200 | 5 | 162 | 59 | 221 | 221 |
| GET /api/me 200 | 915 | 29 | 4 | 10 | 179 |
| GET /api/admin/catalog 200 | 5 | 166 | 9 | 33 | 33 |
| GET /api/admin/dine-in/orders 200 | 915 | 15 | 7 | 15 | 418 |
| GET /api/admin/dine-in/orders/summary 200 | 915 | 17 | 7 | 19 | 462 |
| POST /api/dine-in/context 200 | 3748 | 231 | 11 | 20 | 538 |
| POST /api/dine-in/orders 201 | 35 | 52 | 55 | 107 | 118 |
| GET /api/dine-in/tracking 200 | 270 | 77 | 7 | 22 | 119 |
| POST /api/admin/operations 200 | 75 | 24 | 17 | 26 | 34 |
| POST /api/dine-in/session 200 | 10 | 13 | 9 | 10 | 10 |
| GET /api/admin/settlement 200 | 10 | 14 | 9 | 11 | 11 |
| POST /api/admin/settlement 200 | 10 | 23 | 18 | 24 | 24 |
| POST /api/admin/settlement 409 | 10 | 22 | 19 | 25 | 25 |

- 35 confirmed submissions across 30 distinct visits, 25 completed and ten replacement tickets. Ordered value 147,000 millimes. Ten paid visits, ten payments, 63,000 millimes collected. Each race produced one winner and one 409. All ten tables accepted a new party immediately. No observed duplicate, lost confirmed write, viewer disclosure or unreadable sampled viewer response.
- Context successful gap p50/p95/max 15,008/15,022/16,943 ms. Tracking 15,008/15,022/15,051 ms. One confirmation became visible 443 ms after staff processing started. This sample depends on poll phase.
- Peak 11 database connections including the observer, one sampled lock waiter, zero deadlocks. PostgreSQL reported 19,718 commits, ten rollbacks, 578 blocks read and 328,550 buffer hits. Rate counters showed 37 inserts and 4,424 updates. Includes setup and sampling, with possible stats lag. Local staff polling and separate mocked realtime coverage only.

### Separate diagnostic for the tracking miss

One further local diagnostic, excluded from the two acceptance sequences, used the production build and the same 80 synthetic tracking rows. After one initialization read, eight waves ran at 15/16, 31/32, 47/48 and 63/64 seconds. Each pair compares a five-connection application pool after its 10 s idle timeout with a second wave one second later. The outer two pairs share one synthetic IP. The middle pairs distribute the same 80 capabilities across 80 synthetic IPs, removing the shared aggregate row as a point of contention. All 640 returned 200. A local process-only probe timed pool checkout, query callbacks by category and maximum event-loop delay. It recorded no SQL or identities. Diagnostic instrumentation itself adds overhead.

| Pair | IPs | HTTP p95 fresh / reused | Pool checkout p95 fresh / reused | Counter query p95 fresh / reused |
|---|---:|---:|---:|---:|
| 1 | 1 | 167 / 171 | 53.4 / 54.3 | 6.5 / 11.3 |
| 2 | 80 | 135 / 127 | 49.8 / 39.3 | 2.6 / 3.9 |
| 3 | 80 | 136 / 122 | 42.6 / 31.9 | 4.2 / 16.8 |
| 4 | 1 | 153 / 140 | 50.1 / unavailable | 7.4 / unavailable |

Milliseconds. The final stage sample did not flush before shutdown. Each fresh wave observed five new connections. The three measured reused waves opened none. Over seven stage samples, projected order query p95 was 0.8–2.5 ms and maximum event-loop delay 21–39 ms. Checkout wait was the largest measured database component under synchronized demand. The shared-row HTTP p95 range (140–171 ms) exceeded the split range (122–136 ms), but both include differences in cache state and order of execution. Connection reuse did not consistently speed up the shared case. Neither the controlled diagnostic nor the original wave timings establish the cause of the isolated 568 ms result. Do not change pool sizes, admission or ownership locking based on this sample. If repeated bursts are a release requirement, capture synchronized server, pool and host timings during the actual slow wave before tuning.

### Supplementary gallery

Production Chrome renders with synthetic responses, a controlled clock and keyboard interaction. The earlier 11 images are unchanged. All five captures were inspected. No horizontal overflow was detected. Desktop emulation does not certify native mobile or screen-reader behavior.

| View | State |
|---|---|
| 375 px English | [Completed after 503](terminal-temporary-en.jpg) · [Authorized recovery](terminal-recovered-en.jpg) |
| 375 px French | [Rejected under Retry-After](terminal-cooldown-fr.jpg) |
| 390 px Arabic RTL | [Cancelled after the bounded retry](terminal-retry-ar.jpg) |
| 320 px French at 200% | [Manual recovery and previous observation](terminal-large-fr.jpg) |

## Verification and recommendation

- Clean npm ci (existing esbuild script warning), TypeScript without emit, ESLint, production build and private source-map check passed. Production audit reported zero vulnerabilities. No lockfile, CI or migration changes.
- 587 unit tests (+7 watcher, +3 cancellation). 449 Chrome checkout tests (+1 terminal workflow). 78 workflow executions (+1 in each of Chrome, Firefox and WebKit). Five smoke and one app-health test unchanged. No automatic test retries.
- All six disposable PostgreSQL integration suites passed, including the new alternating-window case within dine-in orders. The separate browser-driven restaurant journey passed with two paid-visit orders, one 23,200 millime card payment, a fresh pending order and retired-proof isolation.
- H4 SQL SHA-256 `87a7bfc0f5cf23d5233e3c4d8f096f3f5dceabfead90ec9b84c7d10b96aac9bc`, snapshot `be8950de0e0104260f4a87e80c3707d0a60826ca9660c598a8e96f391ef3b0ca`. Both match the accepted baseline.

The five review corrections are ready for independent final review. Keep the PR in draft. The distributed restaurant workload passed. The synchronized tracking threshold did not pass every wave. Resolve the remaining latency decision independently before merge. No Batch C, hosted M07, commercial readiness or gate closure.

## Final PostgreSQL accounting correction

The owner accepted the preceding five corrections and both historical pressure exceptions (767 ms context and 568 ms tracking) for this PR. [The subsequent architecture review](https://github.com/MA-Hosni/ClickMenu/pull/82#pullrequestreview-6423502099) identified a separate ordering defect at `fff1f1b880c0a40e6ea7ca2e404673d4bb9adef5`.

### Invariant and scope

The caller samples a fixed window before asynchronous hashing and database work. PostgreSQL previously reset on **any** different window. With two hits stored at 10000200000 ms, a delayed request from 10000140000 ms replaced the row with the earlier start and count 1 on disposable PostgreSQL 17.12. A subsequent current hit could reset the count again.

For each live key, the stored window is the maximum start seen since creation, explicit clear or expiry. Only a strictly newer window starts at one. Equal and delayed attempts increment the active count, including attempts over quota. This conservatively charges delayed work against the capacity it can consume now. The same atomic primary-key upsert returns the effective window and count under the existing row lock. There is no read before the write, extra key, additional round trip or new lock. Account prechecks read the requested or newer row without charging. Older rows still mean zero for a forward check.

Admission uses the returned count. Reset is the effective start plus the unchanged duration. Retry-After rounds up from the response-side clock, with a minimum of one second and a maximum of one window if the clock trails the stored start. Production still depends on reasonably synchronized clocks. A fast writer can keep a key in a future window until time catches up. Explicit clears and the existing 1% cleanup of rows older than 24 hours remain unchanged. Older writers can still regress a shared row during rollout or rollback. Drain them before relying on the invariant. The separate legacy and minute tracking identities and their overlap exposure described above still apply.

This covers aggregate and invalid context and tracking requests, per-token tracking, checkout IP and table charges, customer commands, staff grants and resets, login and credential IP/account checks, staff operations, ordering controls and settlement. No policy, trusted identity, authorization, transaction, schema or presentation changes.

### Database regression

[Production-store assertions](../../../tests/integration/dine-in-orders-postgres.mjs) now check stored rows alongside decisions. The same delayed hit leaves the newer minute at count 3. Its legacy neighbor stays at 1. The next minute starts at 1. With a seeded account charge and 39 concurrent current and delayed attempts, counts 2–30 passed and 31–40 returned 429 regardless of lock order. A delayed precheck observed 40 without incrementing. A delayed charge returned 429 at 41. Both used the active reset. Forward reads, independent identities, cleanup, mixed builds and current-only contention remain covered.

The schema journey initially stopped at the next context request after a simulated future quota exhaustion. Two fixtures relied on winding the same identity's clock backwards. They now use a dedicated synthetic ingress IP during the controlled-clock scenarios and restore the test configuration afterwards. The original invalid, aggregate and staff boundary assertions are unchanged.

### Focused accounting comparison

After browser testing finished, a temporary harness used the dine-in integration runner's migrated loopback PostgreSQL 17.12 database and the same five-connection application pool. It loaded both limiter modules from the reviewed git head and the corrected working tree in one process. Each series called `enforceLimit` for one synthetic tracking IP at a fixed minute, with sampled cleanup disabled for both versions. Each width had one unmeasured series per version, then old/new/new/old and new/old/old/new. Each series warmed a fresh key with 40 charges and measured 400 in batches of the indicated width. Counts 41 through 440 were verified exactly in every series. Each row below covers 1,600 timed charges per version. Latency is nearest-rank milliseconds per call including hashing and pool wait. Rates use total timed calls divided by total elapsed batch time.

| Concurrent calls | Prior p50 / p95 / max | Corrected p50 / p95 / max | Prior / corrected charges per second |
|---:|---:|---:|---:|
| 1 | 0.927 / 1.115 / 3.677 | 0.948 / 1.161 / 8.884 | 1,047 / 1,018 |
| 20 | 6.671 / 11.717 / 15.989 | 6.600 / 11.543 / 12.964 | 1,663 / 1,692 |
| 80 | 24.181 / 44.823 / 51.936 | 24.110 / 44.724 / 49.218 | 1,705 / 1,713 |

Serial p95 increased 0.046 ms and throughput fell 2.8%. Both concurrent p95 values changed by less than 0.2 ms. The extra scalar comparison and returned bigint leave ordinary access, locking and charge volume intact. This local comparison shows no material throughput change. The accepted 900-second restaurant rehearsal remains historical evidence. Neither it nor the pressure investigation was repeated. These timings measure the limiter alone and cannot establish hosted or end-to-end latency.

### Final verification

TypeScript, ESLint, production build, private map guard, 587 unit tests (including 39 focused tests), 449 checkout tests, 78 cross-engine workflows, five smoke tests and one app-health test passed. The health guard initially stopped on the live checkout fixture and passed after fixture cleanup. All six disposable PostgreSQL suites passed after fixture isolation. The dine-in suite grew from 34 to 36 assertion groups. Other inventories and the H4 hashes above are unchanged. No automatic retries or screenshot changes. Independent final review remains pending. M06, S9, S10, DEAD-3 and operational gates remain open.
