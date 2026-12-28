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
