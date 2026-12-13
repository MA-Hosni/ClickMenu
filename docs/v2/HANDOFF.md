# Start here | ClickMenu V2

## Live checkpoint

- D00 merged via [PR #40](https://github.com/MA-Hosni/ClickMenu/pull/40) at `2804f7b2b1936a1cd4a7ff247e1d53e87f8bc79c`. [Head CI passed](https://github.com/MA-Hosni/ClickMenu/actions/runs/49152311586). All four planning files matched the reviewed contents on main.
- R00 evidence review, 2026-12-13, branch `docs/r00-review-reconciliation` from that merge. [PR #41](https://github.com/MA-Hosni/ClickMenu/pull/41) merged at b1f1eaca6a6d43da0f7380e5b556e01e3ddc8c1f. [PR #42](https://github.com/MA-Hosni/ClickMenu/pull/42) merged at 29520ef98dbeaf381bb27fa821b362edd3904da0 after successful CI. Its [approved sequence](../REMEDIATION_REGISTER.md#owner-approved-r00-sequence-2026-12-13) and operator-only BR-59 govern. V2 implementation had not started at R00.
- BUG-10 fixed via owner merge of [PR #43](https://github.com/MA-Hosni/ClickMenu/pull/43) at 4991e455c492af77e7932606731c77a4ec81dfcb with [green CI](https://github.com/MA-Hosni/ClickMenu/actions/runs/49154980049).
- SEC-7 fixed via owner merge at 0a7535a04633bdef1da21fd54b8a3e4a2ca14bb0 with [green CI](https://github.com/MA-Hosni/ClickMenu/actions/runs/49156401221) in [PR #44](https://github.com/MA-Hosni/ClickMenu/pull/44), fix/health-probes from 4991e45. On 2026-12-13 the owner confirmed no external consumers. Implementation 11413b23d29858f382158782330d7c99adc87a32 adds scoped bearer authorization to GET /api/health/db before driver loading, alongside public GET /api/health/live. Leave DB_READINESS_SECRET unset to keep readiness disabled. No hosted configuration changes or migration. To disable future probes, remove that secret and redeploy. Reverting the protection would restore public database access.
- Node 26.13.1 passed npm test (530), npx tsc --noEmit, npm run lint, npm run build and git diff --check. Local production HTTP smoke with a loopback TCP listener counted zero connections for liveness, disabled or rejected requests and exactly one for an authorized request against a simulated outage (503). Success and deadline covered with injected unit probes. No live Neon, PostgreSQL integration or browser suites run locally.
- UX-8 verified on the [PR #44 Preview](https://clickmenu-b3czdsq6w-mohamed-alis-projects-ac51de3a.vercel.app/menu) at 5b021ae. The rendered image URL used the correct HTTPS deployment origin and returned HTTP 200 with JPEG data. This supersedes the earlier missing-image observation. No hosted writes. Seven focused tests passed via node --import ./tests/support/next-server-only.mjs --test tests/lib/metadata-origin.test.mjs tests/lib/health-live.test.mjs tests/features/health/database-readiness.test.mjs.
- R00 closed via [PR #45](https://github.com/MA-Hosni/ClickMenu/pull/45) at 26728bde9293fe31aedab3962ffc4deeed90bfad. [Head CI passed](https://github.com/MA-Hosni/ClickMenu/actions/runs/49156838666). The register has 48 fixed, eight confirmed with owner dispositions, four rejected and seven accepted risks.
- C01 approved by owner 2026-12-13. [PR #46](https://github.com/MA-Hosni/ClickMenu/pull/46) on docs/v2-contracts from 26728bd merged at 3b877eb63c21de0ffd3d5c9d9aa9bda4a05d944a with [green head CI](https://github.com/MA-Hosni/ClickMenu/actions/runs/49159737738). [CONTRACTS.md](CONTRACTS.md) records C1–C8. BR-04 includes the audited correction and discard exceptions. Documentation only. Revert the documentation commit to undo this update.
- Evidence: checked the route and table inventories against tracked sources, decision IDs and relative document links, then git diff --cached --check. No application tests run for this documentation-only proposal. Head CI verified after merge.
- Owner amendment 2026-12-13 in [PR #46](https://github.com/MA-Hosni/ClickMenu/pull/46). BR-68 and C7 require 0 TND total spend for development and device testing. No automatic upgrades. Keep local testing available. Owner selected Vercel and Ably Free from the outset. Start Ably in I03, integrate per workflow and harden in N15. C8 reuses the existing test database. Notify the owner for their manual reset only at T17 after rehearsals and OPS-1. No hosted changes made.
- D02 in review, [draft PR #47](https://github.com/MA-Hosni/ClickMenu/pull/47), feat/v2-database-baseline from the C01 merge. Owner amendment 2026-12-13 supersedes the parallel schema strategy for BR-62-65, 67-72 and C8. Original head a73c3ab passed [CI](https://github.com/MA-Hosni/ClickMenu/actions/runs/49161343933). [Verify amended head checks](https://github.com/MA-Hosni/ClickMenu/pull/47/checks) and review comments before advancing.
- One db/schema.ts, drizzle.config.ts, drizzle/ and public.__drizzle_migrations. Use db:generate and db:migrate. Three existing migrations unchanged, then 20261213205758_visit_fulfillment_settlement adds 17 tables and extends four. Preserve handwritten checks after generated SQL. Lock lines in contract order, split held quantities first and commit payment details atomically. C1 histories remain separate (DEAD-3). ARCH-3 still needs runtime revision handling.
- Owner review needed on [constraint timing](CONTRACTS.md#cutover-and-compatibility). Current login omits device ID until I03. Checkout lacks visit context until O06. Tighten with actual writers, including initial fulfillment. Defer ready header projection to K07. No fabricated links, data import, hosted action or reset now. Only the owner clears incompatible fixtures at T17 after OPS-1 and rehearsals per [C8](ENGINEERING.md#fresh-baseline-and-device-rehearsal--72a). Revert this PR before hosted application to roll back.
- Local Windows, Node 26.13.1, PostgreSQL 17.12 Docker. Unit 530, isolated Chrome checkout 35, tracking recovery 34, transactions 5, dine-in 36, catalog 10 and images 12 passed. test:integration:schema passed two fresh databases, empty upgrade from the first three migrations and ledger replay on all three. Covered current inserts, scope, uniqueness, command receipts, quantity, holds, payments, reversals, rollback and release. Linux CI also exercises interactive admin bootstrap via util-linux script, skipped on Windows. Typecheck, lint, production build with loopback configuration and db:generate drift check passed. No device or future workflow tests.
- BR-65 follow-up on PR #47. Reproduced on 1751c90 before the fix. A late free line preserved the sum and matched its unit price, so the deferred check allowed a committed receipt to grow. The unmerged fourth migration now checks both total and immutable payments.item_count at commit. Future settlement code must derive this count from server-side allocation rows (including free lines, independent of quantity) and write them with the header. Every later insert exceeds that count, even after reversal. An earlier disposable D02 database needs a fresh rehearsal because replay skips an applied migration. No hosted action.
- BR-65 verification on PostgreSQL 17 Docker passed both fresh runs and the empty upgrade, each with replay. Three-item payment including a free line committed. Late free and priced rows failed before and after reversal. Two simultaneous commits on different free lines for one receipt both failed with 23514. Header and detail edits and deletes failed. Incorrect count or total left zero financial rows. All 97 existing PostgreSQL assertions, 530 unit tests, typecheck, lint, build and schema drift check passed. Verify CI on the latest PR head.
- Next action is owner review of D02 and latest CI only. No automatic merge. After owner merge and green CI record the merge SHA and resume I03 separately. No Ably or Vercel changes. Owner has an Ably account. Setup and credentials remain unverified. Keep ABLY_API_KEY server-only and out of chat, git and logs.

## Mandatory resume protocol for every agent

1. Read root [AGENTS.md](../../AGENTS.md), this file, [all 74 requirements](REQUIREMENTS.md), [engineering plan](ENGINEERING.md), the register and applicable contributor instructions. If any are unavailable, stop affected work and report what is missing.
2. Inspect git status including untracked files, HEAD, main, current branch, open PRs, CI, review comments and diffs. Preserve user changes. Check whether prior work was merged, superseded or partially implemented. A PR number or green CI alone does not prove merge. Never infer completion from chat.
3. Reconcile the checkpoint against evidence. Resume the earliest incomplete approved step. If a PR is open, continue its review or corrections only. If evidence conflicts, state the discrepancy before continuing. Do not duplicate existing branches or PRs.
4. Implement only the authorized slice using the approved decisions. Mechanical edits following established patterns are allowed. No independent product, UX, security, schema, dependency, infrastructure or scope decisions. For ambiguity or a required deviation, pause that part, explain impact and alternatives and obtain owner direction. Record approved amendments with date, affected IDs and superseded rules in this repository. Do not silently expand V2 or infer V3 work.
5. Each PR updates this checkpoint in the same branch. Record what was changed, verified and left undone. At every interruption persist the latest available handoff in the working branch. Include partial work and failures. Never put secrets in notes. If publishing is unavailable, disclose the unsynced state and exact branch.
6. One reviewable branch per slice, draft PR, relevant tests, CI, owner review and owner-controlled merge. Do not mark merged in the PR that is still pending. At next resume verify merge SHA, record it and advance. No force push, auto-merge, unrelated cleanup, unapproved deployments or destructive resets.

### Copy this block at each handoff

- Date, step, status (planned / active / blocked / in review / merged), requirement IDs
- Base SHA, branch, PR link, latest verified implementation commit, merge evidence if known
- Changed files and behavior, flags, migrations, configuration and rollback
- Checks with exact commands, environment, outcomes, CI links and unrun checks with reasons
- Open review comments, blockers, approved amendments, remaining risks
- Next exact action, prerequisite and acceptance test. State what must not be started.

## R00 | Historical reconciliation baseline

Re-read the current register and any pending validation rows. Recount by status, examine linked PRs and verify evidence. Do not mass-close or silently defer findings. Route each unresolved issue to focused remediation, verified closure or explicit owner disposition. Keep the register authoritative. Separate test deployment readiness from any commercial launch.

| Baseline IDs | Evidence still needed at baseline |
|---|---|
| OPS-1, OPS-2, OPS-3 | Environment separation and ownership, rollback rehearsal and monitoring, explicit intake readiness. Keep intake gated. |
| BUG-10, UX-8 | Human locale diff review and Preview image metadata verification. |
| SEC-7, UX-5 | Probe consumers and intended exposure, tracking capability loss/recovery policy. |
| UX-4, ARCH-3 | Kitchen correction rules and separate revision versus timestamp. V2 intentions alone do not close findings. |
| ARCH-7, DEAD-3 | Paired ORM/Kit migration review and archive evidence. No dependency upgrade or archive removal implied by 72A. |

## Ordered PR queue

IDs are work packages, not assigned GitHub PR numbers. D00 and R00 are merged. C01 merged. D02 is in review. Later steps are planned. Each row depends on the preceding gate. If a slice needs splitting or reordering, seek owner approval and update this queue.

| Step | Scope and requirements | Exit evidence |
|---|---|---|
| D00 | Repository instructions and plan, 74 | Owner reviews documentation, links and exclusions. |
| R00 | Reconcile register and owner dispositions | No unresolved prior review gate. Record actual evidence and any explicit exceptions. |
| C01 | Contract review, 61–74 | Map actual routes and stores to engineering plan. Owner approves outstanding decisions, schema contracts, flags, reset boundaries and test matrix before coding. |
| D02 | Canonical schema migration, 62–65, 67–72 | Two clean database rehearsals, schema constraints and seed tests. No hosted mutation. |
| I03 | Admin sessions, audit, command retry, Ably Free and outbox foundations, 53–56, 68–70 | Logout, revoke-all, expiry, idempotency, rollback and no secret logging. |
| V04 | Visits and table assignments, 01, 08, 11–12, 17, 19, 48, 62–63 | Race two activations and transfers. Assert exclusive occupancy and no accidental history loss. |
| V05 | Join, approval, recovery and revocation, 02, 43, 46–53, 67 | Expired/rejected requests, collision, second device, replay and old-visit isolation. |
| O06 | Customer and verbal rounds, 03, 09, 20, 23, 57–58 | Retry after lost response returns one receipt. Disable and catalog conflict tests. Pizza then dessert sends only dessert. |
| K07 | Fulfillment and cancellation, 04, 13–15, 32–35, 64 | Quantity conservation, bulk eligibility and cancellation versus preparation races. |
| B08 | Bill projection and request lifecycle, 05, 10, 18, 24, 44 | Anonymous API projection, simultaneous submit/request and duplicate request tests. |
| P09 | Settlement, release and corrections, 06–08, 16–18, 24–25, 37–39, 65–66 | Double pay, reversal, changed bill, unpaid closure and early payment while preparing. |
| A10 | Assistance and configuration, 10, 21, 34–35, 57–60 | Deduplication, reminder limits, modes, station visibility and catalog concurrency. |
| U11 | Admin shell, floor, history, settings and staff orders, 09, 23, 26–31, 54–59 | Responsive navigation, physical approval, recovery, transfer and verbal order flow. |
| U12 | Kitchen and assistance displays, 21, 32–35, 58 | Mixed ticket states, station filter, timer visuals, availability and delivery handoff. |
| U13 | Cashier and overview, 28, 36–39 | Payment on both surfaces, change math, correction reasons, totals and digital receipt. |
| U14 | Customer experience, 03–05, 10, 20, 40–52 | Mobile cart preservation, private timeline, anonymous bill, help, reopening and release isolation. |
| N15 | Ably resilience and delivery verification, 42, 68–69 | Verify active Ably delivery, polling fallback, outage, duplicate delivery, disconnect, stale subscriptions and dispatcher retry. |
| Q16 | Integrated QA, 73 | Five independent browsers, PostgreSQL races, accessibility, localization, resilience and workload evidence. |
| T17 | Hosted device rehearsal, 72–74 | Owner-led reset of existing hosted test database, recovery, flags, real phones, test results and unresolved limitations. No commercial launch implied. |

## Gates and acceptance

- All slices include their own tests and relevant docs. Keep incomplete paths disabled. No interim QR-only bypass to protected V2 flows. Use synthetic fixtures to exercise backend slices before UI exists.
- Read current package scripts and CI before execution. Run applicable git diff --check, npm run lint, npm test, npx tsc --noEmit, npm run build, npm run test:integration:tracking-recovery, npm run test:integration:catalog-review, npm run test:integration:transactions, npm run test:integration:dine-in-orders, image lifecycle suite, app-health and npm run test:browser:checkout. Use disposable PostgreSQL 17. Add new suites to CI. Report unexecuted checks.
- Five isolated browser contexts represent two customers, waiter, kitchen and cashier. Test two approvals, concurrent rounds, partial rejection, transfer, assistance acknowledgement, bill/reopen, pending payment block, pay while cooking, served, release, fresh party. Verify old access denied. Run without a push provider and with reconnect. Exercise English, French and Arabic RTL, keyboard/focus, touch, narrow screens, contrast and visual alerts. Never claim device testing from simulated tests.
- C01 decisions are recorded in CONTRACTS.md. Record owner-approved changes before dependent work.

## Initial R00 evidence log • 2026-12-13

Recounted [register at baseline](https://github.com/MA-Hosni/ClickMenu/blob/2804f7b2b1936a1cd4a7ff247e1d53e87f8bc79c/docs/REMEDIATION_REGISTER.md) by row. 45 fixed (including BUG-3), 11 confirmed, four rejected, seven accepted risks. VAL-1 through VAL-5 are recorded verified, separate from the 67. No status changes. No other open PR found at review start. Existing baseline evidence remains historical.

### Follow-up by finding

| ID | Evidence inspected and action still required |
|---|---|
| BUG-10 | [PR #35](https://github.com/MA-Hosni/ClickMenu/pull/35) merged at 165167e with [successful CI](https://github.com/MA-Hosni/ClickMenu/actions/runs/48958524860). Review feedback remains relevant. app/layout.tsx reads locale cookies, but features/admin/AdminProvider.tsx captures initialCopy in a ref and calls reload(initialCopy.current). A non-OK /api/me uses that copy's errorSignIn. Test a missing admin cookie with legacy French or Arabic preference and failing initial request. Render the error in the current UI language without restarting the fetch on language change. Confirm successful reload, English fallback and RTL. Obtain human diff review before closure. |
| OPS-1 | Vercel listed READY Preview c51416b and latest observed READY Production 85915f4. This does not prove a deployment of the D00 merge. Non-decrypted project metadata showed DATABASE_URL, DATABASE_URL_POOLED, DATABASE_DRIVER, AWS_ENDPOINT_URL_S3 and S3_BUCKET entries each targeting both environments. Treat as potentially shared. Verify isolated effective database and object namespace plus migration owner before any hosted writes or reset. Do not use Preview to create a fixture until isolation is verified. |
| OPS-2 | Project metadata reports SSO protection configured for all_except_custom_domains. Verify actual domain coverage before revisiting SEC-13. The runbook alone does not establish monitoring ownership, cadence or an isolated rollback rehearsal. Record those separately. |
| OPS-3 | features/orders/order-intake.ts still requires exact true. An intake entry targets both environments. Value was not inspected. Hosted device testing is not commercial launch approval. Preserve the gate. Record whether launch readiness remains a separate pre-launch task by owner decision. |
| SEC-7 | app/api/health/db/route.ts still runs SELECT 1 and exposes the database type. No automated consumer identified by the runbook. Confirm external users with operator before restricting readiness. Follow runbook for separate public database-free liveness. |
| UX-4 | features/orders/order-status.ts still accepts confirm_and_prepare and allows only completed from preparing. Owner must decide whether mistaken preparation needs a correction path. BR-04 forbids cancellation after preparation. Do not silently add undo. |
| UX-5 | docs/API_REFERENCE.md documents no cross-device recovery without the private link. BR-52 describes future in-visit recovery only. Decide current link-loss treatment separately. Never recover by public order ID. |
| UX-8 | [Preview menu](https://clickmenu-3gviwaa5h-mohamed-alis-projects-ac51de3a.vercel.app/menu) returned HTTP 200 with og:title, description and type but no og:image. app/menu/page.tsx uses the first available item's image. Repeat with a known uploaded image on that item in isolation and check absolute Preview HTTPS origin. No catalog edits performed. |
| ARCH-3 | features/orders/order-list.ts projects updatedAt as revision. order-status-store.ts increments that same field. BR-70 is a future design, not a current fix. Obtain explicit disposition for the fresh baseline or fix separately with stale-write tests. |
| ARCH-7 | package.json pins ORM and Kit at 1.0.0-rc.6. BR-72 does not authorize changing versions. Obtain disposition for current pins or rehearse a paired upgrade separately on disposable databases. |
| DEAD-3 | db/schema.ts still declares legacy_orders_archive. No deployed row counts or migration inspection performed. Fresh test data is not authorization to delete schema consumers. Decide retention separately. |

### Owner amendments • 2026-12-13

- BR-59 option A preserves UX-2. Keep image diagnostics operator-only. No staff capacity counts or audit panel.
- The evidence table above records the initial review. Owner approved deferral of UX-4 to K07, UX-5 to V05/U14, ARCH-3 and DEAD-3 to C01/D02. Confirm actual behavior and any residual issue before closing. Keep ARCH-7 pinned for a separate later review.
- OPS-1 gates hosted reset. OPS-2 and OPS-3 gate commercial launch. Device testing does not authorize release. All 11 were confirmed at that initial checkpoint. The live checkpoint above supersedes those counts.
- PR #41 merged head 5b7be26 passed [CI](https://github.com/MA-Hosni/ClickMenu/actions/runs/49153209626). Recheck latest head after these amendments. No application tests run locally.
