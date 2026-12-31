# Deployment and operations

## UX-03B3 | Cutover

**Migration required before merging into the production deployment branch.** The owner must arrange a coordinated maintenance window. No hosted migration was performed. The new runtime requires migration 11. Older readers and publishers cannot safely interpret grants, inserted positions or archives.

1. Verify the environment, backup and restore procedure, a matching ten-entry commercial ledger and preserved historical SQL. Rehearse a populated clone. Never run the baseline against an existing installation.
2. Quiesce application traffic and workers, drain in-flight settlements and record current policy, open visits, spend, active qualifications, rewards and point balances. Keep the prior binary and backup.
3. Run the guarded `npm run db:migrate` only with explicit owner authorization. Check `20261230124101_membership_levels` SHA-256 `1dae2a3dda8c70b21c4ddbd4da095ea09bc58251706a762ffbedf6fe62b2a359`, eleven ledger entries and the repeat check. Reconcile the recorded values and legacy keys. Stop if an earlier development copy of 11 is present. Never edit the ledger to accept it.
4. Verify the publication, compensation, held-level and rate functions with the repeat guard. Preserve pending payment notices. Deploy the compatible worker and application before reopening traffic. Check a pinned visit, a successor, archive visibility, settlement proof and CRM totals on the clone. Exercise [both requalification paths](v3/TEST_MATRIX.md#outgoing-membership-benefits) and verify that reversing the supporting payment removes the protected benefit.
5. On transaction failure verify the original ledger before retry. If cutover fails before new writes, keep traffic stopped and use the verified pre-cutover restore with the old binary. Once new writes exist, preserve them, pause affected paths and roll forward. Never erase grants, reverse migrations by hand or downgrade a live writer.

## UX-03B2 | Required coordinated migration

Do not merge into an automatically deploying branch until the owner has arranged the migration and compatible release. The new application expects the tenth migration. No hosted operation is part of local acceptance.

1. Rehearse a populated upgrade from the exact nine-entry ledger. Confirm the [historical SQL](../drizzle/20261229080000_club_points/migration.sql) hashes to `8e63537affd6fa812f5f9aac177b2a28b4d120af4beae73406a4be10168c5856`. Verify [20261229205943_points_program](../drizzle/20261229205943_points_program/migration.sql) has SHA-256 `9bfec1602af626fb0708c9baf0fef3384800e935e3d8e7b7bc1b858e19f2c76d` using LF bytes. Verify the target environment independently. Use the approved direct migration connection only.
2. Obtain separate owner authorization. Fence traffic, jobs and older writers, drain transactions and establish a tested recovery point. Export protected aggregates for membership, signed spend, fractional remainder, grants by source, expiry, pending cards, settings and settlements.
3. Run the existing guarded `npm run db:migrate` from the reviewed revision. Stop on any ledger, collision, constraint or trigger mismatch. Confirm the ten names and hashes. Compare registration and credit link counts against members and ledger entries. Compare unlocks against points grants. Every old balance must equal 250 plus the floor of signed cumulative millimes divided by 200. Check original voucher expirations and all financial totals. Repeat the guarded command to verify a no-op.
4. Deploy the matching application before reopening traffic. Verify health, public terms, a private balance and staff read access. Older applications display fixed rewards and must remain fenced. Verify one controlled operation under the approved acceptance procedure before resuming normal traffic.
5. A failed transaction rolls back the increment. Diagnose and retry from a known prefix. Before any new writes, a coordinated return to the verified pre-cutover recovery point and matching previous application is possible. After new writes, keep evidence intact and forward-fix under a fence. Never drop the evidence tables or restore an older snapshot over later payments. Rehearsal covers transactional failure and retry. Provider restore and production cutover require separate verification.

Use the [installation and launch checklist](v3/RELEASE_READINESS.md#17-restaurant-installation-and-onboarding) only after owner approval. Check all eight ledger entries, current provider eligibility and hosted restoration. Previous milestone cutover instructions apply to their named source versions only.

## Authority checks before activation

Repeat the [local C2 gates](v3/SECURITY_ACCEPTANCE.md#c2-verification) in an isolated checkout. Build before running the production recovery fixture. Confirm the owner has reviewed the actual environment scope, canonical origin, proxy address handling, secure cookies, private responses, storage policy, database restore and monitoring redaction before enabling service. Keep communication schedules and real senders off pending explicit approval. Preview must refuse maintenance even with matching authorization. A successful preview build alone does not verify these controls.

## Security maintenance before release

Use a clean checkout and Node 26. Run `npm ci`, `npm ls --all`, `npm outdated`, `npm audit`, `npm audit --omit=dev` and the [C1 gates](v3/SECURITY_ACCEPTANCE.md#verification). Use the [credential-free build](v3/OPERATIONAL_READINESS.md#reproduction-and-verification) in an isolated shell without provider credentials. Keep private reports, backups and diagnostics outside the checkout. Never paste them into a PR. Route suspected exposure privately to the owner for containment. GitLab operations are suspended pending owner authorization.

## M09-B service incident card

If a diner sees an unsaved cart, preserve the tab and restore coordination before reconciling with the saved cart. Keep the private receipt link. For a lost response, use the same-order retry and verify the ticket with staff before placing anything new. Clearing site storage can destroy recovery evidence.

Run `npm test` with the locked Node installation and Git. Run `npm run test:integration:ingress` separately on Windows or Linux with OpenSSL on an absolute PATH entry or in the default Git for Windows installation. This required CI check uses a temporary local certificate. Keep TLS verification enabled. Follow the [local rehearsal](v3/OPERATIONAL_READINESS.md#reproduction-and-verification) for restart and recovery. Reject unexpected setup responses before injecting faults.

During a local rehearsal, stop on any unexpected setup, measured or drain response. Compare admitted and completed requests, verify zero active at close and inspect the [phase and recovery evidence](v3/OPERATIONAL_READINESS.md#corrective-rehearsal). Treat an exited server before a planned restart as a failed rehearsal. Preserve the last known receipt and replay only the original request. A missing cart update on one screen is never proof of a failed order. Confirm the order and current bill before reordering.

Keep this with the cashier. Nominate one person to record table number, ticket number, time and amount. Never photograph private links, codes or customer records. When a result is unclear, stop taking the same action on other devices. Use [the local rehearsal and release checklist](v3/OPERATIONAL_READINESS.md) before resuming.

| Symptom | What the shift lead does |
|---|---|
| Customers cannot order | Check intake, table registration, saved availability and price review. Check Orders before re-entering anything. Have the customer keep the original tab and use the same retry only. Move new work to a numbered paper list if service is uncertain. |
| Kitchen missed an order | Check Orders, refresh, compare the table and ticket with the kitchen list. Call out the existing ticket once. Mark it on paper and have the cook read it back. Never create a replacement ticket to make a notification happen. |
| Payment acknowledgement missing | Keep the table occupied. One cashier checks terminal or cash, the current bill, then closed History and the receipt. Retry only the original saved command if the application offers reconciliation. Never charge twice, reset ownership or reverse by guesswork. Escalate disagreement before releasing the table. |
| Internet down | Pause digital intake if reachable. Use numbered slips for new orders and a single paper payment register. Keep devices and tabs unchanged. When online, reconcile each slip against tickets, receipts and the till before entering missing work. Two staff check the total. |
| Database unavailable | Stop mutations and switch to paper. Have the technical owner compare liveness with protected database health and check connectivity, pool pressure and provider status. A live process alone proves nothing about writes. Verify read access and reconcile pending actions before reopening. |
| Realtime stops | Keep Orders visible and online. Check the last sync time and refresh manually. Confirm a known ticket appears. Use kitchen callouts during fallback and escalate if the timestamp stalls. |
| Club email fails | Check sender status and available budget. Let the customer use the latest code privately after cooldown. Continue guest service. Do not ask for a code, promise retroactive credit or repeatedly submit mail. |
| Campaign stops | Check scheduled time, cancellation, consent, queue age and sender block. Pause further sends. Have the owner inspect the maintenance result and uncertain attempts. Never relaunch a campaign to clear a backlog. |
| Dashboard slows | Close duplicate reports and use a short period. Keep one Orders window visible. Compare service and report latency separately. Escalate persistent delays with time and screen name only. |
| Deployment fails | Keep the last working deployment serving if safe. Freeze changes. Verify the release, server configuration and ledger, then use the rollback procedure below. |
| Rollback needed | Stop writes and workers, keep recovery keys stable and account for every pending command. The technical owner must confirm both reader and writer compatibility. Switch only to an approved compatible build. Check known tickets and receipts, then reconcile the paper list before resuming. |

### Recovery boundary

The owner controls any hosted action. Record the last known good build and database point, preserve current records and secure an authorized backup before changing anything. Restore to a separate empty target with workers and outbound mail off. Compare ledger hashes, counts and line totals, outstanding balances, payment and reversal records, open assignments, loyalty and campaign attempts. Preserve post-backup commands. A historical backup cannot replace more recent sales. If records disagree, leave intake paused and escalate for forward repair. Never downgrade a ledger, reopen settled tables by hand or mix a legacy writer with a newer schema.

## M05 rewards

Owner cutover only. Back up and verify the four-row M04 ledger, hashes, open visits and outstanding commands. Drain ordering, settlement and catalog writers. Reconcile legacy targeted grants and orders lacking base/category evidence before relying on dish eligibility. Run the guarded `npm run db:migrate` on the verified target before deploying M05. Preserve both SQL files with LF endings.

| Increment | SHA-256 |
| --- | --- |
| 20261226103822_rewards | 6308b28072c7df631c3e1afc63af61304739d6510d6acae69af86895c9a402e5 |
| 20261226104952_reward_targets | b66f840675738a63cb80d4084b90a67cbdc3de99ad4b98dfef495a45e6242185 |

Deploy matching checkout and API versions together. Forward Idempotency-Key, X-ClickMenu-Prepare and X-ClickMenu-Restart unchanged. Allow 128 KiB on the wallet route. Keep the 20,000-byte order limit. Drain older clients before relying on interrupted restart protection. An older handler can rotate cookies before the local debit. Preserve compatible replay handlers through rollback.

Check that `stamp_offer(text,integer,text)` is installed. An earlier draft hash is incompatible. Stop on a mismatch and reconcile any existing holds before cutover. A browser with older cart evidence must review and reselect before submitting. Never erase a submitted hold or a pending order to resolve a version mismatch.

Verify six matching ledger entries, required hold, release and target triggers, unchanged M04 evidence and no unexpected birthday policies. Deploy compatible checkout, wallet, settlement and replay handlers together before reopening. No new environment setting or offer is required. Keep association off. If interrupted, inspect the ledger before retry. Pause affected writes, preserve holds and original command keys, and roll forward with compatible handlers. Old writers cannot honor submitted selections. Restore a backup only before new writes or after separately reconciling them.

Start with the [quick start](../README.md#local-setup) and [environment inventory](ENVIRONMENT.md).

## M04 settlement and loyalty

Default creation stays disabled. The owner coordinates any hosted migration separately. Confirm the environment, backup and existing ledger through 20261225092600_visit_members. Drain settlement writes during cutover. Apply the reviewed fourth increment 20261225184611_settlement_loyalty with `npm run db:migrate` from the matching release. Repeat the guarded command and verify the ledger, opening policy, settlement_proof, earn and compensate triggers. Deploy compatible Club, History and staff handlers together after migration, including when creation stays off. The deferred command proof requires a matching settlement. An old writer cannot be used on the upgraded schema.

For an isolated Windows rehearsal use Node 26, Docker Desktop with PostgreSQL 17 and Chrome in a clean checkout without hosted credentials. Start with `npm ci`, then run the following in PowerShell. The test runners provision their own resources and capture mail locally.

```powershell
$env:CLICKMENU_TEST_CHROME = '1'
npm run test:integration:schema
npm run test:e2e:visit
npm run test:e2e:visit -- --member=automatic
npm run test:e2e:visit -- --member=automatic --stamps
npm run test:e2e:visit -- --member=automatic --accounting
npm run test:e2e:visit -- --accounting --record
npm run test:e2e:visit -- --member=automatic --accounting --tier-only --record
npm run test:e2e:visit -- --member=cashier --disable-after-link
npm run test:e2e:visit -- --member=lookup
```

On an installed M04 target the guard requires the public table_visits.opening_policy trigger to call public.pin_visit_policy() after every inserted row. A refusal stops migration. Inspect the binding against the reviewed SQL before resuming. Repeating the migration cannot repair drift.

Accounting defaults to the automatic association fixture. Recordings close contexts before exporting customer.webm and staff.webm under the printed capture directory. An export error fails the run. Preserve the affected raw file. The --tier-only fixture exercises Silver, Gold and reversal without stamp terms.

The automatic journey runs with stamps off unless a fixture is selected. `--stamps` supplies a synthetic five-stamp fixed voucher valid for seven local dates. The accounting fixture uses Silver at 150 TND and synthetic Gold at 169 TND with a 100% discount. These are disposable acceptance terms. No test switch belongs on Vercel.

Before explicit owner activation verify the four migration hashes, restaurant timezone, membership and mail configuration, History and the active club_settings policy with ranks 0/1/2 at 0/150000/500000 millimes and 0/500/1000 basis points. The seeded tier-only policy is sufficient. Missing configuration blocks creation. Investigate database errors before resuming writes.

Only after acceptance set the server-only `CLICKMENU_ASSOCIATION_ENABLED=1` for the intended environment and restart the local server or redeploy. Omit it everywhere else. Verify that a tier-only sale increases qualifying spend without a card or grant. Verify guest and linked test sales, masked reconciliation, net collection and journal deltas. Tier and stamp mail intents stay queued for a later worker.

Optional stamp publication is separate. In one reviewed transaction insert a reward_versions row with selected terms and explicit positive days, then a new loyalty_policies row with positive goal and that reward reference, then its three approved tier_versions. For a tier-only replacement leave both goal and reward NULL. Update club_settings where id=1 and revision matches the reviewed value, setting policy and incrementing revision. Require one updated row. Preserve prior versions. Open visits retain their opening policy and started cards retain frozen terms through completion. No retroactive stamps. Verify the next eligible cycle and local expiry before release.

Rollback by removing the flag, draining in-flight requests and keeping all four migrations and compatible handlers. Existing links remain visible to authorized staff and earn on settlement. Reconcile open visits and uncertain payments through their original keys. Preserve frozen account-bearing orders and replay endpoints. Pause affected writes and roll forward if amounts disagree. Never downgrade to an incompatible checkout or settlement writer, drop journal data, or reopen a table to correct a payment.

## M03 visit membership

The historical M03 build kept production writes off. Its test path requires a non-production process, the explicit PostgreSQL driver, a 127.0.0.1 database and the test runner's CLICKMENU_TEST_ASSOCIATION=1. Do not configure this flag in application environments. Registration, Club cards, QR, guest ordering and payment remain available. No new production setting is needed.

For an authorized deployment, first verify the target and migration ledger, then use the guarded `npm run db:migrate` from the matching release. Verify the existing `20261225092600_visit_members` increment and immutable trigger before routing any staff reads to this build, even with creation disabled. A missing relation must fail review. Restore the compatible schema and reader before retrying. Never interpret a failed or omitted membership read as an unlinked guest.

Keep the compatible settlement reader during rollback. Refresh staff clients together with the reader since older clients may misinterpret the disabled guest value. After a lost response, reopen the bill and verify the current visit and masked recipient. The mask describes the current recipient. It cannot prove which cashier command won or uniquely identify a person. A verified unlinked visit with creation disabled retains guest payment. Do not retry a link through the disabled endpoint. Reconcile payment attempts separately.

On Windows with Docker Desktop, Node 26, installed lockfile dependencies and local Chrome, use PowerShell in the repository. Each command provisions disposable PostgreSQL. The enabled browser commands supply synthetic accounts and capture mail locally. Do not run migrations against the application's configured URL for testing.

```powershell
npm run test:integration:schema
npm run test:integration:dine-in-orders
npm run test:e2e:visit -- --record
npm run test:e2e:visit -- --member=automatic --record
npm run test:e2e:visit -- --member=cashier --record --acknowledged
npm run test:e2e:visit -- --member=cashier --record
```

Review the printed audit-captures directories locally. The last command drops the successful confirmation response and reloads for reconciliation. Keep recordings out of Git.

For the M04 release follow the activation procedure above. To roll back, stop both new writers, keep the additive schema, identify open table_visits joined to visit_members and reconcile those visits and pending payments through the compatible settlement writer before downgrade. Preserve historical rows, receipt keys and revisions. Never drop links, reconstruct them from contact details or replay a payment against another assignment.

Keep M03-compatible context, storage readers, order validation and replay handlers available while disabling new associations. Drain in-flight writes. Do not downgrade those readers while any unresolved attempt depends on them, even if all linked visits have closed. Preserve the frozen request, account digest, ordering proof, key, receipt and private tracking records. Do not clear browser data or resubmit as a guest.

If an incompatible server rejected an account-bearing attempt with invalid_request, restore compatible handling first. From the original browser retry the same order. A committed order returns its original ticket and private tracking access. A fresh member attempt with linking off requires explicit review of the retained cart. Reconcile uncertain payments using their original attempts. Older browsers may discard an unfamiliar stored format or retire an attempt on that rejection. This correction cannot recover deleted proof. Have staff reconcile existing tickets before any new submission.

Use `npm run test:e2e:visit -- --member=cashier --disable-after-link` to drop a committed acknowledgement and restart the same disposable application without creation. After an interrupted lookup, cancel reset and retry Find member with the retained code.

For targeted checks run `npm run test:browser:checkout -- --membership` (isolated synthetic responses) and `npm run test:e2e:visit -- --member=lookup` (disposable payment with a delayed lookup). The combined recording rehearsal is `npm run test:e2e:visit -- --record --realtime --expiry`. Use the new capture directories printed by each run.

## Optional Sentry error monitoring

**Off by default.** The owner confirmed production browser ingestion of a synthetic event on release [c0070cc](https://github.com/MA-Hosni/ClickMenu/commit/c0070cc2483c27b6006c09a5f5f1019463f138e4) in the correct environment. Sentry discarded `exception.values.0.stacktrace.frames` because it expected a non-empty value. The corrected transport omits the entire stacktrace when no approved frame survives. A console error may therefore have no trace. Debug images require matching retained frames and registered build IDs. The homepage now uses `/`. Unknown routes remain `other`.

Server ingestion, email delivery, private source-map uploads and symbolication remain unverified. Do not repeat live tests without approval. The free Next.js project is `clickmenu` in organization and team `clickmenu`. No default alert rule was requested. Use the pinned SDK via `npm ci`. There is no wizard, tunnel, additional function or diagnostic route to deploy.

### Owner checklist after independent approval

1. In Sentry, select the organization, then Subscription and Usage. Confirm Developer, no paid trial, automatic upgrades or pay-as-you-go budget. If this cannot be guaranteed, leave monitoring off. Check error and source-map usage after each release and weekly thereafter. Disable capture before exhaustion. Local deduplication cannot cap total traffic across browsers or instances.
2. Open Settings → Projects → clickmenu → Client Keys (DSN). Choose the public HTTPS DSN. In Security & Privacy enable data scrubbing and prevent storage of IP addresses. Direct browser ingestion necessarily exposes network metadata including IP to the provider in transit. Keep membership restricted. Leave Replay, tracing, profiling, logs and AI products off.
3. In Alerts create an issue alert for the clickmenu project, environment production, for a new or regressed error. Send email to the owner only. Prefer one notification per issue per hour to per-event alerts. Check the recipient's notification preferences. Skip any feature requiring an upgrade.
4. Configure only a reviewed, trusted production build. Never give credentials to preview, development, pull request jobs or GitHub Actions. Settings are evaluated at build time. Changing them requires a new build. Do not promote preview artifacts expecting runtime activation.

| Variable | Production build value and exposure |
| --- | --- |
| `SENTRY_ENABLED` | Exact `true` to opt in. Otherwise disabled. |
| `SENTRY_DSN` | Public client key URL from the project. Only standard numeric organization ingestion hosts on sentry.io (US, DE or unqualified), a 32-character lowercase hex key and numeric project ID are accepted. This value is intentionally bundled. |
| `VERCEL_ENV`, `VERCEL_GIT_COMMIT_SHA` | Vercel system variables. Require `production` and a full lowercase 40-character Git SHA. This identifies the release. Next also requires production mode. |
| `SENTRY_UPLOAD_SOURCEMAPS` | Optional exact `true` for private uploads. Leave false without protected build-only injection. |
| `SENTRY_ORG`, `SENTRY_PROJECT` | Nonsecret slugs, both `clickmenu`, for the optional upload. |
| `SENTRY_AUTH_TOKEN` | Secret for the trusted build process only. Never use NEXT_PUBLIC, committed files, runtime environment, command-line literals or build logs. |

For maps, open organization Settings → Auth Tokens and create a dedicated [organization CI token](https://docs.sentry.io/api/organizations/create-an-org-auth-token/) with org:ci. Inject it using protected build-only secret delivery. A normal shared build/runtime Vercel variable is unsuitable. If build-only delivery is unavailable keep uploads disabled. Check the source contents before authorizing upload. The [official Next.js plugin](https://docs.sentry.io/platforms/javascript/guides/nextjs/sourcemaps/) uploads under the same release and deletes public maps. Use `npm run build` as the deployment command. Its final guard fails on remaining .map files under .next/static. Stop on a failed build. Verify the artifact bundle privately under project Source Maps and check a production chunk's adjacent .map URL is inaccessible before accepting a release.

### Verification and rollback

After a Next.js upgrade, compare the allowlist in [privacy.ts](../lib/monitoring/privacy.ts) against actual standalone production output in `.next/static/chunks` and `.next/server/chunks` including SSR. Review new application module names explicitly. Do not forward arbitrary paths or synthesize frames to fill a missing trace. The [monitoring tests](../tests/lib/monitoring.test.mjs) check the file-based page and API inventory, static route precedence, dynamic identifiers, debug images and serialized SDK envelopes.

Run `node --import ./tests/support/next-server-only.mjs --test tests/lib/monitoring.test.mjs` locally. The transport is mocked. After separate permission for one synthetic event, use a trusted isolated build and an empty browser profile with no user data. Trigger one synthetic browser exception, inspect the envelope and check Issues for a single sanitized event with the reviewed SHA and expected environment. Verify source mapping separately if enabled. Never trigger a real checkout failure. Do not leave an error route behind.

To stop delivery immediately disable the client key in Sentry, set SENTRY_ENABLED and SENTRY_UPLOAD_SOURCEMAPS to false and rebuild. Old tabs may retain a previous build. For rotation issue a replacement client key or CI token, update only the appropriate build configuration, rebuild and revoke the old value. Revoke immediately on suspected compromise. Never copy secrets into incident notes.

## M06-C owner procedure for ordering

**No hosted action now.** Keep hosted intake and providers disabled. Apply these prerequisites to every local ordering rehearsal below.

1. Install the commercial schema and provision the administrator. Missing restaurant settings mean paused. No separate SQL initialization is needed.
2. Before enabling orders, inventory all deployments, local servers and tunnels sharing the commercial database. Every checkout-capable instance using that database follows the same saved mode. Stop or restrict unintended instances, or use disposable databases for them. Keep production credentials out of Preview and verify the target before restarting any instance. Pausing stops fresh submissions but does not reverse committed tickets.
3. In the dashboard, open restaurant settings. Verify the saved mode and reviewed prices. Enable new orders only when ready. The first change creates settings using Africa/Tunis. Existing settings retain their timezone and other fields.
4. Pause new orders before maintenance. Finish existing service and reconcile unsettled visits and uncertain commands. Recheck the saved mode before rolling back or replacing a deployment.

## Vercel release path

Read-only verification on 12 December 2026 found a Ready Git-triggered Production deployment for `main` at `97dc2c2` and a Ready Preview deployment for PR #32 at `e67d300`. The project uses the Next.js preset and Node.js 26.x. Both build logs show `next build` with no migration step. GitHub Actions runs quality and disposable database tests. It has no deployment or live migration step. The observed build path does not establish whether Production domain assignment waits for Actions. Confirm this in Vercel before scheduling a schema-sensitive merge. [Vercel Git deployments](https://vercel.com/docs/git)

### M02 isolated rehearsal

Keep hosted flags off. No new migration, key, provider setup or reset. For disposable local PostgreSQL 17 use the commercial baseline, initialized administrator, reviewed catalog, active QR and existing TABLE_QR_RECOVERY_KEY and ORDER_TRACKING_RECOVERY_KEY. Enable orders in the isolated dashboard. REALTIME_ENABLED can stay false. The QR recovery key also derives a table-specific candidate authentication key. Keep keys stable across replicas and restarts. Key loss can require staff ownership reset and can break QR or tracking recovery.

Run npm run test:integration:schema with CLICKMENU_TEST_CHROME=1 and installed Chrome for the real cookie restart check. All database targets are disposable. The separate test:browser:checkout harness uses synthetic transport. Never mix visit and QR-only writers on a session database. Pause intake before rollback, isolate session data and restore only a compatible writer. Do not enable hosted sessions before the [owner cutover](v2/HANDOFF.md#owner-cutover-at-m07). For settlement and release use the M05 procedure below.

### M05 isolated settlement rehearsal

Use only the M04 disposable setup below with the commercial baseline. Keep hosted flags disabled. The owner reports preparing restricted production Ably credentials in Vercel and replacing the exposed credential. No secrets were retrieved or independently verified. No provider or database change is required for this PR.

1. From Tables → Saved tables open Review bill for the active QR. Resolve every unfinished ticket in Orders. Check all pages against the table, order status, options and submitted prices. On any conflict review again, even for the same amount.
2. Record cash, card or other only after receiving the full amount. Confirm table, method and amount. For zero confirm zero closure. For a departed party with a positive balance enter the reason and explicitly confirm unpaid closure. No payment is created for either exception.
3. If settlement is unconfirmed, reopen the original table in the same tab and staff session. Select Retry confirmation explicitly. Collapse, switching tables and reloading this tab preserve the encrypted original command. Retry still targets the original visit after reuse. Do not collect twice. If storage is blocked, the app cannot safely submit. If the tab or session is lost, recover through staff history and activity before considering any new action. Check closed history by visit ID and staff activity if the result remains uncertain. Never edit payment rows or reopen a visit. Escalate mistakes to the owner.
4. With mocked transport unavailable, check staff reconciliation and use the same QR for the next party. Confirm no old shared orders, no restored ownership and a fresh checkout only by deliberate action.
5. Before rollback pause intake and settlement, drain in-flight transactions and reconcile committed visits. Retain all records. Use only a compatible writer. Never roll back by erasing financial history or resuming legacy checkout over open sessions. Owner-controlled hosted preparation stays at M07.

### M04 isolated restaurant rehearsal

Keep hosted intake and realtime off. Use the commercial baseline on disposable PostgreSQL 17, the M02 keys and bootstrap, an active QR, a reviewed test catalog and two staff logins. Enable orders in the isolated dashboard. Start with REALTIME_ENABLED=false. Check new rounds, the bill request banner, confirmation, preparation, completion, reasoned cancellation and conflicting staff actions. Under the 14 December M04-B amendment, hide a reviewed dish, order another, restore the dish and order it without reviewing again. Verify unchanged review time and an unavailable selection error while hidden. An unapproved menu still needs human review. A dirty catalog still uses the normal save flow. A failed conflicting save leaves the local draft intact. Copy unsaved edits and keep original photo files before confirming reload. Reload replaces the draft with the saved catalog. Reapply the edits, verify availability and prices, then save and review the full menu.

Run test:integration:schema with CLICKMENU_TEST_CHROME=1 and test:browser:checkout. The integration runner supplies synthetic provider configuration and intercepts publishing. No hosted provider needed. For authorized activation follow [staff realtime cutover](#staff-realtime-cutover). Successful commands return before provider delivery. If delivery stalls, inspect pending outbox attempts and leases and verify authorized reconciliation before retrying any business command. A lost connection uses the same staff scheduler at five seconds instead of ten. Pause intake before rollback, retain the existing schema and all session and outbox data, and use a compatible session writer. Never replay staff actions from a stale board or use legacy PATCH to repair session records.

M04-A (14 December 2026) keeps a visible Orders tablet monitoring throughout the authorized session. Leave it untouched for 30 minutes and verify incoming tickets. Hide and return to check pause and immediate reconciliation. Verify sign-in is required again on expiry or revocation. Other admin screens retain the five-minute idle pause. Budget for continued database wake time even without staff interaction. Each visible board schedules roughly 1,080 GETs/hour connected or 2,160/hour degraded before events and backoff.

[Batch B local rehearsal and residual risks](v2/pre-m07-b/README.md). M07 must still verify real traffic, device behavior, quotas and eligibility before release.

**Planning estimate, not measured traffic.** Two active staff boards use two connections. For 30 rounds/hour each with three transitions, 15 bill requests and five catalog changes, allow about 140 published invalidations and 280 subscriber deliveries/hour before coalescing, retries or authentication changes. Each board cycle normally reads /api/me, the list and summary. At 360 periodic cycles per hour (one every ten seconds), two boards use about 2,160 periodic GETs/hour. Adding 140 event cycles per board brings the estimate to 3,000 GETs/hour across both boards. Five-second fallback on both gives 4,320 GETs/hour. Add user actions, initial loads, post-action reads, grant renewals and reconnects. A clean menu screen checks review metadata instead of the board. Customer polling remains separate at 4,800 scheduled reads/hour for 20 active browsers. Verify free-tier usage before activation. No paid capacity or new worker.

### M03 isolated rehearsal

Use the M02 prerequisites and existing keys. No additional migration or service. Test with two isolated browser profiles and one active QR. Verify a second owner round, viewer redaction, pending cancellation and a bill request followed by another order. Verify the staff indicator via authenticated GET /api/admin/tables. Use disposable fixtures for processing and turnover. The current customer fallback uses bounded context reads with no customer Ably grants. Keep hosted flags off and do not mix writers. Pause intake before rollback. Preserve current visit data and use a compatible session writer.

#### Tracking counter transition and rollback

Batch B uses a separate fixed internal minute namespace for the aggregate trusted-IP tracking counter. The pre-B 600/ten-minute key and the corrected 480/minute key cannot reset one another. This is **not a combined quota**. During overlap a shared IP can reach both ceilings, up to 5,400 aggregate admissions in an aligned ten-minute period (600 + 10 × 480), with fixed-window boundary bursts. Every attempted request still charges a counter. Invalid and validated token quotas remain shared across versions. Prefer a single traffic target and drain old requests. Verify ingress routing including direct deployment URLs. Do not mix the uncorrected draft 189ae56 with pre-B builds since both write incompatible starts to the legacy row.

On rollback to pre-B, drain the outgoing target. The previous ten-minute counter may still be in force. New clients polling every 15 seconds may see 429s under that lower allowance. Honor Retry-After. Never clear or transfer counters to facilitate cutover. Old counts stop applying at their fixed reset. Unused rows with window starts older than 24 hours become eligible for opportunistic cleanup on the existing 1% sample of hits. No migration, schema rollback or new service. See [transition evidence](v2/pre-m07-b/CORRECTIONS.md).

#### Shared Wi-Fi context budget

Each of context and private tracking admits 480 reads per trusted IP per fixed minute. At 80 active pages on one route, 320 steady reads/minute leave 160 for arrivals, phase shifts, foreground events and deliberate requests. Hidden pages pause. A terminal private order stops polling. Context pauses after five idle minutes. Both use 15-second steady reads with a staggered first follow-up.

The aggregate guard charges before parsing and bounds QR lookups even for changing tokens. Invalid QR strings and missing or inactive tables also cost one failure against 120/IP/ten minutes. A well-formed unknown token still needs a lookup to distinguish it from a legitimate scan. Exhausting the failure bucket alone leaves valid customers able to read. Both counters use hashed IP subjects in existing PostgreSQL storage. No per-token counter growth. A saturated aggregate can still throttle everyone behind that IP until the minute resets.

At continuous activity the baseline is 4,800 calls/hour, each with a counter upsert and, for valid requests, a locked context transaction including bill reads for occupied tables. This can keep Neon awake and consume Vercel invocations and egress. The limit is an abuse ceiling, not a free-tier capacity guarantee. Check actual usage with the owner before cutover. No additional service or paid capacity. Customer fallback is independent of staff invalidations.

### Pre-launch visit cart cutover

Use one build per browser profile and origin. A previous visit tab can acknowledge a current checkout through the shared pending record while cleaning only its old cart. After a lost response the current cart could then offer submitted items again. A deliberately placed next round has a fresh key and could duplicate those items.

1. Keep visitor ordering unavailable. Verify the saved mode is closed before switching builds. Do not assume a restaurant pause alone protects another deployment.
2. On the original build, finish or explicitly reconcile outstanding test operations against staff records. Preserve private tracking links and use only the original saved request for eligible recovery. If the outcome is uncertain, stop here. Do not clear site data or submit a replacement.
3. Close every previously opened ClickMenu tab on participating devices. Stop the obsolete development and preview instances involved in the cutover. Do not mix old and current visit clients, even for a single QR.
4. Start a fresh session on the canonical build in an isolated test profile. With authorized synthetic ordering, verify a fresh visit, acknowledgement and another round. Check that only new selections appear and staff see exactly the intended tickets.
5. Keep visitor intake off until readiness is independently confirmed and opening is explicitly authorized. If builds overlapped, reconcile orders and inspect the next draft before any further submission. Do not reset databases, storage or browser profiles.

### Application schema prerequisite

For a fresh install use a **new dedicated PostgreSQL 17 database** with an empty public schema and no historical ledger. For an upgrade require the verified commercial ledger prefix and matching schema. Independently check the direct destination, runtime destination, ownership, backup plan and absence of unrelated data before any authorized installation. Existing pre-launch databases are incompatible. No hosted change is authorized here.

1. Stop writers. Run one migrator at a time from the locked checkout. Require CONNECT, USAGE and CREATE on public, permission to create the ledger schema if required by Drizzle, PL/pgSQL access, and ownership or equivalent rights for DDL, indexes, constraints, triggers, functions, sequences and seed DML. Use a trusted search path with public current. Keep intake and external providers off.
2. Use the selected driver's direct DATABASE_URL with `npm run db:migrate`. The repository config checks the target before migration. The check is a separate connection. Prevent concurrent DDL and target changes. Do not use push, custom configs, manual ledger edits or unguarded SQL. Programmatic test migrations are for newly created disposable databases only.
3. Check all eight entries in public.__drizzle_migrations in [ledger order](v3/OPERATIONAL_READINESS.md#installation-and-recovery). Compare each stored hash with the LF migration.sql SHA-256. Repeat the command and verify the ledger and financial evidence are unchanged. The [baseline inventory](v2/M06_H4.md) describes the first migration only. Use the [V3 increments](v3/DATABASE.md) and schema rehearsal for the current footprint. Stop on any mismatch, partial install or refusal.
4. Bootstrap the administrator, configure stable recovery keys, save and review the catalog, register tables and verify the paused state using the [owner procedure](#m06-c-owner-procedure-for-ordering). Verify protected access and both History sources. Enabling intake is a separate decision.
5. For later releases append reviewed migrations and snapshots, rehearse against a populated disposable copy, verify the ledger prefix and backup recovery. Update footprint checks alongside any deliberate replacement. Never rewrite installed SQL. Before launch, revert code only with its matching database. The pinned five-stage source at `60471f521a7e04e12dfa48ab5a6fdbe3d4f75d87` can recreate the former environment on another empty target. Never downgrade a ledger or reset a live database.

Check the saved ordering mode before deploying. Keep intake closed until readiness is independently verified. Never mix QR-only writers with visits. Roll back only to a compatible visit writer after pausing intake and reconciling uncertain commands. Preserve receipts and history. No reset or downgrade. See [release rehearsals](v2/ENGINEERING.md#m07-release-checklist).

### Neon migrations and environment separation

- Apply reviewed migrations as an explicit release step from the release commit. Confirm the Neon project, branch, database and migration ledger before running `npm run db:migrate` with the intended direct `DATABASE_URL`. Drizzle records changes in `public.__drizzle_migrations`. The default Neon runtime uses `DATABASE_URL_POOLED`. Verify that both URLs target the same database in each environment. Run compatible additive migrations before new code needs them. Schedule incompatible changes and traffic cutover together.
- The visible Vercel entries for `DATABASE_URL`, `DATABASE_URL_POOLED` and the S3 endpoint and credentials are scoped to both Preview and Production. This is evidence of shared configuration scope. Verify effective destinations and any overrides privately before running write tests. Give Preview its own Neon database or branch with synthetic data and an independent private storage destination. The default bucket is `uploads`. Isolate Preview using a distinct `S3_BUCKET` or a separate S3 account or endpoint namespace and credentials restricted to that namespace. Keep direct and pooled URLs, storage credentials and cron credentials scoped to their intended environments.
- Before release, capture the current deployment ID and schema version, confirm the recovery window and rehearse recovery on an isolated copy. If the previous build can read and write the current schema, roll back the Vercel deployment and check its saved environment and schedule configuration. Vercel reassigns traffic to an earlier build. Database schema, rows and stored objects keep their current state. For incompatible changes, prefer a forward repair. If database restore is necessary, restore to a separate Neon branch first, verify the matching build and reconcile writes and image references before any approved cutover. Check the menu, admin sign-in, authorized readiness and image serving afterward. [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback)

### Preview link metadata

Enable automatic exposure of Vercel system variables. When `VERCEL_ENV=preview` and `VERCEL_URL` is a generated `vercel.app` hostname, relative Open Graph URLs use that deployment's HTTPS origin. Otherwise metadata uses `SITE_URL` with a local development fallback. Check a rendered `/menu` response with an uploaded dish image and verify `og:image` points to the intended HTTPS deployment. If Preview protection is enabled, external social crawlers may be unable to retrieve that image. Mutation authorization continues to use its explicit origin configuration. [Vercel system variables](https://vercel.com/docs/environment-variables/system-environment-variables)

### Liveness and database readiness

The owner confirmed no external consumers of `/api/health/db` on 13 December 2026. Repository inventory and 55-minute Vercel Preview and Production searches also found no caller. No monitor migration is needed.

Use GET `/api/health/live` for public uptime. Expect HTTP 200, `{"success":true}` and `Cache-Control: no-store` even during a database outage.

Leave `DB_READINESS_SECRET` unset unless an operator needs database readiness. For a future monitor, generate 32 random bytes per environment with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Store the result in server-only environment settings and the monitor's secret store, then redeploy. Never reuse login, recovery or cron credentials. Send the bearer header over HTTPS and exclude it from logs. Never put this token in a URL. To disable access remove the variable and redeploy.

Test on an isolated deployment. Confirm 404 without credentials, 200 with the correct token and a working database, and 503 during an isolated database outage while liveness remains healthy. Verify recovery and alert delivery before depending on this monitor. An authenticated probe has a five-second response deadline. Neon fetch is aborted at expiry. The pg pool uses its existing connection limit and a three-second query timeout. The response deadline does not guarantee instantaneous server-side cancellation.

### Image cleanup schedule and verification

The static `image-cleanup` schedule calls `GET /api/admin/images/cleanup` at 00:00 UTC daily. Vercel starts new Production schedules active and new Preview schedules inactive. Keep shared Preview inactive, including after redeployments, and scope `CRON_SECRET` to the intended Production environment. The app also rejects scheduled GETs in Vercel Preview when `VERCEL_ENV` is exposed. Keep Vercel system variables exposed. For an isolated rehearsal, use the Production target of a separate project with disposable Neon and its own private `uploads` namespace. On Hobby, allow a 15-minute Schedules jitter window. [Migration guide](https://vercel.com/docs/schedules/migrate-from-cron-jobs) · [Schedule activation](https://vercel.com/docs/schedules/concepts)

1. Confirm the project, deployment, direct and pooled Neon destinations, separate storage and presence of the scoped bearer secret. Review the static schedule name, path, method, next run and activation in Vercel. An ordinary browser GET returns 404 by design. Manual POST requires administrator auth, secure transport and same origin.
2. Save a synthetic photo, remove its final reference and use **Run Schedule** in the isolated project. Record this as an on-demand scheduler test. Record the execution ID, deployment, HTTP status and cleanup result. Check that the object and metadata disappear and that the quota drops by one.
3. For the timed test, upload and save both photos first. Attach one photo to one dish and share the other across two dishes. Once all uploads are complete, remove the first photo's final reference and remove just one reference to the shared photo. Save those changes and record the starting quota. Perform no further uploads or manual cleanup before the timed run. At 00:00 UTC, with the plan's jitter window, record the timed execution ID, timestamp, deployment, HTTP status and cleanup result separately from the on-demand run. Confirm the detached object and row disappear, quota drops by exactly one and the shared image survives.
4. Diagnose using the execution history and runtime logs. No execution in the covered window is different from a 404 delivery, which calls for checking the secret and environment. A successful batch can select zero rows or report failed deletions. Check the counts and reconcile the result with metadata and storage before calling the run successful.

Read-only provider check on 13 December 2026 found a Ready Production deployment for `724fdcf` and no visible `CRON_SECRET` entry. The 05:45–06:15 UTC Production runtime log query returned no matches for the cleanup route. It did not cover the midnight window. No isolated deployed database and storage pair was verified.

### One-time inventory after a database reset

Scheduled cleanup is metadata-driven. A database reset can erase its records while leaving storage objects under `uploads/menu-images/`. The schedule cannot reclaim objects that have no metadata row.

1. In an operator-only dry run, confirm the exact environment and bucket. List object keys and timestamps under `menu-images/` with read-only credentials. In a read-only PostgreSQL transaction, read the stored image IDs, object keys, lifecycle states and expiry from `menu_images`, and the uploaded image IDs in the saved catalog JSON. Record quota separately from `image_upload_capacity`.
2. Join by exact keys and IDs. Separate objects referenced by the saved catalog, tracked rows eligible or awaiting cleanup, and untracked keys. Record dangling references as exceptions. An untracked key is a pre-reset candidate only if its age and verified reset history agree. Treat any ambiguous entry as retained.
3. Review the manifest with the owner. Confirm backups or versioning and no other app uses the namespace. Pause image writes for an approved removal, repeat the read-only comparison and recheck every untracked candidate before removing only the approved keys. Keep tracked objects under lifecycle cleanup. An untracked object removal does not change the database quota.

## Runtime requirements

- Node.js 26 and npm. The repository declares `"node": ">=26 <27"` in `package.json`; use Node.js 26 for local development and deployment.
- Next.js 16.4.6 itself has a lower minimum requirement of Node.js 20.9, but the repository's engine requirement is stricter and takes precedence.
- npm is the package manager; `package-lock.json` is the npm lockfile.
- PostgreSQL reachable from the application. Neon serverless remains the default runtime; an explicit local mode uses node-postgres.
- Database migrations applied before the app serves stored data.
- A singleton administrator credential initialized through the server-side CLI.

## Environment variables

Start with [local setup](#local-postgresql-development). The table is a reference across profiles. Use the [template](../.env.example) for variable names and keep secrets server-side.

| Variable | Required | Used by |
| --- | --- | --- |
| DATABASE_DRIVER | Optional; defaults to `neon`; accepted values are `neon` and `postgres` | `db/driver-config.ts`, `db/index.ts`, `db/transaction.ts` |
| DATABASE_URL | Required by Drizzle Kit; also required by the app when `DATABASE_DRIVER=postgres` | `drizzle.config.ts`; local runtime adapter |
| DATABASE_URL_POOLED | Required by the app when using Neon | Neon runtime adapter in `db/index.ts` and `db/transaction.ts` |
| REALTIME_ENABLED | Optional, exact `true` at build and runtime | Requires `ABLY_API_KEY` and `ABLY_CHANNEL_NAMESPACE` |
| SITE_URL | Required for production security and table/QR URLs; optional for local metadata | One canonical public origin; production requires HTTPS. Root metadata retains a build-safe localhost fallback only when unset. |
| TRUSTED_CLIENT_IP_HEADER | Required in production | Exact header name set by the trusted ingress to one validated client IP; ignored for direct loopback development with platform settings |
| TRUSTED_INGRESS_MODE | Required in production | Explicit ingress preset: `vercel`, `cloudflare`, or `proxy-overwrite` |
| TRUSTED_ADDITIONAL_ORIGINS | Optional; blank by default | Comma-separated exact HTTPS mutation origins, for example restricted preview origins; wildcards are rejected |
| TABLE_QR_RECOVERY_KEY | Required for table QR rotations | 32-byte base64 AES-256-GCM recovery key; server-side only |
| ORDER_TRACKING_RECOVERY_KEY | Required for normalized order creation and retry recovery | Canonical padded Base64 encoding of 32 random bytes; server-side only |
| AWS_ENDPOINT_URL_S3 | Required for image uploads | Neon S3-compatible endpoint |
| S3_BUCKET | Optional, defaults to uploads | Private bucket for reads, writes and cleanup |
| AWS_REGION | Optional; defaults to eu-central-1 | S3 signing region |
| AWS_ACCESS_KEY_ID | Required for image uploads | Server-side object-storage access key |
| AWS_SECRET_ACCESS_KEY | Required for image uploads | Server-side object-storage secret |

With intake disabled, the customer checkout shows an unavailable state while menu browsing and cart building remain available. Enable new orders in the dashboard without redeploying.

The application uses `S3_BUCKET` (default `uploads`). Existing metadata stores object keys only. Changing the bucket does not move existing objects. Keep it private; the app serves images through `/api/images/[id]` and never returns object keys or storage credentials. Do not configure bucket public access. Only server-side runtime environments need S3 credentials. `CRON_SECRET` is optional for manual administrator cleanup and required for the scheduled cleanup route; Vercel sends it as a Bearer token on scheduled requests.

### Permanent Club invitation

1. Sign in to administration, open restaurant Settings, save the public HTTPS address and confirm the saved restaurant name. Publish only intended changes since the catalog draft is shared. Open Club → Settings and check the link ends in /club on that public origin. Reload after edits made in another browser, preserving outstanding drafts first.
2. Copy the link or download membership-qr.svg. Print the invitation on A4 portrait at 100%, with browser headers and footers disabled. Confirm a single page, legible name, intact border and clear white space on all sides of the square. Try grayscale with backgrounds off. Trim outside the border.
3. Scan the screen, SVG and paper in normal counter lighting using the native camera on a physical phone. Check the displayed origin and exact /club path before opening. Test over cellular data. A loopback or .example fixture cannot serve a phone.
4. Open signed out and check the invitation and language. Scan again in a browser with an active membership session and confirm your own card. Verify no table is assigned, no order or visit appears and an existing table tab retains its original cart. Repeat for all three printed languages.
5. After changing domains, reload other admin browsers after preserving drafts. Copy the new link, paste it and verify its exact destination before sharing. An earlier clipboard write can still finish with the old URL. Replace printed signs and distributed SVGs. Existing copies continue pointing at the old domain, so retain control of it and its HTTPS certificate.
6. Table codes are separate ordering credentials. Rollback to M02-A removes management and leaves the existing public /club route intact.

### Club local capture

Use Node 26, Docker Desktop in Linux container mode, a local Docker context and a fresh PowerShell terminal. Run from the reviewed checkout after fetching the PR commit. Use only synthetic identities. The commands export tracked files without personal .env files and bind both services to loopback. Stop if a command fails or a port or container name is already in use. Do not substitute an existing application database.

```powershell
$work = Join-Path $env:TEMP ("clickmenu-club-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $work | Out-Null
git archive HEAD --format=tar -o "$work\source.tar"
tar -xf "$work\source.tar" -C $work
Set-Location -LiteralPath $work
npm ci
if ($LASTEXITCODE) { throw "Install failed" }
if ((Test-Path Env:VERCEL) -or (Test-Path Env:VERCEL_*)) { throw "Use a clean local terminal" }
foreach ($key in "DATABASE_URL_POOLED","GMAIL_USER","GMAIL_APP_PASSWORD","NODE_ENV","DOCKER_HOST") {
  Remove-Item -LiteralPath "Env:$key" -ErrorAction SilentlyContinue
}
$env:POSTGRES_PASSWORD = node -p "require('node:crypto').randomBytes(32).toString('hex')"
docker run --rm -d --name clickmenu-club-db -e POSTGRES_PASSWORD -p 127.0.0.1:55432:5432 postgres:17
if ($LASTEXITCODE) { throw "Database did not start" }
docker run --rm -d --name clickmenu-club-mail -p 127.0.0.1:1025:1025 -p 127.0.0.1:8025:8025 axllent/mailpit
if ($LASTEXITCODE) { throw "Mail capture did not start" }
$env:DATABASE_DRIVER = "postgres"
$env:DATABASE_URL = "postgresql://postgres:$($env:POSTGRES_PASSWORD)@127.0.0.1:55432/postgres"
$env:MEMBER_OTP_KEY = node -p "require('node:crypto').randomBytes(32).toString('base64')"
$env:CLUB_SMTP_CAPTURE_PORT = "1025"
$env:EMAIL_FROM_NAME = "Local Club"
$env:SITE_URL = "http://localhost:3000"
$env:TRUSTED_INGRESS_MODE = "vercel"
$env:TRUSTED_CLIENT_IP_HEADER = "x-real-ip"
$env:REALTIME_ENABLED = "false"
docker exec clickmenu-club-db pg_isready -h 127.0.0.1 -U postgres
if ($LASTEXITCODE) { throw "Wait for PostgreSQL and repeat the readiness check" }
npm run db:migrate
if ($LASTEXITCODE) { throw "Migration failed" }
npm run dev -- --hostname 127.0.0.1
```

Use [Mailpit](http://127.0.0.1:8025) on this computer only. The [official image](https://mailpit.axllent.org/docs/install/docker/) receives mail on port 1025. This local viewer can reveal synthetic codes. Never expose it publicly.

Open [Club](http://127.0.0.1:3000/club) or use the membership link beside the [menu](http://127.0.0.1:3000/menu) heading. Use the port printed by Next throughout. Choose a language, register with synthetic details and enter the newest code from Mailpit. Check the card, cashier view and reload. Sign out and use the same email after the one-minute cooldown. The API-only rehearsal below is optional. Use a different synthetic identity to test a fresh join in a second PowerShell terminal.

For repeatable browser evidence, run `npm run test:e2e:club` with Docker and Chrome. This command starts its own database, Next server and loopback capture. To also record, install the Playwright FFmpeg binary with `npx playwright install ffmpeg`, set `CLUB_REVIEW_DIR` to a fresh local directory outside the checkout and run the same suite. Keep artifacts private. The harness masks the verification code during recording. The commercial sample route exists only inside the generated test application. Run lint separately from browser fixtures.

```powershell
$origin = "http://127.0.0.1:3000"
$club = "$origin/api/club"
$jar = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$post = @{ Method="Post"; Headers=@{Origin=$origin}; ContentType="application/json"; WebSession=$jar }
$inputData = @{purpose="register";fullName="Local Test";phone="+21612345678";birthday="2000-02-29";language="en";email="test@example.org"}
$pending = Invoke-RestMethod @post -Uri "$club/challenges" -Body ($inputData | ConvertTo-Json)
$proof = @{purpose=$inputData.purpose;challengeId=$pending.challengeId;code=(Read-Host "Code from local Mailpit")}
Invoke-RestMethod @post -Uri "$club/challenges/verify" -Body ($proof | ConvertTo-Json)
$current = Invoke-RestMethod -Uri "$club/session" -WebSession $jar
if ($current.generation -cne $pending.generation) { throw "Club session changed" }
Invoke-RestMethod @post -Uri "$club/logout" -Body (@{generation=$current.generation} | ConvertTo-Json)
```

Confirm the welcome arrived once. After 60 seconds repeat from the challenge step with `$inputData = @{purpose="login";email="test@example.org"}`. For automated verification use `npm run test:e2e:club` with local Chrome and Docker. It provides its own isolated SMTP sink and database. After manual testing stop dev with Ctrl+C and stop only the two containers you created with `docker stop clickmenu-club-db clickmenu-club-mail`. Close the terminals to discard local keys.

### Owner Gmail smoke

Run locally outside CI and test runners with no Vercel markers. The CLI defaults an unset NODE_ENV to development after explicit opt-in. [Transport safeguards](ENVIRONMENT.md#club-authentication) apply even when credentials are present.

This is an explicit **real send** to one owner-controlled inbox. Use a separate clean terminal and a tracked-only checkout with dependencies installed, without any .env files. Do not use a shared customer address or list. Follow [Google's app password requirements](https://support.google.com/accounts/answer/185833) for an eligible account with two-step verification. Supply a dedicated app password privately. The command uses no database or real login challenge.

```powershell
Remove-Item Env:CLUB_SMTP_CAPTURE_PORT -ErrorAction SilentlyContinue
$env:GMAIL_USER = Read-Host "Sender mailbox"
$env:EMAIL_FROM_NAME = Read-Host "Sender display name"
$recipient = Read-Host "One inbox you control"
$secret = Read-Host "Gmail app password" -AsSecureString
try {
  $env:GMAIL_APP_PASSWORD = [System.Net.NetworkCredential]::new("", $secret).Password
  npm --silent run test:email:gmail -- --send-real $recipient en
} finally {
  Remove-Item Env:GMAIL_APP_PASSWORD -ErrorAction SilentlyContinue
  $secret.Dispose()
}
```

Use fr or ar in place of en for a separate deliberate send. Check the TEST subject, sender, text, rendering and inbox receipt. The synthetic zero code has no verification power. The utility reports only acceptance or unconfirmed delivery. On uncertainty inspect the inbox before another attempt. Never share terminal secrets or message captures.

### Club maintenance

Check the [delivery counters and welcome lifecycle](v3/DATABASE.md#immediate-otp-dispatch) before diagnosing quota failures. A branding outage leaves welcomes queued without spending a claim. Restore the catalog read and let maintenance drain the backlog. Treat interrupted claims as uncertain.

Use the existing daily 00:00 UTC GET /api/admin/images/cleanup with the existing CRON_SECRET bearer on the authorized deployment. Preview and unauthenticated requests are refused. Admin POST still only processes images. On authorized GET the route registers independent Next after-response work before starting image cleanup. Image counts do not confirm completion of the background work. No deployment schedule changes.

Each invocation clears up to 100 expired pending profiles, removes up to 100 expired sessions and quarantines up to 100 stale sending rows after ten minutes. It also attempts at most five queued welcomes. Missed runs, time limits or high volume can delay erasure and delivery beyond one day. Monitor counts and oldest timestamps by status, investigate generic background failures and invoke the same authorized GET again for backlog only with operational approval. It also runs image cleanup. Authentication checks expiry independently. Do not replay interrupted sends.

Before activation verify the M01-A ledger, trusted ingress, HTTPS, private configuration and the owner smoke. For rollback disable access to Club routes, drain in-flight work, revert the application and retain the additive schema and ledger. Review affected session revocation and pending-data cleanup with the owner. A rollback to M01-A removes the scheduled Club hook.

### Development-only browser harness variables

Run `npm run test:browser:checkout` locally with Chrome. The runner generates a loopback fixture app, mounts the checkout diagnostics there and uses synthetic in-memory data. See `docs/TESTING_STRATEGY.md` for the isolation boundary.

The harness-only `CLICKMENU_CHECKOUT_BROWSER_TEST` and `CLICKMENU_CHECKOUT_BROWSER_HEALTH_TOKEN` variables are generated by the isolated runner, not for manual deployment configuration. The health token is random per run. Do not expose either value to browser code or enable the harness outside its development-only loopback checks.

### Local PostgreSQL development

Use the same application values as Vercel in an ignored root `.env`. See [environment precedence and alternatives](ENVIRONMENT.md). Run `npm run dev`. No database setup is needed for an existing compatible deployment. Shared credentials allow local writes to live data.

For isolated PostgreSQL use `DATABASE_DRIVER=postgres`, a direct `DATABASE_URL` and no pooled URL. Docker PostgreSQL 17 on loopback is optional. Follow the [baseline procedure](#application-schema-prerequisite) only on a verified fresh target. Legacy transfer and standalone reset are retired.

For QR service retain both recovery keys, the saved ordering switch. Follow the [settings procedure](#m06-c-owner-procedure-for-ordering). QR links use the canonical SITE_URL. For private synthetic testing only, a loopback SITE_URL can target a local scanner. Keep intake disabled outside deliberately authorized environments.

The dish editor previews selected files locally. Done editing keeps the catalog draft. Discard dish edits restores the dish to its state when the editor opened, or removes a new unsaved dish. Save validates the draft, uploads staged photos and saves the catalog with their image IDs. Retrying after an ambiguous response reuses the staged keys and checks whether the catalog write committed. Restaurant admins receive generic upload failure guidance. Operators can inspect capacity in PostgreSQL.

Image removal is eventual: removing or replacing an image removes it from the menu on the next load, then cleanup deletes the stored object and releases its capacity slot. A browser may continue displaying a previously cached copy for the existing immutable one-year cache lifetime. Cleanup runs best-effort before each upload reservation and from `/api/admin/images/cleanup` on Vercel's daily schedule. Allow the plan's scheduling jitter and the next successful batch for eventual cleanup. Configure `CRON_SECRET` as a random base64url secret for the scheduled route; Vercel sends it as a Bearer token. No extra upload rate limit is used; the 300-row cap and 24-hour provisional expiry bound unattached uploads.

Use `npm run admin:password -- --reset` only for an intentional credential reset. There is no public provisioning endpoint.

Generate `TABLE_QR_RECOVERY_KEY` once with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`. It must be a canonical Base64 encoding of exactly 32 random bytes, is server-only, and must be stored in secret configuration rather than source control. Every application instance and deployment serving this database must use the same stable key; deployments must never generate a replacement automatically. Losing the key makes the stored recovery ciphertext unusable. Replacing it requires retaining the old key, decrypting and re-encrypting every current recovery ciphertext under the new key, verifying the results, and only then removing the old key. Keep a protected backup of the key.

Generate `ORDER_TRACKING_RECOVERY_KEY` locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`. Do not commit or paste the output into source control. It must be canonical padded Base64 encoding of exactly 32 random bytes, remain server-only, and stay stable across every application instance that may recover order tracking tokens. Order creation encrypts a recovery envelope with this key, and matching retries decrypt it. Do not generate a replacement automatically. Losing or replacing this key makes previously stored recovery envelopes unrecoverable; existing tracking tokens remain usable only if a customer already saved them. Key rotation needs a separately planned process that retains the old key and re-encrypts and verifies every stored envelope before removing it. Replacing the environment value alone is not safe.

## Neon WebSocket transaction adapter preview verification

Ordinary application reads and writes remain on the Neon HTTP client. The separate WebSocket adapter is for future workflows requiring an interactive transaction. Node.js 26 is selected by the repository's `"node": ">=26 <27"` engine requirement and is used by CI; Node 26 provides the global WebSocket required by the installed Neon driver. Cache Components is disabled (`next.config.ts` omits the opt-in `cacheComponents` flag). Adapter-using routes rely on the default Node.js runtime. The adapter checks the runtime before creating its pool.

The adapter lazily creates one process-local pool and reuses it across requests in that process. The pool allows at most two clients per process, retires idle clients after five seconds, and limits each client's lifetime to five minutes. It checks out a distinct client for every overlapping transaction, then commits or rolls back and releases the client before returning. The limit is not deployment-wide: concurrent Vercel function instances each have their own pool and can multiply total database connections. Before enabling transaction traffic, compare expected Vercel instance concurrency with the Neon project's connection limits and pooled-endpoint capacity. Process termination is not required for correctness because transaction completion and client release are explicit; idle and lifetime settings recycle connections during instance reuse. The adapter propagates server-side transaction errors; future route handlers must map them to safe responses without exposing SQL, parameters, connection strings, or raw driver details.

Before enabling a feature that uses the adapter, verify it in a Vercel Preview deployment with preview-only database configuration and synthetic test rows:

1. Confirm the deployed function uses Node.js 26 and the route is configured for `nodejs`, not Edge.
2. Invoke the transaction flow only through an authenticated, access-restricted preview route or preview-only feature. Do not add an unauthenticated database diagnostic endpoint.
3. Verify WebSocket connection establishment and a harmless `SELECT 1` in the transaction.
4. Verify multiple synthetic writes commit together; then force a controlled statement failure in a separate synthetic transaction and verify all of its writes roll back.
5. Hold a transaction-scoped advisory lock in one request and submit a second request for the same lock. Confirm it waits, then its subsequent statement sees the first request's committed row under `READ COMMITTED`.
6. Repeat with rollback and verify the waiter proceeds without seeing rolled-back data. Confirm failed transactions return errors to the caller.
7. Send sequential requests to verify connection reuse, then overlapping requests to verify separate transaction clients. Observe connection counts and idle cleanup/function recycling.
8. Measure request duration and test connection, lock-wait, and statement timeout behavior against Preview limits. Confirm callers return success only after commit completes.
9. Remove temporary preview-only verification code and synthetic data after the check.

Local PostgreSQL tests execute the production TypeScript order service and Drizzle persistence statements through the shared transaction runner using node-postgres. They cannot verify Neon WebSocket connectivity, Vercel's hosted runtime, deployment networking, Neon pool behavior, or request timeouts. No live Neon or Vercel Preview verification has been performed. Order persistence reads persisted catalog review fields inside its transaction; the domain readiness marker is not authorization and must never come from customer input. Catalog-review concurrency coverage through the production Neon adapter and route-authentication tests remain outstanding.

## First deployment

Follow the [release checklist](v2/ENGINEERING.md#m07-release-checklist) and separate owner authorization before any hosted steps. Verify the destination by [digital QR scan](v2/m06-g5/OWNER_CHECKS.md#digital-qr-procedure). Physical printing is outside acceptance.

1. Provision PostgreSQL and set DATABASE_URL (direct connection) and DATABASE_URL_POOLED (pooled Neon URL).
2. Use a verified clean target. Stop if pre-launch data or a historical ledger exists. Future pre-launch resets require separate owner authorization, independent verification of database and storage ownership and isolation, and a reviewed recovery plan for partial failure. Metadata removal cannot guarantee object removal.
3. Apply the committed ordered migration set with `npm run db:migrate` using DATABASE_URL. Old URL strings are not converted. Keep `CRON_SECRET` configured in Vercel for the daily cleanup route.
4. From a trusted interactive terminal with the target environment's selected database configuration, run `npm run admin:password` to initialize the administrator credential. Neon uses `DATABASE_URL_POOLED`; local PostgreSQL uses `DATABASE_URL` with `DATABASE_DRIVER=postgres`. Use `-- --reset` only for an intentional reset; this increments the credential version and revokes all sessions.
5. Set `SITE_URL` to the one canonical public origin. Production must use HTTPS and configure the trusted ingress contract below; local metadata retains its localhost default.
6. Configure TABLE_QR_RECOVERY_KEY before enabling table QR rotation.
7. Configure the same stable server-only `ORDER_TRACKING_RECOVERY_KEY` on every runtime instance before any normalized dine-in submissions. Leave new orders paused in the dashboard during setup.
8. Install with npm ci, run lint/tests/type-check/build, then deploy the production build with npm run start or a compatible Next.js runtime.

Use an independently verified fresh database target and isolated private object storage. Follow the [owner cutover](v2/HANDOFF.md#owner-cutover-at-m07) for any separately authorized pre-commercial reset. Neither a new subscription nor a bucket purge is authorized. Verify the cleanup schedule and scoped secret in the deployed environment. Deletion remains eventual and browser caches retain the existing lifetime.

The initial migration must only be used for a clean database. Do not run it over an existing schema or use this reset history to erase tables in a database that may contain data. For Neon, confirm the target is empty and obtain explicit approval before applying it.

The selected driver's runtime URL is required during `db/index.ts` module initialization: `DATABASE_URL_POOLED` for Neon and `DATABASE_URL` for PostgreSQL. A production Neon build needs a syntactically valid `DATABASE_URL_POOLED` even though it must not perform database requests during build. CI uses a fake, non-routable placeholder.

## Empty catalog and restaurant setup

Use a single compatible catalog writer build. Follow [Batch D writer isolation](v2/pre-m07-d/README.md#d-01--catalog-writers-and-contact-intent) before cutover or rollback. A pre-D server can discard contacts even at the current revision. Keep publication paused if incompatible writers can reach the database.

An empty database does not receive generated menu data. Public `GET /api/catalog` and the storefront return a blank restaurant catalog with no categories or dishes; the authenticated admin catalog setup starts at revision 0. Sign in at `/admin/login`, create and save categories at `/admin/categories`, then create dishes at `/admin/menu`. Enter prices through the frontend price input (stored as integer units at scale 1,000); dish images are optional. There are no seed dishes or prices.

Create each physical table in `/admin/tables` and use its generated QR code for that table. QR URLs contain opaque tokens, not table IDs. Rotating a QR token invalidates its previous token. Review the saved catalog revision using the TND price review control after checking its prices. Any subsequent full catalog save invalidates that review and requires review of the new exact revision. Empty catalogs cannot accept orders.

Do not enable order intake as part of initial setup. While paused, fresh eligible submissions return 503 and do not persist an order. Authorized exact session retries can still return committed results. Checkout acceptance requires an explicit dashboard action after the workflow has been reviewed.

## Operational checks

- GET /api/health/live tests the application runtime without database or storage access.
- GET /api/health/db requires the dedicated bearer credential. Expect 404 if disabled or unauthorized, 200 when ready and 503 on outage or timeout.
- GET /api/catalog reads the restaurant's singleton catalog; `shop` query parameters are ignored. Before initial setup it returns a blank catalog with no categories or dishes.
- /menu loads the singleton catalog after hydration; metadata lookup failure falls back to base metadata.
- /api/admin/catalog, /api/admin/catalog/review, /api/admin/history, /api/admin/settlement, /api/admin/dine-in/orders (including /summary and /[id]), /api/admin/images, and /api/admin/tables (including /[id], /[id]/rotate, and /[id]/recover) require a valid singleton administrator session.
- Production order submission and administrator sign-in depend on database connectivity and PostgreSQL-backed rate limits.
- Rate-limit counters are PostgreSQL-backed fixed windows shared by application instances, not process-local memory. Login permits 10 attempts per trusted IP and 30 failed password attempts for the singleton account per 15 minutes; orders permit 200 requests per trusted IP and 20 new orders per validated table row per 10 minutes; tracking permits 480 requests per trusted IP per minute, 120 malformed/unknown attempts per IP, and 60 successful checks per token fingerprint per 10 minutes. Matching order retries use the IP quota but not the new-order table quota; rotating a table QR does not reset its row-keyed quota. A rollback after the table quota charge does not undo that charge. Every 429 includes integer `Retry-After` seconds to the fixed-window reset. Old rows are opportunistically deleted during a 1% sample of limiter hits when their window start is more than 24 hours old.
- Production IP rate limiting requires `TRUSTED_CLIENT_IP_HEADER` to name the exact single-IP header supplied by the selected hosting ingress. Configure that ingress to remove any client-supplied value and write exactly one verified IPv4 or IPv6 address; comma-separated chains, malformed values, absent configuration, and absent header values are rejected, and IP-dependent endpoints fail closed with HTTP 503. Do not set this variable until the provider's header behavior is verified. Block public access to the application origin so clients cannot bypass the trusted ingress. The app does not use `X-Forwarded-For` or `X-Real-IP` unless that exact header is explicitly selected and its overwrite behavior is verified.
- Production requires an explicit `TRUSTED_INGRESS_MODE`; ingress configuration is validated lazily when an ingress-dependent request runs, and invalid configuration fails closed. The Vercel preset requires `TRUSTED_INGRESS_MODE=vercel` and `TRUSTED_CLIENT_IP_HEADER=x-real-ip`, and uses that single IP plus `X-Forwarded-Proto`. It assumes Vercel overwrites trusted values before invoking the app; repository code cannot verify edge behavior internally. Set `SITE_URL` to the one canonical HTTPS production origin. Preview environments retain that canonical `SITE_URL` and add their exact HTTPS preview origin to `TRUSTED_ADDITIONAL_ORIGINS` when administrator mutations must work there. Wildcards and automatic trust of `*.vercel.app` are not supported.
- For Cloudflare, set `TRUSTED_INGRESS_MODE=cloudflare` and `TRUSTED_CLIENT_IP_HEADER=cf-connecting-ip`, and configure an exact HTTPS `SITE_URL`. The origin must only be reachable through the configured Cloudflare path or otherwise be protected; Cloudflare must overwrite the trusted client-IP and scheme values. The application does not download or verify provider IP ranges.
- For another TLS-terminating proxy, set `TRUSTED_INGRESS_MODE=proxy-overwrite` and explicitly select a valid `TRUSTED_CLIENT_IP_HEADER`. The proxy must strip the corresponding client-supplied header, write exactly one verified client IP, strip and overwrite `X-Forwarded-Proto`, and prevent direct access that bypasses the proxy where infrastructure permits. An `X-Forwarded-For` selected header must contain one address, never an appended chain. Revisit this contract whenever the hosting provider changes.
- In production, HTTPS request URLs are secure; otherwise `X-Forwarded-Proto` is used only after ingress mode and client-IP header configuration validate, and its value must be one `http` or `https`. Secure cookie decisions use the same scheme result. Mutation `Origin` must exactly match `SITE_URL` or one configured additional origin; `Host` and `X-Forwarded-Host` do not affect production acceptance. The same validated `SITE_URL` is used for production table/QR URLs. Root metadata alone keeps a build-safe localhost fallback so `next build` does not require runtime ingress configuration; this fallback is not used by security checks or production table links.
- Direct loopback development with a platform ingress mode or without a configured identity header uses a dedicated, rate-limited development bucket and ignores forwarding headers. Non-loopback development requests without an explicitly configured trusted header fail closed. This local bucket is for a single developer and must not be used to expose a shared development server.
- Administrator login requires HTTPS in production. Scheme and cookie Secure decisions use the shared trusted-ingress result described above.
- Password initialization/reset audit events are stored without passwords or hashes in `admin_audit_events`.

## Troubleshooting

### Browser security headers

`next.config.ts` applies the browser security headers to matched routes. CSP defaults to `Content-Security-Policy-Report-Only`; set `SECURITY_HEADERS_CSP_MODE=enforce` to emit the same policy as `Content-Security-Policy`. Unset, blank, or unknown values remain Report-Only. This is read while Next.js builds its route header configuration, so changing the setting requires a new deployment. Keep it in Report-Only for one Vercel Preview cycle and enable enforcement only after reviewing browser-console violations.

The policy uses `script-src 'self' 'unsafe-inline'` for Next.js and the theme bootstrap; this is a compatibility compromise and is not equivalent to a nonce-based strict script policy. Development additionally allows `'unsafe-eval'` for framework debugging and omits `upgrade-insecure-requests` so loopback HTTP works. `style-src 'unsafe-inline'` supports current inline style properties and theme transition handling. `img-src 'self' https:` is intentionally broad because catalog images may use arbitrary HTTPS URLs; `data:` images are not currently used. Restricting/proxying catalog image hosts is future work.

The application does not emit HSTS; it relies on Vercel's platform `Strict-Transport-Security` response header. Vercel documents a two-year default for deployment responses, including `*.vercel.app`; after attaching the custom domain, verify HSTS on that domain with a deployed response before distributing digital table codes. No `includeSubDomains` or preload directive is configured. ClickMenu does not need cross-origin framing, so `frame-ancestors 'none'` and `X-Frame-Options: DENY` are set. COOP and CORP are `same-origin`; COEP is not emitted because it could block arbitrary HTTPS catalog images. Hosting-provider changes require reviewing this policy and the trusted-ingress contract together.

### Database routes or authenticated readiness return 503

Check the selected database URL and driver. In Neon mode, confirm `DATABASE_URL_POOLED` and Neon connectivity; in local PostgreSQL mode, confirm `DATABASE_URL` and that the local server is reachable. Client responses and server log messages are generic. A database connectivity failure returns 503; a missing catalog row is an expected blank setup catalog, not an error or demo data.

### Administrator cannot sign in

Check database availability and PostgreSQL-backed rate limits. Confirm the singleton credential was initialized and that the deployment proxy overwrites client-IP headers.

### Catalog save returns 409

Another save changed the stored revision. The dashboard requires explicit reload before replacing the draft with the current saved version.

### Images fail to load

Uploads accept JPEG, PNG, and WebP signatures, are capped at 700,000 bytes, and are stored in the configured private S3-compatible bucket. PostgreSQL stores only image metadata and object keys. Check database and object-storage availability and upload responses.

## CI

GitHub Actions runs the `quality` and `postgres-integration` checks on pull requests to `main` and pushes to `main`. The build job uses non-secret placeholder database and public-origin values and does not connect to an application database. See [CI and branch protection](CI_AND_BRANCH_PROTECTION.md) for the required checks and excluded workflows. Production and deployment verification requirements are otherwise unchanged.

## Staff realtime cutover

1. Inventory every writer and dashboard, including laptops, old deployment URLs and scheduled jobs. Verify the same restaurant database, Ably application and namespace privately. With namespace `main`, trusted dev, start and Vercel instances all use `clickmenu:restaurant:main:staff`. Restrict the server key to publish and subscribe on the intended resource. Enable REALTIME_ENABLED at build and runtime for CSP and delivery. Browser grants are subscribe-only for up to 300 seconds. Keep commercial secrets out of untrusted previews. Isolate independent databases with independent namespaces and credentials.
2. Rehearse with `npm run test:e2e:visit -- --realtime --expiry`. This uses disposable PostgreSQL, a synthetic key, intercepted device WebSockets and a loopback publisher. The second ticket must refresh with polling frozen and the outbox acknowledgment must commit. This does not validate hosted delivery.
3. During an owner-approved quiet window pause intake and staff writes, drain outstanding requests and remove old writers from traffic. Record pending counts by audience, retry time and lease. Verify a backup. Switch all trusted instances together. Old and new audiences cannot claim each other's rows. Overlap may strand extra notifications. Avoid dual publishing.
4. Reload every dashboard to obtain a new grant and an authoritative snapshot. Reconnect suspended devices. Allow outstanding grants to expire and inspect for old connections. Check an authorized service event in both directions using attached channel, matching event ID, dashboard read and database acknowledgment. Verify a disconnect still permits polling. Recheck pending counts on every audience before restoring normal service.
5. For rollback follow the procedure below before returning traffic to the previous build.

#### Roll back staff realtime

Restoring code alone can leave every dashboard on polling. A key narrowed to `clickmenu:restaurant:main:staff` cannot authorize an older environment-qualified channel.

1. Pause intake, settlement and staff writes. Drain in-flight work and isolate outgoing writers. Preserve the database and inventory pending counts, due retries and leases by audience.
2. Inspect the target release's channel builder and each trusted instance's effective runtime environment and namespace. Record the exact target for each. For example, the old builder with namespace `main` may require `clickmenu:production:main:staff` and `clickmenu:development:main:staff`. The retired misconfiguration `clickmenu:production:clickmenu-production:staff` is not a rollback target.
3. Verify server publish and staff subscribe permissions on each required resource. Restore the previously approved scoped credential or the minimum approved resource permissions if necessary. Keep browser grants subscribe-only. Confirm propagation to every target process, including saved deployment settings, before routing traffic. Stop if any target cannot be verified.
4. Restore all trusted instances together to the same schema-compatible version under restricted traffic. Expect separate delivery across environments on that release. Avoid dual publishing. Refresh authenticated dashboards, renew grants and confirm attachment to the exact channel. A connected socket alone proves no channel authorization.
5. On each audience trace an approved service change from committed outbox row through publication, acknowledgment, matching device event and subsequent dashboard read with polling excluded. Test disconnection and polling separately, then reconnect. Polling restores current state but cannot replay missed notifications.
6. Check pending counts, retry progress, leases and delivery errors again before resuming normal traffic. Preserve stranded canonical rows because the older dispatcher cannot claim them. Historical invalidations are refresh hints, never business commands. Never replay orders, payments or other mutations. Outbox reconciliation requires separate owner authorization and a reviewed procedure for that exact audience. The legacy retirement command below cannot handle canonical rows.

### Validate the database and channel before onboarding

Maintain a private inventory of restaurant, logical database, trusted writers, Ably application, namespace and permitted resource. Verify the direct and pooled connections refer to the intended data with the database owner. Check the effective credential restriction in the provider console. Compare an authenticated staff grant's channel with the expected resource without copying the JWT. Confirm subscribe-only scope and verify an authorized real invalidation against that database's outbox and the staff dashboard. Never derive a channel from a connection string or hostname.

Only replicas of the same restaurant database may share that mapping. Independent databases need independent namespaces and keys scoped to their resources. A namespace collision within an Ably app can disclose event IDs, aggregate IDs, types and versions across databases. Authentication and polling cannot correct a misconfigured mapping. The application has no persistent database-to-namespace binding. Stop onboarding if the inventory disagrees with the configured destinations.

Withhold commercial credentials from untrusted previews. Use a disposable database and isolated storage, leave realtime disabled or use an independent test resource with its own restricted key. Do not assume Preview or development mode isolates services. Automated visit tests use synthetic credentials and a loopback receiver. The delivery test holds a pre-publication list response, withholds the matching event through acknowledgment, then verifies an accepted SDK event followed by fresh session and list requests. It checks disconnected polling separately. Never send synthetic traffic on a shared restaurant channel.

### Retiring historical invalidations

Run only against the privately verified direct database target. The following example is read-only. Select a past UTC cutoff exclusive of any uncertain interval.

```sh
node scripts/reconcile-outbox.mjs --audience clickmenu:production:clickmenu-production:staff --before 2026-12-23T13:00:00.000Z
```

The only eligible route is the literal historical audience above. Only due, undelivered rows without live leases qualify. Accepted shapes are sessions.changed for sessions and operations.changed for catalog, ordering or an existing visit. Check totals and digest against a fresh inventory. Review unknown, deferred, delivered and leased rows separately. No business operation runs through this procedure.

**Separate written owner approval is required for deletion.** Confirm the target, retired route, cutoff, exact count and digest, verified backup, dashboard resynchronization and absence of old writers. Save a protected export of the reviewed rows. Only then may the operator append `--retire <approved-digest>` to the same command. The repeatable-read transaction locks up to 500 eligible rows with NOWAIT and rejects an oversized or changed nonempty batch. A zero-row repeat is harmless. It deletes only the reviewed invalidations without marking them delivered. Failures before commit roll back. On interruption rerun the dry run before further action.

Verify zero remaining eligible rows for that cutoff and compare protected audiences, outstanding leases, business counts and settlement totals with the preflight. For recovery after commit, keep writers stopped and restore only missing reviewed IDs from the protected export in a reviewed transaction with owner approval. Never restore over newer business data or forward obsolete messages to the new channel.

## M06 Club administration

Owner-managed cutover only. Verify backup, application compatibility and all six M05 ledger entries, ending at 20261226104952_reward_targets. Run the guarded npm run db:migrate before deploying the matched API, staff and customer code. The only new migration is 20261226153705_club_administration. SHA-256 of the LF SQL is `6639605383644ecd37b6a470715d89d12b043a958fb4dd16acfa53c544987964`. Confirm seven matching ledger entries, unchanged receipts, no implicit offers and successful private staff/member reads. No environment, association, Gmail, QR destination or scheduler change is required.

If a gift response is lost, never issue a separate gift as a retry.

1. If **Retry original request** is available, use it in the original tab. It resends the same request with the same key.
2. If that option is unavailable, sign in if needed and reopen **Give reward** for the same member. A reload or closing the tab discards the original request even if the session stays active. Compare the last gift with the intended recipient, reward and time. A missing history entry does not prove failure.
3. If the outcome is uncertain, stop issuing gifts for that member and escalate to the owner. Check the in-flight command, receipt, activity and award before resuming. Use **Start a separate gift** only for a genuinely new grant once the previous outcome is known.

If publication must stop, roll back the application together, leave the additive columns, immutable snapshots and audit evidence in place. Older clients lack new tier presentation and admin controls. Reconcile pending commands before resuming. Restore previous commercial terms by publishing a new revision through compatible code. Never downgrade the ledger or reuse a retired target. If a migration fails, verify transaction rollback and the intact prefix before retry.

## M07 communications

For the [UX-03C3 workspace](v3/UX-03C3.md), inspect Club → Campaigns → Email activity. Filter by campaign, customer and outcome. Tests are direct sends outside this history. If acknowledgement is lost, check the test inbox before another attempt. The interruption reminder is a tab-local hint, never a receipt. The manual exclusion and activation steps below still apply.

1. Keep both switches unset. Before deploying code, back up under the approved production change procedure, check the seven-entry ledger and rehearse [increment eight](v3/DATABASE.md#m07-communications) on an isolated copy. Use the guarded npm run db:migrate against the independently verified target only after authorization. Confirm hashes, constraints, triggers, sender state and the pre-existing queued intents before enabling any worker. No hosted change is part of this delivery.
2. For a client change, pause campaigns, drain outstanding attempts and verify mailbox ownership, available app-password support and sender authentication. Replace server-only GMAIL_USER, GMAIL_APP_PASSWORD and EMAIL_FROM_NAME together. Revoke the superseded password after cutover. Confirm SITE_URL and saved public URL identify this restaurant. Check capacity across other apps and manual mail. Never rotate accounts to evade a limit.
3. Owner only, after explicit live authorization, use a trusted environment without capture and run `npm run test:email:gmail -- --send-real recipient@example.org en` with one controlled address substituted. This standalone command sends one marked dummy login example outside application counters. Check From, display name, inbox and spam, plain text and actual client rendering. The login example has no artwork or link. In a separately authorized marketing environment use Send test with artwork and a configured Club link for one controlled recipient. Check the link destination, images on and off, all three languages and RTL. Never test using Send now.
4. Confirm membership activation independently. Set CLUB_NOTIFICATIONS=enabled only after review of queued earned benefits and birthday policies. Leave CLUB_MARKETING unset until the owner verifies marketing permission, sender requirements, an operational suppression procedure and every intended recipient. OTP verification grants no marketing permission. There is no per-member suppression UI or automated unsubscribe pipeline. If exclusions cannot be guaranteed leave marketing disabled. Only then consider CLUB_MARKETING=approved.
5. No communications job is in vercel.json. Verify authenticated maintenance before publishing. Send now only queues due work. Even with mail disabled an authorized call sweeps up to three unreferenced campaign images older than a day. Arrange separate authorized cleanup if scheduling stops. After approval propose a separate Vercel Schedules GET to /api/maintenance/communications with the existing bearer mechanism, UTC cron `*/30 * * * *`. Verify authorization, Production scope and Preview inactivity. Preserve daily image and membership maintenance. The [Hobby schedule limits](https://vercel.com/docs/schedules/limits) permit a 15-minute minimum interval with a 15-minute jitter window. Thirty-minute cadence costs at most 1,488 planned runs in 31 days. Check the 5,000 team run allowance including manual and other runs, database wake time, function usage and project eligibility before activation. There is no precise delivery time. Missed ticks leave work due.
6. The app partitions one mailbox into 400 OTP allocations per 24-hour window (registration at most 300), 50 welcome attempts and 40 other attempts including at most 25 campaigns and tests. This totals 490 across fixed windows. Window edges can concentrate sends. Bulk cannot borrow authentication slots. Non-auth worker counters use a sender digest. These controls cannot measure Gmail capacity, other mailbox use or provider rolling limits. [Gmail guidance](https://support.google.com/mail/answer/22839?hl=en) mentions over 500 messages per day and possible restrictions for 1–24 hours. No Workspace allowance is assumed. At 25/day, even 1,000 recipients require at least 40 windows. Do not launch time-sensitive offers against a large backlog.
7. Refresh Campaigns, compare pending, processing, accepted, failed, skipped and uncertain counts and check individual Club email history. Pause a campaign for a temporary stop, cancel to end pending work. Remove marketing approval and redeploy for a global marketing stop. Leave OTP, existing welcome maintenance and membership switches alone. In-flight submissions may complete. Never recreate grants or assume inbox receipt. An account restriction blocks new worker and test reservations for 24 hours. OTP has separate controls but the same provider can refuse it. Verify credentials, service and mailbox activity. Require a fresh challenge for login. Do not clear counters.
   For an exclusion, pause every affected campaign before the next claim. Under separately authorized database operations, verify the exact campaign and member IDs against the owner's exclusion record. In a transaction lock the paused campaign row for update, then use bound parameters for `UPDATE mail_jobs SET status='skipped', updated_at=greatest(created_at,floor(extract(epoch from clock_timestamp())*1000)::bigint) WHERE campaign=$1 AND member_id=$2 AND status='queued' RETURNING id`. Verify one row before commit. On any mismatch roll back, keep paused and reconcile claims and grants. A skip stops that job only. Check every future audience separately. If an exclusion cannot be guaranteed, cancel pending work and keep marketing off. This procedure cannot retract an earlier grant or SMTP submission.
8. After interruption, reconcile provider evidence, receipts, wallet and customer history. Allow ten-minute leases to expire and a worker sweep to quarantine abandoned claims. Do not replay uncertain sends. For a lost publication acknowledgement retry only the original command in the open tab. If unavailable refresh and verify the frozen audience and history before any new publication. Resume only after resolving the cause and checking remaining validity. For rollback stop scheduling, disable marketing and notifications, drain or reconcile leased work and retain the additive ledger and evidence. Prefer a forward fix. Never run a previous worker against pending M07 jobs or erase awards to roll back mail.

## M08 reporting operations

For a reporting 403, reopen the current dashboard and check that the proxy preserves X-ClickMenu-Report and the configured trusted origins. Direct navigation to the JSON URL is intentionally denied. Keep session cookies private. Two preliminary calls can overlap. Failed sessions have their own counter. A local capacity refusal charges neither staff allowance. A database-wide collision after admission retains both charges. See the [report lifecycle](v3/REPORTING.md#admission-and-access).

No migration, scheduled task or activation is required. For a failed Overview refresh, check staff expiry, restaurant dates and redacted query errors. Continue reconciliation in History. Never replay payments or campaign jobs to repair display values. See [recovery and plan evidence](v3/REPORTING.md).

[Overview admission](v3/REPORTING.md#admission-and-access) may return 429 under contention or exhausted reporting windows. Respect Retry-After and refresh manually. Sign in on 401. On repeated 503 inspect redacted connection, lock and statement failures. A canceled query can still occupy the reporting slot until completion or timeout. Keep History available and never repeat settlement to refresh a report.

## UX-02 Club migration window

Schedule a maintenance window for migration nine, `20261229080000_club_points`. Replacing the checks on `loyalty_policies` and `issued_rewards` takes PostgreSQL `ACCESS EXCLUSIVE` locks. They block ordinary reads as well as writes. Plan for both locks to remain through the voucher backfill until the migration transaction commits. Determine the window using a representative isolated rehearsal with the deployment migrator. Hosted lock waits and backfill duration have not been measured.

1. Announce temporary unavailability of Club, member profiles, wallets, reward selection, affected checkout and staff operations. Pause maintenance workers and place all application instances serving these paths in maintenance mode. Drain in-flight reads and writes before starting.
2. Verify the target and the eight-entry ledger, then run the guarded migration with compatible application releases ready. If blocked or interrupted, keep maintenance active, inspect blockers and verify the ledger and transaction outcome before retrying.
3. After commit, verify the ninth entry and the earning, compensation, points and prize-publication triggers. Start compatible instances with traffic still restricted. Confirm member and wallet reads, the published stamp status and settlement readiness before reopening affected routes and resuming workers. Preserve previously issued rewards on rollback.

## UX-03C1 | Customer directory verification

Deploy application code with the existing migration 11 ledger. No new environment variable, worker, dependency or migration is required. Use synthetic records in isolation for payment and reward checks. Verify admin-only access at /admin/club?section=customers, public-section reload, earned versus published rates, a reversal and return focus. The prior application can be restored without a schema rollback. Keep private review captures off public hosts.

## UX-03C2 | Birthdays and manual gifts

No schema, delivery or environment change. In Club → Rewards choose **Set up birthday rewards** or **Edit program**. Enable, choose a reward, set the window and use **Review changes** then **Publish changes**. For seven dates choose **Around the birthday** and ± 3. An explicit date range does not repeat. Turning off clears the default offer and leaves personal offers and existing grants intact.

Under Customers → member → Birthday choose **Use global settings**, **Personalize reward** or **Disable for this member**. For a correction choose **Correct birthday**, enter the date and reason, then **Review correction** and confirm. Check recent corrections and annual grants. Personal changes can issue a reward immediately. Reminders at seven days, one day and the birthday depend on eligibility and the existing maintenance worker.

For a manual gift, verify the member code, choose **Give reward**, inspect the latest staff gift and use **Start a separate gift** only for a new entitlement. Choose the reward, inspect conditions and local dates, then **Review gift** → **Add to wallet**. Confirm the award in Reward history. Check **Refresh status** or Email history for provider acceptance separately.

After interruption use **Retry original request** in that tab. After a reload, closed tab or expired session, sign in if necessary and reopen the same member. Compare the last committed gift, time and terms. If uncertain, stop and have the owner verify activity, receipt and award. Never recreate a missing acknowledgement from filtered history or resend a gift because email failed.

## UX-03C2 corrective review

No migration or new environment settings. For dependency updates see [maintenance and override removal](v3/SECURITY_ACCEPTANCE.md#ux-03c2-corrective-review).

In the selected member's Reward history choose View visit on a redeemed award, inspect gross, benefit and collected amounts, then use Back to reward history. The short reference is for display only. For reversed or unavailable evidence inspect Visits and financial History. Never infer a settlement from a similar timestamp or total.

For [campaign recovery](v3/UX-03C3.md), retry the retained original command after a lost acknowledgement, even after switching languages. If only a reminder survives, check the saved state and activity before acknowledging. For uncertain test mail, verify the recipient inbox before considering another test. Local MIME acceptance establishes no inbox delivery or authorization to enable production mail.
