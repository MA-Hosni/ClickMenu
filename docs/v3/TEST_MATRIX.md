# Acceptance and regression matrix

## PERF-01B2B | Functional acceptance

Run the [profile and activity cases](PERF-01B2B.md#reproduction-and-checks) and B2S continuity in Chromium, Firefox and WebKit. Require zero fresh reads on the second circuit, one coordinated stale read, exact empty and filtered pages, six-customer eviction, stable header identity during reordered reads, one gift on replay, and no recovery of decoded data after peer logout. Run the cursor scenario to verify payment invalidates a previously empty Visits page. Performance acceptance is separate.

## PERF-01B2S | Rendering continuity

Run the [functional journey](PERF-01B2S.md#functional-evidence-and-reproduction) in three engines. For new screens, hold reads at the relevant boundary, assert live node identity and focus, verify empty versus unresolved states, retry, hard expiry, incompatible query and identity replacement, drafts, authorization loss and obsolete completion. Keep page errors fatal across the whole context. Reserve benchmarks for authorized final acceptance.

## PERF-01B2A | Persistent customer directory

Stage 3 adds [runner regressions](../../tests/analytics/directory-runner.test.mjs) and checkout workflows for post-link exclusion and stopped sessions. Run the Stage 2 corrective cases below plus `session`, `session-loss` and `missing-history` with `npm run test:e2e:visit -- --capacity --directory --corrective=NAME` in an isolated production build with a fresh external DIRECTORY_OUTPUT. This selects the compact fixture. Check sign-in with the same owner name, both sign-out failure outcomes, denial while a bill is visible, authoritative reload and a second connection acquiring the locked row after an expected timeout. Verify unexpected page errors fail every delegated mode using test doubles. Follow the [verification policy](PERFORMANCE_ROADMAP.md#verification-policy-for-every-performance-milestone) before running any performance comparisons below.

Stage 2 adds the [corrective journeys](../../tests/e2e/directory-corrective.mjs). Use the [production fixture](PERF-01B2A.md#reproduction) with one `--corrective=NAME` per disposable database. Run filter, cursor, pending, overview, conflict, replacement, late-denial, lost, recover, recover-lock and recover-catch. Use deny- followed by review, lookup, link, reset, precheck, submit or history and append 401 or 403, for example `--corrective=deny-link403`. Verify one command, correct payment and credit counts, release and closure. In both locked cases require the pre-commit result and the subsequent confirmed visit. Repeat representative filter, navigation, loss and authorization cases in Firefox and WebKit. The checkout membership group must retain the original payment receipt after a concurrent lookup denial.

Follow the [production comparison](PERF-01B2A.md#reproduction). Run the [directory](../../tests/analytics/directory.test.mjs) and [coordinator](../../tests/analytics/club-reads.test.mjs) tests for projection, identity, A → B → A, denial, late results, mutation, cooldown, absolute expiry, inactive cleanup and midnight. Keep the Overview suite intact. Run Club administration for profile editing, native and fallback traversal, keyboard return, dirty state, gift replay and recovery. Use the production review on Chrome, Firefox and WebKit for filters, sort, cursor return, slow and failed refresh, correction, gift, language changes and cross-tab logout. The separate memory probe must reuse the last four pages, read the fifth again and clear rows over persisted transitions. Compare real visible rows, request and database counts, independently of timing objectives.

## UX-04 Stage 4

See the [cross-route and Forget record](UX-04.md#ux-04-stage-4). The automatic member visit exercises the completed and pending read paths with real peer writes and sign-out without storage. Check the exact Tracking entry, query, state keys, position, proof removal, two cancellations, confirmed departure and clean Forward in default and controlled fallback paths. Keep the six previous corrective gates, complete checkout and three-engine workflows.

## UX-04 Stage 3

See [the lifecycle and navigation record](UX-04.md#ux-04-stage-3). The Club journey includes delayed writer and peer responses with an empty cache, cancellation and discard to Menu and Tracking, and early Forward in the fallback. Preserve both real profile fields, focus, current URL, Next.js state and original destinations. Rerun 553 checkout cases and all 93 workflows after runtime changes. For the isolated administration test, allow the real IP window to reset if the remaining budget cannot accommodate the last group.

## UX-04 Stage 2

See the [verification record](UX-04-STAGE2.md#verification) and [reproduction instructions](UX-04-STAGE2.md#reproducing-the-checks). The four browser race gates extend Club and reward journeys. The checkout suites retain 553 complete and 93 cross-engine cases.

## PERF-01A

Stage 2 requires node --test tests/perf/driver.test.mjs and node tests/perf/driver.test.mjs --postgres. Verify queued ownership, no-store release, delay identity, errors, row counts, transaction separation and pending spans at cancellation. See the [corrective ledger](PERFORMANCE_CORRECTIONS.md).

Use the [protocol](PERFORMANCE.md) and [verification ledger](PERFORMANCE_VERIFICATION.md). Keep cold, warm, controlled delay, simulated delivery and profiled rendering populations separate. Validate admission ownership, late responses, incorrect statuses, interruption, privacy and commercial reconciliation before timing comparisons.

## RC-01 | Local verification

See the [RC-01 register](RC-01.md) for the isolated 770-unit, 553-checkout and 93-workflow results and the separate integration ledger. Use `npm test` for all units under tests. Keep generated snapshots out of the source tree. Historical runs below retain their original counts.

## UX-03D Stage 2 | Checkout acceptance

The [Stage 1 result](#ux-03d--local-verification) below remains historical. Source base `d048e88`, implementation `b602ed5b31898c9115881106d3065706e2ca16c3`. A documentation-only commit follows. The official runner was invoked from an isolated source copy with a clean locked installation. Its three changed files matched the workspace. The driver, Playwright configuration, timeouts and retries are unchanged.

### Failure analysis

The retained Stage 1 list log places D first, without a preceding case. Its loopback document returned 200 in 683 ms. The explicit hydration check had passed and Add was resolved. The test expired at 45.1 s waiting for visible, enabled and stable actionability before any order. The harness installs its hydration ref in React and adds under a table lock. It uses the checkout hook directly rather than the storefront search. Context interception precedes navigation, each case owns a new context closed in finally, and the runner removes the project and result directory. The old trace and failure context had already been cleaned. The log cannot distinguish a stalled browser frame from contention or other transient initialization problems.

Unchanged D passed alone. D/E/F passed 30/30 over ten repeats each, then the surrounding group passed 7/7. Diagnostic instrumentation on a disposable copy observed missing DM Sans, Cormorant Garamond and Arabic Amiri assets. The generated project has no public folder. Serving the real files with the existing helper removed the failed requests and changed D’s Add width from 130.73 to 141.22 CSS px. A fresh diagnostic observed visible hydrated controls, no console errors or failed requests and exactly one submission per language. The original timeout was not reproduced. Do not attribute it conclusively to fonts, resource load or a production race.

The committed check also holds the refreshed context response, verifies submission stays disabled with zero requests, releases the response and checks the existing explicit submission and cart assertions. Final focused repeat 30/30. No temporary instrumentation, screenshots, artificial delay or automatic retry participates in the complete run. The earlier guest, campaign and disk incidents occurred in different runners. Preserve the original evidence below.

### Reflow

The new cashier tests failed against the original 25.6px ceiling in all three languages. Two short-viewport probes exposed offscreen return focus when resizing the bill behind confirmation, including after keyboard navigation. The corrected test traverses the controls, checks focus, presses Enter, changes text size in the dialog, verifies both values, then checks Tab, Escape, visible focus and zero writes. Chrome, Firefox and WebKit passed 9/9 including 320×180, a 400% reflow proxy for 1280×720. Root changes are controlled text simulations. Measurements are in CSS pixels. No native browser zoom or physical device claim.

### One uninterrupted execution

`npm run test:browser:checkout` ran from 2026-12-31 20:14:56.265 to 20:30:30.286 UTC+01. Playwright reported 15.5 minutes. Total command time including setup and teardown was 934.02 seconds. Exit 0. The list log contains 553 first-attempt passes, zero failures, skips, retries, flaky cases, timeouts or interruptions. Comparison with the Stage 1 list retained every one of the 550 original cases and added the three cashier regressions. The initial D/E/F group took 4.0, 1.2 and 1.2 seconds respectively. No case preceded D.

The unfiltered runner starts isolated Next development with Webpack on loopback, waits for authenticated fixture health, then runs headless Chrome with one worker, no retries, 45-second test and 8-second assertion deadlines. No filter arguments, workflow environment switches or other verification workloads were active. The temporary project and results were cleaned up by the runner. List log SHA-256 `5755b61a497050f3de9e1b2ea042f25a7a8fb5f27f4afddb441101f0ebc10ee8`. The private package contains the sanitized case ledger. No temporary test edits were present.

### Other verification

Clean locked install, unchanged dependency files, both audits zero, TypeScript, ESLint, 769/769 unit tests in 56 suites, security subset 10/10, HTTPS ingress 2/2 and smoke 5/5. Cross-engine workflows 93/93 (31 per browser including sticky navigation and keyboard coverage), production build and private source maps passed. The health check initially stopped because the isolated archive had no Git HEAD. A remote-free local snapshot of the tracked export enabled the normal health command, which passed 1/1. Temporary captures were separate from official acceptance and the three changed files were byte-compared again after restoring them. Fresh disposable PostgreSQL checks passed for dine-in (37), tracking recovery (34), transactions (5) and the schema rehearsal including historical integrity, seven association races and 25 grant and redemption combinations. Windows skipped the interactive Linux util-linux CLI check. Ten visit variants passed. The fresh campaign-issued benefit exercised local SMTP without capture pacing. Retain the prior design archive, 18 email comparisons and unrelated endurance evidence. The full marketing capture and its earlier 429 were not replayed. No rate limit changed.

## UX-03D | Local verification

Application and test snapshot `986318f` against `54d228e`. Compared the 24 source and test files with the clean quality tree. Documentation follows. The local preview and recordings are separate from the clean build. Earlier functional runs below predate the final search and spacing pass and are identified separately.

| Gate | Result and scope |
| --- | --- |
| Locked installation and audits | Fresh npm ci. No manifest or lock changes. Complete and production audit both returned zero known vulnerabilities. Existing npm install-script policy retained. |
| Final code | TypeScript and ESLint passed. 769 tests in 56 suites, no failures or skips. Isolated HTTPS ingress 2/2. Production build and private map check passed, same 62 dynamic route entries. |
| Disposable PostgreSQL 17 | Schema rehearsal logged 84 PASS lines including repeated phases. Populated 10 to 11, historical guards, repeat and generation drift, HTTP and local SMTP, seven association contests, 25 grants and redemptions, protected 5/8/3, loyalty compensation, campaign and accounting. Tracking recovery, transactions, catalog review, dine-in orders and image lifecycle also exited zero. Run before final presentation edits. No SQL changes. |
| Final checkout | 549/550 in one full run. D timed out at the first ordering-switch interaction. Isolated D/E/F rerun passed 9/9 unchanged over three repeats. All 550 distinct cases passed across runs, with timing risk remaining. Cross-engine workflows 84/84 across Chromium, Firefox and WebKit. Smoke 5/5 and isolated health 1/1. |
| Customer and Club | Registration, authentication recovery, independent logout, table return, reduced motion and enlarged landing page passed. Earlier focused fixtures covered native and fallback navigation, CRM, gifts, birthday, workspace, designer, levels, library, campaigns and analytics, plus denied, normal and remove recovery. Renderer SHA-256 and 18 localized HTML comparisons matched main. |
| Visual checks | Fourteen views at 320, 360, 375, 390, 430, 768×400, 1024, 1280, 1440 and 1920. No measured document overflow. Additional French and Arabic at 390. Dark reduced-motion axe checks at 320 on nine Arabic staff views and two English public views reported no tagged violations. 13 Club optical checks and three synthetic table codes passed. |

The intermediate checkout run had 520 passes and 30 failures. Corrected intrinsic search grid sizing, covered the new keyboard stop in each language and separated revision checks from localized price copy. Focused reflow rerun 16/16. Initial removal and QR tests reproduced missing UI. Wait for dismissal before looking up another button with the same name. QR reruns passed 4/4 and 6/6. The initial search probe already had the edit, so use the actual main comparison for the missing clear action. Health required an isolated Git root missing in the first archive. One repeat of the guest journey stopped at the two-button assertion. The unchanged clean build passed through successor pagination. No persistent cause confirmed.

The dense campaign run reached HTTP 429. A temporary capture-only replay paced screenshots by 1.9 seconds and passed the campaign and M08 assertions with the same limits, timeouts and rate enforcement. The unpaced failure remains a harness limitation. A later duplicate commercial run stopped during a disk shortage while preparing a supplemental baseline capture. The sequential rerun reached the paid Arabic receipt and verified 7,400. No test was disabled. No remote job, M09-B endurance result, commercial sender, physical camera, print, real device, assistive technology or hosted configuration is certified here.

## Outgoing membership benefits

Stage 3 reproduced [the review finding](https://github.com/MA-Hosni/ClickMenu/pull/112#discussion_r5100476680) on `2b6106a`. Both paths produced Gold at 600 effective basis points after restoration of Silver at 800. After the database correction the preview counted only one of two protected Gold holders. Comparing protection with the destination offer reconciles both.

Run `npm run test:integration:schema` on disposable PostgreSQL 17. The [outgoing benefit fixture](../../tests/integration/outgoing-levels.mjs) upgrades a populated ten-entry database. Its two members pay 160,000 then 400,000 millimes. Raise Silver to 8%, reduce Gold to 6%, reverse the second payment, then pay again for one member and lower Gold to 155,000 for the other. Each new Gold holder keeps 8% through the original Silver event. A 23,200 bill must reject a 1,392 discount and settle at 1,856 off with 21,344 tender. Reversals leave the receipt unchanged.

| Cases | Evidence and expectations |
| --- | --- |
| 1–7 | Ordinary qualification, equal, lower and higher destination rates, zero and positive starting rates, one notice for multiple levels |
| 8–19 | [Policy changes](../../tests/integration/levels.mjs), 5% to 8% to 3% without payment, new and retained rates, threshold moves, insertion, combined changes, appearance, equivalent terms and stamp copies |
| 20–30 | Original and replacement qualification IDs, compensation, duplicate reversal refusal, repeated payment cycles, partial spend reduction, independent protection and legitimate loss |
| 31–40 | Archive, restoration, rename, reorder, tied timestamps, separate histories, direct advancement, base fallback and 32 cards with 29 simultaneous promotions |

Independent connections wait on observed locks for payment, publication and compensation. The [mail regression](../../tests/integration/level-mail.mjs) submits concurrent duplicate commands, checks replay and runs the worker while a compensation holds the member lock. An already dispatched message cannot be recalled.

### Stage 3 local measurements

Paired PostgreSQL 17 samples in milliseconds, Stage 2 → Stage 3. One in five members paid. One in ten advanced. A second payment, administrative rate change and reversal then restored Silver before the outgoing protection measurement. At 10,000 members Stage 2 recorded zero outgoing grants and Stage 3 recorded 1,000. The notification probe times an equivalent insert separately. Rate lookup uses one fixed candidate per member.

| Members | Appearance | Commercial without promotion | Promotion including mail | Restored promotion | Intent insert | Impact | Rate lookup |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 100 | 2.05 → 3.16 | 2.54 → 5.00 | 3.37 → 5.41 | 3.05 → 3.34 | 1.09 → 1.79 | 4.39 → 3.96 | 2.47 → 3.09 |
| 1,000 | 1.23 → 2.14 | 2.85 → 4.09 | 6.76 → 8.67 | 8.16 → 12.44 | 2.51 → 4.51 | 9.06 → 9.92 | 21.38 → 16.59 |
| 10,000 | 0.91 → 1.27 | 8.37 → 7.11 | 39.34 → 40.26 | 57.81 → 83.25 | 16.96 → 16.34 | 76.52 → 112.20 | 119.91 → 162.38 |

These are local observations under variable load. Repeated 10,000-member impact medians over five runs were 83.93 → 61.04 ms. Both plans scanned members once with 193 shared buffer hits and zero temporary writes. No new index was added.

## UX-03B3 | Corrective evidence

At 7ca4705, releasing the original Silver response after leaving the editor displayed a Gold confirmation. The [controlled browser regression](../../tests/e2e/level-review.mjs) holds continuations even after cancellation and exercises late success, failure, 401, timeout, retries, repeat submission, history traversal, unmount, active expiry and normal publication.

The [populated PostgreSQL fixture](../../tests/integration/levels.mjs) reproduces the old 75,000 millime discrepancy after a pre-upgrade threshold reduction. A rename predicted one promotion and committed zero. Inserting a qualifying Bronze level promoted Bob with zero mail jobs. The corrected results are zero and zero on rename, one promotion and one notice on insertion. Separate checks cover translations, benefits, material, color, identical terms, archive retention, reordered distribution, financial reversal and rollback. The [mail fixture](../../tests/integration/level-mail.mjs) crosses two levels for each of three members, verifies exact command replay, raises the rate to 12%, lowers it to 3% and checks three protected localized loopback messages with temporary failure, retry and competing workers.

Local PostgreSQL 17 sample in milliseconds. One in five members had a qualifying payment and one in ten advanced. Publication timing includes the trigger. The intent column separately repeats the insertion on equivalent rows inside the rolled-back test transaction. CRM is one directory page. Stage 1 had sparse activity and two-page CRM measurements.

| Members | Impact | Appearance | Changed terms without promotion | With promotions | Intent insertion | CRM |
|---|---:|---:|---:|---:|---:|---:|
| 100 | 3.51 | 1.64 | 2.48 | 3.78 | 0.87 | 2.58 |
| 1,000 | 7.69 | 1.12 | 3.04 | 7.03 | 2.35 | 4.02 |
| 10,000 | 85.44 | 1.58 | 11.07 | 67.52 | 33.19 | 155.52 |

Final local gates for application and regression commits through 2316489 included 754 passing unit tests, reviewed-request identities, ESLint, type checking, a clean-copy production build with loopback CI configuration and both dependency audits. The full checkout run passed 548 of 549 in 25 minutes. One browser navigation to /staff/tables timed out before any settlement action. All three access-change variants then passed in a separate run without changes. Club customer, administration, workspace, polish, loyalty designer, library, campaigns, commercial, smoke and health passed. Earlier library and Club timeouts occurred on navigation while suites overlapped. Health initially refused a live checkout runtime directory and passed after cleanup. The Linux interactive password CLI remains a CI gate on this Windows host.

The final PostgreSQL run covered populated upgrades, function tampering refusal, repeated invocation, drift, seven association races and all 25 combinations of five reward kinds and five origins. The local cashier recorded 23,200 gross, 1,856 discount and 21,344 tender. The authorized internal reversal and exact replay left one reversal and zero remaining qualifying spend from that visit. In a separate local HTTP check, an intervening payment and full reversal moved predicted promotions from zero to one and back to zero. Both older confirmations returned 409. Nine synthetic publications matched predicted and committed promotion, increase, protected and retention counts. No hosted or physical-device verification.

## UX-03B3 | Local evidence

Historical Stage 1 results follow.

- [Domain checks](../../tests/loyalty/levels.test.mjs) cover stable insertion, starting identity, archive conflicts, HEX and ink, request limits and integer settlement outcomes.
- [PostgreSQL rehearsal](../../tests/integration/levels.mjs) uses a populated ten-migration prefix with a custom level. It forces an eleventh-migration collision, checks rollback, retries and repeats. It proves the pinned 5% visit, 8% protection, new 3% qualification, under-discount rejection, archived progression, reversal, preserved receipt, repayment and payment/publication and reversal/publication barriers.
- [Admin E2E](../../tests/e2e/club-admin.mjs) checks real publication, full multilingual payloads, duplicate thresholds, keyboard focus restoration and simulated Bronze savings. The security regression covers the reviewed loopback browser request in tests/integration/club.mjs. Only its expected progress shape changed.
- PostgreSQL 17 local sample for 102, 1,002 and 10,002 members measured impact at 3, 11 and 126 ms. Direct per-member rank aggregation took 14, 193 and 1,675 ms. The combined threshold/rate publish at 10,002 took 41 ms. Most synthetic members had no ledger. These measurements do not predict hosted performance. Bulk CRM, impact and campaign reads resolve events set-wise. Two 10,000-member directory pages measured 53 ms in a separate run.
- Final application revision 7c8b901 passed 753 unit tests including request-boundary checks, clean-copy typecheck and production build, ESLint excluding ignored local artifacts, the PostgreSQL 17 schema suite, application health and local SMTP. The last run measured a 61 ms impact preview at 10,002 members and 26 ms for the combined change. The queued tier mail regression first observed 5% after the 8% publication. The corrected worker preserves the earning label and resolves the effective rate at delivery.
- Earlier working snapshots passed 549 checkout browser cases, five smoke cases, tracking recovery, transactions, ordering, catalog review, image lifecycle, ingress, Club authentication, administration, workspace, rewards, stamps, points, campaigns and the commercial journey. The public landing assertion now verifies the visible hero bonus and the separate FAQ answer. Repeating the campaign journey passed after an initial navigation timeout and an editor preview failure under concurrent local load. No production timeout or assertion was relaxed. Firefox and WebKit exercised editor, simulation and public timeline paths. The full browser matrix was not repeated after the mail-only fix.
- Physical device rendering, exhaustive user scenario coverage, production performance, hosted schema and remote validation remain owner gates.

## UX-03B2 | Corrective pass

Reproduce with disposable PostgreSQL 17 and Chrome. Baseline `c2edeba`, [review](https://github.com/MA-Hosni/ClickMenu/pull/111#pullrequestreview-6555894567). A and B failed locally before correction. C–H were traced through the actual validators, reads and presentation paths. The new tests also exposed a missing reactivation check and reproduced the unrestricted dish claim.

| Finding | Cause and correction | Verification |
|---|---|---|
| A — migration | Catalog streamed statements to psql in autocommit. Use the tracking runner’s explicit transaction per migration with stop-on-error. Image and dine-in split statement groups. A single pg simple query now gives each file its own implicit transaction, as in admin setup. | Catalog 10, tracking 34, transactions 5, dine-in 37 and image 14 assertions. The transaction suite uses a standalone table. Guarded Drizzle CLI, schema rehearsal, E2E and owner harness already use transactional migration paths. No wrapping of unrelated SQL. |
| B — audit | [GHSA-p9q2-3w37-w9wr](https://github.com/advisories/GHSA-p9q2-3w37-w9wr) affected glob under Sentry and two development trees. Compatible lockfile refresh to minimatch 11.0.31, brace-expansion 5.1.6 and @isaacs/nonrecursive-glob-match 1.1.14. | Clean npm ci, unchanged lockfile, npm ls, full and production audits clean. Blocked esbuild script stayed blocked. |
| C — withdrawal | The editor rejected every unavailable step. Shared validation retains unchanged references for unrelated edits. New selections, threshold edits, restored steps and program reactivation require checks. | [PostgreSQL](../../tests/integration/club-admin.mjs) and [Chrome](../../tests/e2e/designer.mjs) cover welcome and rate changes, warning, blocked edit, restoration and simulator filtering. |
| D — refresh | An unbounded read shared the failed-write path. The receipt now closes creation. The separate 20-second read supports cancellation and read-only retry. Stale data cannot overwrite the draft. | One write and six reads across stall, transport loss, 503, malformed response, stale result and success. Also test a newer revision, 401 and closing during refresh with `--designer --refresh-cases`. Unknown write results still replay the same bytes and key. |
| E — progress | A public threshold lookup ignored prior grants. The [private projection](../../features/loyalty/read-public-program.ts) excludes all issued points sources for this member, independent of wallet state, including legacy sources. | At 600 after moving 500 to 750 the authenticated API and UI identify 1,000. Completion and reversal do not promise another grant. Existing requalification and frozen expiry checks remain. |
| F — paused terms | The writer compared against the empty paused policy. It now shares the last enabled terms lookup with the reader, under existing locks. | Resume v1 after v2, select v2, reject arbitrary older versions, withdrawn or retired targets including reused dish and category IDs, stale catalog and publication revisions, and resume without a prize. |
| G — caps | A separate milestone formatter described a free dish regardless of cap. Share the effective saving across invitation, progress, stamp, wallet, preview and simulator. | [Cart](../../tests/e2e/rewards.mjs) verifies 15 TND less 5 leaves 10. Six other caps exercise payable extras. The wallet settlement journey reconciles 23.200 gross, 6.800 discount and 16.400 paid. Quote and settlement logic are unchanged. |
| H — percentages | String conversion lost locale-specific punctuation. Format basis points once at display time. | [Copy tests](../../tests/loyalty/club-display.test.mjs) cover integer, fractional, hundredth and maximum percentages. Chrome covers English, French and Arabic. |
| I–J — wording and validation | Replace generic errors and technical terms with localised guidance, field associations and focus. | Duplicate targets, invalid rate, unavailable selections, explicit eligibility, positive bills and exact custom millimes. |
| K–L — review and preview | Show only changed settings, impact and deliberate per-step choices. Jump to the existing simulator and return with Escape or the button. | Check desktop dialog height, 320px width, keyboard focus, retained input, dark RTL and reduced motion. |

Repeat the designer commands below and append `--refresh-cases` for recovery. Run `npm run test:e2e:visit -- --member=automatic --rewards` alone and with `--dish-cap` and `--caps`. Membership checkout recovery covered 30 cases and the focused cart, ordering, acknowledgment and sticky-header run covered 10. The 549-case run belongs to the original delivery.

Final local checks passed TypeScript, ESLint, 747 unit tests, 35 focused security tests, two ingress checks, CI-configured production build, health and five smoke cases. Run lint separately from generated browser workspaces. The French FAQ now asserts the requested positive-bill wording.

All ten SQL files match the reviewed head. Fresh install, nine-to-ten custom and paused upgrades, immutable evidence, fractional progress, rollback, retry, repeat, drift and 25 reward combinations passed. Keep the [coordinated cutover](../DEPLOYMENT_AND_RUNBOOK.md). The Linux interactive CLI was skipped on Windows. Physical devices, assistive technology, native zoom, provider restore and remote acceptance are separate checks.

## UX-03B2 | Designer acceptance

- Run `npm test` for exact sample totals, invalid values, identities and localized published offers. Compare the simulation to 250, 350, 500, 750 and 1,000 points at 0, 20, 50, 100 and 150 TND.
- Run `npm run test:integration:schema` in isolation. Check the ninth-to-tenth [upgrade](../../tests/integration/loyalty.mjs), custom and disabled stamp terms, signed fractions, original-rate reversals, 25 award combinations, grant requalification, collision rollback, CLI retry and drift. The [admin fixture](../../tests/integration/club-admin.mjs) tests stale population, rejected missing choice, inclusion, future crossing and receipt replay.
- Run `npm run test:e2e:club -- --administration --designer` for the [Chrome walkthrough](../../tests/e2e/designer.mjs). Set `LOYALTY_REVIEW_DIR` to a new private directory outside Git for recordings. It uses an isolated staff session, synthetic membership, settled visits and a reversal. Confirm two pending cards, no side effects before publication, explicit eligibility, a new reward with draft restoration, a private wallet, Arabic layouts and paused programs.
- Repeat existing administration, customer Club, workspace, library, campaign and analytics suites. Keep the protected accounting and checkout scenarios. Native screen-reader, physical keyboard and provider recovery checks remain separate.

## UX-03B1 | Reward library

- [Draft checks](../../tests/features/reward-library.test.mjs) cover type transitions, precision and duplication. [PostgreSQL](../../tests/integration/club-admin.mjs) checks invalid targets, names and rates, races, earlier bindings and preserved grants with `npm run test:integration:schema`.
- Use `npm run test:e2e:club -- --administration --library` for [the library journey](../../tests/e2e/reward-review.mjs). Set REWARD_REVIEW_DIR to a fresh private directory outside Git to record. Check keyboard and guarded history, all five kinds, the calculator, review dialogs, archive, restore, history filters and the 20-row boundary. Repeat without --library for existing editor and replacement workflows.
- Run `npm run test:e2e:visit -- --member=automatic --rewards --admin-issued --library` for the 5 TND voucher. Verify one grant through a lost acknowledgement, customer selection, 23.200 gross, 18.200 paid, redeemed history and restoration after an isolated payment reversal. Use --record and REWARD_JOURNEY_DIR only with synthetic fixtures. Review captures for privacy before sharing.
- Keep the [existing financial scenarios](REPORTING.md), administration campaign and customer Club suites. The examples use real quotes. A local example never reserves an award.

## UX-03A | Club administration

- Run `npm run test:e2e:club -- --workspace` for usable desktop width, section URL, invalid dates, empty setup, reload and guarded Back/Forward. Set `CLUB_WORKSPACE_DIR` to a new private directory outside Git for the optional disposable fixture, campaign pagination, ten widths, screenshots and video.
- Run `npm run test:e2e:club -- --administration` and repeat with `--campaigns --analytics` for editor access, sessions, report controls, resilience and localized data. Use `npm run test:integration:schema` for financial reconciliation and campaign dates.
- Run `npm run test:e2e:club` with `CLUB_QR_REVIEW_DIR` outside Git. Pass that directory to [the decoder](../../tests/e2e/decode-club-qr.py). Check saved destinations, delayed copies, retry paths and print separately from physical scanning. See [handoff](HANDOFF.md) for remaining acceptance.

## M09-C3

See [release evidence](RELEASE_READINESS.md#21-verification-and-decision). Run `npm run test:e2e:club` for A5 own name and phone edits, immutable fields and stale revision. Add `-- --administration --campaigns --analytics` for account isolation. Use `npm run test:e2e:visit -- --member=automatic` for closed purchase history. Keep schema and credential-free build environments separate. See [account unit checks](../../tests/features/members/account.test.mjs).

## M09-C2

Follow the [responsibility matrix](SECURITY_ACCEPTANCE.md#responsibility-matrix). Run `npm test` for the [mocked maintenance gate](../../tests/communications/maintenance.test.mjs). Check no dispatch when configuration is absent, in Preview or with a mismatched synthetic bearer. Confirm one dispatch on success and no worker details on failure.

Run `npm run test:e2e:club -- --administration --campaigns --analytics` for the [browser contexts](../../tests/e2e/club-admin.mjs). Check that an authenticated member can read the private profile and wallet in the same context that receives generic staff denials. Anonymous and staff-only contexts receive an empty profile and no wallet. All three receive an empty private maintenance refusal. The separate worker fixture covers authorized local delivery.

## M09-C1

Run [security maintenance](../../tests/scripts/security-maintenance.test.mjs) after a clean install. Check the loader against the lock, private export exclusions and the credential-free CI build. See the [acceptance matrix](SECURITY_ACCEPTANCE.md#verification).

M09-B corrective gates are recorded in the [rehearsal](OPERATIONAL_READINESS.md#corrective-rehearsal).

| Scope | Failure the gate must catch |
|---|---|
| [Server](../../tests/e2e/server-lifecycle.test.mjs) | Premature exit, signal, concurrent restart, timeout, abort, failed launch or listener leak. Exercise real recovery and cashier disable after linking. |
| [Ingress](../../tests/e2e/ingress.integration.mjs) and [meter](../../tests/e2e/load-meter.test.mjs) | Early and late 503 over local TLS, 500, unexpected 409, abort, missing endpoint, single sample, mixed timing, lost completion and persistent traffic. Check each paired settlement outcome and SQL receipts. |
| [Cart faults](../../tests/features/storefront/cart-handoff.test.mjs) | Denied or expired marker, unavailable query or fingerprint, stale base, failed storage, post-commit rejection, delayed reservation visibility, repeated debit and preserved additions. |
| [Recovery](../../tests/e2e/rehearsal.mjs) | Validate setup and drain. Require exactly one tagged changed-body conflict and one tagged context outage, exact replay and matching restored inventory. Reject unrelated errors. |
| [Checkout](../../tests/browser/checkout-recovery.spec.mjs) | Hold the actual table lock until both edits queue. Verify same and different lines, opposing steps, stale first read, completed increments, cancelled queued navigation, foreground restoration, accepted-order debit, recovery and successor ownership. Keep original F2 quantities. |

M09-B adds independent production-build `--capacity`, `--recovery` and `--pressure` invocations of `npm run test:e2e:visit --`. Keep `--commercial` separate. Require measured overlap, endpoint budgets, durable identities, receipts, turnover and outage recovery in the [operational matrix](OPERATIONAL_READINESS.md). Repeat after affected changes. Hosted capacity and physical devices remain owner gates.

See [handoff](HANDOFF.md) for execution evidence. Gates remain open unless specifically covered below. U = node:test deterministic domain tests, P = disposable PostgreSQL 17 real constraints and independent connections, B = isolated Playwright, S = local transport and clock simulation, O = owner/device gate. Apply [approved decisions](DECISIONS.md). Only the existing-tier percentage edit policy awaits review. Test both linked paths and an unlinked V2 control for each applicable financial row.

## M03 coverage

| Contract | Evidence and invariant |
| --- | --- |
| D2, R4 | [PostgreSQL](../../tests/integration/visit-member.mjs) and [continuous visit](../../tests/e2e/visit.mjs) compare both writers and the disabled guest control. One immutable row per visit, unchanged 23,200 millimes and clean successor. |
| L1 | [Club QR](../../tests/e2e/club-qr.mjs), table scan before order, and second signed observer. Scanning or knowing a code grants no ownership. |
| L2 | [Order path](../../tests/integration/dine-in-orders-postgres.mjs) covers account review, verification on another round, replay with changed session, rollback at commit and expiry during lock wait. |
| L3 | [Cashier Chrome](../../tests/e2e/visit-member.mjs) covers delayed response after code edit, invalid code, masked confirmation, stale revision, lost acknowledgement, reload and normal confirmation. |
| L4 | [Locked races](../../tests/integration/visit-member.mjs) compare same and different staff candidates, automatic orders, guest rounds, payment and reset. Order tests swap accounts. |
| A4 | Anonymous, arbitrary member input, unknown code, persistent budget and post-wait expiry checks in the two PostgreSQL suites. |
| F1 | [Settlement](../../tests/integration/settlement.mjs) and [browser recovery](../../tests/browser/checkout-recovery.spec.mjs) retain double confirmation, changed key input, lost receipt and turnover coverage. Link races assert stale payment rejection and one payment. Earning and grants are deferred. |

The [focused browser suite](../../tests/browser/checkout-recovery.spec.mjs) varies lookup conflict, authorization failure, preview success, acknowledgement order, dismissal and response loss. The lookup visit holds a committed payment acknowledgement and checks the database and browser recovery record. Context tests vary repeated failures, page restoration, account replacement, logout, changed claim and guest mode. Frozen retries span a simulated legacy format refusal and reload. The PostgreSQL order suite verifies strict pre-M03 parsing, activation transitions, the original tracking token and ticket count.

Reset tests hold lookup and reset responses independently. Exercise success, conflict, network failure, cancellation, failed reset, confirmation, superseding lookup, dismissal, table switch and payment. After cancellation the same code is immediately retryable. No stale result can replace a newer lookup.

The disabled rehearsal drops a committed response, restarts the isolated server without creation, reloads the protected bill and settles it. Browser variants cover a different winner, authoritative guest, omitted field and failed review. PostgreSQL tests exercise absent schema, expired authorization during a lock wait, disabled mutation denial, automatic and cashier masks, rollback, private projections and clean turnover.

All seven races compare visit and bill revisions, link origin, activity, command references, durable invalidations, tickets, payment, release and occupancy generation. Count a winning round separately. Reset advances only the visit revision. Compare snapshots after rollback, stale commands and exact replay. Exercise early lock assertion failure and failed SMTP setup. Combined recording mode checks distinct names and nonempty exports before deleting each source.

See [local reproduction](../DEPLOYMENT_AND_RUNBOOK.md#m03-visit-membership). Dedicated browser permutations and owner-device checks are tracked in the handoff.

## M02-B coverage

- **R2, R15, U2.** [Unit cases](../../tests/features/admin/navigation.test.mjs) cover route selection and URL policy. The checkout suite exercises shared drafts, reversion, publication, delayed and failed generation, retry, navigation, table rotation, recovery and printing.
- **A5, L1, U2.** [Club QR E2E](../../tests/e2e/club-qr.mjs) runs with disposable PostgreSQL and real admin authentication. It checks unauthenticated redirect, repeat downloads, clipboard success and rejection, print isolation, long branding, RTL and direct entry. The reserved example URL redirects only inside Playwright to the isolated Next server. The forged query and restored member create no table visit, participant, order or payment. The existing Club suite exercises registration, sign-in, logout and cart return.
- **Optical check.** Set `CLUB_QR_REVIEW_DIR` to a new external folder before `npm run test:e2e:club`. In an isolated Python environment with Pillow, PyMuPDF and zxing-cpp, run `python tests/e2e/decode-club-qr.py "$env:CLUB_QR_REVIEW_DIR"`. Verify rendered screen images, standalone SVG and grayscale rasterizations of the one-page A4 exports. [Physical scan and print](../DEPLOYMENT_AND_RUNBOOK.md#permanent-club-invitation) remain owner checks.

## M02-A coverage

**Visual pass (R1, R3, R16).** [Presentation checks](../../tests/e2e/club-presentation.mjs) verify opaque modal and backdrop, viewport coverage, locked background at two scroll positions, exact LTR code, keyboard dismissal and restored focus. Invalidate an open cashier via sibling changes, logout and expiry. Exercise short, mixed, hyphenated, long Arabic and French names plus 120 unbroken letters. Verify inline validation and focus in 320 × 310 constrained forms. Inspect rendered digit positions in all locales for 0–3 of 3, 7 and 10 of 10 and 12 of 24 alongside RTL stamp direction. All stamp values are isolated preview fixtures. Physical keyboards on phones, Safari and assistive technology remain manual checks.

**PR #92 functional corrections (A1–A3).** [HTTP and PostgreSQL](../../tests/integration/club.mjs) check opaque challenge metadata, generation without bearer authority, conflict before OTP consumption, stale or absent logout targets, repeated revocation and no logout cookie writes. [Club races](../../tests/e2e/club-races.mjs) run against Next.js with local Chrome and loopback SMTP. They cover switching purpose, change email, challenge expiration, replacement Retry-After, suspended time and restoration, session substitution between verify and read, stale logout, late logout after successor login, failed reconciliation in both tabs, delayed private read and visible expiry. The fixture controls the clock, shortens a returned lifetime and replaces or removes test cookies to simulate independent changes. The ordinary join flow dismisses twice including Escape, reopens with empty digits and the same cooldown, then verifies with one delivery.

**Logout consistency (A1–A3).** [Logout races](../../tests/e2e/club-logout.mjs) block the real session update in PostgreSQL, simulate client timeout, observe two successful active reads before commit and require both tabs to remain private through late completion. Check cashier removal, explicit retry count, simulated M01-B rejection and untagged anonymous reply, restored service, reload, visibility, persisted pageshow, localized recovery and 429 countdown. HTTP tests distinguish active, inactive and absent cookies. Club races also interrupt verification waiting for a browser lock and retry a pending logout against a successor.

The same fixture holds two logout submissions open in separate tabs. A third tab must conceal the cashier and profile through B→A and A→B notices, authenticated B reads, reload, independent inactive replies and successor C. Check BroadcastChannel, storage events, denied storage and server-time cleanup of only expired keys.

Set `CLUB_CORRECTION_DIR` to a new external directory for localized session-change, read-only check, pending logout and throttling captures. Leave `CLUB_REVIEW_DIR` unset to preserve earlier recordings.

Run `npm run test:e2e:club` from a clean install with Chrome and Docker. [Club UI tests](../../tests/e2e/club-ui.mjs) extend the [real Next fixture](../../tests/e2e/club.mjs) after the original HTTP and maintenance assertions. [Recording instructions](../DEPLOYMENT_AND_RUNBOOK.md#club-local-capture).

- **A1–A3, A5 partial.** Real registration, validation, email OTP, returning login, wrong and database-expired codes, paste, backspace, cooldown, resend, 429 delay, lost verification response, session recovery, reload, sign-out failure, repeated navigation, separate staff cookie, cross-tab clearing and invalid session. Check French menu inheritance and isolated Arabic digit entry. No profile editing.
- **L1 partial.** Enter Club from a valid table with a draft cart. Assert no referrer, original menu still available and same item retained. Club never calls table initialization. QR management and actual visit association are later gates.
- **U1 and U1b partial.** Check landing, registration, verification and portal at 320, 360, 375, 390, 430, 768, 1024 and 1440 in EN/FR/AR. Exercise RTL, keyboard FAQ, code copy, cashier, long name, landscape, themes and reduced motion. [Fixture only](../../tests/e2e/club-preview.jsx) covers four tier rows and stamp completion. Real mobile keyboards, assistive technology, zoom, Safari and earned benefits still require release review.

## M01-B coverage

- **A2–A3 and partial E3, PR #91 corrections.** [PostgreSQL races](../../tests/integration/members.mjs) cover login-first windows, competing final allocations at 300 and 400, uncharged denials, legacy counters and exact rollover. HTTP tests cover private 429 delays on all four routes, fallback, opaque 202, cheap anonymous reads, shared-IP saturation and independent revocation.
- **E1–E3 and E5, PR #91 corrections.** A transport spy checks rejection before client creation across Preview, incomplete hosting, test and CI environments. A broken saved branding query leaves a verified session, zero welcome charges and a queued job. Competing maintenance workers recover one loopback delivery. No live provider result is inferred.

- **A1–A3, A5.** [Unit cases](../../tests/features/members/club.test.mjs) exercise method, origin, media type, HTTPS and cookie policy. [HTTP and PostgreSQL cases](../../tests/integration/club.mjs) add field failures, oversized bodies, trusted IP failure, uniform responses, incorrect OTP, concurrent verification, replay, profile isolation, duplicate registration, absolute expiry and repeated logout. Chrome verifies HttpOnly, reload and fresh lookup after back navigation. M02 must still check private rendered state and language inheritance.
- **A4 partial.** A staff cookie or membership code cannot open the portal session. Staff lookup, bulk throttling and reauthorization remain later work.
- **E1–E3 and E5 partial.** Nine HTML/text variants, escaping, RTL, sender switching and invalid configuration. Real Nodemailer submits only to [loopback capture](../../tests/support/smtp.mjs). Cover superseded and expired dispatch, disconnect, greeting timeout, competing welcome claims, explicit transient rejection, retry and uncertain acceptance. No external SMTP in automated tests. Live delivery requires the [owner smoke](../DEPLOYMENT_AND_RUNBOOK.md#owner-gmail-smoke). Provider and bulk campaign gates remain open.
- **V1 and maintenance.** No new SQL. Repeat the existing schema gates. Run `npm run test:e2e:club` for actual Next.js handlers, Chrome registration and logout, post-response OTP and welcome, refused anonymous cleanup and a protected 100-of-101 session sweep.

## M01-A coverage

- **A1, A2, A3 and A5, domain only.** [Unit tests](../../tests/features/members/identity.test.mjs) cover inputs, aliases, shared phone, language, civil dates, code formats, digest binding, limits and lifetimes. [PostgreSQL tests](../../tests/integration/members.mjs) race creation and consumption from different IPs, inject rollback and code collisions, check database constraints, committed denials, replay, cooldown, aggregate limits, existing profile preservation, session lookup/revocation and unchanged V2 credential and visit counts.
- **E1, E2 and E3, partial.** M01-A uses a capture callback only. Check failed and interrupted delivery, fresh resend, one welcome per member and sender ceiling. See M01-B above for transport coverage.
- **A2/E1/E2 dispatch.** Controlled PostgreSQL tests cover normal submission with the pool released, expiry after commit, supersession, invalidation, cleanup before dispatch, a terminal job with an open challenge, late success after cleanup and late failure after replacement. Verify fresh replacements, cooldown, scrubbed metadata, audit counts and console silence. These use simulated submission only.
- **V1, M01-A increment.** [Schema rehearsal](../../tests/integration/schema-postgres.mjs) checks clean and repeat installation, unknown ledger rejection, migration hash mismatch rejection, forced DDL failure, retry and populated upgrade with identical visits, orders, lines, payments, allocations and reversals. The [guard](../../scripts/check-migration-target.mjs) requires expected table, column, constraint and index names. Missing or renamed objects fail that inventory check. The rehearsal specifically renames column `restaurant_tables.label` and index `member_challenge_current`. Same-name SQL definition changes can escape detection. Repeat for every increment.
- **Remaining gates.** A4 staff lookup, profile editing, QR locale, linked visits and financial cases require later milestones. V2 regression runs do not establish V3 device, capacity or release acceptance.

## Identity and ordering

| ID | Exercise | Required evidence |
| --- | --- | --- |
| A1 U/P/B | Missing fields, invalid date/language, duplicate email with case/spacing, concurrent join and existing email | Validate before sending, identical public responses, one verified member/code/welcome, existing profile unchanged. No member until verification. |
| A2 U/P/S | Wrong, expired, superseded and replayed OTP, two correct simultaneous attempts, brute attempts and resend flood | Failed counts persist across denial. One successful consumption and session only. Cooldown and aggregate limits hold. No OTP in logs or CRM. |
| A3 P/B | Restart, logout, expired/revoked cookie, back navigation, cross-origin requests, attempted member/admin cookie substitution | Persistent until revoked/expired. No cached private data after logout. Staff, member and order credentials stay independent. |
| A4 P/B | Probe another profile ID, code without staff session, bulk lookup and expired staff during wait | No private disclosure. Throttling and reauthorization. No unauthorized action or audit secret. |
| A5 U/P/B | Shared phones, email aliases, direct QR locale, profile edits and birthday correction | Shared phones allowed. Aliases distinct. Members change own name and phone only. Reject email edits and member birthday writes. Staff correction audited without duplicate yearly award. |
| L1 P/B | Public menu with forged parameters, /club QR, inactive/rotated table, valid table scan without order | No assignment or link. Only active /t token admits table context. |
| L2 P/B | Verified first order, guest first then verified round, duplicate or lost POST response, malformed or paused submission | Same visit, single link and independent tickets. No retroactive replay association, no rejected-write side effects. Preserve cart, proof and tracking. |
| L3 P/B | Existing guest order, new verified registration or returning member at cashier, invalid code and stale confirmation | Masked review, explicit confirmation before payment, refreshed revision. Invalid/closed attempts write nothing. Same paid result as automatic path. |
| L4 P/B | Competing different members, repeat same link, owner reset, login swap, second QR viewer, Order Again | First valid recipient remains unique. No membership takeover or sensitive shared reads. Fresh party inherits no prior visit state. |

## M04 coverage

- F1 and V2. tests/integration/settlement.mjs and visit-member.mjs cover command replays, seven link races, failed credit writes and retained release. tests/e2e/visit.mjs checks 23,200 gross and tender for both ordinary guest and member. Only linked sales accrue spend. Stamps depend on the applicable offer. The existing checkout suite covers delayed lookup, reset cancellation and retry across turnover.
- F2–F5. tests/loyalty/quote.test.mjs exercises the worked example, zero weights, ordinal, gross caps, one millime, rounding and overflow. tests/integration/loyalty.mjs injects malformed proof and grant/job failure. The synthetic accounting Chrome journey loses an acknowledgement, retries the command, demonstrates Silver, the 100% fixture, ordinary zero and unpaid, then checks reversal History. Rejected-only is covered by the settlement database path.
- Optional offers. Exercise both association switch states with and without stamps, missing active settings, automatic and cashier links, lost acknowledgement, disabled reread and existing-link settlement. Compare 23,200 millimes for guest and linked visits. Only linked sales accrue spend. Only the configured qualifying member earns a stamp.
- Tier-only journal. Twelve local dates, one millime, Silver and Gold, discount, concurrent settlement, compensation and no grant or deficit. Change policy across an open visit, start at one without backfill, freeze three through a change to eight and finish a started card after withdrawal. Check goals 3/5/8/10/12 and explicit validity including exact local expiry. Reject partial configuration.
- Restored Club sessions. Check the absent card, independent spend and tier, each goal and a 100-slot stress case across English, French and Arabic, light and dark, desktop and mobile down to 320px with a long name.
- F6 and S1–S3. PostgreSQL locks two pending sales for one member, verifies one final stamp and rank, checks Tunis and New York dates, a frozen 10-stamp cycle, a two-stamp successor, below-minimum spend, old qualifications, unused and spent compensation, valid restoration and expired gift handling. A separate staff reversal race checks partial refusal, one winner, replay and net-zero correction.
- D6. Use the integrated award writer fixture for outstanding, partial, repaid, reopened and expired deficits. Hold a repayment transaction until a redemption reversal blocks on it. Verify independent cards, void generations, original grant, signed compensation and retained release. Separately replay the staff reversal command after lost acknowledgement.
- V1. Reject missing, disabled, conditional, wrong-table, wrong-function, wrong-event and wrong-timing opening_policy bindings. Verify exactly one pinned policy and successful real settlement reviews.
- R3. Assert the actual personalized face, code, finish and lifetime rank on refresh and reversal. Cover missing progress, English Member, French Silver, Arabic Gold and return to Silver. Verify named accounting videos, disabled capture and failed export handling.
- C2. Delay Today and Yesterday over New York midnight following the spring transition. Exercise repeated focus and visibility events, failure and retry, custom dates and the existing suspended-tab and late-response cases.
- C2. Compare original, collected and reversed amounts with History, gross payment items with net tender, and credited spend with actual linked payments. Campaigns, wallet expenditure slices, dashboards and full R14 metrics remain downstream.
- V1. The schema command exercises four migrations, a populated prefix, collision and retry, repeated application, drift, trigger checks and preserved V2 evidence. Record execution results per SHA on [PR #96](https://github.com/MA-Hosni/ClickMenu/pull/96).
- Still required downstream are real holds and concurrent redemption, dish and category binding, wallet expiry UI, provider delivery, hosted rollout and physical-device acceptance. No tier percentage editing is assumed.

## Finance and loyalty

| ID | Exercise | Required evidence |
| --- | --- | --- |
| F1 P/B | Double confirmation, lost response after commit, different key race, changed payload with same key, new round while paying | One receipt, close, release, earning set, invalidation and grant per origin. Replay resolves after turnover. Conflicting digest fails. Stale bill requires review. |
| F2 P | Direct malformed SQL, missing lines, extra lines, wrong unit, cross-visit allocation, net mismatch, zero tender, injected failure at each write and deferred commit | Constraint failure rolls back payment, close, redemption, credit, activity, command and jobs. Existing receipt checks still reject invalid V2 data. |
| F3 P/B | Ordinary zero, rejected-only and fully discounted positive gross including lost close response | Distinct recovery and History. No payment or stamp. Exactly one redemption for valid wallet choice. Both release table immediately. |
| F4 P/B | Unfinished work, unpaid with blank then valid reason, selected reward on walkout | Block unfinished close for every outcome. Record unresolved gross and reason, release hold, no tender, award or spend. |
| F5 P/B | Partial discount, fixed voucher above total, 100%, fractional percentage, one millime due, overflow and zero-priced lines | Reproduce [worked example](DATABASE.md). Exact allocation sum and safe bounds. One millime qualifies under a configured one-millime offer. Gross unaffected. No tender at zero. |
| F6 P | Full reversal twice, partial reversal, reversal after upgrade or earned reward use, original redeemed gift now expired | One exact compensation, partial refused. History retains facts and net collection zero. Journal, tier, wallet, day count and any deficit match D6. No reopening. |
| S1 U/P | Two qualifying visits on different tables concurrently same local date, 23:59:59 vs 00:00:00 Tunis, additional minimum configured | Both paid amounts counted. Default one stamp per local date. New date permits another. Below minimum earns no stamp. |
| S1b U/P | Change configured zone away from Tunis, vary stamp minimum and edit goal/reward mid-cycle | Local midnight drives stamps and History. Below-minimum spend still counts. Started card retains goal and award, subsequent card uses edits. |
| S2 U/P/B | N−1 stamps, Nth stamp and subsequent eligible visit, concurrent settlement and redemption, old unused grants through two cycles | Single completion, no same-visit use, subsequent eligible visit can redeem. Multiple distinct grants remain. A positive reward bill can earn. |
| S3 U/P | 149999 + 1 then 500000 total, threshold change, dormant member, new tier and reversal | Silver then Gold after qualifying close. Original quote unchanged. Benefit starts on subsequent visits. Raising Silver to 200 TND leaves a 150 TND Silver member at Silver through inactivity. Reverse the qualifying millime and verify eligibility using original threshold. Add percentage-edit expectations only after owner review. |

## Rewards and automation

| ID | Exercise | Required evidence |
| --- | --- | --- |
| R1 U/P | All five reward kinds from each of four origins. Change rules, disable future grants, change locale, remove cap | Frozen terms for existing grants, correct translated display and amounts, no implicit monetary ceiling or new disabled grant. |
| R2 U/P/B | Explicit activation, quantity 3, merged identical units, options included/excluded, swap/remove, attempted second choice | Only one unit discounted. Payable extras visible. Regular prices elsewhere. Failed change preserves valid selection. Catalog unmodified. |
| R3 P/B | Price changes before and after submission, deleted/unavailable target or category, category move or ID reuse | Revalidate and review changed quote. Missing target blocks new use without consumption. Preserve submitted evidence and prevent substitution. |
| R4 P/B | Two simultaneous holds, duplicated redemption, abandoned cart, rejection, staff cancellation with reason, pending customer cancel, expiry during service | At most one active hold and spend. Release exactly once on cancel, honor D7, no automatic restoration past expiry. |
| R4b P/B | Valid submitted dish crosses expiry during service, unused copy expires | Honor submitted selection on original bill, refuse new use. Cancellation after expiry cannot restore a usable grant. |
| R5 P/B | Tier plus birthday plus stamp plus voucher, malicious combined body, changed staff selection, copied code | Exactly one selected benefit. Others available through expiry. Staff can redeem directly after code lookup without member interaction, including after logout. Anonymous code-only attempts fail. No approval message or second OTP. Zero-effect selection does not waste an award. |
| B1 U/P/S | Default, individual, disabled and restored birthday policies, all reward types and window types, edits after issuance | Correct precedence. One issue per birthday year including concurrent schedulers and repeated restore. Same original terms. |
| B2 U/P/S | Leap date in leap/common years, December–January windows, midnight, missed run and retries | D7 dates and exclusive end enforced. One each at −7, −1 and 0 local dates. February 29 maps to February 28 only in common years. Retry only relevant missed work during validity. No expired catch-up gift. |
| E1 S/P | Gmail timeout, authentication failure, explicit transient rejection, permanent rejection and payment during outage | Payment and history intact. Bounded retries and redacted status. No external test mail. |
| E2 S/P | Duplicate event, two workers, expired lease, lost SMTP acknowledgement and late completion | Single job/grant per logical event. Fence stale workers. Quarantine uncertain acceptances, no blind duplicate. |
| E3 S/P | Flood bulk queue, exhaust simulated quota, request OTP during backlog then hard block | Reserved OTP capacity before exhaustion, bulk pauses, observable outage and controlled resend on account block. |
| E4 S/P/B | Every segment at boundaries, preview and test, optional image and gift, immediate/scheduled, canceled send, malicious content | Correct frozen recipients, escaped localized content, no live side effects in test, safe attachment, correct due time and status totals. |

## Operations and release

| ID | Exercise | Required evidence |
| --- | --- | --- |
| E5 S/O | Swap sender by environment, simulated auth failure and controlled owner-triggered M01 Gmail smoke | Same adapter, no source edits, isolated automated capture. Separate explicit owner action sends only to controlled inbox. Record redacted result. No OTP in history. |
| C1 P/B | CRM paging/search, other member access, profile and history, double manual gift or stale adjustment | Accurate R11 fields, no notes or authentication content, one authorized audited change with reason, financial totals unchanged. |
| C2 U/P/B | Multiple rounds and lines, reversal, unpaid, free, inactive, boundary dates, no visits and campaign gift | Every R14 metric reconciles to independent fixtures. No duplicated tender or divide by zero. Label associated revenue explicitly. |
| U1 B/O | EN/FR/AR activation, SSR/hydration, email rendering, narrow phone, desktop, keyboard, zoom, screen reader, dark/light, long names and colors | Correct inherited language, RTL, focus, contrast, price and bidi isolation. No clipping, mixed identity or unreachable actions. |
| U1b B/O | [Design gate](DESIGN.md#visual-acceptance) across all required widths and languages | Inspect hero, activation, card/code, stamp, gift, FAQ and tier transition frames. No tablet collision, clipped action, hidden essential information or blocked payment. |
| U1c B | Club and all six subareas on desktop and mobile, dirty V2 catalog and revoked staff | All original sections still accessible, correct active states, one editor per setting, no lost draft or privilege crossover. |
| U2 B/O | Saved URL changes, QR preview, SVG download, print preview and native phone scan | Same permanent /club destination on all outputs. No draft origin, table token or authority. Keep table rotation and turnover functional. |
| V1 P | Fresh/repeat/incremental install, incompatible target, ledger and object-name checks, historical rows | [Migration gates](DATABASE.md) pass. Existing business rows preserved. Reject unknown ledger, hash mismatch and missing expected names. |
| V2 P/B/S | Replay all [22 V2 scenarios](../v2/CONTRACTS.md#acceptance-scenarios), QR recovery, paused ordering, quick availability vs full save, passive Orders, mocked Ably loss/reconnect | Preserve table isolation, owner rights, staff revocation, full service and polling. No PII in invalidations. Verify zero recovery and page-two successor. |
| V3 U/P/B/O | Run package gates, dependency audit, cross-engine/device, shared IP and rollback exercise | Follow [V2 targets](../v2/ENGINEERING.md#budget-and-verification-targets) including 30 tables, 80 browsers, five staff, 15 min, 20 submissions, ten payment races, warm p95 reads <500 ms and writes <1 s. No duplicate or lost writes, leakage or unreconciled balances. Record cold and hosted evidence separately. |

For race cases synchronize two connections at the contested lock. Assert committed row counts and financial sums from a third connection after both finish. For recovery drop the response after commit and retry the identical key, then change one field. Check storage, receipt, audit and event effects as well as visible UI. Record SHA, command, environment, failures and reruns. A focused retry does not erase a suite failure.

## M05 acceptance

- Exercise all 20 origin and type pairs with PostgreSQL issuance and redemption. Check single-unit option differences, caps, tiny amounts, disabled targets, retirement and preserved M04 grants.
- Verify annual uniqueness, override precedence, local calendar boundaries and deduplicated reminder intents. Check concurrent consumption, protected expiry, rejection, cancellation, exact replay, compensation and financial conservation.
- Use the [Windows commands](HANDOFF.md#m05-delivery-from-bcc5a0a) for customer replacement, multiple rounds, recovery and successor isolation. The 23,200 fixture nets 16,400 with the birthday dish, 19,720 at 15% after logout or zero with the 30,000 voucher. The one-stamp follow-up nets 3,570 from 4,200. Guest and unselected member controls remain 23,200.
- Review actual EN, FR and AR wallet captures at 320 through 1440 pixels, keyboard disclosure and narrow RTL. Automated layout checks do not establish owner visual approval.

- Interrupt a wallet selection with focus and visibility events. Use two same-session pages to contend for a reservation, drop an acknowledgement after commit, then explicitly reread and reload. Compare the winner with PostgreSQL.
- Change price, options, availability, category and target IDs before and after order acceptance. A stale cart must fail without deleting its hold. Reused IDs cannot reactivate a retired grant. Accepted evidence survives changes.
- Inject a failed close before losing a successful acknowledgement. Explicit removal nets 23,200 and unpaid records 23,200 unresolved. Both release once without consumption. Verify the three-ticket variant nets 23,200 from 27,400, and the fully discounted variant recovers its original private order without a payment.
- Withdraw a definition during a blocked settlement, complete a previously started card, then verify the next cycle stays off. Recheck annual notice preparation after policy replacement and withdrawal.

Run `npm run test:e2e:visit -- --member=automatic --rewards --record` separately with these additional flags, using only disposable fixtures.

- `--voucher --lost-order --interrupt` and `--lost-order --interrupt` interrupt after rotation before body handling. Add `--barriers` for interruption before receipt delivery and between debit and local acknowledgement. Verify matching tracking, two surplus teas, an unrelated dish and a distinct successor visit. The integration suite rejects missing or unrelated proof, changed data, invalid markers, new writes and successor replay.
- `--caps` checks two 1,000 bases with 500 extras each. Caps of 100, 500, 1,000, 1,200, 1,500 and 2,000 leave 1,000, 1,000, 1,000, 800, 500 and 500 extras payable. Check removal and narrow Arabic, French and desktop layouts.
- `--large` reserves and replaces on 30 UUID lines with four options each. Add `--maximum` for 100 lines with twelve options each and 64-character categories. Verify 19,968 checkout bytes, 94,906 and 94,939 wallet bytes and one redemption. Unit checks exercise 131,071–131,073 bytes and inaccurate lengths.

## M06 local verification

On Windows with Docker Desktop, Node and Chrome use npm ci, npm test, npm run lint, npm run typecheck and the normal production build. Set CLICKMENU_TEST_CHROME=1 for npm run test:integration:schema. This includes populated M05 rollback and retry, generation drift, 10,000 synthetic members, real payment history, cursor binding, concurrent policy publication, frozen goals, stamp withdrawal, D5, manual gift replay, correction audit, annual uniqueness and retired-target compensation.

Run npm run test:e2e:club and npm run test:e2e:club -- --administration separately. M06_REVIEW_DIR optionally captures synthetic screenshots and recordings. Run npm run test:e2e:visit -- --member=automatic --rewards --voucher --admin-issued --record for staff issue, a lost acknowledgement, wallet, redemption and History. The lost acknowledgement case checks exact body and key replay, navigation protection and one grant. Administration also loses a committed response, invalidates the session, verifies the unauthorized retry, closes the tab and signs in again. Confirm the last gift is shown before a blank separate-gift form becomes available. PostgreSQL rejects missing, stale and unrelated acknowledgements, permits an intentional additional award and replays the first receipt without another award. Administration covers a canceled withdrawal with an unsaved birthday draft, inheritance after personal edits, multilingual schedules above 8 KiB and oversized commands. The schema suite holds the wallet member lock until the staff writer is blocked and checks that the policy remains readable. Retain the existing accounting, association, checkout and reward suites. These cover C1, A4, A5, B1, S3, R1, U1 and U1c across boundaries. Browser emulation does not settle owner, physical-device or assistive-technology acceptance.

## M07 local verification

Windows with Docker PostgreSQL 17, local Chrome, local storage fixtures and loopback SMTP only. Never supply live credentials. Run application fixtures serially. Stop the temporary checkout runtime before linting the repository.

- E1–E4, B2 and C1 use `npm run test:integration:schema`. Includes 10,000 synthetic members, frozen goal, earned rank, millime and registration cutoffs, leap dates, shared phone, annual notices, sender competition, both OTP paths under bulk exhaustion, 450 retry, disconnect, permanent refusal, 535 block, payment, stale completion, replay and cancellation. Set M07_REVIEW_DIR to an empty external folder for non-auth rendered examples.
- U1 and C1 use `npm run test:e2e:club -- --administration --campaigns`. M06_REVIEW_DIR names an optional fresh external capture folder. Also run the original Club and administration variants separately.
- Campaign redemption uses `npm run test:e2e:visit -- --member=automatic --rewards --voucher --admin-issued --campaign-issued --lost-order --record`. Check the campaign grant, wallet, staff options, fully discounted close and History. The same journey without --campaign-issued exercises the original manual voucher.
- Preserve npm test, lint, typecheck, drift, all five other PostgreSQL suites, checkout, smoke, app-health, CI-placeholder build and both audits. Review results separately. Local capture does not verify real mailbox appearance, physical devices, actual account capacity or scheduling.

### M07 Stage 1 evidence

Disposable Windows verification passed 682 unit tests without skips, including the route-template and environment inventories after both new routes and opt-in variables were registered. TypeScript, ESLint and the CI-placeholder build passed on the clean locked installation. The first build lacked the required database placeholder. Run lint outside a live checkout fixture to avoid its generated output. Full and production npm audits returned zero. Existing npm script policy blocked the esbuild postinstall. The schema rehearsal passed including pre-M07 upgrade and no generation drift. Windows skips the Linux interactive CLI. On this machine the final 10k rehearsal took 16 ms for audience count and sample, 154 ms for publication and 37 ms for two CRM pages. These local timings are not service guarantees.

The complete checkout run passed 541 of 542. French E5 navigation at 375px timed out waiting for the ordering action. All 39 navigation repeats passed at the original timeout including three French 375px repeats. No timeout change. Original Club, M06 administration, manual voucher, campaign voucher, campaign administration, smoke and isolated health passed. Health initially refused the untracked files and passed after staging. The named-dish browser case exposed an invalid target lock column. Selecting the reward primary key restored all five campaign types. The campaign History assertion now checks Offer, the original manual case checks Gift. Local SMTP distinguishes explicit refusal from lost acknowledgement. Browser evidence includes a repeated publication receipt, single grant per type, birthday notice, simulated capacity and recovery. Shared physical devices, real Gmail, real scheduling and hosted behavior remain unverified.

## M08 local verification

Run the [request context matrix](../../tests/analytics/request.test.mjs) with npm test. The [isolation cases](../../tests/integration/report-isolation.mjs) run under npm run test:integration:schema. Verify a pending revocation alongside valid staff, exhausted failure windows, two IPs, concurrent counter creation, last allowances, rollover and rollback. Assert committed counts after cancellation, lock refusal and database failures. The Club analytics journey checks private 403 responses and unchanged counters before continuing with an authenticated report.

Follow the [Windows rehearsal and fixture totals](REPORTING.md). Confirm midnight boundaries, uncommitted changes, restoration and compensation, CRM totals, isolated mail retries and cancellation, rapid period changes, session expiry and report recovery. Inspect the separate owner archive for RTL, keyboard and text enlargement. Retain physical-device acceptance as an owner gate.

## M09 exit gates

| Phase | Evidence required |
| --- | --- |
| A | [Integrated rehearsal](COMMERCIAL_ACCEPTANCE.md), all preceding product gates, V2 service, V1–V3, four-context service, registration through earning, six card goals, accessible staff navigation, multilingual current tiers, delivery expectations and local mail. Obtain owner visual and physical approval. |
| B · pending | Authorized environment review, performance under load, monitoring, CI, installation, deployment, pause and resume, financial reconciliation after recovery and tested rollback. |
| C · pending | Full repository audit, dependency disposition, security and historical scans, verified corrections and final security review. |

Retain every prior gate and require owner release approval after all three phases.

Stage 2 adds [comparison and civil date regressions](../../tests/analytics/comparisons.test.mjs), [command coverage](../../tests/analytics/guide.test.mjs) and [reporting contention](../../tests/integration/report-admission.mjs). Run the [individual Windows journeys](REPORTING.md#windows-rehearsal-and-recovery) separately. Compare the publication, issue and payment days independently. Test two tabs, persistent throttling, stale responses, keyboard and touch inspection.

## UX-02 public Club

Run `npm run test:e2e:club -- --polish` with disposable PostgreSQL and local Chrome. Set `CLUB_POLISH_DIR` to a fresh directory outside Git for optional screenshots and timed recordings. Test the published projection, changed thresholds, extra zero-rate tier, frozen versus current terms, unavailable rewards, all prize kinds, 3–20 positions and a million-stamp goal. Check 320, 360, 375, 390, 430, 768, 1024, 1280, 1440 and 1920px in EN, FR and Arabic RTL, reverse scrolling, 150% CSS zoom, reduced motion and focus after both closing links.

Run the standard Club and administration suites separately. Administration publishes two goals and reopens the public page after each save. The existing customer retains the started card. Repeat the accounting journey with and without `--tier-only`, reward settlement, checkout and the schema rehearsal. Use `tests/loyalty/club-display.test.mjs` for exact whole and fractional TND displays. Physical device and assistive technology acceptance remain separate.

## UX-03C1 | Customer records

Reproduce with the schema suite and npm run test:e2e:club -- --administration. The new journey delays a prior search, cancels and applies filters, selects base rank zero, changes sort, pages, traverses Back and Forward, inspects private state and recovers from 503 and 401 responses. Integration exercises Arabic names, contact and code search, all filter predicates, scoped cursors, absence of directory contact details, points and frozen terms.

An isolated PostgreSQL 17 rehearsal cross-checked 58 linked settlements with closedHistory and customer reads. Each 23,200 millime scenario below used the settlement ledger and immutable line snapshots. Birthday cake and mint tea used choice rewards with a selected unit. The no-benefit fixture used a qualified member with no benefit applied.

| Visit | Discount | Tender |
| --- | ---: | ---: |
| Ordinary and no benefit | 0 | 23,200 |
| Silver 5% | 1,160 | 22,040 |
| Gold 6% | 1,392 | 21,808 |
| Protected Gold 8% | 1,856 | 21,344 |
| Gold 10% | 2,320 | 20,880 |
| Birthday dish | 6,800 | 16,400 |
| Manual 15% | 3,480 | 19,720 |
| Excess voucher | 23,200 | 0 |
| Second round tea | 4,200 | 19,000 |
| Unpaid, 23,200 outstanding | 0 | 0 |

The reversed 400,000 payment contributes zero collected. The protected member's five recorded visits yield 604,544 qualifying millimes, four retained payments and a 151,136 average. See [definitions](REPORTING.md#ux-03c1--reading-a-member-statement).

Three warm samples per read on one loopback connection in a rolled-back transaction. Timings include authorization queries and exclude connection setup and HTTP. Small sizes used temporary member subsets, larger ones expanded 33 synthetic profiles with shared names and sparse history. Median directory milliseconds at 0, 1, 20, 21, 100, 1,000 and 10,000 were 5.62, 7.39, 7.38, 5.27, 5.69, 5.72 and 14.16. The last size compared with 17.77 on the base read. Summary increased from 11.65 to 16.34 with two extra queries.

At 10,000, name/email/phone/code/miss took 10.43/10.00/13.41/12.07/10.79 ms. Spend sort, level, combined filters, available and next page took 17.66/11.71/32.13/36.06/14.54 ms. Seven statements per directory read. Visits, rewards and mail took 11.18/14.23/9.39 ms with 12/13/12 statements. EXPLAIN ANALYZE showed sequential member scans and the highest cost for live award filtering. No index change justified by this sample. These measurements do not estimate hosted capacity.

Synthetic Chrome review covered English, French, Arabic RTL, light and dark, reduced motion, keyboard, 150% text and ten widths from 320 to 1920. The empty UI and transient faults used intercepted responses. Physical and owner acceptance remain open.

### UX-03C1 corrective verification

PR #113 started this pass at ec51522. The corrected application is f6b5d0f, with browser coverage in c99c228 and the PostgreSQL version regression in e8f52ae. The final handoff changes documentation only.

- Chrome reproduced Alice remaining beside 20 unfiltered records after Customers navigation and a missing Previous after a live hold reduced 21 available grants to 20. The corrected browser journey clears applied and unsent searches on explicit reset, preserves later typing through pending reads and returns from an empty offset page with the filter intact. Controlled cursor and offset tests included 0, 1, 19, 20, 21, 40, 41 and 63 records. Separate checks covered expiry and rolled-back redemption.
- A row already visible before release could satisfy the former stale-search assertion. Wait for route completion and observed cancellation, then independently challenge the decoded response after replacement and rendering. Removing only the post-decode abort guard in a disposable copy failed delayedSearch. Restoring the verified source passed. Both administration journeys passed, including the expanded final run.
- Focused reset, reordered reads, profile switching and page recovery passed 10 consecutive Chrome runs and two each in Firefox and WebKit. The initial burst completed eight before request 181 hit the existing 180/minute quota in run nine. Independent runs were paced below that limit. A repeated fixture key was replaced with a fresh UUID and a duplicate import in the local recording helper was removed. No quota, assertion or CI gate was relaxed.
- Chrome checked 320, 360, 390, 430, 768, 1024, 1440 and 1920 px, localized layouts, keyboard, dark mode and enlarged text. Controlled response cases supplement live database tests. Coverage is representative across views and engines. Physical devices, formal accessibility certification and owner acceptance remain outstanding.
- Typing issued zero reads. Submit, clear, Customers reset, filters, Next and Previous from empty each issued one. The SQL read modules match Stage 1 byte for byte, so retain its 10,000-member timings. No fresh benchmark claimed.
- All 58 synthetic settlement comparisons reconciled with Financial History. Protected 8% on 23,200 millimes yielded 21,344. The separate immutable-version case accepted 5,000 off 23,200 under original terms after replacement and disabling, leaving 18,200 tender. The revised 30,000 minimum excluded that cart.
- Fresh isolated locked installs, both audits (zero vulnerabilities), TypeScript, lint, 754 unit tests including security and reviewed identities, production build and guard passed. PostgreSQL 17 schema and generation drift, authentication and local SMTP, qualification and reversals, 25 reward combinations and seven association races passed. Club, polish, workspace, designer including points and stamps, library, campaigns and analytics, accounting, commercial, five smoke cases and health passed. All 549 checkout cases passed on the starting export with unchanged checkout paths. Corrected sources were compared with the isolated test copy. All 11 migration files, 11 Git snapshots, schema, manifest and lock match main. Linux interactive CLI and hosted checks require separate verification.

## UX-03C2 | Birthdays and manual gifts

Local Stage 1 verification from 4c8a4ba through 0c6fe15. Clean isolated npm ci, locked installation, TypeScript, ESLint, 757/757 unit tests including three new tests, reviewed ingress identities, production build with private source-map safeguards, disposable PostgreSQL 17 rehearsal and migration drift passed. Eleven migrations and their snapshots, schema, dependencies, CI and exceptions unchanged. New runbook links resolve. Full audit failed with five moderate findings via Sentry/glob and one high js-yaml finding. Production audit retained the five moderate findings. No dependency remediation applied. Linux interactive CLI remains a remote check.

Fresh runs during the pass included membership login, seven association races, SMTP, annual preparation races and reminder deduplication, override, corrections, CRM, tiers, protection, compensation, reports, admin, workspace, Club, polish, membership and points/stamp designer, reward library, campaigns, analytics, accounting, ledger, commercial, manual and birthday browser journeys, smoke, health and 549/549 checkout. Checkout ran separately on unchanged paths. Retained earlier suite evidence after focused test adjustments. Production application sources matched the build copy. No claim that every suite ran on the final documentation commit.

| Exercise | Gross (millimes) | Discount | Tender |
| --- | ---: | ---: | ---: |
| PostgreSQL fixed voucher across origins | 1000 | 900 | 100 |
| Percentage | 1000 | 150 | 850 |
| Specific dish, category or unrestricted choice | 1000 | 1000 | 0 |
| Manual browser journey | 23200 | 5000 | 18200 |
| Birthday dish browser journey | 23200 | 6800 | 16400 |
| Preview voucher, each origin separately | 23200 | 10000 | 13200 |

All 25 origin × reward combinations exercised grants and redemption. Both dedicated browser journeys reconciled settlement replay with History. Manual reversal restored entitlement. Protected 8% against 6% publication checked separately. This does not establish each possible browser journey per kind or every historical financial fixture.

Six interrupted requests before or after commit each retried the same bytes and key with one additional grant and mail job. Separate reload and cookie loss checks reconciled committed grants. Competing administrators on one revision produced one success and one conflict. A deliberate second gift used a fresh review. Loopback SMTP captured EN, FR and AR. Controlled 550 failure and 450 retry left awards intact. No external delivery tested.

At 10,000 synthetic members, five-sample local median reads in ms were 47.03 rewards, 44.15 birthday, 19.85 gift, 17.32 summary and 2.75 latest gift. Single rollback samples excluding commit were 33.05 gift, 17.18 override and 14.23 correction. Controlled 100-option picker took 174 ms to open, 40 ms to select without requests. Browser geometry covered 320–1920 px with no document overflow across 50 measurements. Reviewed narrow calendar, keyboard, enlarged text, RTL, French and dark mode. Empty, leap-year and expired examples include controlled projections. No physical-device, exhaustive assistive technology, concurrency permutation or production latency qualification.

Corrections included quoting the day alias, fixing race fixture bindings and synchronous rejection checks, using shared buttons, narrowing calendar cells, awaiting signed-in navigation, updating picker interactions and expanding the bill for gross assertions. Removed transient lint interference by isolating rehearsals. Scoped build configuration to disposable resources. Rechecked health from committed application sources. Owner acceptance and remote checks pending.

## UX-03C2 corrective review

Stage 2 started at e4ec1bd. PR #114's original quality job failed on the production glob audit. The original PostgreSQL job passed. The following evidence is local, before owner and remote acceptance.

| Finding | Reproduction and correction |
| --- | --- |
| A · incorrect guidance | On 31 Dec 2026, Lina's June 12–18, 2029 preview displayed June 15, 2027 and an exclusion warning. The editor had reused the server's three-year horizon. The civil-date helper now finds the fixed-range anniversary in constant work. Verified history, leap fallback, future, multiple years, boundaries, Pacific browser and inherited and personal rules. |
| B · accessibility | French exposed Close. Both picker and confirmation now supply the shared administrator label. The initial keyboard run also lost focus in all six picker cases. Replacing native autofocus with Base UI initial and final focus fixed this. All 15 EN/FR/AR picker and review scenarios passed localized naming, hidden text, focus and keyboard checks. |
| C · draft loss | Skip to main content opened discard for a dirty edit because the capture handler treated every anchor as a departure. Ten successive skip → real departure → cancel loops preserved the draft, followed by intentional discard. Also exercised personal, correction, gift, pending and uncertain requests, new tabs and history traversal. Modifier combinations and downloads have unit coverage. |
| D · reconciliation | Omar's spent reward displayed a suffix absent from Visits. The prior value could also be a hold, earning visit or later event. The private settlement read now matches the effective consumption. Ten consecutive keyboard lookups and filtered returns passed, plus three controlled delayed switches, history Back/Forward, page three in both lists, aborted read retry, expired response, cross-member refusal, reversal, restoration and later consumption. |
| E/F · dependency audits | Clean installation reproduced glob and js-yaml and identified additional ws advisories. See [resolution and compatibility](SECURITY_ACCEPTANCE.md#ux-03c2-corrective-review). Both audits now report zero. |

Fresh on the corrected dependency tree: isolated npm ci with unchanged lock, valid npm ls --all, TypeScript, ESLint, 761 tests including 10 monitoring tests, two ingress tests, production build and private-map guard, HTTP 200 production login, five smoke cases and app health. PostgreSQL 17 passed tracking recovery, transactions, dine-in orders, catalog review, image lifecycle and schema including seven association races, 25 reward combinations, OTP, local SMTP, annual issuance, reminders, corrections, levels, compensation, CRM, reports and migration drift. Eleven SQL files, eleven snapshots and eight reviewed request digests match. No new migration.

Chrome passed Club, administration, workspace, polish, designer, library, campaigns, analytics, accounting with and without administrator issuance, commercial service, manual and birthday settlement, direct percentage, excess voucher, later-round tea, no benefit and unpaid closure. Six controlled gift interruptions each added one award and one job. Replays used the original key and bytes. Stale review yielded one grant and intent, then explicit repeat yielded two of each. Focused Firefox and WebKit checks passed for picker, calendar, skip and visit return. Browser sizes from 320 to 1920 CSS pixels included enlarged text, RTL and dark theme. No physical screen reader or device testing.

The initial PostgreSQL run hit a nullable fixture label before the new lookup assertion. Selecting the latest named version resolved that order dependency. The first health snapshot refused new untracked source files. A fresh committed clone passed. The preview harness initially lacked the SMTP capture list and the pagination timer used a closed page. Both were corrected in disposable tooling. A truncated monitoring output pipe was rerun without truncation. No assertions, gates, timeouts or exceptions were relaxed.

The final application and tests at ded9340 matched the build workspace. Earlier runs during this pass cover unchanged paths on the same corrected dependency tree. All 549 checkout tests passed. Checkout used an isolated copy with the new lock and the starting application. Later focused browser runs covered the final admin code. Historical Stage 1 evidence remains separate. Linux interactive administration, hosted monitoring, remote CI and owner acceptance remain outside local verification.

Sarra's 46 linked settlements include 45 similar bills in the same minute sharing the first eight characters. The voucher ranks 46th. A separate run added 43 synthetic campaign grants for 46 rewards including points. The third rewards page and Redeemed filter each returned to the selected gift. The exact read returned one visit. Cross-member and wrong-key requests returned no visit. The lookup predicate plan used the settlement primary key plus wallet, reversal and event indexes (0.486 ms in the local sample). This plan measures the predicate, not the complete profile. One POST per activation, one bounded settlement query in the profile, and a single history statement with lateral attribution limited to the 21-row page including lookahead. No per-row HTTP requests.

Five warm local HTTP samples gave medians of 41 ms for exact lookup, 43 ms for initial reward history, 42 ms for birthday, 43 ms for gift options and 57 ms for another member's summary. Page three of the expanded reward history measured 85 ms. Ten Chrome activations reached the focused exact settlement in 111–155 ms initially and 136–1401 ms while other suites competed for resources. Ten thousand distant preview calculations took 64.46 ms in Node. These are local samples, not a production latency guarantee or a controlled before-and-after comparison.

Amounts in integer millimes. All rows use gross 23200. Database rate fixtures and browser journeys are distinguished below.

| Case | Discount | Tender | Evidence |
| --- | ---: | ---: | --- |
| Linked member | 0 | 23200 | PostgreSQL base rate |
| Silver 5% | 1160 | 22040 | PostgreSQL pinned rate |
| Gold 6% | 1392 | 21808 | PostgreSQL rate fixture |
| Protected 8% | 1856 | 21344 | PostgreSQL retained source after lower publication and compensation |
| 10% | 2320 | 20880 | PostgreSQL rate fixture |
| Birthday dish | 6800 | 16400 | Browser and History |
| Manual 15% | 3480 | 19720 | Browser and History |
| Voucher | 10000 | 13200 | Preview birthday and manual settlements |
| Excess voucher | 23200 | 0 | Browser, no payment |
| Round-two tea | 4200 | 19000 | Browser and History |
| No benefit | 0 | 23200 | Browser and History |
| Unpaid | 0 | 0 | Browser, unresolved 23200 |
| Manual 5 TND | 5000 | 18200 | Browser, History, exact CRM action and reversal |

The 25 origin × reward cases confirm PostgreSQL grants and consumption. Exact CRM action checks used birthday and manual rewards. The 6% and 10% rows check settlement amounts independently of card naming. Source tests include tests/integration/outgoing-levels.mjs, levels.mjs, loyalty.mjs, club-admin.mjs and tests/e2e/rewards.mjs and visit.mjs. No new cash or issued entitlement is created by an attribution read.

## UX-03C2 Stage 3 navigation

On 351af96 the real skip link opened a discard dialog instead of focusing main in Chromium, Firefox and WebKit with window.navigation disabled before startup. Chromium also lost a clean profile. The native index masked the missing-position fallback on the first skip.

The administration suite runs tests/e2e/club-profile-history.mjs in both modes and also publishes an override after Skip. Six local Playwright journeys verified the API capability, focus and visibility, repeated Enter and pointer activation, continued editing, no Club requests during fragment traversal, two- and three-entry jumps, genuine Back, cancel then Forward, discard with one directory read, restored filter and row focus, clean Forward, reload, another customer and Arabic RTL. Windows WebKit used explicit link focus then Enter because its default Tab sequence skips links. Chromium and Firefox reached the link with Tab. These are browser tests with simulated API absence, without physical-device or screen-reader acceptance.

Fresh checks passed with locked installation, dependency tree, both audits (zero vulnerabilities), TypeScript, ESLint, 761/761 unit tests, production build and five disposable PostgreSQL Club browser runs covering administration, workspace, reward library, designer and campaigns with analytics. Additional local Chrome checks covered save and reread, global birthday, correction, gifting and return from exact visit in both modes. One concurrent lint run scanned a generated browser runtime. The isolated rerun used the unchanged lint command. Checkout (549/549) and standalone integration are previous evidence. No capacity rerun. The application change is confined to Club administration.

## UX-03C3

See [campaign reproduction and review](UX-03C3.md). Local synthetic evidence on the branch from 582ee391 during implementation follows. Browser regression and baseline captures began on the starting export. No checkout code changed. The implementation checks cover application snapshots before documentation.

| Gate | Observation |
| --- | --- |
| Clean dependencies | Locked isolated installs, npm ls and both audits passed with zero reported vulnerabilities. No approval of blocked install scripts. |
| Quality | TypeScript, lint, 763 unit tests, build and private map check passed. A first concurrent lint scanned disposable browser runtimes and also identified a ref capture in row rendering. The extracted directory passed isolated lint. |
| PostgreSQL 17 | Schema, generation drift, protected HTTP, local SMTP, audience freeze, worker competition, delivery failures, authorization, association races, privacy, all 25 reward combinations, earning, redemption and reversal passed. Interactive Linux CLI skipped on Windows. |
| Browser | Original and redesigned campaign journeys, Club administration, customer Club, workspace, Overview, profile, 549 checkout, five smoke and one health case passed. Focused Firefox and WebKit checked creation through content. |
| Recovery | Intercepted committed save, publish, schedule, pause, resume and cancel. The retry used the same bytes and key. Lost test response disabled another test and required acknowledgement after reload. Stale edits were rejected. |
| Financial | Gross 23,200. Oversized campaign voucher, zero tender and no payment. Partial voucher, 5,000 discount and 18,200 tender then restoration with zero campaign cost. A separate database fixture checked 3,480 discount and 19,720 tender for 15%, plus 4,200 discount and 19,000 tender for named, category and unrestricted tea. The partial case initially used the fully discounted lost-order flag and failed its zero-tender assertion. Run that flag only for the oversized case. |
| Performance | Local single HTTP samples on a synthetic directory with 55 campaign fixtures, 1,001 members and 5,400 seeded mail rows. First page 101 ms, name search 30 ms, next page 27 ms, activity page two 30 ms, uncertain filter 25 ms, preview with estimate 34 ms. Activity plan for the second uncertain page used sequential scans and a 31 kB sort in 1.108 ms. A separate 10,000-plus member rehearsal measured audience 17 ms, freeze 203 ms and activity page two 38 ms. No hosted performance claim. |

No fresh restaurant-capacity run. Earlier operational evidence has its original scope. The owner should check the local visual package, devices and assistive technology. Production mail stays gated.

### Stage 2 corrective checks

Working snapshot from 378a10c6, with the corrective application and test files. Isolated Windows exports with locked installs, disposable PostgreSQL 17, synthetic members, local object storage and loopback SMTP.

| Gate | Result |
| --- | --- |
| Local quality | Two clean installs with unchanged lockfile. TypeScript, ESLint, 768 unit tests, two ingress tests, production build and private map guard passed. Complete and production audits both reported zero vulnerabilities. |
| Recovery | Lost committed pause, resume and cancel across EN → FR → AR → EN with directory reads. Checked request bytes, key, unchanged revision, jobs and grants, blocked unrelated actions and duplicate clicks. Also exercised pending original, retry after 429 and 503, definitive 409, expiry, marker-only reload, save, publish, scheduling and no replay of uncertain test SMTP. Chromium, Firefox and WebKit each replayed a dropped lifecycle response across a language switch. |
| Activity | Forced zero offset passed the original assertion and failed the new ordered identity check. The unmodified SQL passed first, second, repeated, final and out-of-range reads and response allowlist checks. |
| Delivery | French test and preview matched after removing the test prefix, without issuing a campaign grant. Decoded EN, FR and AR synthetic MIME matched the rendered text and HTML after substituting the inline JPEG. Separate worker evidence covers tier, stamp, gift, birthday windows and campaign dispatch. Welcome and OTP remained unchanged. |
| Visual | 30 samples × 7 widths (280, 320, 360, 390, 430, 600, 800 px) × Chromium, Firefox and WebKit passed 630 overflow checks. Inspected the before and after, French wrapping, RTL currency and blocked images. Browser evidence cannot establish inbox compatibility or accessibility on physical devices. |
| Database and browser | Schema drift, migrations, campaign lifecycle, authorization, privacy, worker races, 25 reward combinations and reversal passed. Campaigns with analytics, separate Club administration including native and fallback history, ordinary visit and two campaign visits passed. Interactive Linux password CLI skipped on Windows. |
| Settlement | Gross 23,200 millimes. Ordinary tender 23,200. A 5,000 voucher left 18,200 and reversal restored the benefit. A 30,000 voucher applied 23,200 with no payment. A 15% benefit applied 3,480 with 19,720 tender. Eligible tea applied 4,200 with 19,000 tender for all three dish variants. |

Early parallel browser runs missed readiness assertions and a runtime interruption stopped local processes. Both previews were restored. Sequential reruns passed without extending timeouts. A new inline-image fixture initially changed the SMTP count observed by the competing worker test. It now runs after those checks. The unchanged checkout suite retains Stage 1 evidence of 549 passes. Real inbox, physical device, remote checks and owner approval remain open.

### Stage 3 corrective checks

Starting revision a58a326. Use an isolated clean install, disposable PostgreSQL 17 and local Chrome. Run `npm run test:e2e:club -- --campaign-recovery` and repeat with CAMPAIGN_ENGINE set to firefox and webkit with the respective Playwright engines installed. Run `npm run test:e2e:club -- --campaign-recovery --controls` in the default engine. M06_REVIEW_DIR optionally captures a walkthrough outside Git. Each run uses a fresh database and at most three confirmed test submissions.

| Check | Observation |
| --- | --- |
| Original failures | The loopback server accepted DATA and disconnected before acknowledgement. Blocking storage reads and writes left a warning in the editor but none after returning. Clearing two unsent campaign fields and five activity fields left all seven edited values visible. |
| Storage | Tested blocked reads and writes together on all three engines, read-only and write-only failures individually, discarded writes, removal failure, working storage, loss after a successful write, acknowledgement and restored reminders after reload. An intermediate run exposed an acknowledged marker returning after failed removal. Overwriting the marker when possible fixed that case. Full loss of the workspace and storage remains unrecoverable. |
| Delivery | Four isolated runs captured 12 confirmed SMTP submissions, one per test. Nine disconnected after DATA, two succeeded and one was rejected. No additional submissions on directory reads, language switches or acknowledgement. No changed grant, recipient job or publication counts. External SMTP has no replay action. |
| Filters | Both surfaces passed in Chromium, Firefox and WebKit. Checked unsubmitted edits without requests, applied search parameters, empty results, repeated clearing, page two to page one, keyboard focus and Enter, labels, navigation, EN desktop, FR at 390 px and RTL Arabic at 320 px. Held the first decoded response until after Clear and again until after a new search. The latest results won all 12 race cases. |
| Prior corrections | Existing campaign journey passed exact save, publish, schedule, pause, resume and cancellation replay. Schema integration passed ordered activity pages, filters, final and empty boundaries, allowlist, SMTP, campaign lifecycle and 25 grant combinations. Administration passed native and fallback profile navigation. |
| Renderer | Unchanged source. Matching subject, HTML and plain text in 18 deterministic comparisons across three locales, an announcement and all five benefits. Owner-approved Stage 2 visuals retained. |
| Quality | Clean locked installations, TypeScript, ESLint, 768 unit and two ingress tests, build, private maps and both audits passed. Zero audit findings. |
| Limits | Interactive Linux password CLI skipped on Windows. Retained Stage 1 checkout evidence of 549 passes. No shared checkout or navigation changes, sustained capacity run, physical device, external inbox, hosted database or production activation. |

The first delayed-response simulation tried to fulfil a browser route already cancelled by Clear. The test now releases the decoded response after cancellation. A WebKit run timed out before confirmation. The corrected test waits for the rendered draft and checks the intended recipient in the dialog before exercising storage denial. No timeout was increased.

## PERF-01B1 verification

Clean isolated npm ci, dependency tree, ESLint, tsc, production build and private maps passed. Both npm audits reported zero vulnerabilities. 799 unit tests passed including 12 lifecycle tests. The overlapping focused suite passed 38 including instrumentation. PostgreSQL 17 schema rehearsal, generation drift, transaction and dine-in integration passed. No manifest, lock, schema or migration change.

Chrome passed 553 checkout cases uninterrupted and the established workflows passed 93 across engines. Checkout ran before final Overview-only validation and spacing refinements. The final Club run covered administration, drafts and profile history with native and fallback navigation, campaigns and reporting. Health passed 1, smoke 5. Continuous visit and commercial acceptance passed. The synthetic paid close added 4200 millimes, confirmed by refreshed API and UI. No production data or service was used.

[Production acceptance](../../tests/perf/overview.mjs) repeated representative navigation in Chrome, Firefox and WebKit. Chrome also exercised focus, keyboard retry, 500/503, reconnection, delayed success, abandoned 401, current 401, reload, peer logout with a pending response, actual replacement sign-in for the singleton, Arabic RTL, French, mobile dark mode and reduced motion. Expiry and midnight were shortened in real response envelopes. Persisted page events were dispatched synthetically. Native BFCache admission, a second distinct administrator, physical devices and hosted revocation latency remain unverified. See [results](PERFORMANCE_BASELINE.md#perf-01b1-results).

Initial missing module exposed the unimplemented coordinator. A range test then needed a corrected date. Campaign search timed out and a control on main also reached 429 later in that journey. The fixture now observes its own Club minute budget and waits for the real window before four publications. The final run observed 138 operations at that checkpoint. No rate changes, test retries or timeout extensions. The 429 report check now asserts retained information, disabled then enabled controls and explicit recovery. App health initially rejected untracked logs. The clean clone with external logs passed. A PowerShell argument expansion ran the ordinary visit journey, so commercial was also run explicitly.

## PERF-01B1 Stage 2

See [midnight recovery and performance](PERF-01B1.md#stage-2-midnight-recovery) on the corrective branch of [draft #119](https://github.com/MA-Hosni/ClickMenu/pull/119).

**Fresh passes.** Isolated npm ci, dependency tree, TypeScript, ESLint, 829 unit tests, 68 overlapping focused tests including PERF-01A and security instrumentation, build, private source maps and both audits (zero findings). The 42 read lifecycle tests include 30 new cases. The first run against 4f21449 passed 12 and failed the new automatic recovery assertion. PostgreSQL 17 schema rehearsal passed including generation drift, reporting admission, payment, expiry, midnight and History. Club administration, native and fallback navigation, campaigns and dashboard passed. Production Overview navigation and rollover covered three engines. Separate boundary checks included settlement, session loss and restoration. Five production benchmark batches and eight secondary runs completed.

**Test corrections.** Freezing time before workspace startup blocked initialization. The fixture now freezes after Customers loads. A temporary diagnostic wrapper also scoped its clock variable incorrectly. Manually changing only the amount left other figures inconsistent, so the final fixture reads real daily aggregates for two synthetic closes. The previous-period comparison legitimately contains the old amount. The observer now checks the current date and primary amount, and the journey asserts the comparison separately.

**Retained.** The Stage 1 checkout 553/553 and cross-engine workflows 93/93 remain historical results. The only production change is the Club read coordinator imported by the Overview hook. The optional performance scenario is isolated from the checkout runner. Customer application, checkout cases, shared browser infrastructure, shell, authentication, ordering, formulas, dependencies and migration files did not change in Stage 2.

**Skipped or unverified.** No new sustained capacity run, physical-device test or live restaurant midnight. The schema suite skips the Linux-only interactive administrator CLI on Windows. Remote acceptance remains separate.

## PERF-01B1 Stage 3

[Ownership, trade-offs and measurement results](PERF-01B1-STAGE3.md).

Checkout passed 553/553 uninterrupted in 17.0 minutes and the separate cross-engine workflows passed 93/93 in 5.8 minutes. No timeouts, assertions or retries changed in those suites. The checkout run used the candidate before the explicit stable setter dependency was added. The final build, full unit rerun and targeted Club and session journeys include that lint correction.

The final production build and private map check passed. Clean npm ci, npm ls --depth=0, TypeScript, ESLint (after adding the stable expiry setter to the dependency array), both audits with zero findings, 832/832 unit tests and 71 overlapping security, instrumentation and read lifecycle tests passed. The new tests cover 300 distinct canonical dates, hard expiry during a pending refresh and midnight with no subscribers. The isolated v5 pilot passed the original 42 coordinator tests and two new ones. The third exposed one extra request at hard discard.

PostgreSQL 17 schema, migration generation drift, administration and membership authentication, reporting, transactions (5), dine-in persistence (37), app health and smoke passed. The interactive Linux CLI check is skipped by the Windows harness. Both Club administration paths passed, including native and fallback profile navigation, campaign flows and dashboard. Commercial visit passed with Arabic customer and separate kitchen, cashier and owner. The focused production browser checks covered Chromium, Firefox and WebKit for sidebar return, simulated inactive Tables and Orders summary 401s, failed logout, second-tab logout and sign-in. Separate session tests include a persisted page transition simulation, same-name replacement, late completion, offline transport failure and recovery. No real BFCache residency guarantee.

Nine controlled rollover scenarios passed across three engines, including expired replacements, retry exhaustion, cooldown, manual replacement, leaving, logout and session expiry. Video uses deliberate reading pauses while the business clock is controlled. The cold versus slow comparison delays a matching repeat request by 1,500 ms when issued. The stale suite injects 100–3,000 ms. Recordings have no playback acceleration. No credentials are recorded during new sign-in.

The first red Tables return exposed the original loss. During harness development a campaign fixture and route readiness check interfered with navigation, and the catalog counter included the review endpoint. Separate fixtures, section-specific readiness and exact path counting corrected these. WebKit twice missed the expiry alert when going Back at response headers. A diagnostic return via Club landed in Settings and invalidated the subsequent Overview expectation. The final test waits for the operational screen to process its rejection before Back. It verifies the alert, no report, no analytics request and one new authorized read after reload. No timeouts or retries were added.

Reproduce after building with the established isolated PERF-01A production settings. Run `npm run perf:baseline -- --probe --overview --sidebar --engines` then repeat with `--session`. Use `--sidebar --batch` for 20 multi-route returns, `--sidebar --routes` for four of each destination and `--midnight` without sidebar for the controlled date cases. The original build requires inverse request expectations in the laboratory only. Production has no comparison switch. The temporary library pilot and React profiling hooks are excluded from Git.

No hosted database, real email, production deployment, physical mobile devices or sustained capacity experiment. Browser timings are local. Remote checks and owner acceptance remain separate gates.

## PERF-01B1 Stage 4

All four observations on 23cfac1 were confirmed. Architecture B passed the stronger assertions unchanged.

| Review | Reproduction and correction |
|---|---|
| [A · timing](https://github.com/MA-Hosni/ClickMenu/pull/119#discussion_r5115756799) | A separate Chrome run observed the request at 22.6 ms and response headers at 43.8 ms. Applying throttling after return at 65.9 ms missed it. Enable it before navigating. |
| [B · sign-out](https://github.com/MA-Hosni/ClickMenu/pull/119#discussion_r5115756801) | Hiding the document already clears reports. Use two visible windows. Two same-context headless pages reported visible in all three engines. While a valid refresh was held, the receiving page showed 4.200 TND before sign-out, observed a real broadcast, removed the report and showed recovery. No hidden transition, navigation or reload during the proof. Focus, late response release, Back and Forward did not restore it. The independent monitor can receive its message after the application listener. New sign-in required a new read. |
| [C · stale display](https://github.com/MA-Hosni/ClickMenu/pull/119#discussion_r5115756803) | A temporary test stylesheet hid busy results. The previous one-second test passed. The gated check failed with a hidden report before release. With the fault removed, Today stayed visible during one held read after 31 simulated seconds. A real synthetic settlement changed linked revenue from 4.200 to 5.200 TND in Chrome, then 5.200 to 6.200 in Firefox and 6.200 to 7.200 in WebKit. The busy indicator cleared. |
| [D · ownership](https://github.com/MA-Hosni/ClickMenu/pull/119#pullrequestreview-6582388683) | The [architecture](ARCHITECTURE.md) now distinguishes historical Club lifetime from persistent AdminReadBoundary ownership. Follow the [owner procedures](PERF-01B1-STAGE3.md#owner-acceptance-on-windows). |

Fresh checks passed on isolated local fixtures. Clean npm ci honored the existing install-script policy. Dependency tree, lint, TypeScript, 832 unit tests, 71 overlapping focused tests, build and private maps, both audits (zero findings), focused PostgreSQL 17 reporting integration, Club administration including native and fallback history, campaigns and analytics passed. The first full Club administration journey hit HTTP 429 during its final tier write. Its unchanged endpoint enforces 180 requests per fixed minute. An independent fresh run spanning a minute boundary passed with the same 12,111-byte payload and unchanged assertions. Rate-window sensitivity remains.

Run the Stage 3 sidebar and session commands above with --engines. The response gate fetches the real result, inspects the page before delivery and releases in finally. It also covers incompatible campaign and period identities, leaving during refresh and hard discard. In development of the helper, removing interception before delivery raced fulfillment. Waiting for a body on a synthetic 503 stalled two diagnostic runs. The helper now awaits delivery before unregistering and verifies bodyless failures by status and resulting UI. No test retries or timeout increases. The ordinary Overview, boundary and all nine midnight scenarios passed. Mobile RTL and keyboard checks used desktop browser emulation.

Retained Stage 3 evidence includes checkout 553/553, cross-engine checkout 93/93, migration rehearsal, commercial and unrelated financial flows, bundle and architecture comparisons. Production code, shared runners, checkout tests, packages, migrations and CI are unchanged. No new hosted, capacity or physical-device measurement.

Five serial 20-return batches on the local production build gave 14.5 ms median and 14.9 ms p95 from Overview click to useful display, versus Stage 3's 14.3 and 14.8 ms. The separate Club Settings landing took 45.8 ms median. Zero skeletons and zero repeat analytics reads or driver calls. Five initial loads accounted for 85 analytics calls. No controlled delay entered the timing population. The small change is consistent with run variation.

## UX-04 | Customer membership

[UX-04 verification](UX-04.md#verification-and-limitations) covers the [Club navigation gates](../../tests/e2e/club-navigation.mjs), [read boundaries](../../tests/ux04.test.mjs), [order replay](../../tests/integration/dine-in-orders-postgres.mjs) and [eight financial fixtures](UX-04.md#reconciliation). Preserve disabled guest draft controls during recovery.
