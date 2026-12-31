# M09-C3 final local review

For the current review see [RC-01](RC-01.md). The historical findings and 30 individual control records below remain the baseline. No fresh GitLab report is available during suspension.

Historical D5 deferrals in this record describe the reviewed milestones. For current membership terms use the [approved D5 decision](DECISIONS.md#d5-protected-discounts).

See the [release dossier](RELEASE_READINESS.md) for current gates. PR #105 merged C2 at `18699d5e116f6a07292c954d80b8d674e9a23635`. The records below preserve their original revision scope. The matrix now links the checked modules and test files. [Review 5074003572](https://github.com/MA-Hosni/ClickMenu/pull/105#discussion_r5074003572) correctly identified row 14. Cashier confirmation belongs to orders. Visit labels refer to the argument table below. Monitoring privacy evidence comes from the monitoring tests, not a hosted transport exercise.

C3 reproduced two missing portal actions. Existing presentation read the session and wallet only. Name layout tests wrote directly to PostgreSQL. The new [account handler](../../features/members/account.ts) resolves the member from the locked current session, checks generation and origin, bounds input and applies the existing contact rules with revision matching. Only name and phone may change. [The panel](../../components/customer/club/AccountPanel.tsx) displays closed purchases ten at a time with settled amounts, reversals and unpaid balances. No table credentials, IDs, notes or live bill are returned. Offset pages can shift if another visit closes while browsing. Reopen history for the latest view.

The original browser tests added for C3 failed at the absent edit and history controls. [Club](../../tests/e2e/club.mjs) now checks persistence, immutable fields and conflicts. [Administration](../../tests/e2e/club-admin.mjs) checks authority separation and [the visit journey](../../tests/e2e/visit.mjs) reconciles the purchase. The first full run flagged missing route normalization and changed source fingerprints. Added the exact monitoring template. Re-reviewed 3810428 and 7b50133. Both still use a fixed relative Club prefix in the browser with application-controlled actions including account. Updated only their full-source digests and the first line position. No new rule, ID or severity exception. Any scanner identifier change remains blocking. No fresh GitLab report or history scan.

# M09-C2 defensive architecture and security assurance

GitHub merged C1 through PR #104 at `5ccbdc3da527f19dfbdd028be861070b8287a6ee`. The C2 test revision is `aaca04b92cbf67030ce82800e694b9284cd5844a`. Only documentation follows it. Application, configuration, dependency and migration sources are identical to the merge. The [C1 record](#m09-c1-security-findings-and-dependency-maintenance) below retains its original scope and dates.

This review follows documented contracts through normal local interfaces, synthetic identities, disposable PostgreSQL 17, loopback SMTP and simulated providers. The new assertions passed against the existing behavior. No application defect was reproduced. There was no production testing, historical scan or hosted acceptance.

## Which authority applies

- Anonymous visitors see the public projection. A table viewer receives context. First successful checkout establishes ordering authority. A private receipt independently supports tracking even after turnover.
- A member can read their profile and wallet. Association does not authorize staff reads or transfer table authority. OTP consumption, session expiry and logout are enforced server-side. Logout applies to the identified generation so delayed completion cannot erase a replacement cookie.
- A current administrator can read CRM, campaign and financial data. Staff credentials alone produce an anonymous member response and no wallet. Browser sign-in cannot dispatch maintenance.
- Scheduled communication work requires separate configuration and authorization outside Preview. Tests replace dispatch with a call counter and separately exercise the real local worker. No schedule was created.

## Responsibility matrix

Requirement codes refer to [commercial requirements](REQUIREMENTS.md), [test cases](TEST_MATRIX.md), [V2 engineering](../v2/ENGINEERING.md), [operations](OPERATIONAL_READINESS.md) and [configuration](../ENVIRONMENT.md). Module names are relative to `features/` unless a root is shown. U means unit tests, P means PostgreSQL integration, B means checkout browser tests, E means Club E2E and V means a visit fixture listed below. A retained case ran locally unless marked historical. A pass applies to the cited behavior only. The limit column identifies what that result cannot establish.

| Responsibility | Requirement | Module | Allow | Deny | Control | Existing coverage | Gap or retained proof | Limit | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1. Public menu | R2, L1 | [catalog/public-catalog](../../features/catalog/public-catalog.ts) | Read saved public menu | No private draft or table identity from menu parameters | Public projection and separate entry route | [U public-restaurant-name](../../tests/features/storefront/public-restaurant-name.test.mjs), [P catalog-review-postgres](../../tests/integration/catalog-review-postgres.mjs), V guest | Retain projection and navigation tests | Owner verifies live content | Pass |
| 2. QR table entry | L1, V2 table context | [app/t](../../app/t), [tables/table-operations](../../features/tables/table-operations.ts) | Resolve active registered table | No ownership from scanning or rotated code | Stored token hash and current table state | [P ownership](../../tests/integration/ownership.mjs), V guest, [B checkout](../../tests/browser/checkout-recovery.spec.mjs) | Retain active and retired proof cases | Printed QR placement | Pass |
| 3. Dine-in ownership | L1–L4, V2 ownership | [orders/ownership](../../features/orders/ownership.ts) | First successful checkout claims a visit | Viewer or member alone cannot control tickets | Locked seat, generation and device proof | [P ownership](../../tests/integration/ownership.mjs), [rounds](../../tests/integration/rounds.mjs), V guest | Retain competing checkout and clean turnover | Shared physical device custody | Pass |
| 4. Order submission | V2 intake, L2 | [orders/order-service](../../features/orders/order-service.ts), [order-domain](../../features/orders/order-domain.ts) | Accept available items at saved prices | Reject invalid or stale order, no partial write | Catalog lock, domain validation and replay key | [P dine-in-orders-postgres](../../tests/integration/dine-in-orders-postgres.mjs), [ownership](../../tests/integration/ownership.mjs), [B checkout](../../tests/browser/checkout-recovery.spec.mjs) | Retain rollback and lost acknowledgement | Hosted connection behavior | Pass |
| 5. Repeated ordering | L2, F1 | [orders/session](../../features/orders/session.ts), [order-persistence](../../features/orders/order-persistence.ts) | Same owner adds a separate kitchen round | No old claim on successor party | Visit-bound proof, independent tickets and release | [P rounds](../../tests/integration/rounds.mjs), [settlement](../../tests/integration/settlement.mjs), V guest | Retain multi-round settlement and reclaim | Physical table turnover | Pass |
| 6. Private tracking | V2 tracking, L1 | [orders/order-tracking-api](../../features/orders/order-tracking-api.ts), [tracking-token-recovery](../../features/orders/tracking-token-recovery.ts) | Receipt holder recovers own ticket | No tracking from membership or table view | Ticket-scoped token and protected retry recovery | [P tracking-recovery-postgres](../../tests/integration/tracking-recovery-postgres.mjs), [U watch-tracking](../../tests/features/orders/watch-tracking.test.mjs), V guest | Retain retired proof and original receipt cases | Device and receipt custody | Pass |
| 7. Cart recovery | M09-B registered cart | [components/customer/ordering](../../components/customer/ordering), [storefront/cart-handoff](../../features/storefront/cart-handoff.ts) | Reconcile accepted receipt, retain added units | No submission before durable intent or duplicate replay | Web Locks, persisted marker, exact request and receipt | [U cart-handoff](../../tests/features/storefront/cart-handoff.test.mjs), [B checkout-recovery](../../tests/browser/checkout-recovery.spec.mjs), V barriers | Retain delayed visibility, marker failure, tabs and interrupted Order again | Browser storage availability | Pass |
| 8. Admin authentication | V2 staff, A4 | [admin/auth/staff](../../features/admin/auth/staff.ts), [session](../../features/admin/auth/session.ts) | Current device session authorizes staff | Reject expired, replaced or revoked session | Singleton credential version, token digest, device and absolute lifetime | [U auth](../../tests/lib/auth.test.mjs), [password-auth](../../tests/features/admin/password-auth.test.mjs), [P admin-foundations](../../tests/integration/admin-foundations.mjs) | Add staff-only context for private access in E | Interactive CLI on Linux | Pass |
| 9. Admin operations | R15, A4, F1 | [admin/operations/commands](../../features/admin/operations/commands.ts), [app/api/admin](../../app/api/admin) | Staff perform bounded audited commands | No guest or member administration, no stale replay | Session check in transaction, revision and command identity | [P operations](../../tests/integration/operations.mjs), [admin-foundations](../../tests/integration/admin-foundations.mjs), [E club-admin](../../tests/e2e/club-admin.mjs) | Add exact rejection bodies in E | Single shared staff model | Pass |
| 10. Member registration | R1, A1–A2 | [members/auth](../../features/members/auth.ts), [identity](../../features/members/identity.ts), [members/account](../../features/members/account.ts) | Verify challenge and create one member | No expired or duplicate consumption | Normalization, challenge state and unique account | [P members](../../tests/integration/members.mjs), [club](../../tests/integration/club.mjs), [E club](../../tests/e2e/club.mjs), [U members/account](../../tests/features/members/account.test.mjs) | C3 adds own contact editing, private history and stale revision checks | Mailbox delivery outside capture | Pass |
| 11. Member login | R1, A2–A3 | [members/http](../../features/members/http.ts), [security](../../features/members/security.ts) | Verify current challenge for an independent session | No expired, superseded or exhausted challenge | Attempt and resend limits, session digest and absolute expiry | [P members](../../tests/integration/members.mjs), [U members/club](../../tests/features/members/club.test.mjs), [E club-admin](../../tests/e2e/club-admin.mjs), [E club](../../tests/e2e/club.mjs) | Add active profile and wallet before staff denials | No hosted inbox check | Pass |
| 12. Logout and revocation | R3, A3 | [members/http](../../features/members/http.ts), [members/auth](../../features/members/auth.ts) | Revoke matching generation and hide private UI | Late response cannot clear successor session | Generation-bound revocation and authoritative session read | [P members](../../tests/integration/members.mjs), [E club-logout](../../tests/e2e/club-logout.mjs) | Retain overlap, delay, interruption and successor checks | Offline devices need reconciliation | Pass |
| 13. Visit membership | R4, L2, L4 | [orders/visit-member](../../features/orders/visit-member.ts) | Associate verified ordering member once | No competing replacement or inherited identity | Locked current account and visit | [P visit-member](../../tests/integration/visit-member.mjs), V automatic, disable, [E visit](../../tests/e2e/visit.mjs) | Retain seven races and switch behavior | Activation remains separate | Pass |
| 14. Cashier association | R4, L3–L4 | [orders/cashier-member](../../features/orders/cashier-member.ts) | Staff confirm masked match | No unconfirmed or conflicting assignment | Server match, confirmation and revision | [P visit-member](../../tests/integration/visit-member.mjs), V cashier, ack | Retain replay and masked preview | Cashier identity procedure | Pass |
| 15. Settlement | R10, F1–F5 | [orders/settlement](../../features/orders/settlement.ts) | Commit exact bill, receipt, closure and release | No second collection, fabricated zero payment or silent debt | Locked revisions, integer allocations and atomic replay | [P settlement](../../tests/integration/settlement.mjs), [transactions-postgres](../../tests/integration/transactions-postgres.mjs), V barriers, unpaid | Retain ten rollback stages and unpaid evidence | Physical tender reconciliation | Pass |
| 16. Reversal | F6, R9 | [orders/settlement](../../features/orders/settlement.ts), [loyalty/accounting](../../features/loyalty/accounting.ts) | Compensate original in full once | No partial or duplicate compensation | Immutable allocations, linked signed entries and replay | [P settlement](../../tests/integration/settlement.mjs), [loyalty](../../tests/integration/loyalty.mjs), V accounting | Retain reversal race and restoration | Cash handling outside system | Pass |
| 17. Loyalty earning | R5, R9, S1–S3 | [loyalty/accounting](../../features/loyalty/accounting.ts), [drizzle](../../drizzle) | Earn under eligible local date and frozen card rules | No retroactive credit or earned rank loss | Versioned goals, spend ledger, signed deficit and high-water rank | [P loyalty](../../tests/integration/loyalty.mjs), V register, accounting | Retain optional goals, validity and deficit repayment | D5 deferred | Pass |
| 18. Reward reservations | R6–R7, R2–R3 cases | [loyalty/wallet](../../features/loyalty/wallet.ts), [wallet-http](../../features/loyalty/wallet-http.ts) | Member reserves one eligible award | No concurrent use or lost prior choice on failed replacement | Account and seat checks, atomic hold, protected submission | [P loyalty](../../tests/integration/loyalty.mjs), [U rewards](../../tests/loyalty/rewards.test.mjs), V race | Add private wallet boundary in E | Device connectivity | Pass |
| 19. Reward redemption | R6–R7, R10 | [loyalty/quote](../../features/loyalty/quote.ts), [orders/settlement](../../features/orders/settlement.ts) | Apply one benefit or explicitly none | No stacking or excess tender discount | Server repricing, protected selection, single consumption | [P loyalty](../../tests/integration/loyalty.mjs), V direct, later, remove | Retain five kinds by four origins and cashier substitution | Staff selection stays direct | Pass |
| 20. Birthday issuance | R8, B1 | [communications/worker](../../features/communications/worker.ts), [drizzle](../../drizzle) | Issue eligible local annual award | No duplicate grant under concurrent work | Annual identity, local date policy and deduplicated intent | [P loyalty](../../tests/integration/loyalty.mjs), [campaigns](../../tests/integration/campaigns.mjs), V race | Retain leap dates, override and uniqueness | Scheduling disabled unless approved | Pass |
| 21. Customer CRM | R11, A4 | [admin/club/read](../../features/admin/club/read.ts) | Staff read directory and profile | No customer list to anonymous or member sessions | Staff check, bounded read and private response | [P club-admin](../../tests/integration/club-admin.mjs), [E club-admin](../../tests/e2e/club-admin.mjs) | Add active member precondition and exact denial body | Staff device custody | Pass |
| 22. Manual gifts | R6, R11 | [admin/club/write](../../features/admin/club/write.ts) | Staff acknowledge prior gift and grant intentionally | No duplicate on lost response or stale edit | Acknowledgement, revision and idempotent command | [P club-admin](../../tests/integration/club-admin.mjs), [E club-admin](../../tests/e2e/club-admin.mjs), V issued | Retain replay and one-grant database check | Intentional repeats remain possible | Pass |
| 23. Campaign administration | R13, R15 | [communications/admin](../../features/communications/admin.ts), [audience](../../features/communications/audience.ts) | Staff freeze allowed audience and dispatch once | No member listing, duplicate award or excluded recipient under procedure | Staff authorization, snapshots, reservations and deduplication | [P campaigns](../../tests/integration/campaigns.mjs), [E campaigns](../../tests/e2e/campaigns.mjs) | Add exact private campaign refusal for live member | Marketing authorization and exclusions | Pass |
| 24. Email delivery | R12, E1–E4 | [communications/smtp](../../features/communications/smtp.ts), [member-mail](../../features/communications/member-mail.ts), [worker](../../features/communications/worker.ts) | Send eligible localized events within budget | No uncertain OTP retry or test delivery to Gmail | Loopback gate, eligibility recheck, leases, bounded retry and quarantine | [U delivery](../../tests/communications/delivery.test.mjs), [P club](../../tests/integration/club.mjs), [campaigns](../../tests/integration/campaigns.mjs) | Retain escaping, transient and uncertain outcomes | Provider acceptance and sender approval | Pass |
| 25. Reporting | R14, F6 | [admin/operations/report-admission](../../features/admin/operations/report-admission.ts), [analytics](../../features/admin/operations/analytics.ts) | Staff reconcile bounded report with History | No member totals or navigation reads | Intent, ingress, admission, transaction and private response | [U analytics/request](../../tests/analytics/request.test.mjs), [P report-admission](../../tests/integration/report-admission.mjs), [report-postgres](../../tests/integration/report-postgres.mjs), [E analytics](../../tests/e2e/analytics.mjs) | Add exact private analytics refusal in E | Hosted latency and scale | Pass |
| 26. Realtime reconciliation | V2 staff, M09-B recovery | [realtime/ably](../../features/realtime/ably.ts), [outbox](../../features/realtime/outbox.ts), [reconcile](../../features/realtime/reconcile.ts) | Staff receive scoped invalidation then reload facts | No private profile broadcast or tracking via staff access | Scoped grant, minimal outbox, polling and reconnect | [U realtime](../../tests/features/admin/realtime.test.mjs), [P admin-foundations](../../tests/integration/admin-foundations.mjs), V realtime | Retain mocked disconnect and reconnection | Provider configuration untested | Pass |
| 27. Scheduled maintenance | R12–R13, deployment | [app/api/maintenance/communications](../../app/api/maintenance/communications), [communications/worker](../../features/communications/worker.ts) | Configured worker runs bounded maintenance | No Preview, browser-session or unconfigured dispatch | Bearer comparison, environment guard and private empty errors | [P campaigns](../../tests/integration/campaigns.mjs), [E campaigns](../../tests/e2e/campaigns.mjs) | Add U maintenance dispatch counts and E cookie denials | Owner schedule and secret provisioning | Pass |
| 28. Image lifecycle | V2 images, R13 | [catalog/images](../../features/catalog/images), [communications/artwork](../../features/communications/artwork.ts) | Staff upload validated media, clean eligible objects | No unsupported upload or removal of protected history | Bounded validation, scoped storage and reference checks | [U image-routes](../../tests/features/admin/image-routes.test.mjs), [s3-storage](../../tests/lib/s3-storage.test.mjs), [P image-lifecycle-postgres](../../tests/integration/image-lifecycle-postgres.mjs) | Retain transfer, cleanup and history checks | Live bucket policy | Pass |
| 29. Monitoring | M09-B operations, environment | [lib/monitoring/privacy](../../lib/monitoring/privacy.ts), [report](../../lib/monitoring/report.ts) | Send normalized diagnostic metadata if enabled | No raw customer payload or transport failure propagation | Route normalization, allowlist, deduplication and guarded transport | [U monitoring](../../tests/lib/monitoring.test.mjs) | Verify normalization and redaction in U monitoring | Hosted sink disabled here | Pass |
| 30. Deployment | C1, environment, V2 ingress | [lib/api-security](../../lib/api-security.ts), [db](../../db), [.github/workflows/ci.yml](../../.github/workflows/ci.yml) | Use validated ingress, isolated build and selected driver | Reject insecure transport, origin mismatch and mixed drivers | Secure cookies, header policy, server-only settings and CI placeholders | [U security-maintenance](../../tests/scripts/security-maintenance.test.mjs), [security-reports](../../tests/security-reports.test.mjs), [trusted-ingress](../../tests/lib/trusted-ingress.test.mjs), HTTPS and build | Retain exception and build safeguards | Verify actual hosting and restore | Pass |

## What changed

[Club administration](../../tests/e2e/club-admin.mjs) already exercised denied requests. An inactive member cookie could give the same denial. The test now proves profile and wallet access in the same browser context, verifies the exact generic staff errors and checks the anonymous and staff-only views. It checks private caching and empty maintenance refusals in all three contexts.

[Maintenance admission](../../tests/communications/maintenance.test.mjs) covers absent configuration, Preview with matching authorization, mismatched authorization, successful dispatch and a thrown worker error. It verifies dispatch counts, private cache policy and empty error responses without contacting any provider.

## Financial reconciliation

The [visit](../../tests/e2e/visit.mjs) and [reward](../../tests/e2e/rewards.mjs) fixtures compare integer millimes with PostgreSQL. For reward closure the database assertions include the payment count, receipt, release, holds and redemption. An unpaid close preserves unresolved debt. It is distinct from a fully discounted bill. Reversal preserves original allocations and records compensation.

| Scenario | Visit gate | Gross | Discount | Tender | Payments |
| --- | --- | ---: | ---: | ---: | ---: |
| Guest | guest | 23200 | 0 | 23200 | 1 |
| Automatic association | automatic | 23200 | 0 | 23200 | 1 |
| Cashier association | cashier | 23200 | 0 | 23200 | 1 |
| Birthday dish | race | 23200 | 6800 | 16400 | 1 |
| Cashier percentage | direct | 23200 | 3480 | 19720 | 1 |
| Round-two tea | later | 23200 | 4200 | 19000 | 1 |
| Oversized voucher | barriers | 23200 | 23200 | 0 | 0 |
| Explicit no benefit | remove | 23200 | 0 | 23200 | 1 |

## C2 verification

Windows, Node 26.13.1, npm 12.2.3 and Docker Engine 29.10.2. Initial free space was 72.28 GB. Clean tracked archives kept developer environment files out of browser and production rehearsals. The checkout archive used the merge source. Its only differences from the test revision in the checked source set were the two unrelated C2 test files. The build and journey copies matched both additions before running the changed Club cases. The full unit and focused suites ran at the test revision.

| Local gate | Fresh evidence |
| --- | --- |
| Installation | Three clean installs, dependency tree intact, identical lockfile SHA-256 `9084B5692CC002DEEA23428A2573FF86BEB83027CBC2417946E52CAF00391E5C` |
| Static and unit | TypeScript and ESLint passed. 729 unit tests and 73 focused checks passed with no skips. Focused checks overlap the unit total and include report validation, maintenance, mocked synchronization, monitoring, ingress policy and realtime. |
| Transport and runtime | Two HTTPS tests, production build with private map check, five smoke cases and one isolated health case passed. |
| Schema | 71 PASS markers including drift, member authentication, local SMTP, seven association races, 20 reward combinations, birthdays, CRM, campaigns, financial rollback, compensation and reporting. Interactive admin CLI skipped on Windows. All eight migration hashes match C1. |
| Other PostgreSQL checks | Tracking 34, transactions 5, dine-in 37, catalog review 10 and image lifecycle 14 assertions passed. |
| Recovery | First launch failed before readiness because the isolated checkout lacked a production build. After building, the production recovery run passed with ten member visits. Mock realtime passed disconnect polling and reconnection. |
| Browser | 549 checkout and 84 cross-engine cases passed. Club, administration, campaigns and analytics passed including the new context checks. Existing smooth-scroll warnings observed. |
| Visits | All visit variants below passed after the build prerequisite for recovery. Separate Arabic commercial journey settled 7,400 millimes. |

The following keys identify arguments after `npm run test:e2e:visit --`. Run recovery after the isolated build. Use the [commercial guide](COMMERCIAL_ACCEPTANCE.md) and [operations rehearsal](OPERATIONAL_READINESS.md) for fixture setup.

| V key | Arguments |
| --- | --- |
| guest | No arguments |
| automatic | `--member=automatic` |
| disable | `--member=cashier --disable-after-link` |
| accounting | `--accounting` |
| race | `--member=automatic --rewards --race --tabs --catalog` |
| barriers | `--member=automatic --rewards --voucher --lost-order --interrupt --barriers` |
| commercial | `--commercial` |
| recoveryBuilt | `--recovery` |
| realtime | `--realtime` |
| cashier | `--member=cashier` |
| direct | `--member=automatic --rewards --direct` |
| later | `--member=automatic --rewards --later` |
| remove | `--member=automatic --rewards --remove` |
| register | `--member=automatic --register --stamps` |
| ack | `--member=cashier --acknowledged` |
| unpaid | `--member=automatic --rewards --unpaid` |
| issued | `--member=automatic --rewards --voucher --admin-issued --campaign-issued --lost-order` |

The sustained capacity baseline remains previous M09-B evidence. No measured application path or runtime dependency changed. Browser automation does not establish physical or visual sign-off.

## Release conditions

GitHub CI retains contents-read permission, locked installs, a credential-free loopback build, HTTPS checks, production audit and PostgreSQL jobs. The lockfile, tsx 4.23.16, reviewed request list and historical synthetic exceptions are unchanged. Both npm audits returned zero. The C1 register still tracks seven rows for six distinct remaining CVEs. ESLint 9.39.5 is deprecated and the esbuild postinstall remains blocked. No script was approved.

GitLab remains suspended. No current GitLab evidence is available. Review Actions, Preview and reviewer findings for the published commit on explicit continuation. C3 remains separate for final verification, residual risk decisions and owner disposition. Historical scanning requires separate authorization. Keep D5 deferred. Hosted restore, commercial hosting eligibility, actual ingress and cookie settings, storage, monitoring, provider separation, sending permissions, recipient exclusions, physical service and device acceptance remain owner gates. No activation or complete V3 acceptance is implied.

# M09-C1 security findings and dependency maintenance

Base `bd56daf946b0367dc3c4a4328ab8633f9bb6ef74` on GitHub main, merged [M09-B](https://github.com/MA-Hosni/ClickMenu/pull/103). [Actions 52249448354](https://github.com/MA-Hosni/ClickMenu/actions/runs/52249448354) passed quality and PostgreSQL integration on the predecessor. C1 assesses existing evidence and defensive controls only. GitLab access remains suspended. No new GitLab evidence, hosted testing or history scan.

## Dependency inventory

Compared the checked-in npm lock, clean installs, full dependency trees, outdated metadata and both audit modes on Windows with Node 26.13.1 and npm 12.2.3. Each lock has 840 package entries excluding the root. The manifest has 21 production and 17 development dependencies. The owner archive includes all paths, direct constraints and versions. Only the direct development dependency tsx changed, both its minimum and installed version. npm outdated reported 20 direct packages before and 19 after (exit 1 in both cases). Both audits returned zero before and after. Audit coverage differs from the CVE inventory.

Kept Next 16.4.6 and matching environment and lint packages, React and DOM 19.3.1, pg 8.23.1, paired Drizzle 1.0.0-rc.6, Nodemailer 11.1.0, Ably 3.4.0, Sentry 11.27.0, Playwright 1.65.2 and TypeScript 5.9.3. No supported fix for the listed rows required changing these. The stable Drizzle dist-tag is an older line. npm warns ESLint 9.39.5 is unsupported. Installed React and import lint plugins declare peers through 9. ESLint 10.17.0 still selects AJV 6, and AJV 6.15.1 still selects uri-js. Plan a peer-compatible lint migration separately. npm blocked the esbuild postinstall under its existing policy. The loader and build passed without enabling scripts.

## Advisory decisions

The seven CVE records were published. Checked CVE Program affected entries, GitHub advisory identifiers, upstream releases or issues, installed paths and npm metadata. The returned GitHub advisory records lacked package ranges. Use the CVE ranges below. Historical eight dependency rows comprised two High and six Medium. The two High tooling observations remain. Other than tsx, versions below are unchanged transitive dependencies.

| CVE and GitHub advisory | Package and installed versions | Affected | Path, exposure and decision |
|---|---|---|---|
| [CVE-2026-160213](https://www.cve.org/CVERecord?id=CVE-2026-160213) · [GHSA](https://github.com/advisories/GHSA-82jh-m6hf-gf79) | tsx 4.23.15 → 4.23.16 | <4.23.16 | Direct development loader for TypeScript tests and local CLI. Local cache ownership risk. Confirmed and corrected with the [upstream patch](https://github.com/privatenumber/tsx/releases/tag/v4.23.16). |
| [CVE-2026-142201](https://www.cve.org/CVERecord?id=CVE-2026-142201) · [GHSA](https://github.com/advisories/GHSA-rwhc-7ccg-62mq) | pg-protocol 1.16.1 | ≤1.16.1 | pg 8.23.1 and @types/pg 8.23.1. Runtime direct PostgreSQL and development types. Mitigated residual risk. Only trusted operator configuration supplies startup parameters. Latest [protocol package](https://www.npmjs.com/package/pg-protocol) still affected. |
| [CVE-2026-119025](https://www.cve.org/CVERecord?id=CVE-2026-119025) · [GHSA](https://github.com/advisories/GHSA-jgwm-4pmq-r4w4) | open 8.4.2 | ≥7.2.0 and <11 | shadcn 4.23.1 → @dotenvx/dotenvx 1.75.1. Development-only exposure on Windows/WSL. [11](https://github.com/sindresorhus/open/releases/tag/v11.0.0) fixes it. Sibling 11.0.4 is safe for this ID. shadcn 4.24.1 still selects dotenvx 1.x which requires open 8. Use trusted CLI inputs only. Await a compatible parent. |
| [CVE-2026-138148](https://www.cve.org/CVERecord?id=CVE-2026-138148) · [GHSA](https://github.com/advisories/GHSA-xf29-59h2-f9gj) | picomatch 2.3.2 | ≤4.0.7 | shadcn 4.23.1 → fast-glob 3.3.3 → micromatch 4.0.8. Development-only exposure. Use trusted trees and independent authorization. No fixed 2.x identified. |
| [CVE-2026-138148](https://www.cve.org/CVERecord?id=CVE-2026-138148) · [GHSA](https://github.com/advisories/GHSA-xf29-59h2-f9gj) | picomatch 4.0.7 | ≤4.0.7 | @sentry/nextjs 11.27.0 → @rollup/plugin-commonjs 28.0.1 directly and via @rollup/pluginutils 5.6.1 or fdir 6.5.0. Also dotenvx and eslint-config-next 16.4.6 → eslint-import-resolver-typescript 3.10.1 → tinyglobby 0.2.17, directly or via fdir. Build use in runtime tree. No access control based on globs. [Merged correction](https://github.com/micromatch/picomatch/pull/202) awaits supported release. |
| [CVE-2026-93690](https://www.cve.org/CVERecord?id=CVE-2026-93690) · [GHSA](https://github.com/advisories/GHSA-ffpj-9hx9-929p) | uri-js 4.4.1 | ≤4.4.1 | ESLint 9.39.5 → AJV 6.15.0. Development-only exposure. [Normalization hang](https://github.com/garycourt/uri-js/issues/105). Trusted lint schemas and bounded CI. Awaiting supported upstream correction. |
| [CVE-2026-93751](https://www.cve.org/CVERecord?id=CVE-2026-93751) · [GHSA](https://github.com/advisories/GHSA-7g43-p94j-qr58) | uri-js 4.4.1 | ≤4.4.1 | ESLint 9.39.5 → AJV 6.15.0. Development-only exposure. [Incorrect decoding](https://github.com/garycourt/uri-js/issues/106). Trusted lint schemas and bounded CI. Awaiting supported upstream correction. |
| [CVE-2026-103387](https://www.cve.org/CVERecord?id=CVE-2026-103387) · [GHSA](https://github.com/advisories/GHSA-cw9r-3wqp-32hm) | uri-js 4.4.1 | 4.4.0 and 4.4.1 | ESLint 9.39.5 → AJV 6.15.0. Development-only exposure. [Mailto parsing exception](https://github.com/garycourt/uri-js/issues/103). Trusted lint schemas and bounded CI. Awaiting supported upstream correction. |

Recheck compatible parents before release. Avoid cross-major overrides. The remaining seven advisory rows represent six distinct CVEs. The owner must review residual risk before release.

## Existing findings and exceptions

The [historical register](../SECURITY_REVIEW.md) holds the individual IDs, categories and prior evidence. The last available M09-B pipeline 3253413420 on d021dc6 reported 48 Semgrep observations (8 High, 39 Medium, 1 Low), one historical synthetic secret and zero mandatory blockers. The previous Advanced SAST count was 15. No matching raw exports were located in the checked local locations. Current counts, ID-by-ID scanner comparison and new coverage are **insufficient evidence** until new reports are available. Keep the earlier failed historical gate recorded.

The [eight entries](../../scripts/reviewed-requests.json) retain their entire LF-normalized file digest, rule, severity, finding ID, path and line. All still match. Callers and destination checks support the following dispositions.

| ID prefix | Boundary | Disposition |
|---|---|---|
| c70ff5c | Admin History browser hook, relative sessions/detail routes, encoded query | Verified false positive |
| 3810428 | Club browser action map under a constant relative prefix | Verified false positive |
| 61c27e1 | Settlement recovery in browser, fixed relative endpoint with encoded visit | Verified false positive for server requests |
| bc35c58 | Server publisher, fixed HTTPS Ably host, validated namespace and encoded channel, rejected redirects and bounded timeout | Mitigated residual risk. Retain the destination controls |
| b29fd7b | Table browser mutation, fixed relative path and encoded ID | Verified false positive |
| 7b50133 | Club E2E page evaluation on local fixture, fixed action names | Verified false positive, test |
| b10ce53 | Owner test harness, internally bound loopback, fixed routes and redirect refusal | Verified false positive, test |
| a04e7c9 | Membership page evaluation, intercepted requests with origin guard | Verified false positive, test |

The following groups index earlier register prefixes. Source positions have moved. This mapping does not reconstruct the unavailable final report.

| Previously documented group | C1 disposition |
|---|---|
| 17f8ed4, 19e0410, fbdf396, c0dcf2c, 669e620, 200d722, e662413, c649d8a, 0f25166, e3776bc, 04853c3, 0c53b10, a45b533, c62af0a and campaign text and minute validators | Verified false positives for nested repetition. Fixed alphabets, length guards, character classes, anchored literal alternatives or simple numeric checks. |
| a435845 / 19cd885, 243f37c, 4f0357e | Mitigated residual risk. Only generated SVG paths enter the markup sinks. Preserve geometry tests. |
| 5da102c, 152f6ab | Verified false positives. Math.random controls retry jitter only. |
| 157e7b6, 45eece7, 2c290b7 | Local CLI loader and operator re-entry checks. Verified false positives for remote path access and stored secret comparison. |
| 10db0f2, 0dc10b9, 5568c2f, 84a85a8, 2e63db2, 30773c3, a775947, 0ac5c09 | Development-only fixture and loader inputs from tracked code, migrations or synthetic values. Keep inputs trusted. |
| 708ac25, 36f8947, 710e0ca, 7e9697b, 20b72ef, ec82441, d4638f3 | Verified false positives. Fixed browser fixture vocabulary and literal storage alternatives. |
| Campaign language selector and load-meter message matcher | Previously corrected. Fixed patterns and exact message equality respectively. |

Retain the register's controls for bounded or fixed-width validators, literal localization and polling patterns, non-security jitter, locally generated QR geometry, public fragment comparisons, operator confirmation and fixture-only loaders and selectors. Club QR moved to line 175. Static analysis of the meter's synthetic dynamic pattern was previously corrected in M09-B. No general suppression or new exception. Reassess after source or caller changes.

The [checker](../../scripts/security-reports.mjs) had two reproducible validation gaps. A one-element array could pass the version expression by coercion. The older synthetic exception accepted changed severity. Require a string v15 version and Critical severity for all reviewed placeholder matches. Retain the exact extract hash, rule and historical coordinates at b367246 lines 50–51 in the former CI file and 6d0f031 line 215 in the operational document. Only the latter has a pinned finding ID. The two older records lack verified ID evidence here. Do not invent IDs. Changed pinned IDs, rule identifiers, locations, unrelated secret findings and unreviewed High or Critical SAST results remain blocking.

## Repository hygiene and GitHub

Only the environment template is tracked. Its examples are synthetic. GitHub CI now uses a credential-free loopback URL and direct postgres mode without a pooled URL. No live database connection is required for compilation. The runbook's local SMTP exercise uses an ephemeral database password. Capture is restricted to loopback in development or test and rejected in production or hosted environments. The Next build publishes only gated public monitoring DSN and release constants through its environment map. Targeted checks of emitted browser JavaScript found none of the selected private database, OTP, mail, monitoring or Ably configuration names or the local database URL. This is limited evidence. No actual exposed credential was identified. Keep private material outside Git. Ignore rules now cover common scanner exports, SARIF, dump and backup names alongside browser captures. No migration, server module or UI changes.

[GitHub security](https://github.com/MA-Hosni/ClickMenu/security) showed policy and advisories enabled, secret scanning enabled with no secrets shown, code scanning awaiting setup and Dependabot alerts disabled. The [dependency graph](https://github.com/MA-Hosni/ClickMenu/network/dependencies) was disabled. Public alert API access was unavailable. No published repository advisory was returned. The sole CI workflow grants contents read and uses version-tagged checkout and setup-node. No Dependabot file is present.

[GitHub security features](https://docs.github.com/en/code-security/getting-started/github-security-features) include free public-repository capabilities for dependency alerts, code scanning and secret scanning. Paid private-repository protections and premium features are outside this review. No billing tier inferred or setting changed. After enabling the graph and reviewing alerts, the owner could schedule monthly npm updates at the root, one open version PR, [grouped minor and patch updates](https://docs.github.com/en/code-security/dependabot/working-with-dependabot/dependabot-options-reference) for development tooling, manual major and framework review, no auto-merge. Security PR limits are separate. No automation activated.

## Verification

Fresh on the source committed through c397d07. See [commands](OPERATIONAL_READINESS.md#reproduction-and-verification) and [test matrix](TEST_MATRIX.md). The original five failing checks covered the loader floor, CI URL, private exports, severity and report version. An incremental install left the old workspace loader despite a new lock. Clean installation resolved the mismatch. Health initially refused an untracked test. Tracking the test restored the approved snapshot without altering the runner.

| Gate | Evidence |
|---|---|
| Clean npm ci before and after, npm ls --all, full and production audits | Passed. Zero audit findings in both modes. No lock drift. |
| TypeScript, ESLint, production build and private map check | Passed |
| Unit and targeted security checks | 728 unit, 13 maintenance and report tests, 53 in the broader focused selection including local bare-repository synchronization, monitoring and SMTP. Counts overlap. |
| Real HTTPS ingress, smoke, app health | 2, 5 and 1 passed |
| PostgreSQL 17 schema and membership | Passed generation drift, authentication, local SMTP capture, seven association races, 20 reward combinations, campaigns, settlement, reversal and compensation. Linux interactive CLI skipped on Windows. Eight historical SQL files unchanged. |
| Other PostgreSQL assertions | Tracking 34, transaction semantics 5, dine-in 37, catalog 10, image lifecycle 14 passed |
| Browser and commercial | 18 focused checkout cases, all 84 cross-engine workflows and the local commercial journey passed. Existing smooth-scroll warning observed. |
| Retained M09-B | 549 distinct checkout cases and 900.996-second sustained rehearsal. No change to runtime dependencies, app, schema or workload. No fresh full checkout or capacity claim. |

Retained integer millime fixtures for 23,200 gross include guest tender 23,200, birthday 6,800 off and 16,400 tender, staff percentage 3,480 off and 19,720 tender, round-two tea 4,200 off and 19,000 tender, voucher zero tender with no payment. Fresh commercial fixture settled 7,400.

## Owner gates

Verify the new draft's Actions, preview and reviews at its actual head. Keep GitLab suspended until the owner restores access and authorizes use. C2 broader security review and C3 final verification and owner disposition remain pending. Historical scanning needs explicit separate authorization. No merge, D5 change or production activation. Commercial hosting eligibility, monitoring, hosted restore and physical restaurant acceptance remain open.

## UX-03C2 corrective review

At e4ec1bd the failed quality job reported five moderate dependency rows. The fresh Node 26.13.1 / npm 12.2.3 baseline reported seven rows in full and six in production. Five moderate rows are propagation through Sentry, covering two glob advisories. Two high rows cover js-yaml and ws. Only ws is in the production graph of those two.

| Transitive component | Old → new | Parent, scope and reason |
| --- | --- | --- |
| glob | 14.0.9 → 15.0.20 | Runtime tree via @sentry/nextjs 11.27.0 directly to @sentry/bundler-plugins and via @sentry/node or @sentry/cloudflare to that same plugin. [Directory matching](https://github.com/advisories/GHSA-ph72-6qx5-m2gq) fixed at 15.0.5 and [literal prefix handling](https://github.com/advisories/GHSA-w4g8-mp59-hhc3) at 15.0.14. |
| path-scurry | 3.0.3 → 4.1.8 | Required by glob. Its previous nested lru-cache 11.6.0 and minipass 7.1.3 are no longer needed. |
| js-yaml | 4.3.2 → 4.3.3 | Development only through ESLint 9.39.5 → @eslint/eslintrc 3.3.7. Existing ^4.3.2 accepts the [resource consumption fix](https://github.com/advisories/GHSA-2xrw-5p2q-h55j). |
| ws | 8.23.2 → 8.23.4 | Production through @ably/pubsub-device 3.4.0. Existing ^8.23.0 accepts both the [decompression](https://github.com/advisories/GHSA-8862-65x6-997w) and [frame parsing](https://github.com/advisories/GHSA-25qv-j4h4-x525) fixes. |

The newest 14.x was 14.0.9. Both installed and [11.30.0](https://github.com/getsentry/sentry-javascript/releases/tag/11.30.0) bundler metadata still request ^14.0.6. npm suggested a forced downgrade of the SDK to 10.76.1. Keep the existing SDK. Override only @sentry/bundler-plugins@11.27.0 → glob. This exceeds the upstream declared range. The [glob 15 change](https://github.com/isaacs/node-glob/releases/tag/v15.0.0) replaces stream internals. Sentry calls promise-based glob with absolute paths, nodir and optional ignore or root. Node 26 meets both engines. The installed Sentry wrapper is exercised in tests/lib/monitoring.test.mjs with local artifact patterns and no uploads.

On a Sentry update, check the plugin manifest, remove the override when patched glob resolves normally, regenerate with npm, review the diff, then run npm ci, npm ls --all, both audit modes, monitoring tests and the production build including the private-map guard. The version-specific override intentionally stops applying if the plugin changes. Keep the audit gate active. No script approvals changed. The existing esbuild install script remains blocked. The existing ESLint 9 end-of-support warning remains a separate maintenance matter.
