# Start here | ClickMenu V2

## Live checkpoint

- Owner approved requirements 01–74 on 2026-12-13. Phase 0.6 documentation drafted. Implementation NOT STARTED. No database reset performed.
- Baseline inspected on main at 85915f483ae1f8526b2e8a630bf029d8723a2fe3. Documentation branch docs/v2-agent-handoff. Verify current branch, PR and main before trusting this snapshot.
- Current step D00, documentation review. While unmerged, review the docs diff and address only requested corrections. After merge the first task is R00, remediation reconciliation. No implementation until the earlier review is resolved or the owner explicitly changes that decision.
- Last evidence is [the register](../REMEDIATION_REGISTER.md) at baseline. 67 findings, 45 fixed including BUG-3, 11 confirmed, 4 rejected, 7 accepted risks. No application, deployment or runtime checks claimed by D00.
- Open implementation decisions stay blocked until explicitly resolved. No agent may declare them approved based on this plan.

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

## R00 | Reconcile first

Re-read the current register and any pending validation rows. Recount by status, examine linked PRs and verify evidence. Do not mass-close or silently defer findings. Route each unresolved issue to focused remediation, verified closure or explicit owner disposition. Keep the register authoritative. Separate test deployment readiness from any commercial launch.

| Baseline IDs | Evidence still needed at baseline |
|---|---|
| OPS-1, OPS-2, OPS-3 | Environment separation and ownership, rollback rehearsal and monitoring, explicit intake readiness. Keep intake gated. |
| BUG-10, UX-8 | Human locale diff review and Preview image metadata verification. |
| SEC-7, UX-5 | Probe consumers and intended exposure, tracking capability loss/recovery policy. |
| UX-4, ARCH-3 | Kitchen correction rules and separate revision versus timestamp. V2 intentions alone do not close findings. |
| ARCH-7, DEAD-3 | Paired ORM/Kit migration review and archive evidence. No dependency upgrade or archive removal implied by 72A. |

## Ordered PR queue

IDs are work packages, not assigned GitHub PR numbers. All after D00 are planned. Each row depends on the preceding gate. If a slice needs splitting or reordering, seek owner approval and update this queue.

| Step | Scope and requirements | Exit evidence |
|---|---|---|
| D00 | Repository instructions and plan, 74 | Owner reviews documentation, links and exclusions. |
| R00 | Reconcile register and owner dispositions | No unresolved prior review gate. Record actual evidence and any explicit exceptions. |
| C01 | Contract review, 61–74 | Map actual routes and stores to engineering plan. Owner approves outstanding decisions, schema contracts, flags, reset boundaries and test matrix before coding. |
| D02 | Fresh schema baseline, 62–65, 67–72 | Two clean database rehearsals, schema constraints and seed tests. No hosted mutation. |
| I03 | Admin sessions, audit, command retry and outbox foundations, 53–56, 68–70 | Logout, revoke-all, expiry, idempotency, rollback and no secret logging. |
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
| N15 | Pusher and retry delivery, 42, 68–69 | Polling-only flow first. Verify outage, duplicate delivery, disconnect, stale subscriptions and worker retry. |
| Q16 | Integrated QA, 73 | Five independent browsers, PostgreSQL races, accessibility, localization, resilience and workload evidence. |
| T17 | Hosted device rehearsal, 72–74 | Owner-approved target, rollback, flags, real phones, test results and unresolved limitations. No commercial launch implied. |

## Gates and acceptance

- All slices include their own tests and relevant docs. Keep incomplete paths disabled. No interim QR-only bypass to protected V2 flows. Use synthetic fixtures to exercise backend slices before UI exists.
- Read current package scripts and CI before execution. Run applicable git diff --check, npm run lint, npm test, npx tsc --noEmit, npm run build, npm run test:integration:tracking-recovery, npm run test:integration:catalog-review, npm run test:integration:transactions, npm run test:integration:dine-in-orders, image lifecycle suite, app-health and npm run test:browser:checkout. Use disposable PostgreSQL 17. Add new suites to CI. Report unexecuted checks.
- Five isolated browser contexts represent two customers, waiter, kitchen and cashier. Test two approvals, concurrent rounds, partial rejection, transfer, assistance acknowledgement, bill/reopen, pending payment block, pay while cooking, served, release, fresh party. Verify old access denied. Run without Pusher and with reconnect. Exercise English, French and Arabic RTL, keyboard/focus, touch, narrow screens, contrast and visual alerts. Never claim device testing from simulated tests.
- C01 must settle remaining specifics with the owner where absent, including exact schemas and routes, legacy code retirement, correction of mistaken kitchen transitions, cancellation versus preparation precedence, exception handling with unfinished food, joining while paused, numeric limits and timer defaults, credential transport, retry worker hosting, workload targets and hosted reset scope. Record answers before dependent work. Proposed implementation choices in ENGINEERING.md cannot override approved behavior.
