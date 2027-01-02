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

## Stage 2 corrective review

Reviewed the open draft at `db13f6d023e7f1339b572633eac7da1b5ba33a02` against `3999d8f`. Both jobs of [run 53251528320](https://github.com/MA-Hosni/ClickMenu/actions/runs/53251528320) passed. The previous Vercel comment reported an ignored build. This section supersedes the affected lifecycle statements above and preserves the original observations.

### Findings and reproduction

All five Minor findings were confirmed against Stage 1 using isolated builds. The first two were inline quick wins. Three appeared only in the review body with a low-value classification.

| Finding | Before | Corrected behavior |
|---|---|---|
| [A · Functional correctness](https://github.com/MA-Hosni/ClickMenu/pull/122#discussion_r5120821713) | The selector mounted against an empty list. When options arrived its uncontrolled value stayed on All. | Each opening initializes a controlled sheet draft. A disabled placeholder represents an unavailable selection. Apply, including implicit submit, waits for valid options. Known archived levels remain labeled and selectable. Deliberate clear and cancellation are independent. Other date, number, month and sort inputs do not rely on asynchronous options. |
| [B · Security and privacy, CWE-613](https://github.com/MA-Hosni/ClickMenu/pull/122#discussion_r5120821716) | A rejected review allowed navigation into Club. Denials in other paths were local, swallowed by recovery or hidden behind sequence checks. | One settlement transport checks the captured layout lifetime and handles denial before component guards. Seven paths were exercised at both status codes. A delayed denial after dismissal also cancels a decoded background refresh. |
| C · Data integrity and integration | Under a real visit row lock, both confirmation paths failed the second-read assertion. The retained page showed the pre-commit visit count. | Reconcile after independent verification in both paths. A zero closure changes visits even without payment. The commercial verifier retains all original identity, amount and outcome tests. |
| D · Functional correctness | The active subscription sent its old cursor even after the owner cleared selection. The unit probe observed two calls instead of one before first-page subscription. | Detach the paginated subscriber before purge queues work. Reset only page, cursor and ancestry in the mounted query. Keep submitted predicates, sort and unsent text. A paid member moves from row 21 to row one with a single replacement request. |
| E · Functional correctness | After dismissal and a lost committed response the next directory request never arrived. | Record dispatch separately from local sequence. Invalidate before the panel guard when a write may have committed. Suppress obsolete feedback and retain the encrypted attempt for authorized recovery. |

The additional lookup and ownership-reset paths share the same access boundary. The settlement GET requires secure transport and staff authentication. POST also enforces same origin and checks a supplied settlement scope. A 401 indicates missing or invalid authority, including a mismatched POST scope. A 403 can be an origin or transport refusal. It blocks protected reuse conservatively, without asserting that a server session was revoked. Manual redirects, changed table scope and credential replacement are also fenced. A 409 bill conflict keeps the authenticated generation. No new broadcast payload or persistent data was introduced.

The original Overview contract left settlements for later reconciliation. A separate Stage 1 probe verified a local paid close followed by a fresh Overview hit with no new analytics read. Local settlement reconciliation now invalidates reports through their existing stale mechanism. Remote changes still rely on existing freshness and session signals.

The initial implementation at `483f68a` failed checkout case 100. The independent membership group reproduced 29/30 at the missing “Session closed” assertion. A late lookup denial ended private reads and also rejected an already-dispatched successful payment response. Revision `6d752d5d70277c8b79b664f04f8190aef0705e50` allows the matching receipt on the original mounted panel, guarded by the saved record and replacement signal. It does not resume private reads. The same membership suite then passed 30/30. No checkout assertions, timeouts or fixture counts changed.

### Settlement lifecycle matrix

The authenticated layout owns both read domains. The panel sequence controls only its own UI. The encrypted attempt belongs to one session and table. Only the matching record can be removed. A purge cancels pending directory work, drops cursors and reloads the active first page once or defers until return. Overview invalidation marks the existing report stale for reconciliation.

| Transition | Possible close | Directory and Overview | Panel and financial evidence |
|---|---|---|---|
| Review, member lookup or link, ownership reset | No settlement | Keep both unless access is denied | Current panel only. Link or reset requires bill review. |
| Precheck or submission pending | Earlier attempt possible | Keep until outcome | Save encrypted attempt before sending. Never automatically resubmit. |
| Successful matching acknowledgement | Yes | Purge directory and invalidate reports | Current panel clears matching attempt. Dismissed panel leaves it for recovery. |
| Lost acknowledgement or timeout after dispatch | Unknown | Purge and invalidate even after dismissal | Keep attempt. A current panel may independently check zero closure. |
| Verified zero closure on read or during recovery | Yes | Purge and invalidate again because a replacement read may precede commit | Require matching table, visit and zero history. Retire only matching evidence. |
| Definitive conflict (409) | Rejected command | No session expiry or successful-close signal | Current panel reports changed bill. Preserve existing conflict handling. |
| 401, 403, changed scope or authentication redirect | Earlier attempt possible | End this authenticated read lifetime, stop both domains | Block use of stale financial scope. Keep encrypted evidence. |
| Panel dismissal or table change | Unchanged | Still handle authoritative responses in this lifetime | Suppress obsolete panel updates. |
| Session replacement | Unchanged | Old owner cannot affect replacement | No evidence transfer between scopes. |
| Successor visit or unrelated history | Unproven | No confirmation by inference | Never attribute the old closure to a new party. |

### Transaction and privacy evidence

The [corrective fixture](../../tests/e2e/directory-corrective.mjs) uses a synthetic 10,000-member database, a 21-person search and the served-visit accounting fixture. With descending spend the last member on page two moves to first after a 23,200 millime card payment. While the acknowledgement is held, the panel closes and the directory mounts. Releasing it causes one replacement read without cursor, page or duplicate command. The separate pending-page case holds decoded JSON and checks cancellation before releasing it.

For zero recovery, an independent PostgreSQL connection locks the visit. The browser sends the real command. Once pg_blocking_pids identifies a waiter, a controlled transport shim rejects the client promise with TimeoutError while the transaction remains alive. A replacement read shows zero visits and an independent query confirms no committed row. Release the lock and confirm the real response. In one run a reopened panel uses history. In the other the catch-path history request is released after dismissal. Both paths failed the second-read assertion on Stage 1. Both now show one visit and two required directory reads across the barrier. Each produced one command receipt, a released assignment, one closed visit, zero tender, no payments, zero loyalty earnings, stamps or points credits. The paid case produced one payment, receipt, earning, stamp and points credit. Neither path consumed an award.

Chrome exercised 25 corrective scenarios. Denials covered both 401 and 403 for seven paths. The injected denials test browser handling. They do not simulate actual server credential revocation. The independent review journey signs out in a second tab, holds a decoded response and signs in again. Firefox and WebKit repeated cold filters, mounted cursor reset, late denial, 403 review, locked recovery, dismissed loss, transport faults and directory review. The filter journey includes a failed query, leaving and returning, options held across unrelated edits, explicit clear, keyboard cancellation and reopening, French and Arabic mobile widths and an injected archived label. Server queries reject unknown levels. Unavailable options cannot silently submit All.

The browser probes include a session-replacement signal while a real paid response is held. The obsolete operation cannot display a receipt or remove durable evidence. Hidden and persisted lifecycle tests use controlled browser events. An operating system can suspend timers and browser back-forward cache admission is platform-dependent. A browser cannot discover an otherwise silent external change or remote revocation before its next authoritative signal.

### Financial and verification gates

Fresh visit and History reconciliation against the corrected runtime used integer millimes. Each fixture ran against its own disposable PostgreSQL database.

| Fixture | Gross | Discount | Tender |
|---|---:|---:|---:|
| Guest | 23200 | 0 | 23200 |
| Automatic member | 23200 | 0 | 23200 |
| Cashier association | 23200 | 0 | 23200 |
| Birthday dish | 23200 | 6800 | 16400 |
| Cashier percentage | 23200 | 3480 | 19720 |
| Round-two tea | 23200 | 4200 | 19000 |
| Oversized voucher | 23200 | 23200 | 0 |
| Explicit no benefit | 23200 | 0 | 23200 |

Guest, automatic, cashier, lookup race, accounting, unpaid and Arabic commercial journeys passed. Benefit checks exercised receipt replay, refusal of changed payloads and redemption counts. Accounting and schema coverage included assignment release, successor isolation, zero payment, original and reversed revenue, loyalty and points compensation, frozen terms, stamp progression, reward restoration and automatic issuance uniqueness. The server financial paths and schema are unchanged.

At `6d752d5` the uninterrupted checkout command passed 553/553 in 21.3 minutes. The initial 552/553 run and subsequent independent failure are separate evidence. No passing retries were combined. The final source adds only tests and documentation after that application revision.

Clean worktree `ec52639` passed installation, dependency tree, TypeScript, lint, 832/832 units, 55/55 focused read and zero-close tests, production build and private maps, 1 health, 5 smoke, 2 ingress, 34 tracking, 5 transaction, 37 dine-in, 10 catalog and 14 image assertions. Both npm audits reported zero vulnerabilities. The install repeated the existing ESLint deprecation and ignored esbuild install-script warnings. Schema, CRM, staff and membership authentication, reporting, campaigns, rewards and reconciliation passed on PostgreSQL 17. Linux interactive CLI checks were skipped on Windows. Migration generation found no drift. All 11 SQL files and 11 snapshots have matching committed SHA-256 values against Stage 1. SQL files retained LF bytes.

Club, administration, native and fallback profile history, profile editing, member workspace and campaign analytics passed on the corrected application. One earlier campaign run at `483f68a` missed the empty-period “Unavailable” message after returning from History. A Stage 1 comparison showed the restored controls before the report. It passed, as did the corrected application with the original fixture. The exact failing HTTP outcome was not captured. To avoid overlapping reads against the single report slot, `832a622` now requires the restored 8.200 TND before applying the empty range. The stronger campaign fixture, lint and 832 units passed again.

### Matched performance comparison

The corrected production application is `6d752d5`. Both Stage 1 and the candidate used matching production builds on the original machine with Node 26.13.1, Chrome 159.0.8154.113, disposable PostgreSQL 17, synthetic 0 / 100 / 1,000 / 10,000 cohorts and local HTTPS. Heavy suites finished before timing. For each build two independent 55-return series ran in B C C B order using the original frame boundary and eleven destinations. Main numbers below are retained historical evidence. The original Stage 1 delivery is above. The middle column below is fresh.

| Measure | Main | Stage 1 rerun | Stage 2 |
|---|---:|---:|---:|
| Warm rows and controls median / p95 / max ms | 30.65 / 39.1 / 140.2 | 7.8 / 11.7 / 139.2 | 7.7 / 11.7 / 140.8 |
| Warm median by run ms | 32.7 / 29.5 | 8.7 / 7.7 | 8.2 / 7.2 |
| Direct / after sidebar median ms | 31 / 30.35 | 9.2 / 7.1 | 9.4 / 6.75 |
| Cold rows / controls median ms (6) | 28.1 / 28.1 | 35.4 / 7.05 | 25.85 / 6.8 |
| Warm POSTs / associated driver calls | 110 / 1101 | 0 / 0 | 0 / 0 |
| Warm skeletons / gaps / browser errors | 110 / 110 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| React root commits over 55 returns | 496 | 441 | 439 |
| Overview median ms (8) | 10.8 | 10.25 | 11.75 |
| Initial analytics reads per run | 1 | 1 | 1 |

Each new run showed just four listing queries including the empty installation. The six nonempty cold POSTs per build had median server / listing times of 24.47 / 4.24 and 16.47 / 2.20 ms. Mixed sizes and small samples preclude a SQL speedup claim.

The highest warm observations were profile returns. A separate C B B C diagnostic alternated 20 Overview and 20 profile returns per run. Across 40 profile returns per build, medians were 8.55 and 8.40 ms, p95 9.7 and 12.5 ms, maxima 141.4 and 139.4 ms, with no gaps or directory requests. The isolated long frames occurred on both builds. Their exact cause is unknown. Across 40 warm Overview returns per build, medians were 9.55 and 8.60 ms, p95 12.7 and 12.0 ms. The small initial increase did not persist. One initial report read occurred per run.

| Automated interaction ms | Main | Stage 1 rerun | Stage 2 |
|---|---:|---:|---:|
| First search | 46.1 | 42.37 | 44.22 |
| Repeat | 30.9 | 7.66 | 7.04 |
| Different | 46.2 | 38.83 | 39.10 |
| Combined filters | 349.8 | 337.67 | 314.66 |
| Sort | 108.6 | 111.48 | 105.95 |
| Next | 326.7 | 348.67 | 350.16 |
| Previous | 122.7 | 22.94 | 25.37 |
| Correction | 50.4 | 70.08 | 70.39 |
| Gift | 46.3 | 46.68 | 46.62 |

Repeat and Previous cost zero matching reads on both reruns. All other actions in the table made one directory read. Single observations include automation. Chrome cold filter opening through the disabled-select assertion took 24.43, 32.92 and 54.55 ms in English, French and Arabic in the functional run. The original select failed the preservation check.

| Added delay ms | Main visible ms | Stage 1 restored / completed ms | Stage 2 restored / completed ms |
|---:|---:|---:|---:|
| 100 | 142.1 | 21.78 / 157.27 | 17.33 / 157.02 |
| 300 | 344.6 | 17.00 / 344.68 | 17.12 / 336.87 |
| 1000 | 1050.5 | 20.48 / 1051.31 | 17.28 / 1052.87 |
| 3000 | 3046.7 | 17.35 / 3051.01 | 17.14 / 3046.74 |

Each stale refresh issued one request. The correction diagnostic followed the Stage 1 click-to-visible-row method in C B B C order with ten alternating birthdates per run. All 20 returns per build made one read each. Playwright medians were 91.64 and 84.41 ms, while browser frame medians were 36.35 and 33.25 ms (p95 40.1 and 40.3). Resource start medians were 2.7 and 2.6 ms and durations 26.05 and 24.30 ms. Historical frame medians were 31.95 and 31.85 ms. Automation variance remains. No reproducible visible-row slowdown was established.

Unforced page heap in MB was 21.12 → 19.18 and 24.62 → 19.72 on Stage 1, 21.50 → 26.23 and 21.02 → 20.55 on Stage 2. In a separate controlled GC run, page heap was 6.59 MB initially, 7.56 / 7.98 / 8.05 after 100 / 200 / 300 distinct searches, 7.82 after loss. Four keys reused, fifth fetched. The active subscription was retired synchronously at invalidation and a pending page was aborted. Inactive pages do not trigger a replacement. These are behavioral bounds and whole-page samples, not a heap attribution or global timer census.

Gzip bytes using the Stage 1 entry-chunk union remained 244002 for Menu and QR checkout, 205865 for customer Club, and 182092 for Tracking. Administration increased by 67 shared bytes. Club Customers and Overview total 345985 (+160 vs Stage 1), Tables 271907 (+337), Menu 255612, Orders 257863 and History 252347. No dependency, lockfile, commercial logic, CI, realtime or customer runtime changes.

The final three-engine checkout workflow command passed 93/93 in 9.7 minutes at the same application revision. For manual acceptance follow the original five steps, additionally opening Filters under throttling with a selected level. Verify Apply waits and the selected level survives. Use the corrective archive for the financial barriers. No live settlement or database reset is necessary.

## Stage 3 corrective review

Starting revision 86dc1cd on [draft #122](https://github.com/MA-Hosni/ClickMenu/pull/122). All six review items were Minor, Quick win. A and D concerned stability and availability. B, C, E and F concerned functional correctness. B and C also affect private staff data.

| Finding | Reproduction on 86dc1cd | Correction |
|---|---|---|
| A | Reset was enabled while the linked bill read was held. | One operation number owns both phases. Only its own cleanup releases sending and busy. |
| B | A same-name session notification stopped reads but left the old panel open. Reopening could never resume the stopped owner. | Offer the same explicit Reload as Club. Bootstrap a new layout through the server session check. |
| C | A member lookup 401 left Cash on screen. | Render the expired state at the bill boundary. Remove the bill, member details and confirmation together. Ordinary lookup failures leave retry available. |
| D | In an isolated probe the original wait never reached cleanup until the signal was manually released. | Register interception first, bound the wait and release gates on failure. Roll back or discard the connection. A separate connection proves NOWAIT access. |
| E | Isolated dispatch selected the benchmark for an empty value. | Validate one known mode before creating the workspace. Corrective runs seed 350 members and skip the scaling loop. |
| F | Injected errors escaped all four early returns in isolated dispatch. | Observe browser-context web errors before opening pages. Check before close and through completion, preserve primary failures and write corrective success only afterward. |

### Ownership and privacy

| Transition | Current owner and allowed presentation | Recovery |
|---|---|---|
| Lookup | Form request and reviewed bill must match. No exclusive sending guard. | Validation, missing member, timeout or network failure permits retry. |
| Link and follow-up | One exclusive sender. Reset, payment and background reads wait. | On failure request fresh review. A late handler cannot unlock another operation. |
| Background or reset | Only the current version updates the bill. Reset owns its own busy state. | Recheck bill changes before payment. |
| Submission or dismissal | Submission owns sending through outcome. Dismissal retires panel updates only. | Preserve encrypted evidence until a matching outcome. No automatic replay. |
| Denial or session change | Both private read owners stop. No bill controls. A matching in-flight close can still report generic completion without customer data. | Keep durable evidence across uncertainty. Ignore obsolete results after replacement. |
| Failed sign-out, peer login or logout | Owner labels cannot distinguish sessions. Keep the stopped lifetime ineligible. | Explicit Reload respects unload guards and verifies the cookie. Valid sessions get fresh reads. Missing or unverifiable sessions return to sign-in. |

The explicit action avoids automatic reload loops and preserves the catalog draft warning. A silent revocation still requires an authoritative signal. The session fixture exposes a second login form with one mocked anonymous bootstrap, then performs a real sign-in against disposable PostgreSQL. It also holds verification and covers sign-out aborted before processing and lost after processing.

### Functional verification

Runtime b4a3cab, runner fe34a40 and navigation synchronization cf4ae2b. Clean installs, dependency tree, unchanged lockfile, both audits, TypeScript, lint, 841/841 units, production build with private-map check, health, smoke and ingress passed. The three-engine workflow command passed 132/132. The first checkout run (563/566) exposed lost “Unable to verify” feedback on changed scope. A focused paid reproduction failed. Restoring that warning with the new reload instruction passed all three unchanged paid, zero and unpaid checks. A fresh uninterrupted checkout run then passed 566/566 in 20.2 minutes.

WebKit initially clicked the outgoing document on reload. The scenario now waits for DOMContentLoaded. A separate WebKit filter timeout did not recur in isolation or the subsequent full set of ten focused WebKit scenarios. Chrome covered all 28 corrective scenarios and Firefox covered ten. Injecting an uncaught exception in a second page failed the shared guard on all three engines. Fresh contexts then passed. Missing history timed out under a real PostgreSQL row lock, followed by a successful independent NOWAIT query.

PostgreSQL 17 tracking (34), transactions (5), dine-in (37) and catalog (10) passed. The isolated schema run used 354 CRM identities and omitted query-plan measurement. The separate campaign integration requires at least 10,000 recipients and rejected the compact fixture. The affected functional subset passed separately, including admin credentials, Club, membership races, reward compatibility, reset, exact replay, reversal and compensation. The original schema and campaign tests are unchanged. Linux interactive CLI unavailable on Windows.

All eight [financial fixtures](#financial-and-verification-gates) reconciled again. The paid cursor case produced one command, receipt, payment, earning, stamp and points credit. Both locked zero-close paths produced one receipt and no payments or credits. All 16 visit and Club runs passed, including accounting, unpaid, Arabic commercial, native and fallback profile history, workspace and campaign analytics.

### Acceptance boundary

Both earlier Desktop ZIPs are preserved byte-for-byte. Their benchmark tables belong to the measured revisions. Under the [owner workflow](PERFORMANCE_ROADMAP.md#verification-policy-for-every-performance-milestone), expensive performance work is deferred until reviewer iterations finish and the owner authorizes final pre-merge acceptance. No new archive, deployment, physical device or hosted performance claim.
