# PERF-01B2B | Customer profiles and activity

## What changed

On merged #123 (8ce1fdd), a synthetic Summary followed by held Visits produced two reads and zero remaining profile headings. Workspace cleared its sole Club response in go and restarted its query effect. Profile took the name, initials, membership, tab eligibility and editor links from that response's first person. Returning to any tab, including an empty result, repeated the request. A JSON continuation also depended on a component cleanup that could follow peer sign-out.

[AdminReads](../../components/admin/layout/AdminReads.tsx) now owns [profile reads](../../features/admin/club/profile-read.ts) alongside Overview and the directory. The instance identifies one tab, singleton staff scope, restaurant and authenticated generation. The public membership workspace is separate. There is no new disk, URL, browser history, cross-tab payload or server cache. Club still opens Settings. The existing bounded in-memory navigation map restores browser positions and linked rewards. An explicit reopen may use retained data across route remounts.

The existing no-store Club POST returns one authoritative person and tiers on each member read. The header selects the newest eligible matching publication by reference. Only those identity fields drive navigation. The directory never initializes a profile. Summary needs its own finances, benefits, contact details, frequent dishes and available grants. Its preview cannot answer Reward history. Visits, grants and mail render only the selected page. A cold tab costs one read, including the endpoint's shared member fields. There is no extra identity request or speculative tab fetch. The client drops the offers list unless replacement options are needed. The endpoint still computes overlapping member data, including stamp details required by existing Visits consumers.

## Selection and lifetime

| Data | Fresh | Maximum lifetime |
| --- | --- | --- |
| Summary, Visits, Reward history | 15 s | 60 s |
| Email history | 30 s | 60 s |
| Header | Inherits the supplying read, 15–30 s | Same deadline as its source |

The fixed-order request body includes member and section, nonzero page, reward origin, state, definition, day and search where applicable, or both visit and redemption identifiers. Locale is presentation only. The API fixes ordering and uses offsets of 20 with a 21st row for Next. No directory cursor or navigation stack enters this key. Confirmed empty arrays follow exactly the same policy. Invalid shapes, wrong members, HTTP errors, cancellation and decoding failures cannot establish an empty state.

A fresh subscription reuses data synchronously. A stale subscription, focus or reconnect keeps eligible data and coordinates a refresh. A failed refresh cannot renew eligibility. Manual retry respects the shared profile Retry-After window. The coordinator also enforces the 18-second request timeout and active hard-expiry reauthorization. No interval or prefetch was added. Expiring a snapshot clears the data without restarting an eligible pending operation. The earlier of staff expiry, restaurant midnight from the server's remaining civil day, known reward start, expiry or temporary hold release applies where relevant. Only Summary uses the daily rollover. Reward history uses absolute validity timestamps, including grants outside the visible filter. Visits and email remain independent of midnight. Client and server clocks should be synchronized.

The active page is pinned. Least recently requested pages are discarded above three per history type per member, 20 histories overall or five customers, with at most 25 retained entries for this workspace. One active query has two selectors sharing one request. Final unsubscribe retires unused work after a same-commit reattachment opportunity. A single sweep timer and live request deadlines replace per-page intervals. No separate identity map extends retention.

The controller check after decoding and the coordinator's ownership check immediately before publication fence invalidation, timeout, eviction and sign-out. Stop clears entries and listeners. Page hiding clears snapshots, restoration requires authorization again. A 401 or 403 expires access. Old results cannot expire a replacement instance. Synthetic page lifecycle checks do not establish native back-forward cache admission.

## Invalidation and commands

| Event | Profile effect | Other reads and actions |
| --- | --- | --- |
| Birthday correction or override, manual gift or replacement | Purge that member's identity, Summary and every history page, including empty filters | Reset directory paging, stale Overview, reread the editor or restart replacement results on the first filtered page |
| Member conflict or unknown command outcome | Retire affected reads and in-flight publishers | Reconcile directory and Overview. Keep conflict or exact replay controls. No automatic command retry |
| Brand, tier, program, birthday defaults, reward definitions, campaign changes reported by the command owner | Purge profiles because the affected set is unknown | Invalidate directory and Overview |
| Confirmed, uncertain or recovered settlement including zero or unpaid closure | Purge profiles at the existing settlement reconciliation points. Staff receipts do not reliably identify every affected member | Reset directory and invalidate Overview, even after sheet dismissal. Existing payment recovery owns the receipt |
| External edits, association, reversal, compensation, expiry, restoration, campaign delivery and mail status | No new push signal. Known time boundaries apply. New reads reconcile member revision, spend, visits, rank and Club revision conflicts | Other changes converge on fresh authorized reads. Cross-device updates can lag until expiry or re-entry |

Association alone does not add a paid visit. Settlement can change spend, level, stamps, points, rewards and communications. The server still computes those effects and integer millimes. There is no new financial write path. Birthday and Give reward request their own editor data and retain existing revision, draft, discard and idempotency rules. Replacement uses the exact authorized page, rechecks freshness after confirmation and requires a deliberate new submit if stale. Its draft belongs to that query. Server revision and eligibility checks remain decisive. Staff have no new name or phone editor.

## Reproduction and checks

Use npm run dev on the branch with local synthetic data. Sign in, choose Club → Customers and open a profile. In Network inspect Club reads. Visit all four tabs twice within 15 seconds. Slow Visits and select Reward history before it completes. Check the header, membership copy control and selected tab, then reopen the customer from the directory. After 15 seconds return to Summary and inspect a single quiet refresh. Avoid live email and real payments.

For the [browser journey](../../tests/e2e/profiles.mjs) use a clean production build, a fresh output directory in DIRECTORY_OUTPUT and DIRECTORY_ENGINE set to chromium, firefox or webkit. Run npm run test:e2e:visit -- --capacity --directory --corrective=profiles. The explicit mode uses 26 synthetic members with the production server fixture. Always include the corrective selector. The [clock tests](../../tests/analytics/profiles.test.mjs) cover exact identity, limits, stale failure, deadlines, mutation and decoded-response retirement. The [cursor case](../../tests/e2e/directory-corrective.mjs) checks delayed payment against cached empty Visits and persisted effects.

At a324728 all three engines passed profiles and [B2S continuity](../../tests/e2e/directory-continuity.mjs). The interrupted first Visits legitimately required a second read. The next four-tab circuit added zero requests. A stale Summary added one. Reopening across Overview, Loyalty, Tables, Orders, Menu, History and Restaurant added zero matching reads. Lost gift acknowledgement produced two identical submissions and one grant. Peer logout retired held JSON. The sixth customer evicted the oldest. English desktop and mobile plus Arabic RTL screenshots and two original-speed WebMs are in the separate Desktop archive ClickMenu-PERF01B2B-review.zip. CRC, checksums and both recordings were verified. ZIP SHA-256 is 2c1dcfdb6fb0a4b211d0e1b37604171356ded423fcb03e11378325abf84ca28d.

Fresh functional gates included locked npm ci, npm ls --all, unchanged manifest and lockfile, both audits with zero vulnerabilities, TypeScript, lint, 854 unit tests with no skips, two HTTPS ingress tests, production build and private-map check, five smoke tests and one development health test. PostgreSQL 17 schema rehearsal covered membership, CRM, reporting, voucher redemption, compensation and reversal. The Linux interactive admin CLI component was skipped on Windows. Generation found no schema drift. The separate dine-in run passed 37 assertions. No migration changed.

The paid cursor case reread Summary and Visits after delayed confirmation and verified 23,200 millimes with one payment, receipt, loyalty entry, stamp and points credit. Additional production fixture cases covered Overview, lost confirmation, locked zero recovery, session, replacement, failed sign-out and directory filters. Club administration covered native and fallback history, corrections, gifts, replacement, drafts and empty offset pagination. The cashier journey verified two orders and one payment. Focused checkout passed 56 cases. Earlier in this implementation, public Club, commercial and automatic accounting journeys also passed, including reversal and zero tender. The earlier 566 checkout and 132 cross-engine results belong to previous work.

The final runtime adjustment at 53c0f65 scopes the restaurant midnight deadline to Summary. A controlled Auckland rollover reproduced the loss of cached email, then passed with email retained. The tests also cover a reply crossing midnight and a hidden page restored on the next restaurant day. The earlier screenshots and B2S evidence remain tied to a324728.

On the final WebKit rerun the context-wide error guard caught a Tables overview fetch interrupted before the journey even entered Club. The new scenario now follows B2S and waits for the actual service table at sign-in and when revisiting Tables. Error enforcement remains active through context close.

The first build lacked database configuration and used the CI loopback settings on retry. The health guard rejected untracked source, then passed in a clean committed worktree. The accounting scenario requires automatic association, so cashier ran separately. A broad checkout pattern matched the suite filename and was stopped before running a narrower selection.

## Deferred acceptance

After reviewer iterations and explicit owner approval, measure timing distributions, comparative navigation, bundle and heap impact, larger cohorts, sustained load and performance recordings. No benchmark dashboard, production performance conclusion, release certification or configuration caching is part of this stage. See the [verification policy](PERFORMANCE_ROADMAP.md#verification-policy-for-every-performance-milestone).
