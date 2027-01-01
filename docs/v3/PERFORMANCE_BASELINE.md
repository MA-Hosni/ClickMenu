# PERF-01A local evidence

[UX-04 Stage 2](UX-04-STAGE2.md#matched-local-production-results) compares the pre-workspace build, published Stage 1 and corrected workspace with fully drained checkouts. Use those measurements for the member journey.

Historical Stage 1 evidence. [Stage 2](PERFORMANCE_CORRECTIONS.md) supersedes these probe, delay, administration and synchronization measurements. Retain independent rendering, SQL plans, capacity and financial evidence.

Read [protocol and scope](PERFORMANCE.md) before comparing these numbers. All times below are milliseconds unless marked. This is an investigation of the merged application, with test-only changes. No hosted endpoint, live Ably service, production database or external SMTP was exercised.

## Environment

Windows 11 Pro, Intel Core i5-14600KF, 34.2 GB physical RAM, 10.5 GB available at preflight and 61.8 GB free disk. Docker 29.10.2, PostgreSQL 17.12 Debian, local pg driver and default pools. Node 26.13.1, npm 12.2.3, Next 16.4.6 Turbopack, React 19.3.1, headless Chrome 159.0.8154.113. Desktop 1440×900 and mobile 390×844. Isolated clean install and source copy. Existing desktop workload left untouched. Heavy suites serialized. Local HTTPS proxy for production, copied app on HTTP for development. Realistic service mix and single-action fixtures are different populations.

## Customer order waterfall

The production probe used fresh customer contexts on new tables, one staff Orders tab, realtime off, first order plus two warmups excluded, 30 measured per identity. All 33 orders per run had distinct visits and 627,000 millimes gross in aggregate, with membership links independently counted. No measured order failures. The setup Tables cancellation is reported separately. Medians and maxima cannot establish p95 at this size.

| Warm production | Guest | Member |
|---|---:|---:|
| First order, excluded | 55.5 | 71.9 |
| Click to two frames, median | 38.60 | 47.00 |
| Mean / population SD | 40.75 / 3.72 | 51.11 / 7.13 |
| p75 / maximum | 46.20 / 47.20 | 55.60 / 65.60 |
| Fetch invocation median | 7.35 | 8.00 |
| HTTP request start median | 8.05 | 8.80 |
| Response end median | 27.10 | 32.05 |
| Receipt heading in DOM median | 30.60 | 34.95 |
| Server request to close median | 18.00 | 22.13 |
| Pooled acquisition sum median | 0.05 | 0.05 |
| Driver calls median | 22 | 28 |
| Driver time sum median | 14.88 | 18.60 |
| BEGIN dispatch from request start median | 3.37 | 3.63 |
| COMMIT dispatch from request start median | 16.33 | 20.04 |
| COMMIT call median | 1.14 | 1.19 |

Mean elapsed shares use the ratio of sums from paired browser timestamps. Server spans overlap the HTTP interval. Do not add them again.

| Interval | Guest mean | Guest share | Member mean | Member share |
|---|---:|---:|---:|---:|
| Click → request start | 8.02 | 19.69% | 9.54 | 18.67% |
| Request start → response end | 19.08 | 46.82% | 25.85 | 50.58% |
| Response end → visible heading DOM | 3.30 | 8.10% | 3.94 | 7.71% |
| Heading → second frame | 10.35 | 25.39% | 11.77 | 23.04% |

The three largest measured intervals are request/response, waiting for the two-frame observation and preparation. Frame alignment is measurement overhead as well as possible display delay. Guest busy-state DOM feedback was 2.3 median, 2.7 maximum. The original member series predated the corrected busy-section observer. A 30-order comparison without the server preload returned 38.85 median, 42.02 mean, 54.8 max. The probe median was 0.25 lower. This uncontrolled ordering does not prove zero overhead. Both used the same browser instrumentation.

T0 is the capture event. T1 is a DOM proxy. T2 is fetch invocation after durable preparation. T3 uses Resource Timing. T4 is server admission. T5 records separate checkouts for rate charging and transaction. T6–T8 use BEGIN and COMMIT driver spans. T7 is bounded by COMMIT dispatch. T9 is bounded by server close. T10 uses responseEnd. T11 is bounded by receipt DOM. T12 is two animation frames. T13–T17 use a separate simulated experiment below. No invented cross-process timeline or exact pixel timestamps.

### Database sensitivity

Three measured orders per cell per identity, medians. Delay was injected once at driver completion. Windows timer quantization was material. The control column is the observed median of the added portion across the actual calls. Treat nominal values as inputs only.

| Nominal | Actual guest / member | Guest server / visible | Member server / visible |
|---:|---:|---:|---:|
| 0 | 0 / 0 | 21 / 46 | 22 / 46 |
| 5 | 14.37 / 14.34 | 351 / 376 | 436 / 463 |
| 15 | 16.85 / 22.37 | 487 / 513 | 652 / 680 |
| 30 | 32.26 / 32.35 | 779 / 805 | 1029 / 1054 |
| 50 | 56.92 / 56.67 | 1315 / 1338 | 1699 / 1721 |
| 100 | 106.92 / 107.11 | 2407 / 2430 | 3063 / 3087 |

The server dominated the delayed cases. Each matrix order produced 22 or 28 calls. In the ordinary guest run two orders also touched rate_limits again. The common path is IP upsert, BEGIN, advisory lock, replay lookup, catalog, settings, restaurant table, visit lookup, table update, four visit/participant writes, table rate charge, order and item writes, fulfillment, item and activity events, Club configuration, reward item evidence and COMMIT. Member calls add session, member lock, session recheck, configuration, visit membership and reward hold work. See order-service.ts:139–303 and visit-member.ts:37–60. The driver probe counts client calls, not packets or executor statements.

## Staff navigation

Production guest probe, same tab, one initial report, four period changes, ten Customers/Overview cycles and two openings of the first profile. Every return to Overview issued a new analytics GET. All 15 analytics reads succeeded. The 14 section POSTs comprise 12 directory and two profile reads. No user mutation during these switches. The removed-to-next-DOM interval counts missing old content, which can be occupied by a skeleton. It is not a claim of a white screen.

| Action | n | API per action | Typical driver calls | Median removed → new DOM | Median useful frame |
|---|---:|---:|---:|---:|---:|
| Overview → Customers | 10 | 1 | 10 | 15.0 | 31.0 |
| Customers → Overview | 10 | 1 | 17 | 175.1 | 188.8 |
| Open / reopen same profile | 1 each | 1 | 17 | 26.0 / 22.5 | 41.3 / 31.7 |
| Back to customers | 2 | 1 | 10 | 14.3 | 26.9 |
| Today / yesterday / week / month | 1 each | 1 | 17 | 170 / 168 / 174 / 176 | 181 / 176 / 186 / 186 |

Median API close time across 15 analytics calls was 15.61, including 13.15 summed driver time. Across 14 section calls it was 11.89 and 9.44. Changing the report period deliberately disallows a mismatched label. Reopening the same report still incurs the 150 ms debounce. A same-key refresh changes version and takes the !ready branch. The sidebar remained at x=224 through a gated session read in recovery. Financial History retains its previous data in the hook. No assertion of focus or scroll preservation across every interaction.

## Browser and delivery

Build compiled in 4.2 seconds, 53 static generation steps. Observed .next size 156,038,284 bytes after initial runtime use. 39 JS assets totaling 2,282,452 bytes, largest 259,528. Zero static source maps. Counts match [RC-01](RC-01.md) for static JS. These totals are not route downloads.

Recovery diagnostics, one navigation per row, readiness is the fixture selector. JS KiB uses Resource Timing transferSize. LCP is the value at sampling, zero means unavailable. No duplicate script URLs or long tasks were observed in these snapshots.

| Route | Ready | TTFB | LCP | Shift | JS KiB / scripts |
|---|---:|---:|---:|---:|---:|
| Menu EN | 90 | 12 | 44 | .00055 | 248 / 16 |
| Menu FR | 77 | 7 | 40 | .00038 | 248 / 16 |
| Menu AR RTL | 89 | 7 | 48 | .00069 | 248 / 16 |
| QR constrained | 1303 | 82 | 396 | .00217 | 248 / 16 |
| Tracking | 90 | 9 | — | 0 | 179 / 13 |
| Wallet | 111 | 19 | 56 | .00009 | 208 / 14 |
| Orders | 137 | 9 | 40 | .04467 | 250 / 17 |
| Tables | 143 | 14 | 48 | .04467 | 264 / 19 |
| History | 71 | 12 | 44 | .04467 | 245 / 17 |
| Club | 156 | 19 | 104 | .06104 | 336 / 19 |

QR combined 4× CPU, 80 ms network and 600,000/200,000 bytes/s downstream/upstream. Separate from unthrottled measurements. Warm table entry in 30 fresh guest contexts had median TTFB 9.85, FCP and LCP 80, shift .00065, zero observed long-task duration. A representative checkout loaded 16 JS resources, 249,084 encoded and 796,481 decoded bytes. Development sample had 21, 1,038,067 and 5,420,360 respectively. Decoded bytes differ from parse or hydration time. The staff SDK has a dynamic import behind an authorized grant. No complete bundle attribution or evidence that a customer downloaded the staff SDK.

## Database growth and sustained service

M08 fixture, three EXPLAIN ANALYZE BUFFERS executions per interval, medians. Temporary shadow relations on one isolated transaction, 100k visits, 200k orders, 400k line rows and 98k payments. These synthetic histories are not a full proportional scale-up. All periods read 3,460 shared hit blocks in the reported plan. Hash joins, scans, index scans, aggregation and sorts were present.

| Window ending 2026-01-01 unless stated | SQL ms | Temp blocks written |
|---|---:|---:|
| One day | 276.206 | 1498 |
| Seven days | 273.942 | 1498 |
| Thirty days | 267.475 | 1498 |
| From 2025-08-01 | 279.799 | 1498 |
| All | 344.020 | 2693 |
| Empty 2030-01-01 | 271.121 | 1498 |

A temporary M08 generator variant used 1,000 members, 10,000 visits spaced 8,640,000 ms apart, 20,000 orders and 40,000 lines. With the same interval order and three-run method the SQL medians were 33.158, 32.730, 33.193, 33.485, 38.462 and 32.412 ms. Each reported 3,116 shared hit blocks and zero temporary writes. Even at this scale the empty interval cost nearly as much as one day. These are two synthetic populations, insufficient for a hosted growth forecast.

analytics.ts:145–184 aggregates payments by visit and materializes historical bills before period filtering. First/last paid activity, population and lifetime credits also cross periods. A narrower filter cannot remove those dependencies. The small recovery probes in tests/e2e/diagnostics.mjs are individual access paths, not full API requests. No missing index established.

The corrected capacity run covered 900.99 s, 30 tables, 80 customer contexts and five staff. 208 setup, 6,936 measured, four drain requests, all accounted for. Measured throughput 7.70 requests/s, peak 20 overlapping orders, ten conflicting pairs. Peak 12 database connections and one sampled lock waiter, no deadlock, stranded transaction or viewer violation. Runner RSS 331 → 509 MiB. Free RAM 8,975 → 9,998 MiB. These are not browser heap or application server RSS. The runner does not establish pool saturation across hosted instances.

| Endpoint | Total | Warm p50 | Warm p95 when at least 100 warm | Max |
|---|---:|---:|---:|---:|
| Context | 3707 | 11 | 18 | 55 |
| Tracking | 275 | 6 | 16 | 62 |
| Session | 898 | 3 | 8 | 24 |
| Orders list | 896 | 6 | 9 | 16 |
| Summary | 896 | 7 | 12 | 26 |
| Place order | 45 | 22 | — | 87 |
| Operations | 107 | 15 | 20 | 26 |
| Settlement read | 32 | 14 | — | 19 |
| Settlement accepted | 20 | 25 | — | 36 |
| Settlement conflict | 10 | 26 | — | 28 |

All 45 order identities reconciled across 40 visits. 189,000 millimes total = 84,000 open + 105,000 closed. Closed = 86,200 collected in 16 payments + 10,400 discounted + 8,400 unpaid. Twenty distinct settlement receipts and releases, ten member links, four stamps, four uses and zero remaining holds. No mismatches. Context and tracking median gaps 15,008 and 15,006. A kitchen change took 13,816 from batch start to customer observation. HTTP speed alone cannot describe freshness.

Independent synchronized pressure, 45 tracking waves with 3,351 reads and 13 context waves with 791 reads. All HTTP 200, no Retry-After. Highest per-wave p95 347 tracking and 391 context, maxima 354 and 405. This reuses M09-B's wave statistic including first responses, not an overall p95. The former 615 spike did not recur. Its cause remains open.

## Controlled follow-up

The corrected closure waits for the post-acceptance context or wallet response, outside the click timer. Fresh repetitions with the final browser observer gave guest median 38.95, max 55.3 and member median 46.50, max 63.3. Each had 30 warm orders. Both showed a 2.3 median busy-state DOM change with maximum 2.7 across the two series. A separate five-way guest wave completed. These are independent observations, not pooled samples.

For a timer control, in the isolated driver only, take a deadline at native completion, sleep to 18 ms before it when possible, then reschedule via setImmediate until performance.now reaches the deadline. Remove the patch after use. This consumes CPU, so use it only to study sequential sensitivity. Observed added median per call matched each column to 0.01 ms for orders. One exploratory execution per cell. Same 19,000 gross first orders. The guest diagnostic issued authenticated same-origin calls after each checkout for list, summary, diner20 profile, today's report, three ordered kitchen transitions, quote, card settlement and History. Reuse tests/e2e/operations.mjs command scopes, current bill revision and unique command keys. The driver control and extra API sequence were temporary. No performance budget is certified here.

| Operation | Calls at 100 | Native | +5 | +15 | +30 | +50 | +100 |
|---|---:|---:|---:|---:|---:|---:|---:|
| Guest click to frames | 22 | 39 | 155 | 380 | 713 | 1156 | 2255 |
| Member click to frames | 28 | 47 | 196 | 479 | 897 | 1463 | 2863 |
| Reward order HTTP | 29 | 37 | 174 | 477 | 913 | 1495 | 2949 |
| Reward hold HTTP | — | 26 | 102 | 266 | 505 | 827 | 1628 |
| Staff list HTTP | 3 | 19 | 29 | 59 | 105 | 163 | 315 |
| Summary HTTP | 4 | 8 | 26 | 67 | 128 | 208 | 408 |
| Profile HTTP | 17 | 28 | 106 | 280 | 542 | 879 | 1730 |
| Overview HTTP | 17 | 21 | 103 | 277 | 534 | 875 | 1731 |
| Confirm HTTP | 24 | 19 | 141 | 386 | 751 | 1232 | 2434 |
| Settlement quote HTTP | 23 | 20 | 134 | 371 | 718 | 1183 | 2332 |
| Settle HTTP | 36 | 30 | 210 | 581 | 1124 | 1854 | 3654 |
| History HTTP | 6 | 10 | 38 | 99 | 191 | 311 | 611 |

Before checkout, table context used seven calls and 713 server ms at +100. After acceptance it used fourteen and 1424 ms. The independent HTTP reward sweep reused memberService's Mint tea evidence, six separate tables and one oversized 6 TND grant per order for diner24. Each context and reservation returned 200, each submission 201. Six orders reconciled to 25,200 gross. The hold precedes submission. A separate reward browser attempt selected the 6 TND fixture and got 201. An uncompleted wallet observation invalidated that series. Server evidence showed wallet 409 followed by a fresh context and wallet 200. Do not infer reward tail latency or a lost reward. Review the immediate stale-hold refresh in useWallet.ts:44 and its caller in C.

## Staff delivery

Development Turbopack, one subscribed staff page where enabled. Six orders per scenario including first and two warmups. Customer values are the three warm medians. The staff column measures from Playwright's response event to the increase in visible confirm buttons. It is **not** commit-to-paint. For polling, only the first distinct update is attributable without grouping multiple orders.

| Provider fixture | Customer | Staff observed | Interpretation |
|---|---:|---:|---|
| Disabled | 55.4 | 2835 first | Polling phase matters |
| Healthy | 58.6 | 49.8 median | Six events and six new ticket observations |
| Healthy without safety timer | 58.4 | 48.9 median | Short run, no sustained idle inference |
| 100 delay | 55.5 | 179 median | Simulated transport |
| 300 delay | 54.9 | 348 median | Simulated transport |
| 1000 delay | 57.2 | 1048 median | Provider wait appears on staff side |
| Publisher returns 503 | 55.5 | 7865 first | Connected safety poll recovered |

For the first healthy acceptance, response observation = 0, fake REST arrival +5.37, simulated delivery +6.32, accepted event +7.83, read controller +8.14, /me +9.74 through +22.28, list +22.49 through +46.62, summary +22.50 through +56.07 and visible ticket +55.39. Customer context started +14.97. These are runner-clock notifications, including transport overhead. In each healthy series six operational events led to 18 observed staff requests. The list could render before summary completion. The ordinary development fixture also proved withheld-frame behavior, five-second fallback and one reattached socket. No evidence that provider network time delayed confirmation. app/api/staff-delivery.ts:10–11 registers after only for successful eligible responses. Next's after-context pauses callback work until close. The optional transactional insert at features/realtime/outbox.ts:13–24 stays synchronous. Dispatch leases, provider call and fenced completion can still compete for resources later.

Production, realtime off, five minutes beginning at Orders shell readiness. 59 session, 60 list and 60 summary admissions. Matching tail counts in server traces give 419 driver calls (59×1 + 60×2 + 60×4) with an empty board. The initial pair is included. The first session read began during setup. The small populated list used three calls. Separate capacity traffic had approximately 36 staff calls per tab per minute. Connected idle estimates assume successful completion plus ten seconds, no events and no additional auth renewals.

| Projected steady state per minute | HTTP | Driver calls at empty-board cost |
|---|---:|---:|
| One / three / five / ten staff fallback | 36 / 108 / 180 / 360 | 84 / 252 / 420 / 840 |
| One / three / five / ten staff connected | 18 / 54 / 90 / 180 | 42 / 126 / 210 / 420 |
| 30 visible single-context tables | 120 | 840 at seven per read |
| 80 visible customer contexts | 320 | 2240 at seven per read |

The five-minute connected development simulation admitted 30 session checks, 31 lists and 31 summaries. Matching driver calls were 30 + 62 + 124 = 216. Compare 92 versus 179 HTTP admissions only as a cadence check because the disconnected test used production. Setup and connection establishment are outside this comparison. No idle byte count was collected.

These are separate projections. Do not add table and context rows for the same users. Occupied contexts, tracking, user activity, visibility and failures change demand. A free-tier strategy needs measured quota headroom and provider telemetry before a cost conclusion.

## Rendering and lifecycle

An isolated Next build --profile wrapped ClubAdmin and Results with React Profiler, recording phase and actualDuration via a window event. Empty-dependency lifetime effects in ClubAdmin, Overview and Results emitted entry and cleanup. Collect before closing the page. Repeat the standard ten-cycle run with one measured checkout. Remove wrappers and rebuild normally. Profiling timings are React render work per committed update, not full browser commit or paint duration.

One ClubAdmin mount, 81 updates, median update 0.3 ms, maximum 5.2. Overview entered 11 times and exited ten times. Results mounted 15 times and exited 14 times. Median Results mount 2.6, maximum 4.9. The final subtree was still mounted at sampling. No basis for blaming React CPU for a 175 ms gap. The measured replacement and 150 ms scheduling delay are more significant.

Separate ordinary production run, 50 directory/Overview round trips, two 61-second budget pauses. CDP forced collection at checkpoints. Heap bytes 5,976,800 → 7,961,656 → 8,093,532 → 8,196,992 → 8,323,252 → 8,393,480. Nodes 1898 → 1902 and listeners 376 → 389 by cycle ten, then both stable. Cumulative layout count 430, task duration 2.60 seconds by cycle 50. Further retained-object analysis is needed. These measurements do not establish a memory leak.

## PERF-01B1 results

Start at 95295e6337bed6940967f26ca41a76f3f7372abc after #118. Same Windows host, local production Next builds, Chrome desktop, HTTPS fixture and disposable PostgreSQL 17. No video for timing batches. Some runs overlapped other isolated local checks. These are local interaction measurements, without a hosted latency claim.

| Observation | Main | B1 | n per build |
|---|---:|---:|---:|
| Fresh return median / p95, ms | 189.0 / 194.9 | 14.1 / 21.6 | 100 |
| Median old DOM removal / new DOM ready, ms | 1.30 / 176.95 | 4.15 / 4.15 | 100 |
| Median gap, ms | 175.7 | 0 | 100 |
| Analytics requests / database calls on returns | 100 / 1700 | 0 / 0 | 100 |
| Same totals including setup and period choices | 125 / 2125 | 20 / 340 | 5 batches |
| Cold document to report check, ms | 469.3 | 269.35 | 8 |
| Unvisited date choice, ms | 194.0 | 45.5 | 24 |
| Revisited date choice median / p75, ms | 193.4 / 194.6 | 10.95 / 11.2 | 32 |
| Campaign page return, ms | 196.85 | 13.75 | 8 |

Five unchanged PERF-01A batches of 20 returns, each with one initial month, Today, Yesterday, Week, Month then directory cycles including profile and reopen. Each batch now has four misses and 21 hits. 92.5% shorter median, 13.4 times as fast. No observed DOM gap on any B1 return. The first removal happens slightly later because the new content is ready in the same observer turn. The harness measures control event to visible target plus two animation frames. It cannot prove physical display latency. Each completed analytics request still incurs 17 instrumented calls. Other Club requests stayed at 120, session checks were 45 vs 41 over the full batches. No credit taken for timing-dependent differences elsewhere.

Eight separate runs per version used the same secondary navigation order and controlled delays. On main a disposable copy of the journey expected the old skeleton and request behavior. No application instrumentation in ordinary timing builds beyond the corrected server probe. The cold proxy includes Playwright readiness checks. Delays are injected before forwarding the request, with the browser age advanced 31 seconds per case. The two columns for each build separate visible frame time from runner time through response and readiness.

| Added delay, ms | Main visible / complete | B1 visible / complete | n each |
|---|---:|---:|---:|
| 100 | 303 / 340 | 17 / 175 | 8 |
| 300 | 505 / 538 | 17 / 379 | 8 |
| 1000 | 1209 / 1241 | 18 / 1085 | 8 |
| 3000 | 3205 / 3288 | 16 / 3070 | 8 |

All 32 stale B1 returns kept content, max 27 ms to display, with one request each. Six simultaneous refresh events produced one request per run. The same report node survived 503 and keyboard recovery. A separate filmed run with a 1500 ms delay on a fresh return took 1704.7 vs 20.1 ms. Rapid cached week → month → today took 214 vs 48 ms in runner time. Explicit refresh with 1000 ms delay took 1212 vs 1052 ms and only B1 retained the report halfway through. These last three are single demonstrations.

### Rendering and retention

Temporary React Profiler around ClubAdmin with mount effects on Overview and Results in separate production profiling builds, one ten-cycle run each. Commits 82 → 75, summed actual duration 81.3 → 103.6 ms. No demonstrated CPU saving. Both versions mounted Overview 11 times and Results 15 times including period changes. B1 removes the wait on return without retaining hidden sections. Median cumulative non-input layout shift through the extended navigation segment fell from 0.177 to 0.045. No long tasks observed there.

After forced collection, median B1 heap at 0/10/20 cycles was 5.98/8.20/8.33 MB against 5.98/7.96/8.09 MB. This includes application and browser work. B1 DOM nodes held at 1904 and listeners at 395 from 10 to 20, against 1902 and 389. The new listeners and retained records have a cost. A deterministic pinned reader plus 300 additional keys retained 12, evicted 289 and dropped to zero at expiry. A separate 100-cycle subscription test checks a stable owner plus one transient reader, then zero callback activity after teardown. These checks do not establish long-session heap stability.

Reproduce with `npm run perf:baseline -- --probe --iterations=1 --cycles=20` five times on each clean production build. B1 adds `npm run perf:baseline -- --probe --overview --video --engines` and a separate `npm run perf:baseline -- --probe --overview --boundaries`. Drop video and engines for secondary timing. Use the [lifecycle guide](PERF-01B1.md) for the owner walkthrough.

## PERF-01B1 Stage 3

The [three-way comparison](PERF-01B1-STAGE3.md) starts at 974f5fc. Its control includes the corrected rollover behavior. The pre-B1 comparison above concerns a different navigation boundary. The synthetic multi-route fixture omits campaign rows on all three builds. The secondary date and pagination suite seeds nine campaigns.

## UX-04 | Customer membership

[UX-04 local series](UX-04.md#local-measurements) compares 100 returns per build. Median fell from 102 to 31 ms and p95 from 212 to 37 ms, then 32 ms on the recovery correction. The latter two runs each avoided 300 Club calls and 1,802 corresponding driver queries. Initial script payload increased.
