# V3 delivery roadmap

## Current checkpoint

GitHub merged UX-01 through UX-03D in #107–116 and [RC-01](RC-01.md) in #117. [PERF-01A](PERFORMANCE.md) is investigation only. The [performance sequence](PERFORMANCE_ROADMAP.md) precedes RC-02. RC-02 through RC-05 remain open.

## UX-03B | Approved sequence

- **B1** covers reusable rewards, the guided editor, wallet preview, usage and issuance history. Keep existing birthday, stamp, campaign and manual gift workflows.
- **B2** delivers configurable points and milestones, retroactive eligibility and stamp configuration.
- **B3** implements level management, protected percentages and card appearance. Database cutover is a separate decision.
- **C** retains CRM, birthdays, gifting and campaign redesign. **D** retains final cross-workspace acceptance.

See [owner decisions](DECISIONS.md). B1–B3 merged in #110–112.

See [confirmed merge history and release gates](RELEASE_READINESS.md). Original estimates and acceptance plans below are historical.

**Revised estimate 25–40 focused engineer-days** versus the original 26–40. Direct cashier redemption and shared components reduce integration work. Premium design and real Gmail validation absorb much of that saving. The estimates include automated tests, localization and review, excluding provider waits and owner availability. Seven days remains the commercial target. No additional contributors are assumed. A solo seven-day delivery of all gates is not credible.

## Reviewable increments

Use one cohesive PR per milestone where practical. Letters below denote commit-sized work packages, not separate mandatory PRs. Split only for independently reviewable risk, especially receipt constraints. Keep schema, metadata, hand-written triggers and tests together. One migration coordinator sequences increments. One settlement owner reviews every writer. Agree typed inputs and outputs for member session, public program, wallet choice, quote, close and mail intent on day one. Reuse those contracts across server projections, UI, tests and translations. Keep [matrix](TEST_MATRIX.md) gates intact. Only the owner merges.

### M01 · Verified identity and authentication transport · High · 3–4 days

- Requires owner merge of #89. Establish independent membership without new ordering authority.
- A adds members, challenges, sessions, mail job foundation, keyed lookup limits and migration tests in db/, drizzle/, scripts/ and features/members/. B adds app/api/club/ auth routes, features/communications/ Gmail adapter, server configuration validation, local capture and login/logout tests. Verify sender switching via environment and provide the controlled owner-run Gmail smoke in [Architecture](ARCHITECTURE.md#communication-and-reporting). Add Nodemailer and types through the lockfile.
- Accept A1–A4, E1–E3 authentication cases and E5 and V1. Verify real adapter against local capture, single consumption, safe recovery and no staff session crossover. Disable join/login and revoke affected member sessions on rollback. Keep additive data and V2 service.

### M02 · Portal and entry · High · 3–5 days

- Depends on M01 contracts. Implement the [eight-section public experience, interactive card and motion](DESIGN.md) in M02. Inspect intermediate frames and all required viewport/language combinations now. Deliver card, join/return, locale and logout first. Integrate actual progress, wallet and history after M04–05. No placeholder launch.
- A adds app/club/, proxy.ts, components/customer/, features/storefront/i18n/ and menu link. B shares SVG output from features/tables/ with components/admin/tables/ and Club Settings QR management. C integrates private projections. No independent migration.
- Accept A3, L1, U1–U2 including U1b and R2. Confirm every R3 field on mobile. Revert entry links and portal together, retain valid table QR routes and a logout endpoint.

### M03 · Automatic and cashier association · High · 2–3 days

- Requires M01. A adds unique visit_members and submission/context integration in features/orders/, app/api/dine-in/ and features/storefront/. B adds staff lookup and confirmed link to app/api/admin/settlement/, components/admin/tables/Settlement.tsx and recovery tests.
- Accept L1–L4, A4 and F1. Both paths produce the same immutable recipient under races. Keep new links disabled until earning works. On rollback stop new links, reconcile open linked visits with a compatible writer before downgrading.

### M04 · Settlement accounting, earning and tiers · Critical · 4–6 days

- Depends on M03, D4–D6 and a shared M05 award interface. Begin invariant tests independently. This owns financial writes.
- A adds visit_settlements, settlement_lines, deferred proof and History readers in db/, drizzle/, features/orders/{session,settlement}.ts, features/admin/operations/ and components/admin/history/. B adds tier and policy revisions, immutable reward origin/version foundation shared with M05, journal, reversal compensation and accrual in features/loyalty/. C connects exact reviews and recovery to the existing staff command.
- Preserve earned rank across threshold increases. Use the approved [D5 protections](DECISIONS.md#d5-protected-discounts). Accept F1–F6, S1–S3, C2 and V1–V2. Compare every outcome to V2 plus the new free close. Roll back before activation by retaining additive schema. After activation pause mismatched writes, preserve compatible readers and roll forward after totals reconcile.

### M05 · Single benefit and birthdays · Critical · 4–7 days

- Requires D3–D7 and M04 contract. Pure quote tests and date calculations may start earlier.
- A implements features/loyalty/ quoting, grants, reward_events, unique holds and immutable category snapshots. B integrates member selection, cart and existing ticket cancellation, direct staff choice without customer approval, review and settlement in components/{customer,admin}/, features/{orders,storefront}/ and app/api/. C adds birthday_overrides, local window evaluation and notification intents. M07 runs scheduled sweeps.
- Accept R1–R5, B1–B2, F1–F6, S2 and U1. Require all kinds and origins, including rollback after redemption. Stop new grants and holds if needed, honor or explicitly reconcile existing reservations, never discard issued terms.

### M06 · CRM and configuration · High · 3–5 days

Merged on main at df65afa. See the [handoff](HANDOFF.md) and [local checks](TEST_MATRIX.md#m06-local-verification). A covers customer reads, B covers versioned commercial terms and C covers issuance, retired-target replacement, corrections and branding. D5 rate editing was deferred at M06. M07 owns scheduled delivery and M08 owns comprehensive reporting.

- Depends on M01, M04–05 read and command contracts. A adds protected directory, detail, paging and email history in app/admin/, app/api/admin/, components/admin/, features/admin/ and [Club navigation](REQUIREMENTS.md#club-administration) with shared branding settings in the new club_settings singleton. B adds versioned editors, overrides, manual issue and audited adjustments via existing commands. Add measured search indexes, reuse existing activity and journal. No second CRM store.
- Accept C1, A4–A5, B1, S3, R1 and U1 including U1c. Prove stale saves rejected and no financial rewrite. Disable mutation routes, retain read-only support and activate prior terms as a fresh revision if required.

### M07 · Messaging and campaign execution · High · 2–4 days

Stage 1 on feat/v3-m07-communications-campaigns covers A and B. See [verification](TEST_MATRIX.md#m07-local-verification). Remote inspection follows owner continuation. Scheduling, Gmail smoke, commercial authorization and deployment remain separate.

- Requires M01 adapter, M05 grants, D8 and verified cadence. A extends features/communications/ with localized templates, mail budget, bounded worker and protected scheduled route. B adds campaigns, recipient keys, artwork lifecycle, targeting, preview, tests, scheduling and results in app/admin/, components/admin/ and features/admin/. Review deployment schedule separately before enabling.
- Accept E1–E4, B2, U1 and C1. Demonstrate starvation protection and unknown acceptance recovery. Pause bulk claims and schedules independently, preserve OTP path, sent records and issued awards. Reconcile leases before resuming.

### M08 · Business reporting · Medium · 1–2 days

- Requires M04–05 facts and M07 attribution. A adds shared SQL summaries and fixture reconciliation in features/admin/operations/ and tests/integration/. B adds protected analytics routes, localized filters and components/admin/ views. Index only demonstrated slow joins. No duplicated revenue table.
- Accept C2, F6 and U1. Every R14 count and total must reconcile for the same time window. Disable affected report on discrepancy, preserve core History and underlying facts.

### M09 · Commercial acceptance · Critical

- Requires all prior exit criteria. Start test harnesses early. No planned schema change. Earlier scheduling estimates predate the three phases.
- **M09-A · Product acceptance, merged.** [#102](https://github.com/MA-Hosni/ClickMenu/pull/102) records automated commercial acceptance. Physical checks remain open.
- **M09-B · Operational readiness, merged.** [PR 103](https://github.com/MA-Hosni/ClickMenu/pull/103) merged at `bd56daf946b0367dc3c4a4328ab8633f9bb6ef74`. [Final GitHub Actions](https://github.com/MA-Hosni/ClickMenu/actions/runs/52249448354) passed quality and PostgreSQL integration. Keep the [local rehearsal](OPERATIONAL_READINESS.md), [incident card](../DEPLOYMENT_AND_RUNBOOK.md#m09-b-service-incident-card) and outstanding hosted and commercial release conditions.
- **M09-C · Security acceptance.** C1 and C2 merged through #104 and #105. [C3](RELEASE_READINESS.md) is the final planned engineering review. Remote checks, commercial eligibility and owner authorization remain separate. GitLab remains suspended.
- Accept entire matrix, V1–V3, all V2 installation and release gates and owner sign-off. Verify production configuration only under separate authorization. Stop release on unexplained discrepancy, blocked communication, broken locale or unverified rollback. Preserve last compatible build, pause writes and rehearse restore in isolation.

## Day-by-day coordination target

| Day | Financial and identity path | Independent work and end-of-day gate |
| --- | --- | --- |
| 1 | Freeze identity, quote, settlement and event contracts. Start M01 and receipt proof tests. | Check sender and scheduler feasibility. Start card composition and responsive constraints. Prepare translated content, calendar tests and financial fixtures. |
| 2 | Verify M01 challenges and sessions. Start M03 locks and M04 database proof. | M02 QR, portal and visual review, M07 local capture, M05 quote tests. Block dependent integration if identity or migration fails. |
| 3 | Race both link paths. Reconcile positive, zero, exceptional and discounted allocation proofs. | M06 read models, M05 holds and birthday dates, M07 worker. No activation on incomplete reversal proof. |
| 4 | Integrate journal, thresholds, stamps, reversal and one benefit under settlement. | Connect card, wallet and CRM settings. Run V2 browser and payment regression early. |
| 5 | Exercise free-dish through checkout, cancellation, payment and recovery. | Integrate birthdays, campaigns and M08 aggregates. Require complete flows before freeze. |
| 6 | Freeze candidate and rehearse populated upgrade, races, failures and recovery. | Full CI, devices, languages, capacity, mail outages and accessibility. Resolve failures and rerun. |
| 7 | Reconcile independent totals and approve or block release. | Owner walkthrough, documented limitations, rollback owner and explicit go/no-go. No automatic cutover. |

**Critical path** is M01 → M03 → M04 receipt and reversal proof → M05 integrated redemption → final M02/M06/M07 integration → M08 reconciliation → M09. One migration owner sequences increments. One settlement owner reviews all writers. Parallelize UI against typed contracts, language review, clock tests, isolated transport and harnesses. Merge only with working integrations.

**Use elapsed time well.** Start migration fixtures and quote arithmetic while transport and card contracts stabilize. Work on layout, motion, copy and RTL against the same typed projection as backend reads. Integrate each real workflow immediately. These are independent tasks, not assumed staff assignments. Run focused tests per change. Overlap PostgreSQL and browser suites only in independent disposable roots with isolated containers, ports and credentials. Keep lint and build clear of generated browser fixtures. Run the full matrix on the candidate.

**If delivery slips**, bring forward payment, security and localization failures for immediate resolution. Drop unrequested polish before disturbing required scope. Publish an evidence-based revised date if any commercial flow or acceptance gate remains incomplete. No automatic cutover, reduced test plan or silently deferred feature.

## UX-03C3

[Campaigns and global email activity](UX-03C3.md) merged in #115. Preserve the accepted email design in UX-03D.
