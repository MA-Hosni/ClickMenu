# M09-C3 review of 18699d5

Two Club request sources changed. [C3 rationale](v3/SECURITY_ACCEPTANCE.md) records the exact fingerprint updates and unchanged enforcement. [Release gates](v3/RELEASE_READINESS.md) include the remaining upstream risks. No current GitLab scan.

# M09-C2 contract review of 5ccbdc3

PR #104 merged C1 at `5ccbdc3da527f19dfbdd028be861070b8287a6ee`. The [C2 evidence](v3/SECURITY_ACCEPTANCE.md#responsibility-matrix) adds coverage for session separation, private responses and maintenance admission. It leaves the C1 advisory decisions, synthetic exceptions and request digests unchanged. GitLab remains suspended. No new scanner comparison or historical scan was performed.

# M09-C1 review of bd56daf

The [C1 assessment](v3/SECURITY_ACCEPTANCE.md) supersedes earlier dependency status. The eight reviewed request digests still match. The checker now rejects non-string versions and changed severity on both early CI placeholders. The last available M09-B scan covered d021dc6 only. No current GitLab comparison is available.

# M09-B historical build example

[Pipeline 3253220799](https://gitlab.com/clickmenu-group/ClickMenu/-/pipelines/3253220799) scanned two commits from merge base `7a35b4f` through `6d0f031`. Semgrep reported 47 findings and zero blockers. [Secrets job 19343586233](https://gitlab.com/clickmenu-group/ClickMenu/-/jobs/19343586233) found one Critical Password in URL. [Enforcement](https://gitlab.com/clickmenu-group/ClickMenu/-/jobs/19343586234) correctly failed under the old policy. Duo's malformed URL diagnosis came from redaction. The committed source and private extract agree on a synthetic loopback build value. The extract SHA-256 matches the previously verified CI examples in b367246. No actual credential was identified.

The [build procedure](v3/OPERATIONAL_READINESS.md#reproduction-and-verification) now uses credential-free local PostgreSQL and clears the pooled URL. As the original commit remains in the incremental range, the [checker](../scripts/security-reports.mjs) counts the verified match only at `6d0f0319b4aa4d6004b07e637973442ef75e9e25`, `docs/v3/OPERATIONAL_READINESS.md` line 215, with its original ID, severity, rule type, rule and exact extract digest. Local replay of the two original reports changed secret blockers from one to zero. [Negative tests](../tests/security-reports.test.mjs) block changed locations, contents and metadata. The two earlier exceptions remain. Ranges and mandatory jobs are unchanged. Check the new artifacts and enforcement before acceptance.

# M07 review of b9c471a

The [GitLab MR comparison](https://gitlab.com/clickmenu-group/ClickMenu/-/merge_requests/99/reports/security-scan) adds three Medium findings. Both Semgrep reports contain the same 48 IDs and severities. In features/communications/campaign.ts the control character class at line 31 scans at most 4,000 characters. The anchored local minute pattern at line 78 has only fixed widths. Neither permits variable nested backtracking. The selector in tests/e2e/campaigns.mjs:161 interpolated only constant EN, FR and AR codes. It now uses literal patterns. All three are false positives for denial of service.

Advanced SAST (15) and dependency scanning (eight, two High and six Medium) match prior downloaded IDs and severities. High findings remain on uri-js 4.4.1 and open 8.4.2. Both secret jobs reported zero. Mandatory enforcement replay passed both pipelines with zero blockers. No exceptions changed.

# M06 review of 4a6527b

[MR pipeline 3250091928](https://gitlab.com/clickmenu-group/ClickMenu/-/pipelines/3250091928) and [branch pipeline 3250091172](https://gitlab.com/clickmenu-group/ClickMenu/-/pipelines/3250091172) produced the same 45 Semgrep IDs (8 High, 36 Medium, 1 Low). Both ran 177 rules on 461 files with no reported rule timeouts. Both repository secret scans and the inherited secret scan returned zero findings.

Both gates correctly blocked 7b50133 after the Club fixture changed. The request at tests/e2e/club.mjs line 18 still runs inside Playwright page.evaluate on the isolated loopback application. Callers supply only fixed relative Club routes. The new administration branch runs after session verification and imports a fixed test module. Retain the false positive classification. Renew only the normalized file digest for that exact rule, severity, finding ID and line. Replaying both private report pairs reproduced the block before renewal and passed after it. The local regression now checks every reviewed source.

The shifted Club QR match 19cd885 retains the generated geometry control of a435845. Two additional Medium matches are false positives. c62af0a checks a single control character class after a length bound in the Club terms validator. 0ac5c09 constructs a test selector from six fixed numeric caps. Advanced SAST reported 13 Medium and 2 Low rows in the same categories reviewed below, including public URL fragment comparisons and fixed-width generation checks. The seven dependency rows match the package versions and advisories recorded below. Both High rows remain development tooling risks. Keep the documented controls and track upstream fixes.

# Security review of 9015d9e

[MR pipeline 3249115879](https://gitlab.com/clickmenu-group/ClickMenu/-/pipelines/3249115879), Semgrep job 19321899644, 8 High, 27 Medium, 1 Low. Confidence absent throughout. IDs are unique report prefixes. FP means a false positive based on the input or execution boundary. M means an effective mitigation is already in place. Retain the controls and re-review changes. Evidence names identify regression paths or source inspections, not a claim that a suite proves absence of vulnerabilities.

| ID | Severity | Semgrep rule | Baseline location | Decision | Reason and evidence |
|---|---|---|---|---|---|
| 17f8ed4 | Medium | nodejs_scan.javascript-dos-rule-regex_dos | `app/api/dine-in/orders/route.ts:10` | FP | Order admission checks a fixed 64-character claim. Fixed repetition. Dine-in integration. |
| a435845 | Medium | eslint.react-dangerouslysetinnerhtml | `components/admin/club/ClubSettings.tsx:174` | M | Club QR markup is generated locally from modules, never interpolated HTML. QR geometry regression and Club E2E. |
| c70ff5c | High | nodejs_scan.javascript-ssrf-rule-node_ssrf | `components/admin/history/reads.ts:14` | FP | History hook runs in browser. Sessions and Detail compose relative admin routes with encoded fields. Accounting E2E. |
| 243f37c | Medium | eslint.react-dangerouslysetinnerhtml | `components/admin/tables/TablesPage.tsx:127` | M | Selected table preview uses URL-keyed generated QR geometry. QR regression and table journey. |
| 4f0357e | Medium | eslint.react-dangerouslysetinnerhtml | `components/admin/tables/TablesPage.tsx:283` | M | Print renders the same URL-keyed geometry as 243f37c. Same QR regression. |
| 3810428 | High | nodejs_scan.javascript-ssrf-rule-node_ssrf | `components/customer/club/api.ts:20` | FP | Club browser client uses a fixed action map beneath a literal relative prefix. Club E2E. |
| 19e0410 | Medium | nodejs_scan.javascript-dos-rule-regex_dos | `features/admin/i18n/admin-copy.ts:1590` | FP | Server error localization uses four constant anchored phrases. Admin copy tests and literal review. |
| 61c27e1 | High | nodejs_scan.javascript-ssrf-rule-node_ssrf | `features/admin/settlement-recovery.ts:8` | M | Browser zero-close read encodes the visit into a fixed relative query. Mocked zero-close tests. |
| fbdf396 | Medium | nodejs_scan.javascript-dos-rule-regex_dos | `features/catalog/catalog-validation.ts:33` | M | Catalog text length is checked before a single control-character class. Catalog integration. |
| c0dcf2c | Medium | nodejs_scan.javascript-dos-rule-regex_dos | `features/catalog/images/image-storage.ts:154` | M | Read requires exactly 32 lowercase hexadecimal characters. Image lifecycle. |
| 669e620 | Medium | nodejs_scan.javascript-dos-rule-regex_dos | `features/orders/order-detail.ts:108` | FP | Order detail validates fixed-width UUID groups. Order detail tests. |
| 200d722 | Medium | nodejs_scan.javascript-dos-rule-regex_dos | `features/orders/order-detail.ts:109` | FP | Stored timestamp checked by disjoint zero and positive decimal alternatives. Linear digit scan. Order detail tests. |
| e662413 | Medium | nodejs_scan.javascript-dos-rule-regex_dos | `features/orders/order-domain.ts:293` | FP | QR hash check uses fixed 64-character repetition. Order tests. |
| c649d8a | Medium | nodejs_scan.javascript-dos-rule-regex_dos | `features/orders/order-domain.ts:295` | FP | Label check uses one control-character class. Order tests. |
| 0f25166 | Medium | nodejs_scan.javascript-dos-rule-regex_dos | `features/orders/order-list.ts:161` | M | Cursor length capped before a linear base64url alphabet check. Pagination tests. |
| bc35c58 | High | nodejs_scan.javascript-ssrf-rule-node_ssrf | `features/realtime/ably.ts:58` | M | Only server publisher here. Literal HTTPS Ably authority, validated namespace, encoded channel, redirects rejected. Mocked realtime tests. |
| 5da102c | Medium | nodejs_scan.javascript-crypto-rule-node_insecure_random_generator | `features/realtime/reconcile.ts:45` | FP | Backoff jitter only. No credential generation. Realtime tests. |
| 152f6ab | Medium | nodejs_scan.javascript-crypto-rule-node_insecure_random_generator | `features/realtime/staff-client.ts:35` | FP | Reconnect scheduling jitter only. No security decision. Realtime tests. |
| e3776bc | Medium | nodejs_scan.javascript-dos-rule-regex_dos | `features/storefront/customer-polling.ts:8` | FP | Retry header trim and single decimal run. No nested repetition. Polling tests. |
| 04853c3 | Medium | nodejs_scan.javascript-dos-rule-regex_dos | `features/tables/table-operations.ts:115` | M | QR recovery checks a single alphabet and canonical length and round trip. Table ownership tests. |
| b29fd7b | High | nodejs_scan.javascript-ssrf-rule-node_ssrf | `features/tables/useTableManagement.ts:207` | FP | Browser table mutation uses a fixed relative prefix and encoded table ID. Table lifecycle. |
| 0c53b10 | Medium | nodejs_scan.javascript-dos-rule-regex_dos | `lib/monitoring/report.ts:19` | FP | Monitoring digest uses anchored literal alternatives. Privacy tests. |
| a45b533 | Medium | nodejs_scan.javascript-dos-rule-regex_dos | `lib/monitoring/report.ts:21` | FP | Transport classification uses fixed anchored messages and optional punctuation. Privacy tests. |
| 157e7b6 | Medium | eslint.detect-non-literal-fs-filename | `scripts/admin-password.mjs:14` | M | Local CLI loader receives the Node-resolved path from static module imports. Linux bootstrap. |
| 45eece7 | Medium | eslint.detect-possible-timing-attacks | `scripts/admin-password.mjs:71` | FP | Local operator confirms newly entered text twice. No stored credential oracle. Linux bootstrap. |
| 2c290b7 | Medium | nodejs_scan.javascript-crypto-rule-node_timing_attack | `scripts/admin-password.mjs:71` | FP | Same comparison as 45eece7 under another rule. Same bootstrap. |
| 10db0f2 | Medium | eslint.detect-non-literal-regexp | `tests/browser/resilience.mjs:339` | FP | Three fixed localized labels generate the test assertion. Checkout resilience. |
| 0dc10b9 | Low | eslint.detect-non-literal-require | `tests/components/empty-checkout.test.mjs:14` | FP | Local require resolves the literal Modal module path. Empty checkout SSR test. |
| 7b50133 | High | nodejs_scan.javascript-ssrf-rule-node_ssrf | `tests/e2e/club.mjs:18` | FP | Browser evaluation calls relative Club routes in a local fixture. Club E2E. |
| b10ce53 | High | nodejs_scan.javascript-ssrf-rule-node_ssrf | `tests/e2e/owner.mjs:153` | FP | Owner harness uses internally bound loopback HTTP or HTTPS and fixture routes with redirects rejected. Reviewed owner and owner-https. |
| 5568c2f | Medium | eslint.detect-non-literal-regexp | `tests/features/orders/tracking-token-recovery.test.mjs:241` | FP | Field selectors are three fixed schema names. Tracking recovery tests. |
| 84a85a8 | Medium | eslint.detect-non-literal-regexp | `tests/features/orders/tracking-token-recovery.test.mjs:243` | FP | Expression from a checked-in migration is the subject of canonical encoding tests. No runtime input. Tracking recovery tests. |
| 2e63db2 | Medium | eslint.detect-non-literal-regexp | `tests/features/orders/tracking-token-recovery.test.mjs:267` | FP | Column and type pairs are literal schema expectations. Tracking recovery tests. |
| 30773c3 | Medium | eslint.detect-non-literal-regexp | `tests/integration/catalog-review-postgres.mjs:51` | FP | Constraint names supplied by fixed negative test cases. Catalog review integration. |
| a04e7c9 | High | nodejs_scan.javascript-ssrf-rule-node_ssrf | `tests/integration/club.mjs:255` | FP | Page evaluation uses a relative Club prefix with Playwright interception. Membership integration. |
| a775947 | Medium | eslint.detect-non-literal-fs-filename | `tests/support/register-types.mjs:8` | M | Test TypeScript loader reads module-resolved filenames from local imports. Unit suite. |

All 36 rows are accounted for. Two rules describe the single password confirmation and two render paths share the table QR generator. No corrected application defect is being counted twice. Only the eight exact High observations qualify for the [review check](../scripts/reviewed-requests.json).

## Supplemental trial evidence

Advanced SAST job 19321899642 reported full analysis, 275 files and 15 rows (13 distinct IDs). Three QR rows, the two jitter rows and the CLI confirmation match the controls above. Five timing rows at Club.tsx lines 201, 300 and 301 compare public navigation fragments, including repeated traces for two IDs. Three Club generation checks use an anchored 43-character alphabet. Table rotation checks a fixed UUID. None compares a stored secret or uses variable nested repetition.

Dependency job 19321899641 generated 808 CycloneDX components from package-lock.json. Its 20 rows differ from the npm advisory feed. Thirteen refer to the transitive development transport undici 7.30.2. Patch to 7.30.5 within all parent ranges. Keep the following seven rows open pending supported fixes. No severity changes or dismissals.

| Library | Rows | Scope and follow-up |
|---|---:|---|
| uri-js 4.4.1 | 3 | ESLint via AJV, development. No fix listed. |
| open 8.4.2 | 1 | dotenvx via shadcn, development. Parent requires 8.x. Fixed 11.x is outside that range. Review a supported parent upgrade. |
| pg-protocol 1.16.1 | 1 | Runtime PostgreSQL driver. No fix listed. Track upstream before release. |
| picomatch 2.3.2 and 4.0.7 | 2 | Build tooling and transitive runtime tree. No fix listed. |

The baseline MR showed 16 license categories, source branch only. Check distribution obligations against shipped packages and versions. Keep attribution, license and notice files. Review libvips LGPL, MPL tooling, CC-BY data and FSL terms separately with the owner. This inventory does not certify compliance.

### Remaining advisories at 2b773e8

[Dependency report job](https://gitlab.com/clickmenu-group/ClickMenu/-/jobs/19322578822), 26 December 2026. All seven entries are transitive. Checked CVE records, upstream issues, npm release metadata and `npm ls uri-js open pg-protocol picomatch --all`. Keep these open until supported upgrades are verified. Reassess on dependency or trust-boundary changes.

| Advisory | Installed path and affected versions | Disposition |
|---|---|---|
| [CVE-2026-142201](https://www.cve.org/CVERecord?id=CVE-2026-142201) Medium | Runtime pg 8.23.1 → pg-protocol 1.16.1, through 1.16.1. Also @types/pg. | Startup parameters originate in trusted server configuration, never customer fields. Keep database endpoints and startup options operator-only. No patched release found. |
| [CVE-2026-119025](https://www.cve.org/CVERecord?id=CVE-2026-119025) High | Dev shadcn → dotenvx 1.75.1 → open 8.4.2, 7.2.0 to below 11 | Windows/WSL URL launcher. Use trusted CLI inputs only. [11.0.0](https://github.com/sindresorhus/open/releases/tag/v11.0.0) fixes it. The separate direct shadcn child is 11.0.4. Even shadcn 4.24.1 requires dotenvx 1.x whose latest requires open 8.x. Await compatible parent, avoid forcing 11. |
| [CVE-2026-138148](https://www.cve.org/CVERecord?id=CVE-2026-138148) Medium | Dev shadcn → fast-glob → micromatch → picomatch 2.3.2, through 4.0.7 | Glob matching can miss filenames. Use trusted trees and independent access controls. No patched 2.x found. |
| [CVE-2026-138148](https://www.cve.org/CVERecord?id=CVE-2026-138148) Medium | Sentry Next.js → Rollup CommonJS → picomatch 4.0.7, through 4.0.7. Also ESLint and dotenvx. | Production dependency tree, build use. No application authorization based on these globs. [Fix merged](https://github.com/micromatch/picomatch/pull/202), no patched npm release found. |
| [CVE-2026-93690](https://github.com/garycourt/uri-js/issues/105) High | Dev ESLint → AJV 6.15.0 → uri-js 4.4.1, through 4.4.1 | Path normalization can hang. Review lint schemas and config, retain bounded CI. |
| [CVE-2026-93751](https://github.com/garycourt/uri-js/issues/106) Medium | Same lint chain, through 4.4.1 | Incorrect decoding. No application URL or authorization decisions through this parser. |
| [CVE-2026-103387](https://github.com/garycourt/uri-js/issues/103) Medium | Same lint chain, CVE lists 4.4.0 and 4.4.1 | Mailto parsing exception. Independent of application SMTP. Keep lint inputs trusted. |

No patched uri-js version found. AJV 6.15.1 still requires uri-js, and ESLint 10.17.0 still selects AJV 6. Empty npm audits do not override this inventory.

## Coverage limits

The baseline tracked 1,548 files, including 437 JS/TS family files, one Python file and three YAML files. Semgrep reported 177 rules executed on 441 files. Matching counts do not establish per-file coverage. Five checks timed out across checkout recovery and dine-in integration. See [verification guidance](SECURITY.md). No application container or deployment IaC target was identified. GitLab dashboards and incremental comparisons need a default-branch baseline. The MR report alone does not show which issues are new.

## Follow-up at 6b27ac4

[Pipeline 3249212123](https://gitlab.com/clickmenu-group/ClickMenu/-/pipelines/3249212123) reported 43 Semgrep findings with no rule timeouts in the trace. All 36 above remained visible. Seven additional Medium findings in `tests/browser/checkout-recovery.spec.mjs` were false positives. Six `eslint.detect-non-literal-regexp` patterns use fixed fixture language and direction (708ac25, line 853), cart label (36f8947, 2758), dish (710e0ca, 2790), theme (7e9697b, 3049), repeated digit (20b72ef, 4889) or section (ec82441, 5872). The remaining `nodejs_scan.javascript-dos-rule-regex_dos` match (d4638f3, 9733) is a literal alternation of two storage keys without repetition. Retain the checkout tests. Reassess if inputs change. No new exceptions. Advanced SAST still reported 15 matches. The lockfile patch removed the 13 undici rows, leaving the seven dependency advisories above.

[One-time history scan](https://gitlab.com/clickmenu-group/ClickMenu/-/pipelines/3249216550) reported 273 commits scanned and 32 Critical matches. Private review found 31 synthetic URLs and one header-only test marker. The gate rejected 30 outside the two existing exact exceptions. Preserve the failed result and review future matches independently. No proof of exhaustive coverage of all refs.

## UX-03C2 corrective review

The [Stage 2 dependency review](v3/SECURITY_ACCEPTANCE.md#ux-03c2-corrective-review) supersedes the earlier UX-03C2 audit status. Fresh clean installation, full and production audits and npm ls passed. No exception changes. Recheck the scoped override on Sentry updates. No hosted Sentry test or GitLab scan was performed.
