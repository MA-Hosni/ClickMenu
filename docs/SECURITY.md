# Security verification

The [final local assessment](v3/RELEASE_READINESS.md) records C3 controls and unresolved upstream risks. The owner must review these before activation.

## Local authority checks

Use the [C2 matrix](v3/SECURITY_ACCEPTANCE.md#responsibility-matrix) before changing a session, private response or worker route. Exercise a live member and a separate staff context. Check the returned data and cache policy in addition to status. Use only local fixtures for dispatch and SMTP.

See [RC-01](v3/RC-01.md) for current dependency decisions. When present, scan messages must be an array with nonblank string levels and values. Invalid metadata blocks acceptance without printing message content. GitLab operations are suspended by the owner. The procedures below apply only after access and authorization return. Historical scanning requires separate approval.

Use the [GitLab runbook](GITLAB_CI.md) and [review register](SECURITY_REVIEW.md). Keep reports private. Share counts and redacted rule references only. Report suspected exposure privately to the owner for containment and credential rotation. Never test credentials, rewrite history or paste report excerpts into reviews.

## Full source and incremental checks

1. Verify both repositories with `npm run git:status`. In a clean checkout run `npm ci`, `node --test tests/security-reports.test.mjs`, `npm test`, `npm audit --omit=dev` and `npm audit`. Compare findings against the exact locked install with `npm ls --all`.
2. Check the pipeline SHA. Standard Semgrep scans supported checkout files. Inspect language counts, rule summary, timeouts, skipped targets and the actual JSON. Compare `git ls-files` for app, components, features, lib, db, scripts, tests and configuration. Media, fonts, documentation, SQL, styles and manifests are not equivalent to JS/TS rule coverage. Check npm manifests separately against the dependency inventory. The 30-second per-rule limit replaces the five-second default without excluding files.
3. Inspect the default GitLab profiles separately. Verify Advanced SAST full versus partial analysis in its log, and check the npm CycloneDX input path and component inventory. Inherited jobs can share filenames with standard reports. Never overwrite a required artifact. The local checker accepts an optional Advanced copy named gl-advanced-sast-report.json. The CI gate downloads only the two permanent reports. Inspect trial-only findings independently.
4. From a private temporary directory containing the reports, run `node "<checkout>/scripts/security-reports.mjs"`. Replace `<checkout>` with the absolute path to the matching revision. The checker accepts GitLab v15 Semgrep and secrets reports. Invalid inputs fail with redacted diagnostics. Check traces even if JSON reports no warnings. Analyzer logs can contain coverage limitations omitted by the report.
5. For an exceptional one-time history check select **Build → Pipelines → New pipeline**, select the exact feature branch, set **secret-scan** to **history** and run once. Check full fetch and history mode, actual scanned commit count, any exclusions and private findings. Do not persist this setting. MR pushes remain incremental. A history scan only covers commits the scanner actually receives.

## Review policy

For each acceptance candidate start the manual branch scan described in the GitLab runbook and match its SHA to the MR. Open **Build → Pipelines** and inspect the pipeline's **Security** tab and restricted artifacts. Use the MR comparison when available. Compare each analyzer's job log and report with the prior reviewed revision. Source-only counts can be deduplicated or lack a target baseline. Check the dependency inventory and license report separately. Review new or changed findings and their affected package paths before owner approval. Record a redacted disposition or hold release for unresolved material risk. A successful scanner job alone does not enforce a severity policy.

The repository job fetches only the standard Semgrep and secret detection artifacts via explicit needs. Inherited Advanced SAST, dependency scanning and profile secrets are manual review inputs. Their job names can change and both SAST jobs use the same output name, as do both secret jobs. Download each into its own private directory. Use step 3 for optional Advanced verification. Never substitute a profile report for a required one. If a profile disappears after trial expiry, record unavailable coverage, retain both required gates and run npm audits. Do not carry forward a previous clean result.

Unreviewed High and Critical SAST findings block regardless of confidence. The eight reviewed browser, fixture and publisher matches require Semgrep, the exact rule, severity, ID, path, line and LF-normalized file digest. Recheck callers, origin construction and redirects if behavior changes anywhere. Never refresh hashes automatically. The three historical synthetic matches require the reviewed commit, path, line, Critical severity, rule and extract fingerprint. The M09-B entry also requires its finding ID. Every other secret blocks. Keep all matches visible. Do not dismiss provider records in bulk.

The project profiles supply Advanced SAST, dependency analysis and an additional secret scan during the trial. A default-branch pipeline is required for authoritative project-wide comparisons and continuous inventory. After trial expiry retain quality, PostgreSQL, standard SAST, secret detection, the report gate and npm production audit. Verify the first post-trial graph. Do not enable paid usage. GitLab Duo review is separate from scans and depends on eligibility, credit limits and draft status.

## Membership notices

Publication records a durable upgrade intent with the exact highest qualification. The worker verifies event ownership, validity and current membership before using the saved language and recipient. Existing transport, budgets, retry and uncertain-delivery rules apply. A committed intent does not prove delivery. Keep local SMTP captures, recipient information, credentials and review recordings outside version control.

## UX-03C1 | Customer directory privacy

Use the authenticated Club POST body for customer selection and searches. Never add identity, filter text, member codes or profile links to the URL, browser history payload, persistent browser storage or logs. The directory needs a display email but omits phone, birthday, language and revision. Communication rows are limited to purpose, creation time, delivery state and attempt count. No message body, OTP value or transport error enters the view. Keep private no-store responses, anonymous and member denial, admin session expiry and cross-customer replay tests intact.

## UX-03C2 | Birthdays and manual gifts

Birthday correction requires an authenticated staff command, a changed civil date through today, a reason up to 500 characters and the expected revisions. The protected view shows the ten latest corrections. Gift confirmation uses the selected member, pinned version and exact previous staff grant. The private receipt lookup is scoped to the member and administrator operation. Never persist the request, customer identity or correction reason in navigation, local storage or logs. Session loss removes the editor. See [gift recovery](DEPLOYMENT_AND_RUNBOOK.md#ux-03c2--birthdays-and-manual-gifts).

## UX-03C2 corrective review

The private Club POST read accepts a visit and redemption together only for the selected member's Visits view at offset zero. Both staff authorization checks, same-origin handling, request limits and private no-store responses remain. The parameterized read requires the full visit key, matching member and award, a redemption event and an unreversed spent entitlement. A mismatch returns no visit. Member, award and settlement keys stay out of navigation URLs and persisted browser state.
