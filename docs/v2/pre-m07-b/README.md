# Batch B | Customer reads on restaurant Wi-Fi

[Independent review corrections and supplementary gallery](CORRECTIONS.md) supersede the original results below where noted. [Batch A1](../pre-m07-a1/README.md) merged in [#81](https://github.com/MA-Hosni/ClickMenu/pull/81) at `b3854bc6263374bdbb2928981a0a9c563204a8b7`. Both [push jobs](https://github.com/MA-Hosni/ClickMenu/actions/runs/50454489517) passed. The pressure reproduction used that application. No separate pre-M07 audit was found in the tracked tree. No hosted provider, database, installation or release claim.

## Reproduce locally

Use a clean separate checkout without local environment files. Node 26, Docker with PostgreSQL 17, Chrome, and OpenSSL (an absolute PATH directory containing openssl.exe on Windows or openssl on Unix, with C:/Program Files/Git/usr/bin/openssl.exe as Windows fallback) are required. In PowerShell run the following in sequence. The unreachable build placeholder is only for module initialization. The visit runner creates a fresh labeled container, migrates it, supplies new secrets and starts the production server on loopback. Never substitute an application database. Keep the build unchanged until shutdown.

```powershell
npm ci
$env:DATABASE_DRIVER = 'postgres'
$env:DATABASE_URL = 'postgresql://127.0.0.1:1/build'
$env:NEXT_TELEMETRY_DISABLED = '1'
npm run build
npm run test:e2e:visit -- --pressure
npm run test:e2e:visit -- --capacity
```

For the baseline, build the starting commit with only the three candidate e2e runner files overlaid and add `--original-cadence` to the pressure invocation. The pressure command deliberately offers fixed waves through the production endpoints despite rejections. Output is elapsed milliseconds, endpoint (T tracking, C context), offered clients and HTTP status/Retry-After mapped to count, first completion, p50, p95 and maximum in ms for that response group. It uses real HTTP, synthetic pending rows shaped like read-only archive tickets with distinct valid capabilities, and one active QR. No unbound order is created through checkout or mutated. Each scale probe has a distinct synthetic trusted IP. The sustained waves share one other IP across both routes. No browser in this probe. A window boundary can change the rejection count.

## Baseline

Single synchronized waves all returned 200. Times include response consumption. The first pair is cold for those routes. Subsequent probes reuse the process.

| HTTP clients | 1 | 10 | 20 | 40 | 80 |
|---|---:|---:|---:|---:|---:|
| Context p95 ms | 24 | 43 | 60 | 111 | 193 |
| Tracking p95 ms | 67 | 36 | 54 | 76 | 128 |

- Eight 80-phone context waves 15 seconds apart produced 480 successes and 160 rejections. Each fourth wave returned 80 × 429 with 12 seconds remaining. Successful wave p95 ranged from 181 to 245 ms. Rejected p95 was 107 and 93 ms. This independently repeats the supplied 240/80 result twice.
- Twenty 80-capability waves at 30 seconds produced 920 successes and 680 rejections. Four waves landed before a ten-minute boundary. The next 600 succeeded, then 40 of the next wave and eight entire waves failed. Retry-After fell from 389 to 149 seconds. Successful wave p95 was 116–157 ms, rejected p95 98–130 ms. The limiter ended with 92 rows and a maximum count of 1,280 including rejected hits. Some clients went the last four minutes without a successful observation.
- A separate shortened production pilot with 40 customer Chrome contexts and five staff observed confirmation after 28,736 ms. A controlled 503 after success left “Current status” visible without qualification. All failed reads collapsed to null. The success branch still won rendering, a failed initial read had no polling loop, and a hidden page with a nonterminal observation kept its interval.

## Decision and limits

The [delivery contract](../CONTRACTS.md#delivery) specifies 15 seconds for active tracking. There is no customer realtime grant. The previous 30-second implementation missed that target. A public menu has zero periodic customer reads. A visible active QR page uses one context controller for available, owner, read-only, paid and bill views. A separate tracking page reads one private capability. An owner opening another tab can have both pages, but a bill drawer adds no second loop. There can be at most 30 concurrent owners at 30 tables. A private link can be shared, so 80 distinct tracked orders is a stress case. Multiple viewers of one private link still share its strict 60/10 min quota.

| State | Normal scheduling, plus network and browser delay |
|---|---|
| Registered QR, including open bill | Immediate eligible read, first follow-up in 12–15 s, then 15 s. Pause hidden, offline or after five idle minutes. Clear shared details on loss. Resume on eligible input, restoration or reconnect. Preserve explicit claim review. |
| Visible private nonterminal | Same cadence, independent request gate. No new idle expiry. A slow read is marked after 3 s. Timeout at 10 s. |
| Terminal or definitively inaccessible | No periodic reads. Explicit checks remain possible with a token. A 401/403/404/410 clears the observation and matching saved capability. |
| Transport, malformed or older observation | Keep last authorized private status with last successful local check time. Retry after 5/10/20/40/60 s plus under one second of jitter. Retry-After is a floor with under 3 s additional jitter. Server cooldown also gates manual reads. No automatic write replay. |

A slower viewer tier could delay a bill, ownership change or immediate reuse. Faster polling on top of synchronized intervals would magnify bursts. We stagger only the first periodic wave after automatic arrival or foreground restoration. Explicit context reconciliation starts a full 15-second interval, preserving the steady rate. Automatic foreground signals coalesce in flight and for two seconds after completion. The schedule is a target for eligible visible pages. Background throttling, lock waits, idleness, retry deadlines and transport failures can lengthen observed gaps.

Both independent aggregate guards now admit **480 reads per trusted IP per fixed minute**. The envelope is 80 × (4 steady + 1 arrival or short first interval + 1 restoration, manual or reconciliation read). Context was 240/min. Tracking was 600/10 min. Shortening its window bounds lockout and reduces the single-window burst ceiling from 600 to 480, while increasing sustained admission. Each endpoint can admit 8/s averaged over a full minute, and fixed windows still allow two adjacent bursts across reset. Additional deliberate refresh storms can exhaust the shared allowance. This is an abuse ceiling, never a hosted capacity promise.

Keep the aggregate charge before lookup. A client identifier, QR string, token-shaped input or cookie alone cannot prove authority. Moving admission after validation exposes locked seat/bill work or unbounded lookups. Per-guest counters allow arbitrary key growth. The existing independent 120 invalid attempts/IP/10 min per endpoint and 60 successful checks/token/10 min remain. Unknown well-formed inputs may still require lookup even after the invalid bucket fills. Valid reads remain eligible if only the invalid bucket is exhausted. Only validated tracking fingerprints get per-token counters. Rejections still hit the aggregate counter. Database saturation from abusive traffic remains possible. No changes to trusted ingress, authorization, order, staff, grant, authentication or money limits. No shared cache, cross-tab transport or new service.

## Planning estimates

For visible active context pages C and active private orders T, scheduled customer reads/minute move from 4C + 2T to 4C + 4T. At 20/40/80 all-context pages this stays 80/160/320. All-private moves from 40/80/160 to 80/160/320. These are offered loads, excluding initial, manual, restoration and retry traffic. The old component could keep polling hidden tracking tabs. Paused pages now contribute zero scheduled reads. Five minutes of idle visible QR pages cost about 20 reads each then stop. An unattended visible private order remains active until terminal.

| Example | Public / C / T | Old → new reads/min | New reads/hour | Counter upserts/min |
|---|---|---:|---:|---:|
| Small café | 4 / 14 / 2 | 60 → 64 | 3,840 | 72 |
| Medium | 5 / 30 / 5 | 130 → 140 | 8,400 | 160 |
| Busy shared network | 10 / 60 / 10 | 260 → 280 | 16,800 | 320 |

Assume continuous activity and all reads admitted. New counter work is 4C + 8T per minute. Each successful tracking read does two counter upserts and one projected lookup. A QR refresh costs one upsert plus a transaction. Ordinary empty-seat reads select settings, lock the table and check assignment, plus a credential query for a returning candidate. Occupied owner/viewer reads normally use ten selects including settings, six seat/authority queries and three bill queries. Retired proof checks can add work. Exclude transaction control and the 1% opportunistic counter cleanup. At busy load with all 60 QR pages occupied this implies roughly 2,440 selects and 320 counter upserts/min before staff. Five visible staff boards on 5 s fallback add roughly 180 GETs/min at three reads per cycle. Polling can prevent database sleep. Verify provider eligibility, quotas and cost independently before any activation. No hosted savings assumed.

## Gallery

Chrome production renders with synthetic authorized responses, injected failures and browser offline emulation. The normal card retains the existing typography, controls and progress list. The warning uses the existing logical start border and a short polite status. The server update time describes the order change. Last checked describes the local successful observation. Timers do not announce every successful poll. Manual refresh is keyboard accessible and disabled during a directed cooldown. The enlarged French heading was adjusted after inspection at 320 px. These are desktop emulations, without physical-device or assistive-technology certification.

| State | Evidence |
|---|---|
| 375 px English, normal | [Before](before-normal.jpg) · [After](normal.jpg) |
| 375 px English, previous observation after 503 | [Before](before-failure.jpg) · [After](failure.jpg) |
| 320 px English, slow response | [Checking for updates](delay.jpg) |
| 375 px French, 429 | [Waiting for automatic recovery](limited.jpg) |
| 390 px Arabic RTL | [Offline](offline.jpg) · [Reconnected with a new status](reconnected.jpg) |
| 768 px tablet | [Terminal](terminal.jpg) |
| 1440 px desktop | [Inaccessible](revoked.jpg) |
| 320 px French, 200% root text | [Last known status](large.jpg) |

## Restaurant protocol

Application commit `d6112be6945ce28656e609cc99c033293f9fbb29`. Windows, i5-14600KF, 20 logical processors, about 32 GiB RAM. Docker reported 20 CPUs and about 15.5 GiB. No added database limits. Local region only, Node 26.13.1, Next production start, disposable PostgreSQL 17. One local TLS proxy overwrites trusted identity for every browser, including staff. No public HTTP listener. All contexts use fresh cookie jars and block external page requests. No live realtime. The timed run uses visible staff fallback. The separate schema suite exercises mocked publication and the unit suite drives connection, duplicate and lost-event reconciliation. No concurrent live provider fan-out is inferred.

Five distinct authenticated Orders pages, then eight staggered groups of ten Chrome customer contexts (one page each). Seventy scan the 30 active QR codes and ten browse public menus. Time zero follows page readiness. Twenty pages submit together through Playwright's cookie-sharing API clients with real server-issued claims. Ten viewers check redaction and navigate to private links. The steady mix is 20 ordering phones, 20 viewers on occupied tables, 20 scans across ten unoccupied tables, ten trackers and ten public menus. The menu cohort stays on the same route for bill review. No additional synthetic HTTP load is counted as browsers.

- 45 s confirm and measure a visible transition, 120 s prepare and manually refresh ten trackers, 180 s add five rounds, 240 s activity and reconnect five trackers, 360 s complete 25 tickets.
- 420 s ten bill requests and one rendered bill review. 540 s ten pairs of independent staff settlement keys race, followed immediately by fresh scans and ten replacement orders using the tracker contexts' API clients. Their visible pages remain terminal. 660 s activity, 900 s reconcile. Activity pulses use Shift to keep registered pages eligible. Actions are authenticated HTTP calls, not 20 simultaneous UI clicks. A separate two-round journey verifies UI-driven checkout through receipt and turnover.
- Latencies below measure elapsed ingress request to response close, excluding TLS setup, rendering and initial navigation. First completion per method/route/status is reported separately as a cold proxy, not a controlled process cold start. Warm percentiles use nearest rank excluding that first sample. Per-page gaps use successful response events. Database sampling every 250 ms can miss short waits and contributes its own reads. Totals include setup, opportunistic cleanup and the observer.

### Earlier concurrent diagnostic

At `ddfc8dd3730a6d23dbc21d53e3610aeb2b161321`, the 900 s run with other isolated suites on this machine observed 3,736 context successes, 272 tracking successes and one aborted tracking read, zero 429s, 35 orders, ten payments, ten expected conflicts and no viewer violations. Tracking confirmation took 14,003 ms. Context/tracking/checkout warm p95 was 27/35/207 ms. The separate simultaneous pressure process admitted all 640 context and 3,200 tracking reads, but five context waves (500–642 ms p95) and three tracking waves (523–841 ms p95) missed the strict read target. Keep this hardware contention result visible. The final runner verifies offline feedback and recovery for each interrupted phone and fails unexpected API outcomes or missed warm thresholds.

### Final pressure run

All probes returned HTTP 200. For 1/10/20/40/80 clients the context p95 series was 29/59/109/145/339 ms, and tracking was 75/40/53/90/190 ms. On the separate common IP, eight synchronized 80-client context waves (640 reads) and forty 80-capability tracking waves (3,200 reads) yielded **zero rejections**. Waves were spaced 15 real seconds per endpoint, context two seconds behind tracking. Tracking p95 per wave ranged from 128 to 416 ms. Context p95 per wave was 349, 317, 453, 370, 380, 265, 284 and **767 ms**. One missed the strict 500 ms threshold. The counter table ended with 92 keys, largest count 320. Browser suites shared the machine during this pressure diagnostic, with separate processes and databases. No causal attribution to any individual process. The 80 clients on one QR serialize on a single table lock. Do not infer production latency or every possible burst from distributed arrivals.

### Final 900-second restaurant run

The complete run used the final application commit above with no competing test suite. All 80 customer and five staff contexts ran together. 6,886 successful API responses, ten deliberate 409 conflicts, zero 429s, no other API outcomes. Peak 20 in flight, including 20 simultaneous order POSTs. Times in milliseconds. Tracking paths are collapsed to omit IDs.

| API operation | HTTP | n | Peak | First | Warm p50 | Warm p95 | Warm max |
|---|---:|---:|---:|---:|---:|---:|---:|
| POST auth/login | 200 | 5 | 1 | 101 | 34 | 119 | 119 |
| GET me | 200 | 910 | 3 | 13 | 4 | 10 | 94 |
| GET admin/catalog | 200 | 5 | 1 | 94 | 5 | 106 | 106 |
| GET admin/dine-in/orders | 200 | 909 | 3 | 12 | 7 | 11 | 51 |
| GET admin/dine-in/orders/summary | 200 | 909 | 3 | 16 | 7 | 12 | 52 |
| POST dine-in/context | 200 | 3,735 | 20 | 51 | 11 | 19 | 93 |
| POST dine-in/orders | 201 | 35 | 20 | 39 | 42 | 88 | 89 |
| GET private tracking | 200 | 273 | 10 | 39 | 7 | 16 | 39 |
| POST admin/operations | 200 | 75 | 1 | 26 | 14 | 19 | 28 |
| POST dine-in/session | 200 | 10 | 1 | 15 | 9 | 14 | 14 |
| GET admin/settlement | 200 | 10 | 1 | 18 | 9 | 10 | 10 |
| POST admin/settlement | 200 | 10 | 2 | 22 | 18 | 29 | 29 |
| POST admin/settlement | 409 | 10 | 2 | 22 | 19 | 28 | 28 |

- Successful observation gaps p50/p95/max in ms were 15,009/15,020/15,047 context and 15,007/15,020/15,044 tracking. The observed confirmation appeared after 13,446 ms measured from staff processing start, one sample. All five disconnected trackers showed offline feedback and cleared it after successful reads. The steady contract is a scheduling interval. It cannot guarantee response delivery in exactly 15 seconds.
- All 35 accepted orders accounted for in 30 distinct visits, 25 completed and ten new. Total 147,000 millimes ordered. Ten distinct paid visits, ten payments totaling 63,000 millimes. No observed duplicate or lost confirmed writes, extra payment or viewer disclosure. Checked fresh scans, missing viewer authority and absence of private fixture notes and tracking/name fields in sampled viewer responses. These are bounded fixture assertions, not exhaustive proof of privacy.
- Peak 11 database connections including the observer, zero sampled lock waits, zero deadlocks. PostgreSQL reported 19,671 commits, ten rollbacks, 578 block reads, 412,340 block hits, 37 rate-limit inserts and 4,420 updates. Stats may lag. Customer reads alone predict 3,735 + 2 × 273 = 4,281 upserts. Other endpoints have their own limits. No SQL, cookies or request bodies captured.
- Remaining review includes shared-IP exhaustion and synchronized pressure outliers, real devices, assistive technology, hosted quotas, actual network conditions and provider behavior. S9, S10, M06, DEAD-3, OPS-1 through OPS-3 and all release gates remain open. Independent review only.

### Verification

- Node 26 clean lockfile install, no lockfile changes. npm reported the existing esbuild install-script restriction. Production build and private map scan, TypeScript, ESLint, full and production dependency audits (zero reported vulnerabilities).
- 577 unit tests (+3 for timing, retry deadlines and failure classification), 448 Chrome checkout tests (+1 tracking lifecycle), 75 workflow executions (+3, the same new case in Chrome, Firefox and WebKit), five smoke and one app-health check (unchanged). Browser suite retries disabled. Real Chrome desktop, Playwright Firefox and WebKit. No native iOS or Android claim.
- All six disposable integration suites including schema with Chrome and mocked realtime. The expanded rounds case drives 80 clients over a full minute, checks the 481st aggregate request, the 121st invalid attempt and a valid read after invalid exhaustion. Independent tracking tests reject the 481st aggregate lookup before authorization, the 121st invalid input and the 61st successful token check. The full UI visit verified a 23,200 millime card payment and a fresh pending order after turnover.
- Failures during development included a duplicate development mount read, a broad alert locator matching the route announcer, an outdated 241st-context rejection expectation, app-health correctly refusing concurrent fixture files, a WebKit harness dialog timeout before checkout and two F3 timing failures. Fixed startup/cleanup, scoped the alert, updated the exact policy boundary, ran health in a clean workspace, gated synthetic controls on hydration and restored full post-command intervals. The WebKit timeout alone did not prove a product bug. Full final passes above, with original lock and business assertions.
- No migration changes. Local H4 SQL SHA-256 `87a7bfc0f5cf23d5233e3c4d8f096f3f5dceabfead90ec9b84c7d10b96aac9bc`, snapshot `be8950de0e0104260f4a87e80c3707d0a60826ca9660c598a8e96f391ef3b0ca`. No paid, hosted or owner-service changes.
