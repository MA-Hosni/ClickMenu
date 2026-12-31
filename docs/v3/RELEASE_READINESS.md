# ClickMenu V3 release readiness

GitHub merged [UX-03D in #116](https://github.com/MA-Hosni/ClickMenu/pull/116) at `7cda290`. [RC-01](RC-01.md) tracks local assurance, pending remote and owner review. Hosted verification, physical acceptance and release approval remain open.

## Historical UX-03D Stage 2 | Local correction

[Cashier reflow](UX-03D.md) and the [complete 553-case run](TEST_MATRIX.md) are local evidence on `b602ed5`. These supersede the Stage 1 checkout result for this implementation. The original timeout cause remains uncertain. Verify the published head remotely on owner continuation. Owner visual inspection, native zoom, assistive technology, physical service and the existing hosted release gates remain open.

## UX-03D | Historical gate

GitHub main includes #107–115. [Cross-workspace review](UX-03D.md) is ready for owner inspection with [local verification limitations](TEST_MATRIX.md). Earlier assessments below are dated evidence. A local clean audit does not replace hosted security reports. No hosted validation, restore, device acceptance, sender enablement, plan change, production authorization or commercial release is implied. GitLab remains suspended.

Historical D5 deferrals in this record describe the reviewed milestones. For current membership terms use the [approved D5 decision](DECISIONS.md#d5-protected-discounts).

## 1. Executive assessment

**GO for owner review. NO-GO for commercial service.** The single-restaurant candidate is ready for review after two portal corrections. The last documented host plan excludes this commercial use. Hosted restoration, physical service, sender permission and release authority remain open. Do not enable ordering or delivery on the strength of a preview.

Base `18699d5e116f6a07292c954d80b8d674e9a23635`. Tested implementation `c2ca9934abca12419f630f9bcb9af3a12ef03a98`. Documentation follows. GitHub only. GitLab remains suspended by the owner.

| Decision | Assessment | Boundary |
| --- | --- | --- |
| A Engineering | PASS WITH DOCUMENTED LIMITATIONS | Local contract fixes verified. Remote review remains open. |
| B Security in scope | PASS WITH DOCUMENTED LIMITATIONS | Residual advisories, suspended scanners and hosted settings remain. |
| C Automated commercial | PASS WITH DOCUMENTED LIMITATIONS | Fresh focused journeys plus retained regression suites. |
| D Database migrations | PASS WITH DOCUMENTED LIMITATIONS | Eight intact migrations, local rehearsal only. |
| E Local operations | PASS WITH DOCUMENTED LIMITATIONS | Local recovery and previous sustained load. Sparse tails and tracking variability. |
| F Hosted infrastructure | PENDING OWNER VERIFICATION | Capacity, backups, delivery and deployment controls unverified. |
| G Physical restaurant | NOT EXECUTED | Printed QR, devices, staff and till acceptance needed. |
| H Commercial eligibility | BLOCKED | Last documented Vercel team plan is Hobby. No evidence of eligible replacement. |
| I Production activation | BLOCKED | Release conditions open. No launch authority. |

## 2. Product scope

One restaurant in Tunisia, prices in integer millimes, restaurant-local business dates, English, French and Arabic with RTL. V2 table ordering and staff service continue alongside membership, rewards, campaigns and reporting. [Requirements](REQUIREMENTS.md) and [owner decisions](DECISIONS.md) govern. No new tenancy, payment processor, additional approval flow or D5 policy.

## 3. Merged history

GitHub merged state and merge commit matched local first-parent history for every row. #94 and #100 are supporting work. C3 remains a candidate.

| Merged PR | Delivery | Merge commit |
| --- | --- | --- |
| [#89](https://github.com/MA-Hosni/ClickMenu/pull/89) | V3-M00 · Audit the commercial baseline and plan membership, loyalty and campaigns | `074f4af3cac5bfeb0d4c57f99b4c53c3820ea145` |
| [#90](https://github.com/MA-Hosni/ClickMenu/pull/90) | V3-M01-A · Membership database and identity foundation | `1b95da925da844f8fa752766a87c4757fd2334ae` |
| [#91](https://github.com/MA-Hosni/ClickMenu/pull/91) | V3-M01-B · Membership authentication API, secure cookies and Gmail SMTP | `29fd4e44c6dedef313ca77a2dde6557dbb5992b0` |
| [#92](https://github.com/MA-Hosni/ClickMenu/pull/92) | V3-M02-A · Customer Club, passwordless access and personalized membership cards | `a374f65135f3a923f5f372038892e2b15d342446` |
| [#93](https://github.com/MA-Hosni/ClickMenu/pull/93) | V3-M02-B — Permanent membership QR and Club administration | `4367c40060fc33aad95468ce9315cb631ba1416a` |
| [#94](https://github.com/MA-Hosni/ClickMenu/pull/94) | Engineering — Add ClickMenu TDD, systematic debugging and verification skills | `c37cf5c857e42e213c1248d2a63f75f787a3533b` |
| [#95](https://github.com/MA-Hosni/ClickMenu/pull/95) | V3-M03 — Automatic visit membership and cashier association | `6bc6b4f785e9cc2b99d1a2155d1c7a8c33c0cee6` |
| [#96](https://github.com/MA-Hosni/ClickMenu/pull/96) | V3-M04 — Settlement accounting, loyalty earning and permanent tiers | `bcc5a0a76ab8a000dd5a04ce6f15c668be8fe590` |
| [#97](https://github.com/MA-Hosni/ClickMenu/pull/97) | V3-M05 — Rewards, redemption, customer wallet and birthdays | `8d9f00fe81dfa6264cfe7bc189deeda4abdd3573` |
| [#98](https://github.com/MA-Hosni/ClickMenu/pull/98) | V3-M06 — Club administration, customer CRM and loyalty configuration | `df65afa207c467bd81d56de39491786b78576005` |
| [#99](https://github.com/MA-Hosni/ClickMenu/pull/99) | V3-M07 — Automated communications, Gmail delivery and marketing campaigns | `b4dcc0b2329503cd2775a830444bb73342bfa442` |
| [#100](https://github.com/MA-Hosni/ClickMenu/pull/100) | CI: reserve GitLab compute for manual security scans | `0670f180df81570dcdbd0a2c3c8e085f562c92af` |
| [#101](https://github.com/MA-Hosni/ClickMenu/pull/101) | ClickMenu V3-M08 — Business reporting and loyalty analytics | `31471a79c7d5eb18fddd4dad9276ddcb86076ccc` |
| [#102](https://github.com/MA-Hosni/ClickMenu/pull/102) | ClickMenu V3-M09-A — Commercial product acceptance, accessibility and final experience refinement | `7a35b4f4fac35b90997332a12b06f86924ca9f57` |
| [#103](https://github.com/MA-Hosni/ClickMenu/pull/103) | V3-M09-B — Operational readiness, performance and resilience | `bd56daf946b0367dc3c4a4328ab8633f9bb6ef74` |
| [#104](https://github.com/MA-Hosni/ClickMenu/pull/104) | V3-M09-C1 — Security findings remediation and dependency maintenance | `5ccbdc3da527f19dfbdd028be861070b8287a6ee` |
| [#105](https://github.com/MA-Hosni/ClickMenu/pull/105) | V3-M09-C2 — Defensive architecture and security assurance | `18699d5e116f6a07292c954d80b8d674e9a23635` |

## 4. Requirement traceability

Each row below has local status **PASS WITH DOCUMENTED LIMITATIONS**. Numbers reference the linked implementation modules in the [30-row matrix](SECURITY_ACCEPTANCE.md#responsibility-matrix). C3 refers to the test revisions in section 21. Member contact and purchase implementation is [account.ts](../../features/members/account.ts) and [AccountPanel](../../components/customer/club/AccountPanel.tsx). C2 means `aaca04b`, M09-A means the evidence in [commercial acceptance](COMMERCIAL_ACCEPTANCE.md) merged at `7a35b4f`. These are engineering checks, not field sign-off.

| ID | Commercial purpose | Matrix rows | Evidence | Revision | Limit and owner action |
| --- | --- | --- | --- | --- | --- |
| R1 | Registration, OTP, saved locale, independent sessions and name/phone editing | 10–12 | Club, members, account, club-logout | C3 | Email fixed, phones unverified. Check mailbox and shared devices. |
| R2 | Public Club link and membership QR independent of ordering | 1–3 | club-qr, Club | C3 | Verify real printed destinations. |
| R3 | Private digital card, code, progress, award states and closed purchases | 10–12, 18 | Club, visit, wallet | C3 | Check long records and legibility. Refresh after concurrent closes. |
| R4 | Only automatic ordering or confirmed masked cashier link, one recipient per visit | 13–14 | visit-member, seven races | C3 | Approve switch only with installed policy. |
| R5 | Optional N stamps, explicit local validity, frozen terms and deficits | 17 | loyalty, register | C3 | Choose terms or leave off. No implicit ten stamps. |
| R6 | Percentage, fixed voucher, named dish, category and unrestricted dish across four origins | 18–20, 22–23 | loyalty, 20 grants and redemptions | C3 | Review reward texts and catalog targets. |
| R7 | One protected unit, payable extras, holds, replacement and release | 18–19 | loyalty, race, barriers | C3 | Rehearse unavailable and substituted dishes. |
| R8 | Annual birthday grant and audited administrator corrections | 20–21 | loyalty, club-admin | C3 | Confirm date policy, leap day handling and overrides. |
| R9 | Net eligible spend independent of stamps, permanent earned ranks and signed compensation | 16–17 | loyalty, accounting | C3 + C2 | No invented credit. D5 remains deferred. |
| R10 | Single benefit, direct cashier choice, replacement, removal or none | 15, 18–19 | direct, later, remove | C3 | Train cashiers on single selection and exact retry. |
| R11 | Protected CRM, profile, gifts, previous acknowledgement and history | 21–22 | club-admin, gift replay | C3 | Verify handoff and screen privacy. |
| R12 | Localized OTP and welcome, deduplicated events and bounded retry | 24, 27 | club, delivery, campaigns | C3 | Approve sender, budgets and uncertain-delivery procedure. |
| R13 | Targeting, frozen audience, scheduled or immediate queue, cancellation and exclusions | 23–24, 27 | campaigns, worker lifecycle | C3 | No immediate delivery guarantee. Record exclusions and approve worker. |
| R14 | Local periods, membership growth, usage, reward origin, effective discount, campaign evidence and reversals | 25 | report-postgres, analytics, History | C3 | Confirm zone and sample totals against till. |
| R15 | Six Club sections alongside existing staff workspace | 9, 21–25 | club-admin, campaigns | C3 | Verify devices and staff training. |
| R16 | Responsive localized Club, motion and accessible private interactions | 1, 11–12 | club-ui, club-logout | C3 + M09-A | Check touch, assistive tech and RTL physically. |

### Inherited V2 contracts

Use the [BR register and amendments](../v2/REQUIREMENTS.md) and [22 acceptance scenarios](../v2/CONTRACTS.md#acceptance-scenarios). Each BR number in a group shares the evidence and disposition shown. Modified and partial requirements retain only their approved scope. V3 supersedes the old no-discounts and five-section boundaries.

| BR numbers | Matrix rows | Implementation evidence | Scenarios | Limit and owner check |
| --- | --- | --- | --- | --- |
| 01 02 48 50 51 53 62 67 | 2–3 | ownership, rounds | 1–5, 9–10 | Check print and reset procedure |
| 03 04 13 32 33 35 41 58 64 | 4–5 | rounds, processing, catalog-review-postgres | 6–8 | Train whole-ticket actions and mandatory staff cancellation reason |
| 05 06 08 10 17 19 24 25 36 37 39 44 63 65 | 5, 15 | settlement, visit | 11–15, 18–19 | Reconcile unpaid, payment and closure at till |
| 16 22 | 15–19 | settlement, loyalty | 14–15 | V3 permits a single benefit and full reversal. No resettlement |
| 18 20 40 43 45 46 | 3, 6–7 | checkout-recovery, guest, barriers | 16–17, 20 | Check fresh party, interrupted order and storage availability |
| 26 29 30 31 54 55 56 57 70 | 8–9 | admin-foundations, operations, commands | 9–15 | Club extends navigation. Verify session and ordering switch |
| 42 69 | 26 | realtime, outbox | 21 | Confirm fallback and service alerts |
| 59 60 61 68 71 72 73 74 | 28–30 | schema, HTTPS, monitoring, build | 22 | Verify hosting, rollout, restore and physical acceptance |

Latest evidence for these groups is C3 schema, recovery and visits with the C2 browser and PostgreSQL suites retained where unaffected. BR 07, 09, 11, 12, 14, 15, 21, 23, 27, 28, 34, 38, 47, 49, 52, 66 remain deferred under the original register and are excluded from pass claims. Scenario 22 retains hosted and physical conditions.

## 5. Commercial capabilities

Stamps may remain off indefinitely. An enabled offer requires a positive goal, explicit validity and completion award. Started cycles preserve terms. Permanent ranks follow actual spend, with signed correction after reversal. No retroactive grants. Stamp, birthday, manual and campaign origins each support all five reward kinds. One unit can be protected with payable extras. Only one benefit applies to a bill. Hold replacement must preserve the old selection on failure. Staff can substitute directly or choose none.

Campaign publication freezes recipients. Send now queues work, and scheduling requires a running worker. Cancellation cannot retract accepted messages. Check exclusions before publication and again under the documented procedure. Consent is independent of membership. Review the [report dictionary](REPORTING.md) before comparing local cash periods, lifetime progression and campaign cohorts.

## 6. Architecture

Next.js App Router serves a single application. Server handlers validate requests and delegate to domain modules. PostgreSQL transactions lock authoritative state and preserve receipts, revisions and financial evidence. Realtime notifications trigger rereads. The UI and message transport cannot set order prices or financial truth. See [architecture](ARCHITECTURE.md) and [schema](DATABASE.md).

## 7. Authentication and privacy

QR entry supplies context. First checkout establishes device ownership. Member OTP, administrator credentials, tracking receipts and maintenance authorization remain separate. Session generation protects overlapping logout and replacement. Member edits are restricted to the signed-in member’s name and phone, with stale revisions refused. Only staff can correct birthdays. The account view contains closed purchase snapshots, no live table details or private notes. Profile and history responses are private and non-cacheable. See [C3 security evidence](SECURITY_ACCEPTANCE.md).

## 8. Financial integrity

| Fixture | Gate | Gross | Discount | Tender | Payments |
| --- | --- | --- | --- | --- | --- |
| Guest | guest | 23200 | 0 | 23200 | 1 |
| Automatic association | automatic | 23200 | 0 | 23200 | 1 |
| Cashier association | cashier | 23200 | 0 | 23200 | 1 |
| Birthday dish | race | 23200 | 6800 | 16400 | 1 |
| Cashier percentage | direct | 23200 | 3480 | 19720 | 1 |
| Round-two tea | later | 23200 | 4200 | 19000 | 1 |
| Oversized voucher | barriers | 23200 | 23200 | 0 | 0 |
| Explicit no benefit | remove | 23200 | 0 | 23200 | 1 |

PostgreSQL and browser checks cover exact command replay, changed-payload refusal, one receipt and assignment release, successor isolation and full compensation. Unpaid closure retains a reason and debt. A zero-tender discount creates no payment. Compare historical amounts with reversal records, never overwrite prior collections.

The M09-B ledger reconciles as 86,200 collected + 10,400 discounted + 8,400 unpaid = 105,000 closed gross. Add 84,000 open for 189,000 total. These are workload totals, not another single-visit fixture.

## 9. Dependency and security dispositions

The [C1 advisory table](SECURITY_ACCEPTANCE.md#advisory-decisions) provides each installed version, chain, scope, range and upstream reference. C3 checked the seven published CVE Program records against registry releases and the installed tree. Some GitHub advisory pages were unavailable. No justified compatible update surfaced. Lockfile unchanged, SHA-256 `9084B5692CC002DEEA23428A2573FF86BEB83027CBC2417946E52CAF00391E5C`.

| Finding | Current disposition and action |
| --- | --- |
| [160213](https://github.com/advisories/GHSA-82jh-m6hf-gf79) | Direct development tsx 4.23.16 retains the C1 correction. Keep the minimum. |
| [142201](https://github.com/advisories/GHSA-rwhc-7ccg-62mq) | pg and type definitions resolve pg-protocol 1.16.1. Latest still affected. Restrict runtime startup parameters to trusted configuration. Recheck pg before launch. |
| [119025](https://github.com/advisories/GHSA-jgwm-4pmq-r4w4) | Development open 8.4.2 through shadcn and dotenvx 1.x. Even shadcn 4.24.1 selects 1.x. Sibling 11.0.4 does not replace it. Use trusted CLI input, await parent support. |
| [138148](https://github.com/advisories/GHSA-xf29-59h2-f9gj) | picomatch 2.3.2 in development and 4.0.7 in build tooling still affected. No compatible published fix seen. Trusted trees only, never authorize by glob. |
| [93690](https://www.cve.org/CVERecord?id=CVE-2026-93690) | ESLint → AJV → uri-js 4.4.1 normalization hang. Trusted schemas and bounded CI pending a fix. |
| [93751](https://www.cve.org/CVERecord?id=CVE-2026-93751) | Same development chain, incorrect decoding. Keep schemas controlled and recheck upstream. |
| [103387](https://www.cve.org/CVERecord?id=CVE-2026-103387) | Same development chain, mailto parsing exception. No compatible update identified. |
| [ESLint support](https://eslint.org/version-support/) | 9.39.5 is EOL. Next config and TypeScript parser accept 10 but installed react 7.37.5, jsx-a11y 6.10.2 and import 2.32.0 plugins cap peers at 9. Review a coordinated supported change. esbuild 0.28.2 postinstall stays blocked. |

Both audits returned zero. Six distinct CVEs across seven residual rows still need owner disposition. Historical GitLab d021dc6 evidence was 48 Semgrep observations (8 High, 39 Medium, 1 Low), one synthetic secret and zero mandatory blockers. Earlier Advanced SAST had 15 and dependency scanning eight. Current comparison unavailable. [Reviewed exceptions](SECURITY_ACCEPTANCE.md#existing-findings-and-exceptions) retain seven browser/test false positives, one constrained Ably request, exact synthetic placeholders and strict version, severity and source checks. CI uses credential-free build values and read-only contents. Private artifact exclusions retained. No historical secret scan.

## 10. Migration inventory

| Immutable migration directory | SQL SHA-256 |
| --- | --- |
| `20261218191950_commercial_baseline` | `87A7BFC0F5CF23D5233E3C4D8F096F3F5DCEABFEAD90EC9B84C7D10B96AAC9BC` |
| `20261224204816_member_foundation` | `A3095366B5C6ECE3D1CA78FBA329EEA28477D4B36127C8C4296D55C74163FA46` |
| `20261225092600_visit_members` | `2DDD9E583B741AE2817B83A1497F116A36DE37BD6F4D127B8C419A501403D0A4` |
| `20261225184611_settlement_loyalty` | `8BDC4A090707B9FAE3836F0D3DA9C33DC0CB4B05EC60ACB7C2C7C0753113D8AB` |
| `20261226103822_rewards` | `6308B28072C7DF631C3E1AFC63AF61304739D6510D6ACAE69AF86895C9A402E5` |
| `20261226104952_reward_targets` | `B66F840675738A63CB80D4084B90A67CBDC3DE99AD4B98DFEF495A45E6242185` |
| `20261226153705_club_administration` | `6639605383644ECD37B6A470715D89D12B043A958FB4DD16ACFA53C544987964` |
| `20261226210212_communications` | `EB4182E63B0755A8983FFF837937B658D9A0AF2FAB49EA3B72B93C0ABB1A5A5E` |

All eight match C2 byte for byte. No new migrations. Rehearse the guarded command against verified empty public schema or compatible ledger only. Never apply the commercial baseline over a historical database.

## 11. Operational evidence

Retain the [M09-B final rehearsal](OPERATIONAL_READINESS.md#final-corrective-rehearsal) through `a9baf11`. Thirty tables, 80 customer and five staff browser contexts, 900.996 measured seconds, 20 overlapping order submissions and ten payment races. All 7,050 requests completed including setup. Worst observed warm p95 was 57 ms read and 93 ms write with zero reconciliation discrepancies.

Git comparison through C2 showed only the development tsx correction in package versions since M09-B. C3 changes member contact and purchase presentation, a new on-demand endpoint, shared contact validation and a monitoring route label. The sustained mix calls session and wallet, not the new endpoint or registration. Checkout, settlement, schema, load runner and runtime dependency versions remain unchanged. No repeat sustained run or performance claim for the new account endpoint. Fresh production recovery checks cover restart and database interruption. Nine sparse groups had fewer than 20 warm observations. The earlier isolated 615 ms tracking wave, hosted latency and real devices remain open.

## 12. Recovery and rollback

Follow the [incident card](../DEPLOYMENT_AND_RUNBOOK.md#m09-b-service-incident-card). Pause intake and workers on duplicate receipts, inconsistent balances, cross-party data or uncertain writes. Preserve the device, exact request, receipt and ledger. Check existing results before retry. Never recollect blindly or automatically resend an uncertain OTP. Use polling during realtime interruption.

Record the deployed SHA and last known compatible bundle. Verify ledger compatibility before reverting code. Preserve data and roll forward when versions diverge. Restore a verified backup into an isolated target under owner control, compare migration hashes, counts, settlement and payment totals, outstanding bills, loyalty and media references. Resume only with explicit approval after reconciliation. Local restart evidence is not hosted restore evidence.

## 13. Known limitations

Provider accounts, production configuration, external delivery, hosted recovery, physical acceptance and current GitLab reports are unverified. Customer purchase history uses offset pages that may shift on a concurrent close. Existing smooth-scroll browser warnings remain. D5 editing remains excluded. Historical scanning needs separate explicit authorization. No provider or commercial policy changed.

## 14. Commercial hosting

Public documentation describes available plans. Only previously documented account observations are used. No infrastructure was provisioned. No continuing zero-cost commercial guarantee is established.

| Service | Technical basis | Commercial status | Owner action and potential cost |
| --- | --- | --- | --- |
| Vercel | [Hobby](https://vercel.com/docs/plans/hobby) includes 1M invocations. [Cron](https://vercel.com/docs/cron-jobs/usage-and-pricing) is daily with hour-level precision. | Last documented team was Hobby. [Terms](https://vercel.com/legal/terms) restrict use to personal or non-commercial activity. Restaurant launch blocked. | Confirm eligible plan, spend limit and worker scheduling. Commercial plan and usage can cost money. |
| Neon | [Free](https://neon.com/pricing) per project includes 100 CU-hours/month, 1 GB database storage and 5 GB egress. | Plan, production rights, history, region and backups unverified. Free allocation does not assure continuous service. | Confirm terms, recovery window and caps. Constant 0.25 CU × 24 × 30 = 180 CU-hours before bursts. Illustrative only. Compute, storage and transfer can cost money. |
| Ably | [Free](https://ably.com/docs/platform/pricing) covers 500 monthly active users, [limits](https://ably.com/docs/platform/pricing/limits) include 500 simultaneous clients. | Positioned for evaluation. No current account entitlement, commercial approval or SLA established. | Check production rights, usage metrics and charges before enabling. Preserve polling. |
| Gmail | [Personal limits](https://support.google.com/mail/answer/22839?hl=en) can interrupt above 500 daily sends. Application budgets are 400 OTP, 50 welcome and 40 other, including at most 25 bulk. | Account type and authorization unknown. Verify [sender rules](https://support.google.com/a/answer/81126), app passwords and recipient permission. | Keep marketing off. Sender account or greater volume may require paid service. Fixed windows cannot guarantee provider acceptance. |
| Media | Private S3-compatible object storage. Provider and free entitlement unidentified. | No verified commercial rights or free quota. Do not infer AWS hosting from variable names. | Identify vendor and contract. Price storage, reads, writes, cleanup and transfer. Verify private policy and backup. |
| Sentry | Optional [Developer allowance](https://sentry.io/pricing/) lists 5,000 errors. | No current plan, commercial entitlement or data processing approval verified. | Review retention, privacy and budget. Additional volume or team access may cost money. Keep off until approved. |
| GitHub Actions | [Billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) distinguishes public standard runners from private usage. Free private allowance lists 500 MB artifact storage and a monthly compute credit. | Observed GitHub workflow. Current billing terms, available balance and repository-specific limits unverified. | Check billing and spending limits. Extra compute, artifacts and premium runners can incur charges. CI does not confer restaurant hosting rights. |

## 15. Production configuration checklist

Use the [environment register](../ENVIRONMENT.md) and [runbook](../DEPLOYMENT_AND_RUNBOOK.md) for validation and rollback. Keep private values in protected server configuration. Never expose secrets with NEXT_PUBLIC. Separate production, Preview, CI and local fixtures. Verify settings in the correct target without publishing values.

| Setting | Required scope | Format or default | Secret | Effect and verification |
| --- | --- | --- | --- | --- |
| Node, NODE_ENV | Build and server, required | 26.x, production | No | Match CI engine and verify secure production responses |
| DATABASE_DRIVER | Server and CLI, required choice | neon default or postgres | No | Select one driver. Test readiness and transaction rollback |
| DATABASE_URL | Migration CLI or postgres runtime | Direct PostgreSQL URI | Yes | Verify database and branch before guarded migration |
| DATABASE_URL_POOLED | Neon runtime and admin | Pooler URI for same database, absent with postgres | Yes | Check target parity and authenticated health |
| Administrator | Initial installation | Interactive npm run admin:password | Yes | Confirm first login, expiry, logout and revocation. Never bootstrap via public route |
| SITE_URL | Production and QR | Canonical HTTPS origin | No | Check metadata, public URL and printed destinations |
| TRUSTED_INGRESS_MODE | Production | vercel, cloudflare or proxy-overwrite | No | Require trusted edge overwrite and no direct bypass |
| TRUSTED_CLIENT_IP_HEADER | Production | x-real-ip, cf-connecting-ip or overwritten header respectively | No | Verify client identity with HTTPS ingress procedure |
| TRUSTED_ADDITIONAL_ORIGINS | Optional production | Exact comma-separated HTTPS origins | No | Leave empty unless reviewed. Reject foreign mutations |
| SECURITY_HEADERS_CSP_MODE | Optional production | report-only default or enforce | No | Review reports before enforcing. Verify header and resource loading |
| Session cookies | Production required | Secure, HttpOnly, SameSite=Lax and correct scope | Values private | Check HTTPS, independent roles, private no-store and logout |
| TABLE_QR_RECOVERY_KEY / ORDER_TRACKING_RECOVERY_KEY | Ordering server | Two distinct stable padded Base64 keys, 32 bytes each | Yes | Confirm recoverable QR and exact retry after restart |
| DB_READINESS_SECRET | Protected readiness | 64 lowercase hexadecimal characters | Yes | Verify authorized readiness separately from public liveness |
| MEMBER_OTP_KEY | Member server | Independent stable padded Base64, 32 bytes | Yes | Verify expiry, challenge replacement and login in isolation |
| GMAIL_USER / EMAIL_FROM_NAME | Gmail production | Sender mailbox and display name of 1–100 characters | Mailbox private | Check From identity and branding before approved delivery |
| GMAIL_APP_PASSWORD | Gmail production | Dedicated 16-character app password | Yes | Check account eligibility. Keep out of Preview and builds |
| CLUB_SMTP_CAPTURE_PORT | Local development and tests only | Loopback port 1024–65535 | No | Remove in production. Verify captured OTP without Gmail |
| CRON_SECRET | Protected maintenance | 32 random bytes as base64url | Yes | Check denial, Preview guard and independent worker cadence |
| CLICKMENU_ASSOCIATION_ENABLED | Optional production server | Unset or 1 with active policy and all ranks | No | Explicit approval before linking. Test guest and masked cashier paths |
| CLUB_NOTIFICATIONS / CLUB_MARKETING | Optional production worker | Unset by default. enabled and approved respectively | No | Marketing requires notifications too. Check exclusions, quota and consent decision first |
| REALTIME_ENABLED | Optional build and runtime | Exact true or off | No | Verify CSP, grants, reconnect and polling |
| ABLY_API_KEY / ABLY_CHANNEL_NAMESPACE | Realtime server | App key with secret and separate 1–48 lowercase letter, digit or hyphen namespace | Key only | Verify isolation and no customer payload |
| AWS_ENDPOINT_URL_S3 / AWS_REGION / S3_BUCKET | Private media | Approved S3 endpoint, region and private bucket name | Configuration private | Check destination, access policy, upload and cleanup |
| AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY | Media server | Scoped storage key pair | Yes | Check least privilege and preservation of historical objects |
| SENTRY_ENABLED / SENTRY_DSN | Optional monitoring | Exact true and validated public HTTPS ingestion DSN | No | Check normalized routes, deduplication and privacy before enabling |
| SENTRY_UPLOAD_SOURCEMAPS / SENTRY_ORG / SENTRY_PROJECT | Optional protected build | Exact true and project slugs | No | Check release SHA and absence of public maps |
| SENTRY_AUTH_TOKEN | Upload build only | Scoped provider token | Yes | Exclude from runtime, PR builds and Preview |
| VERCEL_ENV / VERCEL_URL / VERCEL_GIT_COMMIT_SHA | Provider metadata | Target, generated hostname and 40-character commit | No | Confirm target separation and actual deployment revision. Do not spoof production |

Leave test flags, capture ports, synthetic keys and test database overrides out of hosted environments. Check provider-generated runtime variables rather than copying them. Never enable worker scheduling merely by setting the bearer. Image cleanup and communications are separate invocations.

## 16. Physical acceptance checklist

- [ ] Check installed menu, card, history and contact edits on actual iOS, Android, tablet and service desktop. Verify RTL, zoom, software keyboard, reduced motion and assistive navigation.
- [ ] Scan printed membership and table QRs in real lighting. Confirm distinct destinations, legible contrast and correct physical table.
- [ ] Rehearse with two phones plus staff. Check first checkout, viewer privacy, lost response, extra round, cancellation, bill, payment, previous receipt and clean successor.
- [ ] Demonstrate password recovery, session expiry, blocked sender, network loss and exact retry. Record date, reviewer, device and outcome without personal data.

## 17. Restaurant installation and onboarding

For a separately approved installation, use this checklist with the [deployment runbook](../DEPLOYMENT_AND_RUNBOOK.md). Keep ordering and delivery off during setup.

1. Record restaurant owner, approved host, support contact, installation revision, budget and recovery target. Verify direct and pooled database identity, backup and migration ledger. Only then use guarded `npm run db:migrate` and interactive `npm run admin:password`.
2. Confirm name, logo, brand colors, public URL, contacts, Africa/Tunis or approved zone, EN/FR/AR translations and currency. Verify saved customer view and opening settings.
3. Enter categories, dishes, photos, options, extras, availability and prices. Save, perform a fresh price review and compare totals with the printed menu.
4. Create the table register, print from saved settings and match every QR to the table. Keep the permanent Club QR separate.
5. Confirm admin access and revocation. Configure membership identity and tier thresholds. Choose no stamps or an explicit goal, validity and completion award. Review birthday windows, all reward terms, extras and expiry. Keep D5 unchanged.
6. Verify sender and localized templates in capture, exclusion records and campaign shutdown. Leave real senders, schedules and marketing disabled pending authorization.
7. Rehearse opening, kitchen handoff, masked association, tier or reward selection, no benefit, cash/card settlement, zero tender, unpaid evidence, reversal and restart. Reconcile History and till.
8. Record owner, staff lead, date, approved SHA, backup reference, unresolved conditions and signed go/no-go. Stop if any required condition is missing.

## 18. Launch day

- [ ] Confirm signed eligibility, approved release and passing checks for the exact SHA. Verify backup, readiness, origin, private responses and recovery contact.
- [ ] Confirm menu, fresh price review, opening state, QR map, staff login and payment procedure. Review incident stop criteria.
- [ ] Owner separately authorizes each activation. Confirm first service end to end and compare first closure with till. Keep optional services disabled unless individually approved.

## 19. Post-launch monitoring

At opening, first payment and shift close check readiness, pending orders, receipt duplication, unresolved debt and totals by tender. Check delayed outbox work, polling, uncertain mail and quota consumption. Review storage, database and runner usage against owner limits. Record normalized diagnostics only. Escalate any privacy or financial mismatch immediately using section 12.

## 20. Ordered owner decisions

1. Review completed Actions, preview and reviewer findings at the draft head. Accept or return changes. Only the owner may merge.
2. Prove commercial eligibility and approve the cost ceiling for host and dependent services. Keep sales off Hobby.
3. Review residual CVEs, unsupported ESLint, blocked scripts and scanner limitations. Decide separately about GitLab restoration and historical scanning.
4. Verify actual configuration, backups, isolated hosted restore and rollback. Confirm sender permission, recipient exclusions and worker cadence before communication activation.
5. Complete restaurant setup, physical and financial rehearsal. Record sign-off. D5 remains separate and is not needed for existing-tier operation.
6. Authorize production and optional capabilities explicitly. No automatic launch follows a merge.

## 21. Verification and decision

Fresh on `c2ca9934abca12419f630f9bcb9af3a12ef03a98` with Node 26.13.1 and npm 12.2.3, Docker 29.10.2, initially 72.31 GB free. Clean install, dependency tree, TypeScript, ESLint, 731 unit cases, 75 overlapping focused cases, two HTTPS checks, production build, private map check and full and production audits passed. Outdated reported 19 direct entries (exit 1), not a compatible-fix list.

Fresh on application revision `b3b0dbc1c82bac18269408217c4d0d3a676cf8e2` before the monitoring label and request digest updates. Disposable PostgreSQL 17 schema, drift, loopback mail, seven association races, twenty reward combinations, settlement, reversal and campaign checks passed. Five smoke and one app health case passed. Browser evidence includes Club and admin, campaigns and analytics, guest, automatic, cashier, registration, birthday, voucher interruption, direct percentage, later tea, removal, commercial and recovery journeys. Earlier red runs and their fixes are in [security acceptance](SECURITY_ACCEPTANCE.md). The first schema run inherited build ingress configuration and failed at localhost ownership. A separate process without build settings passed before and after the portal correction. Linux interactive admin CLI skipped on Windows.

Retained C2 evidence for unchanged checkout fixtures and V2 paths includes 549 checkout cases, 84 cross-engine workflows, tracking 34, transactions 5, dine-in 37, catalog 10 and image lifecycle 14 assertions. The fixture’s Club setting screen is staff QR configuration, distinct from the changed member portal. No fresh claim for these suites. The interactive portal was exercised separately. C3 reviewed all 30 matrix references. Evidence and deployment scope remain separate.

**Decision** — submit for review. Do not serve paying customers or activate production until section 20 is signed off.
