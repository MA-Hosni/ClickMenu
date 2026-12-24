# Seven-day execution plan | M00 review draft

Start the clock after owner approval. Estimates include implementation, localization, review and automated tests in focused engineer-days. They assume familiar contributors, immediate decisions and an available test environment. They exclude provider approvals and waiting for real device sign-off.

**Estimate 26–40 engineer-days.** Seven days for one engineer cannot deliver the approved scope at production quality. Even five full-time contributors have only 35 nominal days before coordination and rework. Treat day seven as an evidence-based go/no-go. Full delivery in that window is high risk even with parallel staffing. No scope reduction or production authorization is implied.

## Reviewable increments

Each row names proposed PRs in order. Keep schema, generated metadata, guard changes and database tests in the same review. All modules below are proposals unless identified in the [source map](ARCHITECTURE.md). Include test changes under tests/ and dictionary changes with the UI. [Test IDs](TEST_MATRIX.md) are required gates. Administrator-only merges remain with the repository owner.

### M01 · Verified identity and authentication transport · High · 3–4 days

- Requires approved M00 and D1, D8 transport, D9. Establish independent membership without new ordering authority.
- PR A adds members, challenges, sessions, mail job foundation, keyed lookup limits and migration tests in db/, drizzle/, scripts/ and features/members/. PR B adds app/api/club/ auth routes, features/communications/ Gmail adapter, server configuration validation, local capture and login/logout tests. Add Nodemailer and types through the lockfile.
- Accept A1–A4, E1–E3 authentication cases and V1. Verify real adapter against local capture, single consumption, safe recovery and no staff session crossover. Disable join/login and revoke affected member sessions on rollback. Keep additive data and V2 service.

### M02 · Portal and entry · Medium · 2–3 days

- Depends on M01 API contract and D2. Deliver card, join/return, locale and logout first. Integrate actual progress, wallet and history after M04–05. No placeholder launch.
- PR A adds app/club/, proxy.ts, components/customer/, features/storefront/i18n/ and menu link. PR B shares SVG output from features/tables/ with components/admin/tables/ and membership QR management. PR C integrates private projections. No independent migration.
- Accept A3, L1, U1–U2 and R2. Confirm every R3 field on mobile. Revert entry links and portal together, retain valid table QR routes and a logout endpoint.

### M03 · Automatic and cashier association · High · 2–3 days

- Requires M01 and D2–D3. PR A adds unique visit_members and submission/context integration in features/orders/, app/api/dine-in/ and features/storefront/. PR B adds staff lookup and confirmed link to app/api/admin/settlement/, components/admin/tables/Settlement.tsx and recovery tests.
- Accept L1–L4, A4 and F1. Both paths produce the same immutable recipient under races. Keep new links disabled until earning works. On rollback stop new links, reconcile open linked visits with a compatible writer before downgrading.

### M04 · Settlement accounting, earning and tiers · Critical · 5–7 days

- Depends on M03, D4–D6 and a signed-off M05 award interface. Begin invariant tests independently. This owns financial writes.
- PR A adds visit_settlements, settlement_lines, deferred proof and History readers in db/, drizzle/, features/orders/{session,settlement}.ts, features/admin/operations/ and components/admin/history/. PR B adds tier and policy revisions, immutable reward origin/version foundation shared with M05, journal, reversal compensation and accrual in features/loyalty/. PR C connects exact reviews and recovery to the existing staff command.
- Accept F1–F6, S1–S3, C2 and V1–V2. Compare every outcome to V2 plus the new free close. Roll back before activation by retaining additive schema. After activation pause mismatched writes, preserve compatible readers and roll forward after totals reconcile.

### M05 · Single benefit and birthdays · Critical · 5–8 days

- Requires D3–D7 and M04 contract. Pure quote tests and date calculations may start earlier.
- PR A implements features/loyalty/ quoting, grants, reward_events, unique holds and immutable category snapshots. PR B integrates member selection, cart and existing ticket cancellation, staff choice, review and settlement in components/{customer,admin}/, features/{orders,storefront}/ and app/api/. PR C adds birthday_overrides, local window evaluation and notification intents. M07 runs scheduled sweeps.
- Accept R1–R5, B1–B2, F1–F6, S2 and U1. Require all kinds and origins, including rollback after redemption. Stop new grants and holds if needed, honor or explicitly reconcile existing reservations, never discard issued terms.

### M06 · CRM and configuration · High · 3–5 days

- Depends on M01, M04–05 read and command contracts. PR A adds protected directory, detail, paging and email history in app/admin/, app/api/admin/, components/admin/, features/admin/ and navigation. PR B adds versioned editors, overrides, manual issue and audited adjustments via existing commands. Add measured search indexes, reuse existing activity and journal. No second CRM store.
- Accept C1, A4, B1, S3, R1 and U1. Prove stale saves rejected and no financial rewrite. Disable mutation routes, retain read-only support and activate prior terms as a fresh revision if required.

### M07 · Messaging and campaign execution · High · 2–4 days

- Requires M01 adapter, M05 grants, D8 and verified cadence. PR A extends features/communications/ with localized templates, mail budget, bounded worker and protected scheduled route. PR B adds campaigns, recipient keys, artwork lifecycle, targeting, preview, tests, scheduling and results in app/admin/, components/admin/ and features/admin/. Review deployment schedule separately before enabling.
- Accept E1–E4, B2, U1 and C1. Demonstrate starvation protection and unknown acceptance recovery. Pause bulk claims and schedules independently, preserve OTP path, sent records and issued awards. Reconcile leases before resuming.

### M08 · Business reporting · Medium · 1–2 days

- Requires M04–05 facts and M07 attribution. PR A adds shared SQL summaries and fixture reconciliation in features/admin/operations/ and tests/integration/. PR B adds protected analytics routes, localized filters and components/admin/ views. Index only demonstrated slow joins. No duplicated revenue table.
- Accept C2, F6 and U1. Every R14 count and total must reconcile for the same time window. Disable affected report on discrepancy, preserve core History and underlying facts.

### M09 · Commercial acceptance · Critical · 3–4 days

- Requires all prior exit criteria. Start test harnesses early. PR A completes accessibility, responsive and localization fixes in components/, app/globals.css and dictionaries. PR B records rehearsal, CI coverage, operational alerts, recovery procedure and owner evidence in tests/, .github/workflows/ and docs/. No planned schema change.
- Accept entire matrix, V1–V3, all V2 installation and release gates and owner sign-off. Verify production configuration only under separate authorization. Stop release on unexplained discrepancy, blocked communication, broken locale or unverified rollback. Preserve last compatible build, pause writes and rehearse restore in isolation.

## Day-by-day coordination target

| Day | Financial and identity path | Independent work and end-of-day gate |
| --- | --- | --- |
| 1 | Approve decisions, freeze identity, quote, settlement and event contracts. Start M01 and receipt proof tests. | Confirm staffing, sender and scheduler feasibility. Prepare translated content, calendar tests and financial fixtures. |
| 2 | Verify M01 challenges and sessions. Start M03 locks and M04 database proof. | M02 QR/portal, M07 local capture, M05 quote tests. Block dependent integration if identity or migration fails. |
| 3 | Race both link paths. Reconcile positive, zero, exceptional and discounted allocation proofs. | M06 read models, M05 holds and birthday dates, M07 worker. No activation on incomplete reversal proof. |
| 4 | Integrate journal, thresholds, stamps, reversal and one benefit under settlement. | Connect card, wallet and CRM settings. Run V2 browser and payment regression early. |
| 5 | Exercise free-dish through checkout, cancellation, payment and recovery. | Integrate birthdays, campaigns and M08 aggregates. Require complete flows before freeze. |
| 6 | Freeze candidate and rehearse populated upgrade, races, failures and recovery. | Full CI, devices, languages, capacity, mail outages and accessibility. Resolve failures and rerun. |
| 7 | Reconcile independent totals and approve or block release. | Owner walkthrough, documented limitations, rollback owner and explicit go/no-go. No automatic cutover. |

**Critical path** is M01 → M03 → M04 receipt and reversal proof → M05 integrated redemption → final M02/M06/M07 integration → M08 reconciliation → M09. One migration owner sequences increments. One settlement owner reviews all writers. Parallelize UI against typed contracts, language review, clock tests, isolated transport and harnesses. Merge only with working integrations.

**If delivery slips**, retain V2 service and protect identity, both linking paths, complete card, stamps, tiers, all five reward kinds, birthdays, one-benefit settlement, reversal accounting, CRM controls, reliable transactional mail, localization and release verification. First trim optional polish such as extra chart variants. If still short, seek explicit owner rescheduling of campaign artwork, advanced audience combinations or separate reporting presentation. Required R11–R14 workflows remain release obligations until the owner changes scope. Never represent a partial build as the complete upgrade.
