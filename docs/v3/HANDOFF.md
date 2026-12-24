# Start here | ClickMenu V3-M00 final amendments

**D1–D9 are settled.** Architecture approved in principle subject to these binding amendments. [Draft #89](https://github.com/MA-Hosni/ClickMenu/pull/89) remains the only review. Wait for owner review and merge before M01. No implementation, rollout, hosted database inspection, Gmail send or configuration change in M00.

1. Read [owner scope](REQUIREMENTS.md) and [final decisions](DECISIONS.md). Only the handling of percentage changes for existing tier holders needs review before that specific edit feature. It does not block M01.
2. Follow [architecture](ARCHITECTURE.md) and [financial invariants](DATABASE.md). Staff redeem directly under authorization. Honor frozen stamp terms, earned tier protection and submitted selections across expiry.
3. Treat [design](DESIGN.md) as an M02 acceptance gate. Follow [roadmap](ROADMAP.md) and [test matrix](TEST_MATRIX.md). The seven-day target is high risk at 25–40 engineer-days. No staffing or launch authorization is assumed.

## Exact next action after owner merge

Verify #89 merged, fetch main, check status, CI and branch divergence. Preserve existing work. Start M01 from the verified merged base on a fresh branch or reuse the inspected foundation branch only if safely aligned. Begin with disposable registration uniqueness, OTP expiry/replay, independent session and migration refusal tests. Add reviewed members, challenges, sessions and mail job foundation through db/schema.ts, relations and a new guarded Drizzle increment. Implement real server-only Nodemailer Gmail in M01 with isolated automated capture and a separate owner-triggered smoke. Never touch hosted data for tests. Record results and the next action in this handoff.

## Amendment evidence

The amendment starts at e592b46 on docs/v3-m00-audit. The public reference was inspected with Playwright at four widths, including intermediate motion and keyboard/touch samples. See DESIGN for limits. This is documentation-only. Check relative links, Markdown tables, decisions, coverage, diff scope and whitespace. Use [PR checks](https://github.com/MA-Hosni/ClickMenu/pull/89/checks) for the actual amendment SHA. The following original baseline results belong only to e8a50c3.

## Verified checkpoint before opening this draft

- Clean local main and fetched origin/main at [e8a50c3aec34e41cd0b0a5512fcf275a4f97f059](https://github.com/MA-Hosni/ClickMenu/commit/e8a50c3aec34e41cd0b0a5512fcf275a4f97f059). No open pull requests returned. [Push CI 51537186457](https://github.com/MA-Hosni/ClickMenu/actions/runs/51537186457) succeeded. GitHub reported Vercel success. Neither status proves live acceptance.
- Git first-parent history and GitHub agree. [#88](https://github.com/MA-Hosni/ClickMenu/pull/88) merged at b8cca6e including repeat ordering, zero-close recovery and staff refresh. The following commit removed domain verification metadata. Earlier merges include [#87](https://github.com/MA-Hosni/ClickMenu/pull/87) saved ordering and branding, [#86](https://github.com/MA-Hosni/ClickMenu/pull/86) environment simplification, [#84](https://github.com/MA-Hosni/ClickMenu/pull/84) storefront and local test and [#83](https://github.com/MA-Hosni/ClickMenu/pull/83) acceptance reconciliation. Main contains the latest merged V2 service work.
- The [V2 handoff](../v2/HANDOFF.md) predates that merge. Preserve [owner requirements](../v2/REQUIREMENTS.md), [contracts](../v2/CONTRACTS.md), [engineering gates](../v2/ENGINEERING.md) and 157 historical invalidations pending separate authorization. Device delivery, commercial rehearsal and owner cutover remain independent. Do not continue the old backlog as V3.
- Remote feat/v3-club-foundation had the exact main SHA. Left untouched. Created docs/v3-m00-audit from origin/main. Two non-ancestor remote tips were found. fix/pre-m07-owner-interactions-and-qr-export at 50c5a12 belongs to closed unmerged [#85](https://github.com/MA-Hosni/ClickMenu/pull/85). Its PDF and confirmation changes are excluded. playwright/testing at dd609dd contains later test work beyond the merged [#2](https://github.com/MA-Hosni/ClickMenu/pull/2) head. Local codex/postgres-18-compatibility at 6b13bea is outside main too. None was adopted.
- [Remediation register](../REMEDIATION_REGISTER.md) summary reports 67 findings and no outstanding P0. Recheck individual rows because the counts and older code paths have drifted. Seven explicit confirmed rows cover UX-4/5, ARCH-3/7 and OPS-1/2/3. DEAD-3 still needs external verification. The old OPS-3 environment switch was superseded by #87. Verify saved mode, target separation, monitoring, backups, provider limits and owner rollout before any launch. No status changed here.

## Baseline evidence

Windows, Node 26.13.1, Docker Engine 29.10.2. Tracked-only temporary git archives of the SHA above, no project .env, locked npm ci, loopback CI build placeholders, disposable PostgreSQL 17 and simulated services. npm warned about ESLint deprecation and a blocked esbuild postinstall. No install policy change. The health runner required a real Git worktree and created its own isolated fixture.

| Command | Observed result |
| --- | --- |
| npm run typecheck, npm run lint | Both exited 0 in the clean serial run. |
| npm test | 598/598 passed in 56 suites, none skipped. |
| npm run build | Exit 0 including private map check. |
| npm audit --omit=dev | 0 vulnerabilities reported at check time. |
| npm run test:integration:tracking-recovery | 34 passed. |
| npm run test:integration:transactions | 5 passed. |
| npm run test:integration:dine-in-orders | 36 passed. |
| npm run test:integration:catalog-review | 10 passed. |
| npm run test:integration:image-lifecycle | 14 passed. |
| npm run test:integration:schema | Exit 0, 24 PASS lines including repeat/incremental migration, guard refusals, staff, payment races, reversal history, outbox and real Chrome restart with CLICKMENU_TEST_CHROME=1. |
| npm run test:e2e:smoke | 5 passed. |
| npm run test:e2e:app-health | 1 passed on isolated health route only. |
| npm run test:e2e:visit | Passed two tickets, bill request, one 23200 millime card payment, history, retired proof and eleven successor tickets across two pages. |
| npm run test:browser:checkout | 504/504 passed in 14.6 minutes in isolated Chrome. |

First parallel lint invocation failed with 128 errors and 2603 warnings while scanning the generated .checkout-browser-runtime directory. Repeated typecheck, lint, unit and build serially in a separate clean archive, all passed. Run lint apart from browser fixtures. App health initially refused the archive without .git. Rerunning the supported command from the Git checkout passed. No application edits.

M00 did not verify live SMTP, live Ably, hosted ledger, provider eligibility, physical scan/print, visual or accessibility sign-off, full cross-engine commercial acceptance, capacity or disaster recovery. No V3 executable checks exist at M00. The M00 review covers the complete staged documentation diff, local Markdown targets, table structure and whitespace.
