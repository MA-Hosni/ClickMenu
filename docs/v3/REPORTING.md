# Club Overview | R14

Open Club → Overview as the administrator. Use the interval and restaurant timezone printed above the figures when comparing reports. The restaurant may have sales without members. Member association alone establishes no incremental revenue.

## Reading the report

[GET /api/admin/club/analytics](../../app/api/admin/club/analytics/route.ts) requires secure transport and the staff session. Only the period is remembered within the tab. The private no-store response contains aggregates, timestamps and campaign names. No addresses, visit keys, member identifiers or credentials are needed. After authorization the [report](../../features/admin/operations/analytics.ts) sets a local 12 second statement timeout, reads the restaurant clock and runs **one** parameterized commercial statement. Its snapshot sees committed changes together. A concurrent commit can appear on the next refresh. The clock is sampled immediately before aggregation. No maintenance, dispatch, benefit selection or accounting writes occur.

Use period=today, yesterday, week (7 days), month (30 days), current (month to date), lastMonth (previous calendar month), all or custom. Custom uses inclusive from and to in YYYY-MM-DD order, years from 1000, ending by today. Only page (zero based, up to six digits) is optional. Duplicate and unknown fields fail. Local midnight through the following exclusive midnight uses restaurant_settings.timezone with Africa/Tunis fallback. Timestamp events use these boundaries even on 23 and 25 hour days. Settlements and loyalty entries retain their recorded local dates. Legacy closures use Tunis as in History. Changes to settings do not move settled visits.

New members and linked tender compare with the immediately preceding equal number of calendar days. A partial today compares to a full preceding day. Show absolute change including from zero. All time has no comparator. Trends show sums over at most 30 equal-width groups of civil days (last may be shorter), zero filled from the lower bound or earliest relevant fact. The table and range control expose the same points.

## Metric dictionary

| Display | Grain and calculation |
| --- | --- |
| Registered and joined | Current members count and subset whose created_at falls inside the window. No reconstructed historical membership. |
| Paying and returning | Distinct settlement members with positive unreversed tender in the interval. Returning requires another earlier such visit, including a second visit within the interval. Count each person once. |
| Active, inactive, lapsed, never | Current positive payment in the latest 30 restaurant dates including today makes a member active. Inactive = registered − active. Never has none lifetime. Lapsed = inactive − never. |
| Restaurant finances | One closed table_visits record with at least one dine_in_orders row. Aggregate payments and payment_reversals per visit before joining visit_settlements. Original gross = original discounts + original tender + unpaid outstanding. Collected = tender − reversals. Count reversed bills and show their discount correction on the original day even for later reversals. |
| Linked revenue, average and frequency | Sum collected for linked bills. Average = linked millimes / positive linked visits rounded to nearest millime. Frequency = positive linked visits / paying members rounded to hundredths. Zero denominators display unavailable. Fully discounted, ordinary zero, rejected and unpaid are separate restaurant counts with no invented payment. |
| Qualifying and lifetime | Sum signed loyalty_entries.spend by original local_date and over all history respectively. A nonqualifying collection can contribute to cash without contributing to eligibility. |
| Tier members and promotions | Current highest effective tier_events rank per member through tier_versions, base rank for no event. Include configured empty tiers. Count effective promotions by earned timestamp and rank. Exclude revocation entries and their canceled events. |
| Stamps | Count +1 entries and −1 compensations by local date, then subtract. Each stamp grant issued in the interval represents one completed cycle. Count grants with a deficit event separately. Show the current loyalty_policies goal via club_settings if configured. Existing grants preserve frozen card terms across policy changes. |
| Rewards and birthdays | Cohort = issued_rewards created in the window, including void grants. Group by frozen reward_versions kind (percentage, voucher, dish, category, unrestricted) and independently by stamp, birthday, manual and campaign origin. Never add both groupings together. Birthday uses the actual grant, including overrides and leap-day rules. |
| Redemption | Current effective redeemed count / all grants in that cohort, rounded to basis points or unavailable with no issues. reward_events redemptions net of restores determine usage. Void, expired and currently available are separate. Active holds, future validity and retired targets can keep grants unavailable. Ever restored overlaps current status. |
| Uses and discount cost | Independent window by closure, even for earlier grants. Use the immutable settlement discount backed by line allocations after caps and payable extras. Exclude reversed settlements. Tier + stamp + birthday + manual + campaign = effective discount = original discount − reversed discounts. Single benefit per bill. Never deduct it again from collections. |
| Campaigns | Eight publications per page by campaigns.cutoff, newest first. Current cumulative results for those publications. Count frozen mail_jobs once each, sum attempts separately. Queued, sending, provider accepted, delivery failed, interrupted/uncertain and skipped including canceled reconcile to audience. Match campaign source and member to grants, including when mail fails. Rate = currently redeemed / issued or unavailable. Cost sums effective settlements for those grants through refresh. No open, click or conversion inference. |

## Reconciliation pack

Use matched windows within each isolated fixture. These are independent datasets. Monetary figures are millimes.

- Visit browser checks cover multiple rounds and quantities. Gross 23,200 less 0 for guest, automatic, cashier or explicit opt-out yields 23,200. Birthday dish with payable extras costs 6,800 leaving 16,400. Direct percentage costs 3,480 leaving 19,720. Later tea costs 4,200 leaving 19,000. Oversize campaign voucher costs 23,200 leaving zero with no artificial tender.
- Accounting browser check against History gives 205,000 = 21,000 + 169,000 + 15,000. Reverse 19,000 and remove 1,000 discount to obtain 150,000 collected, linked and qualifying and 20,000 effective tier expenditure. One each fully discounted, ordinary zero and unpaid.
- [Schema cases](../../tests/integration/report-postgres.mjs) cover empty and never paid, one millime across leap midnight, pending payment and reversal commits, rank compensation, manual voucher of 15,000 capped at 12,000, restore, expiry, reuse and History. CRM checks 100 payers at 23,000 on 1 January 2026 and 3,000 qualifying for one repeat member on 1–3 March. A frozen three-stamp card completes once under the successor goal of eight.
- [Dashboard journey](../../tests/e2e/analytics.mjs) adds 1,200 synthetic registrations and 28 paid bills split 6/6/6/5/5 across five people. Eight completed cards at goal three. Club lunch adds a sixth payer and 8,200 collected today, matching History after 15,000 campaign benefit. Last 30 days show 1,226 registered now, 301 new, 6 active, 1,220 inactive including 1,219 never, five returning, 29 payments, 1,028,846 gross, 1,013,846 linked and qualifying, 34,960 average, 4.83 visits and 1,036,846 lifetime. Previous window has 23,000. Olive has one recipient, two attempts and one grant. Winter has 25 recipients, 24 canceled and one terminal outcome.

## Local plan measurements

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

## Windows rehearsal and recovery

Run in a clean checkout with Docker and local Chrome, without application credentials. Use a fresh local folder for optional video and PNG output.

```powershell
npm ci
npm test
$env:CLICKMENU_TEST_CHROME='1'
$env:M08_BENCH='1'
npm run test:integration:schema
npm run test:e2e:visit -- --accounting
$env:M08_REVIEW_DIR=Join-Path $env:TEMP ('report-'+[guid]::NewGuid())
npm run test:e2e:club -- --administration --campaigns --analytics
```

Refresh after a transient failure or correct the dates. Authenticate again on expiry. Changing filters aborts obsolete requests. Returning to a visible tab or passing restaurant midnight refreshes the snapshot. If reconciliation or numeric safety fails, use History independently and investigate redacted server incidents. Do not repair evidence from the dashboard. Rolling back this application change requires no database reversal. Owner gates include remote security, CI, reviews, preview, real devices and restaurant reconciliation.
