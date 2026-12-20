# Batch D · Storefront and private local testing

Base [PR #83](https://github.com/MA-Hosni/ClickMenu/pull/83) at `4a8d803db20e345bc9e480108a980e189dfd8ed5`. [Main CI](https://github.com/MA-Hosni/ClickMenu/actions/runs/50503603924) passed. Pending independent review. Continue using the [owner checklist](../m06-g5/OWNER_CHECKS.md) and [22 contracts](../CONTRACTS.md#acceptance-scenarios). M06, S9, S10, DEAD-3 and operations remain open.

## Windows quick start

1. Once per machine, install Node 26 with npm, Git, Chrome stable, Docker Desktop with the local Linux engine and OpenSSL 3 on PATH (also checked in the standard Git for Windows installation). Use a private Windows account and PowerShell. Start Docker Desktop and run `docker pull postgres:17` once if absent. No Playwright browser download is needed for this command.
2. Use a clean separate checkout without secrets. Run `npm ci` once per checkout and again after lockfile changes. Record `git rev-parse HEAD`. Allow temporary space for a second Next build and PostgreSQL. Close other test runners in this checkout. No application environment file is required.
3. Each session, start Docker Desktop and run **`npm run localtest`** from the repository root in a private interactive terminal. Keep it open. Never record the terminal. On missing prerequisites follow the diagnostic and restart. A remote Docker endpoint is refused. The [preflight](../../../scripts/localtest.mjs) restricts inherited variables and calls the [production owner runner](../../../tests/e2e/owner.mjs). It copies the app into a temporary workspace, applies H4 to fresh PostgreSQL 17, builds locally and uses temporary, pinned HTTPS. It automatically selects loopback ports for ingress, backend, database and simulated storage. Realtime stays off. Synthetic ordering is on. Do not accept TLS warnings or change Windows trust.
4. Wait for READY and check the photo, fixture and window messages. The password and private table links are in this terminal only. The three independent Chrome contexts open the public menu (B), registered Table 1 (A) and staff login. To test a viewer, open the same Table 1 address in B after A claims it. Use only these contexts. External sites are blocked by the launcher. Inspect contact destinations without calling or visiting them.
5. `url` repeats the origin. `open` launches three fresh contexts without the prior browser identities. Keep the original owner window for recovery. Type **`stop`** and Enter and wait for cleanup. Ctrl+C is handled, but allow the process to finish. Forced termination or a Docker outage can interrupt cleanup. Check the exact invocation name and matching `clickmenu.visit` label before investigating leftovers. Never prune or sweep. Each clean stop discards the temporary app, database, photos, browser contexts, credentials and keys. Local status logs under ignored `audit-captures` remain private. A restart creates new links and identities.

### Fixture guide

Tables 1–2 are vacant, 3 pending, 4 confirmed, 5 bill requested and 6 settlement-ready. History has cash payment, unpaid departure and card reversal examples on 7–9. Check each before use. Incomplete fixtures leave the affected checks open. Use a **new** table in the UI for QR download and rotation because seeded token hashes are for the launcher links. Eight local photos, reviewed prices and nine dishes include water with optional ice (free) and fresh lemon (1.500 TND). Check the numeric checkout total separately. Change, publish and clear the demonstration contacts, check the reloaded public menu and review prices again after full saves. Social handles are synthetic and account ownership is unknown.

## Android preparation

**Physical acceptance remains NOT TESTED.** Prefer a private USB cable and an isolated disposable Android test device/profile. This uses existing hardware and free Android SDK Platform-Tools. No hosted relay is needed. [VS Code private forwarding](https://code.visualstudio.com/docs/debugtest/port-forwarding) requires authenticated access, can expose sensitive paths to a relay and introduces another origin and proxy chain. A different Host fails this ingress. Plain LAN serving also fails the trusted HTTPS requirement. Never publish a port or forward the ordinary desktop session.

1. Run `npm run localtest:android` for local diagnostics only. Install [Platform-Tools](https://developer.android.com/tools/releases/platform-tools) separately if needed. Verify the phone permits a temporary user CA and the required USB debugging. If device policy prevents this, stop. Do not use a personal or managed profile where additional trust is inappropriate.
2. With separate owner approval, run `npm run localtest:android -- --prepare`. It builds a new loopback-only session. [The helper](../../../tests/e2e/owner-https.mjs) issues one short-lived server certificate for 127.0.0.1 and removes its disposable signing key before showing the public issuer path, name and SHA-256 fingerprint. It never installs trust or connects a device. Wait for READY. Keep the exact HTTPS origin and port P shown in this session. A restart requires a new setup.
3. On the dedicated phone enable Developer options and USB debugging, connect by USB and approve only this computer after checking its fingerprint. Check `adb devices` privately. Use exactly one authorized device. Transfer **only** the displayed public `ClickMenu-USB.crt` via USB. Verify its SHA-256 certificate fingerprint against the private terminal. Under Android security settings, use Encryption & credentials → Install a certificate → CA certificate if supported. Names vary by device. Verify the installed test issuer. A user CA changes trust in that profile, and clients may handle CA constraints differently. Never copy keys, disable verification or ignore a warning.
4. Check `adb reverse --list`. If P is already mapped, stop. Substitute the numeric P on both sides of [ADB reverse](https://developer.android.com/develop/ui/views/layout/webapps/access-local-server) using `adb reverse --no-rebind tcp:P tcp:P`. Map only the HTTPS ingress. Keep the backend, database and image service private. This puts the same loopback origin on the phone. Other apps on the device may reach it. The ingress overwrites forwarding headers with the socket identity, so both devices share loopback admission.
5. Open the exact READY origin in normal Android Chrome. Confirm trusted HTTPS, secure context, secure cookies, same-origin login and writes, images via the app, storage across reload, tab coordination and private tracking. Create a fresh table on desktop. Confirm the QR uses the same `SITE_URL` and port. Check that the native camera opens the complete link in the same browser profile. If the camera rejects loopback, Chrome rejects trust, storage is ephemeral or origins change, leave the affected check open. Follow [phase 3](../m06-g5/OWNER_CHECKS.md#phase-3--android-chrome-and-digital-qr). Never publish codes, URLs, screenshots containing secrets or credentials.
6. Sign out and clear only this synthetic origin's browser data. Remove this one mapping with `adb reverse --remove tcp:P`. Verify removal. Remove the named user CA and its downloaded copy, revoke this debugging authorization, disconnect and restore debugging settings. Type `stop` on the computer. Check cleanup even after a failed check.

## Review notes

- The submitted patch applied to the base. Only the patch was available as a design reference. The implementation retains the existing typography, category rail, filters, sheet and cart. The toolbar is bounded by the menu section and uses natural page scroll. A ResizeObserver and visual viewport changes switch to normal flow when the controls need at least 45% of visible height. Deep changes return to a fixed anchor without remounting search. Keyboard focus is scrolled clear of the measured bar. A short landscape reproduction initially put search far above the viewport. The corrected 740 × 230 run kept it visible and placed a previously covered dish action below the bar.
- The existing customer `included` key described zero option prices only. Strict numeric zero now displays Free, Gratuit or مجاني on cards, details, optional extras, item Add and priced cart lines. Cart reconciliation leaves invalid and unavailable amounts null. A zero base plus paid extras uses the resulting line price. Totals and staff amounts retain numeric TND. Currency math, admission, checkout, receipts and settlement are unchanged.
- [Settings validation](../../../features/catalog/catalog-validation.ts) is shared by client drafts, server saves, reload and recovery. Stored settings omit empty fields. See [contact intent](#d-01--catalog-writers-and-contact-intent) for PUT semantics. The existing catalog payload, revision and image transaction carry the optional strings through [public reads](../../../features/catalog/catalog-store.ts). No migration or cache layer. Full publication still clears price approval. The existing body cap covers the 100-item, 20-category, 12-option fixture with long contact values.
- Footer URLs use exact HTTPS hosts and direct profile forms. Bare/www and Facebook mobile/web hosts, numeric Facebook profile IDs, simple people paths, Instagram handles and TikTok @handles are supported. Share queries and fragments are dropped from links, except the validated Facebook profile ID. Publish public profile URLs only. Saved settings are public. Shorteners, redirects, embedded credentials and posts are unsupported. Phone checks cover local eight-digit numbers and formatted + international numbers, with +216 for local dialing. Validation checks syntax, not reachability, actual number allocation or account ownership. No third-party widgets or requests on page load.
- The owner runner uses its existing invocation-specific Docker label, dynamic ports, temporary application copy and cleanup. Four interactive Windows desktop sessions reached READY with different PostgreSQL 17.12 containers. Read-only checks confirmed the H4 ledger, one administrator, reviewed catalog, four contacts and nine tables. All four opened three Chrome contexts, then removed their containers and runtime. The last two used the final launcher and fixtures. One stopped with the terminal command and the other with Ctrl+C at READY. A separate Android preparation session reached READY, verified TLS with its public issuer, returned 200 on the expected Host and 400 for a mismatched Host, then cleaned up. No device or trust changes. ADB was absent from PATH.

## Visual comparison

Actual Chrome captures from the base with a synthetic maximum fixture and the revised storefront. One registered-table context per comparison sequence, adding one dish at each width. The short-lived confirmation and populated cart are intentional. Mobile keyboard behavior still needs device testing.

| CSS width | View | Base | Revised |
| --- | --- | --- | --- |
| 320 | English · start | [Before](before-320.jpg) | [After](after-320.jpg) |
| 375 | French · dark · middle | [Before](before-375.jpg) | [After](after-375.jpg) |
| 390 | Arabic RTL · end | [Before](before-390.jpg) | [After](after-390.jpg) |
| 768 | French · dark · 150% root text | [Before](before-768.jpg) | [After](after-768.jpg) |
| 1024 | English · deep search | [Before](before-1024.jpg) | [After](after-1024.jpg) |
| 1440 | Arabic RTL · footer | [Before](before-1440.jpg) | [After](after-1440.jpg) |

[RTL category selection](category.jpg) · [320px Arabic footer at 150% with cart](footer.jpg) · [Free dish and paid extra](extras.jpg) · [Published contact fields in French dark mode](settings.jpg)

## Verification

Windows, Node 26.13.1, lockfile install, Chrome stable, Playwright Firefox and WebKit, Docker Desktop Linux. No dependency, migration or CI changes.

| Check | Local result |
| --- | --- |
| TypeScript, ESLint, production build, private source-map guard | Passed. Production dependency audit found zero vulnerabilities. |
| Unit | 593 passed. Added three contact cases, one catalog body limit case and two launcher isolation tests. |
| Checkout | 456 passed. Added three language cases, publication and clearing, maximum-menu workflow and short landscape focus. Updated the zero water expectation. Numeric bill assertion retained. |
| Cross-engine | 27 workflows × 3 engines = 81 passed. The new maximum-menu case ran in all three. |
| Smoke and app health | 5 and 1 passed. |
| Disposable PostgreSQL 17 | Dine-in orders, tracking recovery, transactions, schema, catalog review and image lifecycle passed. The latter adds public contact persistence and removal. |
| Documentation and Git | Local links, headings, 16 gallery files, 22 matching scenario numbers, H4 SQL and snapshot hashes and whitespace verified. |

The first image lifecycle extension tried to assign settings on a JSON string. The corrected fixture adds them before serialization and all 13 assertions passed. One concurrent lint invocation included generated Next files from an active temporary browser server. Unfiltered lint passed after cleanup. No retries were enabled. No physical device, camera, hosted rehearsal or commercial approval is claimed.

## Independent review corrections

[Review 6426892006](https://github.com/MA-Hosni/ClickMenu/pull/84#pullrequestreview-6426892006) examined `186ab4e`. The gallery and original verification above are retained. The corrections preserve the design, database schema, prices and financial calculations.

### D-01 · Catalog writers and contact intent

A local reproduction paired validators, PUT handlers and catalog operations from `4a8d803` and `186ab4e` with a synthetic serialized persistence adapter. Both directions returned 200 and advanced revision 7 to 8. The address edit persisted. The returned and stored phone disappeared in both cases.

| Writer → server | Corrected behavior |
| --- | --- |
| Pre-D admin → corrected server | The older client strips unfamiliar properties. For an existing revision the handler reads the saved catalog once when a contact key is absent. It preserves only omitted contacts at the matching revision. The address and phone both survived in the response and stored payload. |
| Corrected admin → corrected server | The client sends all four fields. Empty strings request removal. Validation omits cleared values from storage. No extra read. The normal image transaction and revision check still govern writes, including races after the compatibility read. Full saves invalidate price approval. |
| Corrected admin → pre-D server | The old server can still return 200 after committing a lossy replacement. The client compares normalized contacts before accepting the acknowledgement. A mismatch raises the existing conflict/error state and retains the draft, including edits made in flight. It cannot undo that write. |

Explicit blanks exist only on the wire. The expected snapshot for uncertain photo recovery stays canonical. An earlier Batch D tab that omits a cleared field will preserve its prior value on a corrected server. Reload admin clients before editing. A prior GET that already hid contacts can also make a missing value indistinguishable from a blank. Matching revisions alone cannot detect this.

**Pre-launch writer isolation.** Use only the corrected build on a fresh commercial database. Keep previews and older builds on separate disposable databases. Before cutover or rollback, pause admin publication, drain outstanding writes and exclude old writers from the target database, including direct deployment URLs and background utilities. Verify routing and database access, then reload every admin tab and compare the approved contacts, saved catalog and public menu before resuming. If isolation cannot be confirmed, keep publication paused. Do not allow an incompatible rollback build to write the current catalog. If a lossy save occurred, preserve unsaved edits privately and reconcile against the last approved copy on a compatible build before republishing and reviewing prices. Redeploying alone cannot restore discarded data. No version flags, historical adoption or hosted changes.

The PostgreSQL 17 integration runs real PUTs and public reads. It verifies the four fields, no compatibility read on complete intent, unrelated edits, a single explicit clear, stale revisions and a concurrent save between preservation and write. Both conflicts returned 409. The browser regression reproduced false success before the correction and now checks the error and newer draft.

### D-02 · Focus continuity

[Discussion 4990342620](https://github.com/MA-Hosni/ClickMenu/pull/84#discussion_r4990342620). Before correction an already focused dish stayed underneath the newly pinned bar. Measurement now installs the new scroll offset first. Only a change in pinned height with an overlapping focused result requests instant alignment. Unpinning retains the existing toolbar focus repair. No focus transfer, timers or extra observer. The regression focuses once at 375 × 220, grows to 375 × 812 and increases toolbar height again, checking visibility and focus throughout.

### D-03 · Owner reopen

[Discussion 4990342622](https://github.com/MA-Hosni/ClickMenu/pull/84#discussion_r4990342622). Only the initial launch requires the seeded phone. At this checkpoint every registered-table window still required a free price, enabled dish and decoded photo. D-04 below supersedes those reopen assumptions. A permanent browser case exercises the shared verification helper on initial and phone-free menus.

An interactive production launcher session used temporary local Playwright instrumentation to drive the real admin UI. Initial checks passed. A different synthetic number was published and reloaded at revision 3. The terminal `open` command showed that new link. Clearing and republishing removed the stored key at revision 4. A second `open` showed no telephone link. Both PUT responses and independent read-only PostgreSQL checks matched. Both reopen cycles opened all three windows without warnings. `stop` removed the disposable container and runtime, and the checked database, storage and ingress ports were released. The temporary instrumentation was removed.

### Corrective verification

TypeScript, unfiltered ESLint, all 593 unit tests, all six disposable PostgreSQL suites, production build and private-map guard passed. Image lifecycle now includes 14 assertions with the additional writer case. Full Chrome checkout passed 459/459, adding pinning, lossy acknowledgement and owner reopening. The isolated cross-engine run passed 84/84 (28 workflows across Chrome, Firefox and WebKit, adding the focus transition). H4 hashes, 22 scenarios, local references and whitespace verified. No gallery changes.

Before correction the focused Chrome checks reproduced both obscured focus and acceptance of a lossy response. During implementation all three engines caught a second overlap when padding increased without a content-size change. Observing the border box fixed this with unchanged assertions. A subsequent workflow run alongside Chrome passed 83/84. WebKit timed out waiting for initial hydration in the paid-owner restart fixture before any submission. The cause is unconfirmed. The complete isolated run passed with the original timeouts, no automatic retries and no checkout changes. No physical-device or hosted acceptance.

### D-04 · Reopening an edited catalog

[Review 6427126789](https://github.com/MA-Hosni/ClickMenu/pull/84#pullrequestreview-6427126789) and [discussion 4990543593](https://github.com/MA-Hosni/ClickMenu/pull/84#discussion_r4990543593). The positive-only fixture failed on the seeded Free assertion before the fix. Startup still requires the original telephone, Free price, enabled dish and decoded photo.

After publication finishes, type `open`. The registered-table check makes one uncached same-origin public catalog read and checks the rendered dish count. It expects an enabled button when a dish is available, disabled controls when all are sold out, and a decoded uploaded photo when one is published. Without uploaded photos it checks the accessible image or fallback. An empty menu must show its empty state. A retired launcher table link still requires a valid replacement address. Use the current table link privately after rotation.

In an interactive production launcher session, temporary local instrumentation published three edits through the authenticated catalog API. Read-only checks confirmed nine positive-priced dishes including eight available dishes and eight photos at revision 3, nine sold-out dishes without photos at revision 4, and an empty catalog at revision 5. Each reopen passed all three windows. Stop removed the temporary runtime and container and released the checked ports. No owner resources were used.

All 13 focused Batch D Chrome tests passed. Four new cases cover positive-only pricing with a verified image decode, sold-out dishes with photos, available dishes without photos and an empty catalog. TypeScript, ESLint and 593 unit tests passed. This test-only correction did not rerun the full local browser or PostgreSQL suites.
