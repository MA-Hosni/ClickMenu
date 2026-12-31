# Club Overview | R14

## UX-03B3 | Identity and effective rates

Schedule revision orders new qualifications, then event time and original rank resolve crossings. Legacy events use time and original rank. A member can have a higher earlier rank after a reorder. Neither that rank nor the highest discount selects the current card. The advertised percentage comes from today's schedule, the personal percentage from valid rights, and the collected discount from immutable settlement evidence. A reversal changes current rights and net collections without rewriting that discount.

Club Overview translates a valid event's original level key into today's schedule before counting promotions. Distribution selects one current holder per member. A rename or a card edit produces no event. Archived keys stay available for historical interpretation. The new customer schedule and near-promotion audience skip archived destinations. Customer detail resolves the effective percentage. History reads settlement rate_source with the legacy tier as fallback. Campaign publication freezes its audience under the existing rules.

The impact preview returns counts and a digest, without member identifiers. A promotion and rate improvement can describe the same person. Read each category independently.

## UX-03B2 | Attribution

Points milestones remain rewards of origin `points`. Count actual issuance and redemption by frozen grant, never by the current threshold or the simulator. The reward library indicates current points bindings, including older reward versions. Existing revenue and discount attribution is unchanged. A qualifying net settlement, the amount of welcome credit and a grant's face value are different quantities. The simulator does not estimate a monetary cost for a dish or a percentage.

Campaign summaries include `publishedOn`, the calendar date of the existing publication cutoff in the report timezone. Omit the internal ID and raw cutoff. Filtering, ordering, eight-row pages and attribution remain unchanged.

Open Club → Overview as the administrator. Use the interval and restaurant timezone printed above the figures when comparing reports. The restaurant may have sales without members. Member association alone establishes no incremental revenue.

## Reading the report

[GET /api/admin/club/analytics](../../app/api/admin/club/analytics/route.ts) requires secure transport and the staff session. Only the period is remembered within the tab. The private no-store response contains aggregates, timestamps and campaign names. No addresses, visit keys, member identifiers or credentials are needed. After [admission](../../features/admin/operations/report-admission.ts) the [report](../../features/admin/operations/analytics.ts) sets a 12-second local statement timeout, reads the restaurant clock and runs **one** parameterized commercial statement. Its snapshot sees committed changes together. A concurrent commit can appear on the next refresh. The clock is sampled immediately before aggregation. No maintenance, dispatch, benefit selection or accounting writes occur.

### Admission and access

- The GET checks secure transport and requires `X-ClickMenu-Report: 1` from Overview. When supplied, Origin must pass the existing trusted origin check. Fetch Metadata, when present, must describe a same-origin request with empty destination and cors or same-origin mode. The marker supports GETs without Origin or metadata. A missing marker or conflicting context returns private 403 before IP lookup, session work or counters. The marker signals intent only. A cross-site navigation could previously initiate a read with a Lax cookie. This does not establish external access to its result or any change to commercial records.
- Resolve the trusted IP and check cookie shape before checkout. Missing or malformed credentials return 401. At most two calls per process may enter preliminary work on the existing pool. One pending invalid check leaves room for another caller, even on the same restaurant network. Once an authenticated operation owns the local slot, new calls fail fast. Two preliminary checks can briefly use both Neon transaction clients or two of five postgres clients. The cap bounds demand without guaranteeing reserved connections or service across instances.
- The short transaction checks the current staff session and credential version. A failed session charges only its hashed IP failure window (90/min). Exhaustion changes the failure to 429. Subsequent checks still distinguish valid staff on that IP. Failed checks never own the report slot. After authorization the caller checks and claims that slot synchronously, before accounting. A competing local owner or full preliminary capacity means 429 without an authenticated charge.
- One ordered PostgreSQL upsert tentatively charges hashed device (30/min) then shared authenticated IP (90/min) in the same database minute. Row conflicts serialize creation, rollover and consumption. A newer stored window wins. If either limit is exceeded, roll back both hits to the savepoint and return the longest applicable Retry-After. Existing counter cleanup and unrelated Club budgets are unchanged. Three devices can use their full allowance on one IP.
- Successful charges commit before the second checkout. A database-wide nonblocking advisory transaction lock on (808,14) admits one commercial aggregate. A cross-process collision costs one admission, as do cancellation, lost response and downstream failure after commit. None of these refund work. The local owner alone clears its slot and each caller releases its capacity only when its underlying transaction settles.
- Each checkout through BEGIN has a two-second caller deadline. A late callback cannot start work. Its process slot remains occupied until rollback and release, so a stuck driver cannot grow an analytics queue. Transaction-local lock waits are capped at 750 ms. Individual authorization statements have two seconds. The 12 seconds applies separately to the report clock and aggregate, not to the entire HTTP request. Browser cancellation suppresses subsequent work and delivery. An already running statement may continue until it finishes or times out. No network-level cancellation or hosted connection guarantee is implied.
- Use the normal staff credential and active session checks on admission. Release those locks before computing. Reauthorize the same cookie, device and credential version with READ COMMITTED after aggregation. Hold shared authorization locks through the final commit. This final decision orders the read against revocation. A revocation committed during aggregation prevents release. A subsequent revocation uses normal session invalidation. Expiry is checked again before delivery and display.
- Contention returns private 429 with a one-second retry hint. Counter exhaustion reports remaining window seconds. The dashboard coalesces changes over 150 ms, disables repeated refresh and requires an explicit retry after throttling. Cooldown belongs to the request version so a queued refresh cannot strand the new controls. No automatic throttle loop. A 401 requires authentication. Unavailable storage, timeout or consistency failure returns a private 503. No failed read substitutes a zero balance.

Use period=today, yesterday, week (7 days), month (30 days), current (month to date), lastMonth (previous calendar month), all or custom. Custom uses inclusive from and to in YYYY-MM-DD order, years from 1000, ending by today. Only page (zero based, up to six digits) is optional. Duplicate and unknown fields fail. Local midnight through the following exclusive midnight uses restaurant_settings.timezone with Africa/Tunis fallback. Timestamp events use these boundaries even on 23 and 25 hour days. Settlements and loyalty entries retain their recorded local dates. Legacy closures use Tunis as in History. Changes to settings do not move settled visits.

New members and linked tender compare with the immediately preceding equal number of calendar days. A partial today compares to a full preceding day. Display current minus previous with direction and prior total, including from zero. For example 1,013.846 − 23.000 = +990.846 TND and 301 − 300 = +1. A fall from 54.984 to 16.525 TND displays −38.459 TND. Equal values show zero. No percentage growth is inferred. All time has no comparator. Trends show sums over at most 30 equal-width groups of civil days (last may be shorter), zero filled from the lower bound or earliest relevant fact. The table, pointer and touch selection, range control, accessible value and output use inclusive dates from the bucket start through the earlier of the report end or start + step − 1 civil dates. A 62-day range has twenty three-day groups and a final two-day group. Single dates stay compact.

## Metric dictionary

| Display | Grain and calculation |
| --- | --- |
| Registered and joined | Current members count and subset whose created_at falls inside the window. No reconstructed historical membership. |
| Paying and returning | Distinct settlement members with positive unreversed tender in the interval. Returning requires another earlier such visit, including a second visit within the interval. Count each person once. |
| Active, inactive, lapsed, never | Current positive payment in the latest 30 restaurant dates including today makes a member active. Inactive = registered − active. Never has none lifetime. Lapsed = inactive − never. |
| Restaurant finances | One closed table_visits record with at least one dine_in_orders row. Aggregate payments and payment_reversals per visit before joining visit_settlements. Original gross = original discounts + original tender + unpaid outstanding. Collected = tender − reversals. Count reversed bills and show their discount correction on the original day even for later reversals. |
| Linked revenue, average and frequency | Sum collected for linked bills. Average = linked millimes / positive linked visits rounded to nearest millime. Frequency = positive linked visits / paying members rounded to hundredths. Zero denominators display unavailable. Fully discounted, ordinary zero, rejected and unpaid are separate restaurant counts with no invented payment. |
| Qualifying and lifetime | Sum signed loyalty_entries.spend by original local_date and over all history respectively. A nonqualifying collection can contribute to cash without contributing to eligibility. |
| Tier members and promotions | Count each registered member once at the latest valid qualification's stable level in the current policy. Fall back to the starting level when there is no valid event. Include empty levels and retained archived holders. Use current localized names and rank. Count qualifying events in the period by their original time, grouped by identity at its current rank. Exclude revocations and revoked events. One transition can cross multiple levels. Reordering or restoring an identity alone creates no historical promotion. |
| Stamps | Count +1 entries and −1 compensations by local date, then subtract. Each stamp grant issued in the interval represents one completed cycle. Count grants with a deficit event separately. Show the current loyalty_policies goal via club_settings if configured. Existing grants preserve frozen card terms across policy changes. |
| Rewards and birthdays | Cohort = issued_rewards created in the window, including void grants. Group by frozen reward_versions kind (percentage, voucher, dish, category, unrestricted) and independently by stamp, birthday, manual and campaign origin. Never add both groupings together. Birthday uses the actual grant, including overrides and leap-day rules. |
| Redemption | Current effective redeemed count / all grants in that cohort, rounded to basis points or unavailable with no issues. reward_events redemptions net of restores determine usage. Void, expired and currently available are separate. Active holds, future validity and retired targets can keep grants unavailable. Ever restored overlaps current status. |
| Uses and discount cost | Independent window by closure, even for earlier grants. Use the immutable settlement discount backed by line allocations after caps and payable extras. Exclude reversed settlements. Tier + stamp + birthday + manual + campaign = effective discount = original discount − reversed discounts. Single benefit per bill. Never deduct it again from collections. |
| Campaigns | Eight publications per page by campaigns.cutoff, newest first. Current cumulative results for those publications. Count frozen mail_jobs once each, sum attempts separately. Queued, sending, provider accepted, delivery failed, interrupted/uncertain and skipped including canceled reconcile to audience. Match campaign source and member to grants, including when mail fails. Rate = currently redeemed / issued or unavailable. Cost sums effective settlements for those grants through refresh. No open, click or conversion inference. |

### Reading a past month

The as-of time for current figures is the printed report snapshot. The selected end date bounds activity. It does not rewind the CRM. A person registered in December contributes to current membership while November is selected and does not count as a November registration. Payments after November can change current active, lapsed and never-paid status without changing November payment counts. A past promotion revoked later is absent from effective progression and current rank. The dashboard does not present a hypothetical rank on the last day of November. Lifetime eligibility and the current card goal also remain independent of the selected window.

A grant issued March 1 and used March 3 is currently redeemed in the March 1 cohort. Its expenditure belongs to March 3. The May fixture publishes May 1, delivers May 3 after two attempts and redeems May 4. May 1 shows one recipient, one accepted message, one grant, one redemption and 15,000 cumulative cost. May 4 shows no new publication, 15,000 effective discount and 8,200 collected.

## Reconciliation pack

Use matched windows within each isolated fixture. These are independent datasets. Monetary figures are millimes.

- Visit browser checks cover multiple rounds and quantities. Gross 23,200 less 0 for guest, automatic, cashier or explicit opt-out yields 23,200. Birthday dish with payable extras costs 6,800 leaving 16,400. Direct percentage costs 3,480 leaving 19,720. Later tea costs 4,200 leaving 19,000. Oversize campaign voucher costs 23,200 leaving zero with no artificial tender.
- Accounting browser check against History gives 205,000 = 21,000 + 169,000 + 15,000. Reverse 19,000 and remove 1,000 discount to obtain 150,000 collected, linked and qualifying and 20,000 effective tier expenditure. One each fully discounted, ordinary zero and unpaid.
- [Schema cases](../../tests/integration/report-postgres.mjs) cover empty and never paid, one millime across leap midnight, pending payment and reversal commits, rank compensation, manual voucher of 15,000 capped at 12,000, restore, expiry, reuse and History. CRM checks 100 payers at 23,000 on 1 January 2026 and 3,000 qualifying for one repeat member on 1–3 March. A frozen three-stamp card completes once under the successor goal of eight.
- [Dashboard journey](../../tests/e2e/analytics.mjs) adds 1,200 synthetic registrations and 28 paid bills split 6/6/6/5/5 across five people. Eight completed cards at goal three. Club lunch adds a sixth payer and 8,200 collected today, matching History after 15,000 campaign benefit. Last 30 days show 1,226 registered now, 301 new, 6 active, 1,220 inactive including 1,219 never, five returning, 29 payments, 1,028,846 gross, 1,013,846 linked and qualifying, 34,960 average, 4.83 visits and 1,036,846 lifetime. Previous window has 23,000. Olive has one recipient, two attempts and one grant. Winter has 25 recipients, 24 canceled and one terminal outcome.

## Local plan measurements at 3d9acab

Windows, disposable PostgreSQL 17, three EXPLAIN ANALYZE BUFFERS samples per interval. [Harness](../../tests/integration/report-benchmark.mjs) shadows financial reads with temporary indexed tables, 100,000 visits over roughly 1,000 days, 200,000 orders, 400,000 line rows, 98,000 payments and every 41st eligible ID reversed alongside the populated CRM and reward fixture. Lines stay outside the aggregation join. The generated sales do not simulate proportional growth of every journal.

| Through 1 January 2026 unless noted | Median execution ms |
| --- | ---: |
| Today | 307.598 |
| Seven days | 325.562 |
| Thirty days | 272.308 |
| From 1 August 2025 | 320.372 |
| All | 367.532 |
| Empty 1 January 2030, SQL only | 301.780 |

These are statement times excluding authorization, transport and rendering. Hash joins, sequential scans, aggregates, indexed lookups and sorts appeared. Lifetime activity still requires historical work even for empty windows. Observed temporary writes reached 2,693 blocks for all time and 1,498 otherwise. No new index justified by these plans. Measure again on representative data if latency or spill increases. No hosted capacity claim.

### Stage 2 local measurements

The same commercial SQL and fixture produced the following medians while local regressions were running. Today 330.021 ms, seven days 322.027 ms, thirty days 324.821 ms, custom 359.019 ms, all 418.203 ms and empty 335.546 ms. Plans still use scans, joins and aggregates with the same observed temporary writes. These samples do not isolate workload noise. The correction limits concurrency without claiming a per-query speedup.

At 3d9acab, five concurrent reads held all five local clients. Both credential and session NOWAIT write probes returned 55P03 and a sixth operation queued. The [new regression](../../tests/integration/report-admission.mjs) blocks only the reporting view. During one blocked report, eight other calls were refused and an independent settlement acquired its client in 5.91 ms and committed in 21.61 ms more. Revocation completed in 3.36 ms. Neither that report nor one racing a credential change returned data. Statement cancellation took 12,013 ms and saturated checkout rejection 2,009 ms. Separate checks cover rollback after lock timeout, client abort, missing relation, cross-instance contention and later recovery.

### Follow-up to 2bb64de

With a session deletion held open, the previous local guard refused staff on both tested IPs. The [isolation fixture](../../tests/integration/report-isolation.mjs) now observes a free aggregation slot and successful reads in 28.97 ms on the same IP and 18.09 ms on another IP. An invalid read took 13.85 ms. Thirty valid reads took 496.39 ms. Sixty subsequent refusals previously raised both counts to 90 and blocked a coworker. Both now stay at 30 until the coworker succeeds.

During a blocked aggregate eight competing requests were refused. Local settlement acquired a client in 0.74 ms and committed in another 13.25 ms. Revocation completed in 3.02 ms. Statement and checkout deadlines fired at 12,018 and 2,006 ms. These are disposable PostgreSQL 17 samples. The commercial query is unchanged and the larger benchmark above is retained evidence.

## Windows rehearsal and recovery

Use Node 26.x, npm, Docker Desktop with Linux containers and local Google Chrome on Windows. Run sequentially in a clean checkout without application credentials. The runners provision disposable PostgreSQL 17 on loopback. Mail goes to a local SMTP sink. Do not supply hosted Neon or Gmail settings. The accounting path returns before reward selection. Each visit command below starts a separate journey. Use a fresh folder for optional video and PNG output.

```powershell
npm ci
npm test
$env:CLICKMENU_TEST_CHROME='1'
$env:M08_BENCH='1'
# Schema, CRM, reward cohorts, pressure, revocation and plans
npm run test:integration:schema
# Guest, automatic member and cashier association, each 23,200 collected
npm run test:e2e:visit
npm run test:e2e:visit -- --member=automatic
npm run test:e2e:visit -- --member=cashier
# Birthday with extras (16,400), cashier percentage (19,720), second-round tea (19,000)
npm run test:e2e:visit -- --member=automatic --rewards
npm run test:e2e:visit -- --member=automatic --rewards --direct
npm run test:e2e:visit -- --member=automatic --rewards --later
# Explicit removal (23,200), oversized campaign voucher (zero, lost response)
npm run test:e2e:visit -- --member=automatic --rewards --remove
npm run test:e2e:visit -- --member=automatic --rewards --voucher --admin-issued --campaign-issued --lost-order
# History and reversal (150,000 collected)
npm run test:e2e:visit -- --accounting
# Club navigation, QR, editing, attribution and reporting
npm run test:e2e:club
npm run test:e2e:club -- --administration
$env:M08_REVIEW_DIR=Join-Path $env:TEMP ('report-'+[guid]::NewGuid())
npm run test:e2e:club -- --administration --campaigns --analytics
```

The browser fixture pins a Tunis date from PostgreSQL before creating lunch and compares identical custom dates in History and Overview. A browser in Los Angeles cannot change the selected civil dates. This browser journey uses one lunch and does not advance the clock. Separate [range tests](../../tests/analytics/comparisons.test.mjs) simulate the following cases. Today has 8,200 before midnight. After midnight the earlier sale contributes zero to Today and 8,200 to Yesterday. A lunch created after midnight again contributes 8,200 to Today. A delayed response uses its own range. Tests cover year rollover and the 23/25-hour Paris boundaries. No production clock override.

Refresh after a transient failure or correct the dates. Authenticate again on expiry. Changing filters aborts obsolete requests. Returning to a visible tab or passing restaurant midnight refreshes the snapshot. If reconciliation or numeric safety fails, use History independently and investigate redacted server incidents. Do not repair evidence from the dashboard. Rolling back this application change requires no database reversal. Owner gates include remote security, CI, reviews, preview, real devices and restaurant reconciliation.

## UX-03C1 | Reading a member statement

Qualifying spend is the signed sum of loyalty ledger spend. Visits count all linked non-rejected settlements, including unpaid and reversed visits. Latest uses settlement time. Average bill rounds the mean original net in integer millimes over non-reversed paid, discounted and zero closures. It includes a fully discounted zero and has no value without a denominator. Positive payers in a profile count visits with positive tender and no reversal. Collected is tender less reversals. Gross and discounts show original billed amounts including later reversals. Outstanding sums unresolved balances. Financial History may group the same facts differently by period or outcome.

Each visit groups its settlement lines across ordering rounds. Historical dish names and quantities come from order snapshots joined to these lines. Frequent dishes count quantities across the full linked history including later reversals, grouped by snapshot product and name. An issued reward's face value is never a measure of spend. The history rate uses the settlement's frozen rate source. Unlinked guest visits cannot match a member.

Points use club_points, original registration terms, current earning terms and the shared next-offer and reactivation projections. A completed milestone means an issuance, whose current usability appears in history. Started stamps resolve through open_card and the original terms, including pending prizes and deficits. A disabled program need not have an applicable card. An entitlement references the immutable version issued to the member. Publishing a replacement or withdrawing the definition affects future issuance. Neither change alone cancels an existing grant. The directory and profile count a grant as available during its validity window if it is unused or restored, has no active reservation and has an applicable target. Not-yet-valid, expired, redeemed, revoked, reserved and retired-target grants are excluded. A valid wallet entry can still fail a cart-specific check. Use the issued minimum, cap, item and discount terms when quoting and redeeming. The last valid instant precedes the exclusive expiry.

## UX-03C2 | Birthdays and manual gifts

The birthday status describes the policy, separately from the state of each issued entitlement. A sent status records provider acceptance. An interrupted attempt remains uncertain. Neither failed email nor a suppressed reminder reverses a wallet grant. Issuance alone contributes no cash or discount. Follow the selected award to the settled visit for gross, actual discount and tender. Expand Visits to inspect the original gross. Payment reversals remain separate evidence.

## UX-03C2 corrective review

Reward history and Visits show the first eight characters of the visit key, matching the financial receipt. This display aid can collide. View visit opens the single matching settlement with its items, frozen benefit, gross, discount, tender, reversal and collected amount. The private POST checks the selected member, full visit and award keys, redemption event, spent state and absence of payment reversal. The browser does not download intervening pages. Back to reward history restores the original query, filters, page and trigger focus from memory. Reload does not persist private navigation.

An issuance visit, hold or later deficit event cannot establish consumption. A restored award loses the old action. If spent again, only the unreversed settlement qualifies. Reversed visits remain in ordinary Visits. Missing or ambiguous evidence has no inferred link. A stale lookup with no match shows unavailable details. After an interruption use Reload to retry the read.

## UX-03C3

[Campaign results](UX-03C3.md) distinguish frozen recipients, delivery attempts, acceptance, issued gifts, current consumption and unreversed discounts. Email activity uses rolling creation periods. Overview retains its own reporting period.
