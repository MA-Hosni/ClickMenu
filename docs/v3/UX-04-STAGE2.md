# UX-04 Stage 2 | Member checkout and Club corrections

[Stage 3](UX-04.md#ux-04-stage-3) supersedes the pending profile-read and cross-route history behavior. This Stage 2 record retains the earlier observations.

This updates the [Stage 1 record](UX-04.md) on [draft #120](https://github.com/MA-Hosni/ClickMenu/pull/120). A is 19d63be70133fde9c8068925ca5d5ca6fba77287, B is cca5c9d93db8e43e62b54b7fb4980dbbfb2ccaa6 and C is 3a73a1ffcb4a4f94dbada5aea91f19cb3d2c18f0. The subsequent c9e6ee6 and 4bd421f test-only changes and delivery notes leave C runtime code unchanged.

## Correctness

### Original findings and reproduction

On cca5c9d, twice hiding and resuming issued three competing reads. Logout observed one session request where two were required. A successful save left the old greeting after navigation, even with a recovered acknowledgement. Cancelling Back shortened a four-entry history to three. Gates exercise the same race on each side. Browser recordings show page content. Native prompts, request gates and simulated visibility events are outside the captured viewport.

### Reward visibility and reservation recovery

The view sequence suppressed stale results but also lost ownership of the pending reservation. A per-tree map now tracks one completion per checkout scope separately from visible state. Hidden data clears immediately. A returning view waits, coalesces signals and reads authoritative state before it can submit. An ambiguous change requires explicit review. Peers receive an invalidation, never the reward proof. The unpaced timings below were taken on 2649538. The extended mobile recording and walk.json use the final code. In the recording a percentage is replaced with a voucher, removed and followed by a lost birthday response. Refresh recovers the hold before ordering.

### Logout confirmation and account isolation

Forcing refresh still allowed reuse of an in-flight session read. An acknowledged logout now invalidates that read before confirmation. Older results cannot resurrect a member. The deterministic gate keeps a real authenticated response pending and simulates the logout reply. Separate Club journeys exercise actual revocation, timeout, reload, replacement, conflicts and retry limits.

### Profile-save consistency

Completion used to depend on the editor remaining mounted. MemberReads now owns the write and uses one revision and value comparison after a missing acknowledgement. Success clears matching identity and history and tells live peers the public generation. UI callbacks remain mount guarded. Two-page checks require the new greeting in both tabs, one write and one local refresh.

### Browser history and discard protection

Pushing the current URL during cancellation pruned Forward. A fast Enter could also precede the initial effect. The first push now stamps its outgoing entry synchronously. The workspace reverses the known delta with history.go, using the Navigation API index or a stored position. Repeated cancellation preserves the draft, query, fragment and Forward. Accept, Back and reload exercise the real browser stack. If direction is unknowable on an unmarked same-document entry, replacement preserves the forward stack but cannot reconstruct an unknown entry. External documents rely on native unload protection.

See the [race tests](../../tests/e2e/club-corrections.mjs), [Club journey](../../tests/e2e/club-navigation.mjs) and [reward journey](../../tests/e2e/rewards.mjs). A failed comparison never retries the profile write. A stale generation cannot invalidate the replacement account. Visibility simulations exercise real browser events and real database writes, without physically switching an operating system app.

Hidden views discard private data. No member data is added to persistent storage. The server still resolves ownership from the active session and registered seat, locks the member and snapshots the name. Guest text grants no membership. A changed identity cannot authorize an old proof. Earlier orders and exact replays retain the original name. Association requires the tier foundation and the server launch flag CLICKMENU_ASSOCIATION_ENABLED=1. With it off, customers use the optional guest field. Only public generation tags travel on profile invalidation.

Private reads keep the 15-second identity, 30-second history, 10-second wallet and five-minute maximum retention contracts. Earlier session, restaurant-day and entitlement deadlines win. No new storage, dependency, endpoint, migration, pricing, grant or settlement rule.

## Matched local production results

Earlier observations were 52 requests and 567 wallet calls before UX-04 versus 60 and 840 in Stage 1. Those windows did not establish a fully drained comparison. The same builds now both reach 60 requests and 840 core calls, plus occasional rate-limit cleanup. A second wallet read after order acceptance accounts for 480 calls. Ending observation at the receipt can miss this work. We cannot reconstruct every historical missing call.

A is 19d63be, B is cca5c9d and C is 3a73a1f. Separate production builds use the same locked install, Node 26.13.1, Chrome 159.0.8154.113, local HTTPS and disposable PostgreSQL 17. The initial sequence ABC, BCA, CAB exposed delayed first menu activation. After the final interaction corrections, all three C series ran anew in isolation against the retained A and B measurements. The intermediate result remains in intermediate-lifecycle.json. One excluded warm return and one excluded seat per role precede measurement. Each series runs 100 returns, 30 guests and 30 members in fresh contexts with distinct seats. After receipt the harness waits for all API requests to finish plus 500 ms of quiet. Section tests follow stamp publication. Medians pool observations. Upper percentiles use nearest rank. The 30-seat p95 is descriptive and highly sensitive to individual samples. No outlier removal.

The tables use milliseconds unless otherwise marked. The complete per-sample JSON, per-run distributions, transfer sizes, SQL patterns and a harness generator are in the separate corrective review archive. Unmatched observations from Stage 1 are retained as historical evidence.

| Metric | A · Base | B · Stage 1 | C · Stage 2 |
| --- | --- | --- | --- |
| Club JS (B) | 209037 | 257394 | 205877 |
| Public Menu JS (B) | 249084 | 253176 | 243992 |
| Wallet requests / 30 | 60 | 60 | 30 |
| Wallet queries / 30 | 840.3 | 840.7 | 360 |
| Cart open | 21 | 21 | 22 |
| Registered name | — | 617.5 | 621 |
| QR → wallet | 174.5 | 177 | 177 |
| QR → submit | 618 | 619.5 | 622.5 |
| Order HTTP | 29 | 29 | 29 |
| Visible receipt | 85 | 85 | 85 |
| Last API − receipt | -20 | -19 | -37 |
| HTTP p95 | 31 | 31 | 36 |
| Receipt p95 | 93 | 91 | 98 |
| Guest open | 21 | 21 | 21 |
| Guest receipt | 85 | 84 | 85 |
| Warm median | 72 | 30 | 30 |
| Warm p75 | 75 | 31 | 31 |
| Warm p95 | 78 | 31 | 31 |
| Warm max | 94 | 42 | 39 |

| Run | Warm | p95 | Open | HTTP | Receipt | p95 | Wallet SQL |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A1 | 73 | 78 | 21 | 29 | 85.5 | 95 | 840 |
| A2 | 71.5 | 78 | 21 | 29 | 85 | 87 | 841 |
| A3 | 73 | 78 | 21 | 30 | 85 | 95 | 840 |
| B1 | 30 | 31 | 21.5 | 29 | 84 | 91 | 841 |
| B2 | 30 | 32 | 21 | 29 | 85 | 91 | 841 |
| B3 | 30 | 31 | 21 | 29 | 85.5 | 95 | 840 |
| C1 | 30 | 31 | 22 | 29 | 84.5 | 92 | 360 |
| C2 | 30 | 32 | 21.5 | 29 | 85 | 89 | 360 |
| C3 | 30 | 31 | 21 | 29 | 86 | 99 | 360 |

Open measures View order to the read-only name or guest input. Name and first wallet response start at QR navigation and include scripted dish selection for the name. A had a guest-style field. Acceptance uses the order HTTP response, receipt uses the visible heading. Last completion minus receipt can be negative. One of 90 C member cases had API work finish after the receipt versus three in A and zero in B. No long task was observed in the checkout samples. These timings include browser scheduling. Exact commit timestamps and hosted latency remain unknown.

## Dependencies

Workspace brought the Base UI account menu, positioning and keyboard behavior into every landing. AccountMenu now loads on demand with hover or focus preloading and a same-size trigger. Auth loads with the sign-in dialog. Navigation, edit logic, card, benefits, history, translations and icons used on Home remain in the Club graph. A direct ten-context first-click check caught an intermediate Suspense delay of 322 ms. Mounting the resolved import directly now gives a median 34 ms to the first frame with menu geometry versus 19 ms on Stage 1. Both reopen in about 8 ms. The complete mobile Profile step took 65, 65 and 66 ms on first use. Signed-in here means a synthetic authenticated cookie plus a peer refresh after opening and closing login. It excludes OTP delivery.

The shared provider coordinates in-memory reads, invalidation and identity detection. The public route still needs the Club entry and table-independent storefront code. The checkout drawer and its reward UI now mount only for a registered table. The QR route pays for split chunks and loader overhead. In C the drawer adds 13,612 bytes. The Home account path defers three chunks of 27,717, 18,664 and 2,653 bytes. The middle one is shared with Menu. Login adds 4,727. Stage 1 included a 36,813-byte workspace chunk and 18,767-byte shared Base UI chunk. The shared coordination and copy chunk goes from 8,868 to 9,131. File membership and marker strings identify contributions without assigning fictitious compressed sizes to individual functions.

All four defects reproduced on Stage 1. The corrected build avoids a receipt-only wallet read and reduces both initial downloads. Returning to order is still a real authorization boundary. All examples use disposable fixtures. Club saves 51,517 encoded bytes and public Menu saves 9,184 versus Stage 1. QR adds 4,428. The receipt median stayed at 85 ms and p95 moved from 91 to 98 ms. There is no demonstrated ordering speedup.

| Metric | A · Base | B · Stage 1 | C · Stage 2 |
| --- | --- | --- | --- |
| club | 209037 | 257394 | 205877 |
| public | 249084 | 253176 | 243992 |
| memberMenu | 249084 | 253176 | 243992 |
| guestQR | 249084 | 253176 | 257604 |
| memberQR | 249084 | 253176 | 257604 |
| guestCart | 249084 | 253176 | 257604 |
| memberCart | 249084 | 253176 | 257604 |
| tracking | 179653 | 181708 | 181970 |
| anonymousClub | 209037 | 257394 | 205877 |
| login | 209037 | 257394 | 210604 |
| signedIn | 209037 | 257394 | 210604 |
| 1440-history0 | — | 257394 | 205877 |
| 1440-profile0 | — | 257394 | 205877 |
| 1440-editor | — | 257394 | 205877 |
| 390-rewards0 | — | 257394 | 205877 |
| 390-card0 | — | 257394 | 205877 |
| 390-stamps0 | — | 257394 | 205877 |
| 390-history0 | — | 257394 | 205877 |
| 390-profile0 | — | 257394 | 254911 |
| 390-profile1 | — | 257394 | 254911 |
| 390-editor | — | 257394 | 254911 |

The QR and checkout rows are cumulative, as are login then signedIn, and first then second mobile Profile. Cold pages are separate contexts. Anonymous Club still includes workspace logic. The member provider remains at the common boundary to keep warm navigation and account invalidation correct. Chunk markers and route membership identify bundled modules without private source maps.

## Requests and database work

The public header checks the session. The active table resolves context, then the member wallet supplies identity and benefits before the cart opens. The server independently validates the order and the receipt refreshes context. A receipt cannot submit again. It no longer activates the changed claim for a wallet read. Starting another round restores that obligation. No guest wallet request is needed.

The initial 12 calls cover rate limiting, transaction boundaries, table and visit lookup, participant credential, session checks, member lock, Club and restaurant settings and rewards. The follow-up 16 include the live visit, repeated table mapping, participant and visit membership. They are necessary when ordering resumes. A driver call includes BEGIN or COMMIT. The totals are instrumented API activity, excluding fixture setup.

| Group | API | Requests | Calls | Errors | Saturation | Server ms |
| --- | --- | --- | --- | --- | --- | --- |
| A guest | /api/club/session | 30 | 0 | 0 | 0 | 1.5 |
| A guest | /api/dine-in/context | 60 | 630.3 | 0 | 0 | 10.6 |
| A guest | /api/dine-in/orders | 30 | 660 | 0 | 0 | 16.7 |
| B guest | /api/club/session | 30 | 0 | 0 | 0 | 1.7 |
| B guest | /api/dine-in/context | 60 | 630.7 | 0 | 0 | 10.7 |
| B guest | /api/dine-in/orders | 30 | 660.3 | 0 | 0 | 16.4 |
| C guest | /api/club/session | 30 | 0 | 0 | 0 | 1.6 |
| C guest | /api/dine-in/context | 60 | 630.7 | 0 | 0 | 10.7 |
| C guest | /api/dine-in/orders | 30 | 660.3 | 0 | 0 | 16.6 |
| A member | /api/dine-in/context | 60 | 690 | 0 | 0 | 10.6 |
| A member | /api/club/session | 30 | 150.3 | 0 | 0 | 12.8 |
| A member | /api/club/wallet | 60 | 840.3 | 0 | 0 | 11 |
| A member | /api/dine-in/orders | 30 | 840.7 | 0 | 0 | 18.6 |
| B member | /api/club/session | 30 | 150.3 | 0 | 0 | 13.4 |
| B member | /api/dine-in/context | 60 | 691.3 | 0 | 0 | 10.8 |
| B member | /api/club/wallet | 60 | 840.7 | 0 | 0 | 11.4 |
| B member | /api/dine-in/orders | 30 | 841.3 | 0 | 0 | 18.8 |
| C member | /api/club/session | 30 | 150 | 0 | 0 | 13.4 |
| C member | /api/dine-in/context | 60 | 691 | 0 | 0 | 10.8 |
| C member | /api/club/wallet | 30 | 360 | 0 | 0 | 10.4 |
| C member | /api/dine-in/orders | 30 | 840 | 0 | 0 | 18.9 |
| A returns | /api/club/session | 200 | 1001.3 | 0 | 0 | 11.5 |
| A returns | /api/club/wallet | 100 | 801 | 0 | 0 | 7.9 |

Per-series means count application API activity. The checkout starts at a fresh QR and includes the final context response. The driver measures server work independently of when the UI displays the receipt. Synthetic fixture creation is outside the observation window.

| Hidden change | Reads | Writes | Holds | Reply ms | Total ms |
| --- | --- | --- | --- | --- | --- |
| percentage | 1 | 1 | 1 | 29 | 361 |
| voucher | 1 | 1 | 1 | 19 | 339 |
| remove | 1 | 1 | 0 | 18 | 166 |
| lost | 2 | 1 | 1 | 18 | 308 |

This separate mobile probe from the earlier 2649538 correction (before the account menu activation and history-only refinements) completes each real server mutation before releasing the held response while hidden. The final lost response includes one deliberate refresh. The following order received HTTP confirmation in 57 ms and a visible receipt in 84 ms. Ordering again made one wallet read with 16 calls.

## Restoration and lifecycle

From Menu entry activation to the authenticated greeting, with the wallet element required before continuing. DOM observers on B and C check for placeholder insertion and a missing heading in a mounted workspace. They cannot prove every frame was painted. Each internal measurement spans two animation frames. Mobile Profile includes opening the account menu. Across 300 measured returns each, B and C recorded zero session or wallet calls, zero full placeholders and zero observed heading gaps. Both also recorded zero API calls across 450 desktop and 450 mobile transitions each. A predates these six destinations.

Controlled Playwright clocks age each domain independently. A route holds the actual response for 100, 300, 1000 or 3000 simulated milliseconds. Content remained available, the placeholder count stayed zero and keyboard focus survived. Times show real milliseconds to existing content and from release to a successful response with visible content. Identical data does not distinguish a replacement paint.

| Resource | Delay | Existing | Release | Requests |
| --- | --- | --- | --- | --- |
| identity | 100 | 32 | 11 | 1 |
| identity | 300 | 19 | 5 | 1 |
| identity | 1000 | 14 | 4 | 1 |
| identity | 3000 | 14 | 5 | 1 |
| profile | 100 | 29 | 8 | 1 |
| profile | 300 | 12 | 5 | 1 |
| profile | 1000 | 12 | 4 | 1 |
| profile | 3000 | 13 | 4 | 1 |
| history | 100 | 28 | 6 | 1 |
| history | 300 | 15 | 5 | 1 |
| history | 1000 | 16 | 3 | 1 |
| history | 3000 | 13 | 4 | 1 |
| wallet | 100 | 23 | 11 | 1 |
| wallet | 300 | 16 | 5 | 1 |
| wallet | 1000 | 14 | 5 | 1 |
| wallet | 3000 | 13 | 3 | 1 |

CDP snapshots follow forced collection at Home and after 150 transitions at each width. One document should remain. Heap and DOM counts include React and loaded modules. The tests exercise obsolete requests, expiry, logout and sibling replacement. Effect cleanup removes listeners, timers and channels. Five more blocks of 150 mobile transitions kept two channels, six observed timers, 508 listeners and zero pending fetches at each checkpoint on C. Heap grew from 7.23 to 7.89 MB over those checkpoints. Five cookie removal and restoration cycles ended at 7.73 MB with two CDP documents, also seen in B. Browser instrumentation wrapped channel, timeout and fetch APIs. Snapshots cannot certify every native allocation or a multi-day session.

| Build / px | Heap bytes | Listeners | Nodes | Docs | Median | p95 |
| --- | --- | --- | --- | --- | --- | --- |
| B390 | 4427480 → 7991696 | 356 → 520 | 331 → 370 | 1 → 1 | 16 | 25 |
| B1440 | 4451272 → 5944521.3 | 356 → 356 | 331 → 331 | 1 → 1 | 15.9 | 16.2 |
| C390 | 4078220 → 7927652 | 354 → 521 | 329 → 371 | 1 → 1 | 16 | 25 |
| C1440 | 4073264 → 5296845.3 | 354 → 354 | 329 → 329 | 1 → 1 | 15.9 | 16.1 |

## Financial acceptance

Each fixture grosses 23,200 millimes. Tender plus discount reconciled to gross in all eight. Separate coverage exercised multiple rounds, caps, races, catalog changes, exact order and settlement replay, zero tender, unpaid closure, reversals, compensation, points, stamps and voucher grants. The commercial schema and transaction logic are unchanged.

| Scenario | Gross | Discount | Tender |
| --- | --- | --- | --- |
| Guest | 23200 | 0 | 23200 |
| Automatic member | 23200 | 0 | 23200 |
| Cashier association | 23200 | 0 | 23200 |
| Birthday dish with extras | 23200 | 6800 | 16400 |
| Cashier percentage | 23200 | 3480 | 19720 |
| Round-two free tea | 23200 | 4200 | 19000 |
| Oversized voucher | 23200 | 23200 | 0 |
| Explicit no benefit | 23200 | 0 | 23200 |

## Verification

Real engines exercised nine widths from 320 to 1920, three languages, two themes and six sections. The 972 observations found no document overflow. A separate 396-observation stress run covered long values plus a 125% text check at 390. Screenshots are selected samples. Open any still at full size.

The original-speed recordings include warm navigation and Arabic rewards. Check logical alignment, bottom navigation, numeric isolation and the account menu. Existing D and d keyboard regressions, typing and incomplete events were retained. Theme controls remain available.

npm run test:browser:checkout passed 553/553 on the corrected code in 17.8 minutes, then passed in an uninterrupted 15.7-minute single-worker run on 4bd421f after both test-only cart restoration changes. No original case removed, no timeout changes and no stitched result. Additional race tests run in separate Club and reward journeys.

npm run test:browser:checkout -- --workflows passed 93/93 in 5.8 minutes on 4bd421f. A concurrent run on the final code passed 91/93. WebKit timed out waiting for the harness hydration marker on paid restart and for the previous-submission message after reloading with intake paused. The latter had also timed out on an earlier build before passing nine focused runs. A separate WebKit fallback traversal timed out under load and passed in two isolated runs. A longer trace identified early keyboard navigation before the initial history mark. After the fix, twelve consecutive fallback journeys passed. A separate focused run reproduced the lost-receipt timeout once in 18 cases. The test clicked the server-rendered cart immediately after reload. It now requires the saved quantity and open dialog using the same helper as first entry. Both cases passed all 18 subsequent focused checks without changing any timeout or replay assertion. Another concurrent run reached 92/93 when a separate Firefox storage-failure fixture clicked immediately after reload. It now uses that same readiness check. Nine focused checks passed. The paid restart hydration timeout did not reproduce and its exact cause remains unproven. All six corrective probes passed in each engine.

Clean install, dependency tree, both audits, lint, types, 835 unit tests, production build and private map check passed. Health 1/1, smoke 5/5, PostgreSQL 17 first, second and upgrade paths, Drizzle drift, transactions, tracking, catalog, ordering, image lifecycle and ingress passed. Interactive Linux CLI checks were skipped on Windows. Local console diagnostics include report-only CSP notices and unavailable Vercel scripts. No observed hydration failure or unhandled app exception. Hosted latency, physical app switching, real mobile keyboards and production acceptance remain open.

The first corrective reward run exposed focus loss when visibility removed the trigger. Focus now returns only after the reconciled control exists. The unchanged assertion passed on the fresh run. The extended probes used the real profile service for navigation to Card, Rewards, Menu, Back, Forward and checkout, plus replacement and cookie removal. Simulated 400 and 409 responses retained the draft. Further wallet barriers covered rejection, cart changes, a synthetic expired lease, identity replacement, logout signal and drawer dismissal. See extra.json for the passed endpoints of these journeys. These samples do not prove every possible interleaving. The WebKit history timeout reproduced when Enter preceded the initial effect. The workspace now stamps the outgoing entry before the first push. Twelve consecutive fallback runs passed. The admin journey twice missed a 413 expectation during earlier concurrent runs. The exact response was not logged. Concurrent health runs correctly rejected transient checkout artifacts. The clean health rerun passed.

## Reproducing the checks

Use npm ci, npm ls --all, npm audit, npm audit --omit=dev, npm run lint, npx tsc --noEmit, npm test and npm run build in a clean checkout with isolated configuration. Use the repository PostgreSQL 17 and browser harnesses with Docker and local Chrome. Run npm run test:e2e:visit -- --club and npm run test:e2e:visit -- --member=automatic --rewards --race --tabs --catalog for the main correction gates. Run npm run test:browser:checkout and then npm run test:browser:checkout -- --workflows without other heavy work.

For the performance series use separate worktrees with identical locked installs and CI production builds. The archive provides data/reproduce.cjs.txt. Copy it to a temporary CommonJS file and run from each checkout root to create the temporary runner. Run node --import ./tests/support/next-server-only.mjs tests/e2e/cm2-bench.mjs --capacity c 1 with the matching build letter and repetition. Use a fresh parent directory for the sibling cm2-review/data output. Do not run against an application database.

## Offline evidence

Extract ClickMenu-UX04-corrective-review.zip and open index.html. All 62 unique entries passed the CRC and SHA-256 checks. The archive contains 24 dashboard sections, 24 stills and 15 original-speed WebM recordings. Chrome verified local links and anchors, screenshot loading, playback through the end, seek and resume, and dashboard widths 320, 390, 768, 1024 and 1440. The checked dashboard files match the packaged bytes.

- Corrective ZIP SHA-256 `353A240B15AF82BE09E396C21084D8C39FF89971410A29E4E8BB8B3F5B7C2B18`
- Original ZIP SHA-256 before and after `3F3CD138BDE880DA739357EBAB83BC09B6A4AFFC1E29CCFF71921B30265B058C`

## Owner review

1. In PowerShell run Set-Location "$env:TEMP\cm-ux04-19d63be" and verify git status -sb shows feat/ux-04-premium-member-workspace. Dependencies are installed. Run npm ci only for a new worktree or a changed lock.

2. Use a disposable migrated and seeded PostgreSQL restaurant with DATABASE_DRIVER=postgres, a local DATABASE_URL and no pooled URL. Use captured mail only. Enable the tier foundation and set $env:CLICKMENU_ASSOCIATION_ENABLED="1" in that shell for recognized ordering. No owner environment file was copied. Start npm run dev -- --hostname 127.0.0.1 --port 3104.

3. Open http://127.0.0.1:3104/menu and http://127.0.0.1:3104/club. Use http://127.0.0.1:3104/t/ACTIVE_TEST_TOKEN from a saved test QR. Menu query parameters cannot register a table. Place one blank guest order and one signed-in order. Check the read-only name and staff snapshot.

4. Throttle wallet traffic, select a reward and switch apps twice. Check the confirmed selection or explicit review, then order once. Inspect Network for a single mutation and a post-completion read. Start another round to see the fresh wallet.

5. At http://127.0.0.1:3104/club?section=profile save a new name and immediately switch Home. Check a sibling tab and the next order. Delay a session read while signing out. The private view must stay concealed.

6. From Home choose Profile then Rewards. Go Back, edit and cancel Back. Forward must still reach Rewards after discard. Return to Club from Menu within ten seconds and check for duplicate session and wallet traffic. At 390 px try the account menu, card, Arabic, dark theme and bottom destinations.

Physical mobile acceptance, hosted measurements, reviewer disposition and final remote checks remain open. Only the owner may merge. GitLab remains suspended.
