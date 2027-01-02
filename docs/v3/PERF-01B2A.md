# PERF-01B2A | Returning to Customers

## Decision

Keep up to four authorized directory pages in the existing [authenticated administration layout](PERF-01B1-STAGE3.md). A matching page younger than 15 seconds appears immediately. At 15–60 seconds it appears while one replacement runs. At 60 seconds the old rows disappear, including after network failure. Session expiry and restaurant midnight can shorten that lifetime. These limits apply to the directory alone. Profiles, activity, loyalty configuration, campaigns and other operational pages remain separate work.

## Diagnosis

At `3999d8f8d6c25e1be7569d859e7a9b5bf5042fdf`, [ClubAdmin](../../components/admin/club/Workspace.tsx) owned both the query ref and the response. Its go function cleared data on navigation and dropped the toolbar outside Customers. Each new query object ran the Club POST effect. The component itself disappeared on sidebar navigation. Neither a document reload nor development compilation was necessary. A profile visit alone was enough. Menu's saved catalog and working copy lived above the route in AdminProvider. The Overview coordinator introduced in #119 already had the required lifetime.

In two isolated production runs the first correct row was missing on at least one sampled frame on each of 110 warm returns. The browser made 110 directory POSTs. The PostgreSQL probe found 110 matching row selections, with rate limiting, transaction boundaries, two staff checks, settings and tiers also charged on each request. The measured problem was repeated work. The traces do not justify an index or a change to realtime delivery.

## Ownership and privacy

- [AdminReadBoundary](../../components/admin/layout/AdminReads.tsx) creates a separate [directory owner](../../features/admin/club/directory-read.ts) for the current authenticated administration lifetime. The single restaurant and singleton staff authority are implicit in that instance. No credential forms part of an identity. No private server cache, layout prefetch, browser persistence or new dependency.
- [The coordinator](../../features/admin/club/reads.ts) takes independent freshness, retention and entry limits. Overview keeps 30 seconds, five minutes and twelve entries. Each domain owns its own deadline scheduler, cooldown, requests and listeners. Only the visible directory subscribes to its committed key through useSyncExternalStore. No response data flows through the context value.
- Per key, a single controller owns completion. Same-commit subscribers share it. Final unsubscribe releases the request after a microtask and keeps only eligible completed data. Least recently used inactive keys go first. Invalidation clears responses and fences old completions before queuing one active reload. No speculative page or profile fetch.
- Four pages hold at most 80 projected members. The projection keeps ID, display name, email, code, rank, spend, visits and last visit, plus the next cursor, total, timezone and tier presentation. Directory data grants no command authority. Profiles still require authorized reads. The server still derives filters, balances and commands.
- A separate in-memory selection contains the submitted predicates and at most 32 preceding cursor positions. It expires 60 seconds after application. Merely returning does not renew it. The visible form owns its current text while in use. At the retained ancestry boundary Previous returns to page one. A workspace holds up to 64 numeric history mappings to profile queries, without retaining profile responses. Long absences may require starting from the default directory.
- Visibility loss and pagehide cancel requests, purge pages and clear restoration state. Resume and persisted pageshow require new reads. Sign-out, replacement notifications, known session expiry and directory 401/403 end the generation. The existing channel communicates invalidation alone. Authorization is checked before and after the database work. The browser cannot detect silent remote revocation until an authoritative signal arrives. Staff authentication remains independent of customer membership.
- Receipt time sets the age limits. Reuse never extends them. Focus, online and resubscription may refresh stale pages. There is no freshness polling interval. At hard expiry the active view requests a replacement unless already pending or awaiting manual recovery. A request has an 18-second timeout. A failed refresh retains eligible rows with localized retry. Rate limits honor Retry-After. Malformed data goes to recovery. No automatic commercial replay.
- [PostgreSQL](../../features/admin/club/read.ts) returns milliseconds to the next midnight calculated from statement time and the restaurant zone. The browser adds this duration to request start, conservatively accounting for transport. A response spanning the deadline is discarded and uses the existing bounded rollover recovery. Joined and activity dates are absolute restaurant-local lower bounds. Birthday month is a calendar predicate. Available awards also depend on starts, expiry and holds within a day. Such external changes can remain invisible until reconciliation. Device clock changes and suspended browser timers can affect elapsed-time estimates.

## Query and presentation

The deterministic POST body uses the Customers domain, applied trimmed text, level or rank, joined and last dates, month, spend, stamps, available-only, sort, page and server cursor (ID, sort value and scope). Omitted defaults and recent sort share an identity. Case, accents, multilingual names and phone punctuation are preserved. Locale only affects presentation. The database still performs text and phone matching. UI metadata, cursor ancestry and drafts stay out of the body. Private values stay out of URLs, history, storage and diagnostics.

[Directory](../../components/admin/club/customers/Directory.tsx) keeps the heading, search, filter and sort controls mounted. The tier selector waits for authoritative options. Cold results use responsive structural rows with reduced-motion support and a single loading status. A different predicate resets incompatible pagination. A page emptied by a remote change retains Previous with an empty-page explanation. The active Customers tab explicitly resets the query. Returning from another section restores the submitted selection. The Club sidebar destination still opens Settings. Reload starts from the public section. History and unsaved-change guards remain in place.

A warm return uses the matching server-confirmed rows on the first render. Background feedback waits 300 ms. Rows retain server IDs as React keys. Profile return consumes its focus and scroll target once, falling back to search if the member disappeared. A later refresh cannot repeat that focus operation. No virtualization or blanket memoization.

## Invalidation matrix

| Operation | Affected results | Trigger and response |
|---|---|---|
| Staff birthday correction | Month membership and page boundaries | Club acknowledgement purges all pages and drops cursors. Reapply predicates from page one. |
| Manual gift, replacement, birthday override or policy, reward publication or withdrawal | Available award and stamp predicates | Same all-page purge. Preserve command key, confirmation and receipt. Uncertain Club writes also purge defensively. |
| Levels, points or stamp configuration | Tier labels, ranking, thresholds, eligible stamps and rewards | Same purge on Club writes. Pure points balance is not a directory column. The broad Club hook also covers brand writes. |
| Campaign commands | Issued rewards affect available-only membership | Existing report invalidation callback also purges directory pages after applicable commands. Later worker effects use the external path. |
| Local settlement | Visits, last activity, spend order, level progression, stamps, points and award use | Settlement acknowledgement invalidates the directory, including a dismissed panel. Uncertain active settlement recovery also purges. No amount is patched locally. |
| Registration, member self-edit of name or phone, external visibility or status change | Total, identity matching, name order, newest order and cursor boundaries | External path. The administrator has no general name or phone editor. Staff profile correction is the birthday command. |
| Other devices, reversals, compensation, reward grants, expiration, restoration, redemption, holds, automated birthday gifts and campaign delivery | Potentially every predicate or sort involving activity, spend, tiers, stamps and rewards | External path. No new event feed. A stale return or focus reconciles, visible hard expiry replaces, and hidden tabs discard. Remote cursor drift can require returning to page one. |

All-page purge removes inactive entries immediately. A mounted reader reconciles through its subscription. Otherwise the next visit reads on demand. Existing Overview invalidation on Club and campaign commands is preserved. An Overview read alone cannot evict directory entries.

## Production measurements

Application revision `fec615709596d7ae0dcc138af049fa86dca86f04`. Same Windows machine, Node 26.13.1, Chrome 159.0.8154.113, Next production builds with private-map check, PostgreSQL 17, same local HTTPS ingress, no network shaping for primary timings. Separate clean worktrees and fresh databases. Synthetic cohorts at zero, 100, 1,000 and 10,000 members. Each nonempty increment adds 24 active members with one to three valid settlement fixtures, different spend levels, points, stamps and rewards. Most members are inactive. No hosted latency or physical device conclusions.

Two alternating runs per build, five passes through eleven destinations per run at 10,000 members. Timing starts at the final Customers or Back to customers activation, ending on the first animation frame with the expected rendered row and enabled controls. Gaps count returns with a missing frame. The separate sidebar trip includes leaving Customers, the destination, returning via Club Settings and the final activation. These measurements include browser and framework scheduling and do not establish physical paint time.

| Journey | n per build | Base median / p95 / max ms | Candidate median / p95 / max ms |
|---|---:|---:|---:|
| Warm rows and controls | 110 | 30.65 / 39.1 / 140.2 | 8.85 / 11.5 / 18.8 |
| Direct Club or profile | 60 | 31 / 41.9 / 140.2 | 9.75 / 11.9 / 18.8 |
| Final activation after sidebar | 50 | 30.35 / 36.1 / 39.1 | 7.7 / 10.5 / 11.2 |
| Entire sidebar trip | 50 | 118.07 / 175.6 / 181.82 | 95.07 / 139.85 / 150.59 |
| Run one | 55 | 32.7 / 41.9 / 140.2 | 8 / 11.5 / 12.7 |
| Run two | 55 | 29.5 / 32.6 / 139.4 | 9.3 / 11.8 / 18.8 |

Warm directory POSTs, full skeletons and returns with missing frames each fell from 110 to zero. Browser errors were zero on both. The driver probe recorded 551 and 550 associated calls before, zero after. One additional rate-limit cleanup explains the odd count. This excludes unrelated work such as Settings, report and profile requests. No duplicate matching requests were needed.

Cold row medians across six activations were 28.1 and 25.7 ms. Controls were usable at 28.1 and 8.55 ms. Individual row times for 100 / 1,000 / 10,000 were 33 / 26.3 / 35 and 29 / 19.3 / 27.2 before, 23.4 / 26.8 / 30.8 and 24.6 / 23.9 / 29.8 after. The empty installation was checked separately. These small samples do not establish a cold speedup. Across 116 baseline nonempty listing requests the median server time was 22.06 ms, including 9.35 ms for the listing query and 2.34 ms for staff queries. The six candidate cold requests mixed database sizes and are unsuitable for a direct SQL speedup claim.

| Added delay ms | Base rows ms | Candidate restored ms | Candidate refresh observed ms |
|---:|---:|---:|---:|
| 100 | 142.1 | 18.9 | 154.9 |
| 300 | 344.6 | 16.8 | 345.1 |
| 1,000 | 1,050.5 | 17.0 | 1,042.3 |
| 3,000 | 3,046.7 | 19.2 | 3,049.6 |

Each delayed return made one request. Browser time was advanced 16 seconds before returning. The real response was withheld at the browser. Timing here includes Playwright visibility checks and response completion. A separate 503 retained eligible rows and manual reload recovered.

Single Playwright action-to-assertion samples below include automated input, actionability and transitions. They are diagnostic, particularly the slower correction sample. Both commands intentionally force a new read. The return after the correction also exercises focus restoration. No command speedup is claimed.

| Action | Base ms | Candidate ms | POSTs before / after |
|---|---:|---:|---:|
| First search | 46.1 | 46.0 | 1 / 1 |
| Repeat | 30.9 | 7.5 | 1 / 0 |
| Different | 46.2 | 39.9 | 1 / 1 |
| Combined filters | 349.8 | 343.5 | 1 / 1 |
| Sort | 108.6 | 107.5 | 1 / 1 |
| Next | 326.7 | 219.8 | 1 / 1 |
| Previous | 122.7 | 25.8 | 1 / 0 |
| Return after birthday correction | 50.4 | 112.9 | 1 / 1 |
| Return after gift | 46.3 | 45.7 | 1 / 1 |

After a birthday correction, the original single Playwright return rose from 50.4 to 112.9 ms. Ten alternating corrections per build gave median action-to-assertion times of 65.02 vs 93.04 ms. A second ten in reverse build order gave 59.87 vs 62.71 ms. In that second run the click-to-first-frame median for the expected visible row was 31.95 vs 31.85 ms (max 35.4 vs 35.9). Resource timing showed median request start at 1.4 vs 2.4 ms and duration 21.6 vs 22.0 ms. Every return made one required directory POST. The larger automation delay varied between runs and did not reproduce in the frame sample. Its exact cause remains uncertain.

In a separate Chrome diagnostic over 20 Settings returns per build, median Performance.getMetrics deltas in milliseconds were 17.31 → 12.86 for total task time, 4.59 → 5.81 for script, 1.26 → 1.13 for layout and 2.60 → 1.75 for style recalculation. Counters span activation through the row assertion and overlap. Script work increased despite lower total task time. Directory reads fell from 20 to zero.

To repeat these supplemental diagnostics, start at the 10,000-member stage in the directory runner. Take Chrome counters before clicking Customers and after verifying the first row. Then use the correction sequence from the review journey, alternating 8 March 2000 and 29 February 2000. Time Back to customers through the first-row assertion. For the frame sample also register a capturing click listener and sample the expected first row with nonzero height on each animation frame. These diagnostics used temporary instrumentation outside the committed runner.

Separate React DevTools hook runs counted 496 versus 442 whole-root commits across 55 returns. These include unrelated route work. No component CPU duration is inferred. Warm Overview median was 10.8 ms on both builds across eight returns each, with a single initial analytics read per run. Existing rollover and hard-expiry tests remain in the focused suite.

Unforced V8 used heap before and after each run was 21.03 → 23.85 and 23.14 → 26.98 MB before, 21.41 → 17.75 and 21.00 → 18.64 MB after. Garbage collection timing varies. These observations do not measure retained bytes per member.

| Route or shared surface | Base gzip bytes | Candidate gzip bytes |
|---|---:|---:|
| Public Menu | 244002 | 244002 |
| QR Menu and checkout | 244002 | 244002 |
| Customer Club and member workspace | 205865 | 205865 |
| Tracking | 182092 | 182092 |
| Tables | 270595 | 271570 |
| Orders | 256877 | 257796 |
| Menu administration | 254626 | 255545 |
| History | 251361 | 252280 |
| Club Overview and Customers | 344119 | 345825 |

Sum of unique production rootMainFiles and entryJSFiles per route, gzip level nine per chunk. Shared admin code pays for lifecycle management and the transport. Club also includes the results presentation. These static totals exclude lazy interaction-only chunks, runtime execution and HTTP cache effects.

## Memory and isolation probe

A dedicated Chrome run used HeapProfiler.collectGarbage before Runtime.getHeapUsage, never during navigation timings. Page heap was 6.69 MB initially, 7.66 / 8.04 / 8.13 MB at 100 / 200 / 300 distinct submitted searches and 7.90 MB after the session-change signal. This includes framework, browser and instrumentation allocations. Four recent keys reused without a read. The fifth required a read. A synthetic persisted pagehide/pageshow removed all rows and required another read. A separate real cross-tab logout aborted a held decoded response. The unit probe directly verified the four-entry bound, release of inactive subscriptions and zero retained entries after loss. One directory reader subscribes while visible, none on other routes. The scheduler has one domain deadline, one selection timeout and one timeout per in-flight key. A pending background indicator has its own 300 ms delay. These are code-level bounds, not a browser-wide timer census.

## Reproduction

Use isolated clean worktrees for base and candidate. Copy the candidate test harness only into the baseline worktree. Use the same Node and Chrome versions, Docker PostgreSQL 17 and the repository's local HTTPS ingress. Do not copy environment files. Build in each worktree with the credential-free loopback placeholders from [CI](../../.github/workflows/ci.yml). The visit runner starts the disposable database, seeds credentials locally, and launches next start. Never use a hosted connection.

~~~powershell
npm ci
$env:DATABASE_DRIVER = "postgres"
$env:DATABASE_URL = "postgres://127.0.0.1:5432/clickmenu"
$env:SITE_URL = "https://example.invalid"
npm run build
$env:DIRECTORY_OUTPUT = (New-Item -ItemType Directory (Join-Path $env:TEMP ([guid]::NewGuid()))).FullName
npm run test:e2e:visit -- --capacity --directory
~~~

Use a new output directory for every run. Add `--baseline` only to observe the original implementation. Repeat twice per version. Use `--review-directory` for delayed reads, search, filter, pagination and command reconciliation. Use `--record` for synthetic captures, `--render-count` for root commits and `--directory-memory` for the separate candidate Chrome heap probe. Set DIRECTORY_ENGINE to firefox or webkit for additional review runs. The review suite uses the real correction and gift paths against disposable data. Local outputs must stay outside Git.

Use `--directory-faults` separately on the candidate for offline recovery, HTTP 500, malformed payloads, rate limiting, expiry with an outstanding refresh and denial followed by history traversal. Run this and the review journey in Chrome, Firefox and WebKit.

For manual acceptance run `npm run dev` with an existing safe development configuration and synthetic members. No database reset, new service or migration is needed. With a shared development database stick to read-only navigation. Sign in and open Club, then Customers. Inspect POST bodies locally without saving traces.

1. Throttle the first request. Look for search, sort and row placeholders. Restore normal speed, submit a search and open a profile.
2. Go Back within 15 seconds. Check row focus and scroll. Try Tables → Club → Customers. Settings should open first. Confirm one initial directory read and no redundant fresh read.
3. Leave again for 16 seconds. Throttle the return. Eligible rows stay visible while a single request updates them. Briefly block that request to exercise retry.
4. Leave for over 60 seconds or block a refresh across hard expiry. Expired rows must disappear. A full document reload also needs a read.
5. Keep two windows visible and sign out in the other. Verify rows disappear and Back cannot restore them. Sign in again for a clean authorized read. Repeat with French, Arabic and keyboard navigation.

## Local verification

The complete uninterrupted checkout run passed 553/553 in 16.6 minutes and the cross-engine workflows passed 93/93 in 5.8 minutes at `5c5b943`. Subsequent changes only added separate memory and transport probes and documentation.

The base ran 823 unit tests. The clean candidate at `55a8267` passed 831/831, clean installation, TypeScript, ESLint and production build including the private source-map check. The focused read suite passed 53/53. Dependency tree inspection and both npm audits passed with zero reported vulnerabilities. Installation warned about the existing ESLint version and ignored esbuild install script. No package, lock, migration, schema, workflow or skill changes.

The runtime at `fec6157` passed the disposable PostgreSQL 17 schema, drift, authentication, CRM, loyalty, rewards, campaign, reporting and reconciliation checks including time-zone boundaries. The interactive administrator CLI requires Linux util-linux script and was skipped on Windows. Other passing checks included tracking recovery (34), transaction tests (5), dine-in orders (37), catalog review (10), image lifecycle (14), ingress, application health (1) and smoke (5).

Browser journeys passed for administration, Club, member workspace, profile correction and recovery, native and fallback history, campaigns with analytics, Arabic commercial visits and settlement, automatic recognition, rewards and issued vouchers with lost-receipt recovery. The standalone campaign recovery journey was also exercised earlier in development. The three-engine directory review and fault probes passed. The memory run used Chrome alone.

## Scope and evidence limits

The legacy workspace test reproduced the same timeout on the base and candidate. An invalid custom range intentionally hides Overview results, including the invitation. The test now proves this and selects the committed month before clicking the QR action. The navigation regression uses a controlled stale clock to preserve its one-read expectation. The fixture starts a new document after external insertion and before a decoded-response race so a legitimate cache hit cannot bypass the test.

PERF-01B2B and PERF-01B2C remain open, including separate evaluation of profile, history and configuration ownership. Realtime changes, broader operational loading, hosted latency, physical device acceptance and deployment remain outside this change. Playwright simulated persisted transitions do not prove native back-forward cache admission on every platform. Local results do not establish production capacity.
