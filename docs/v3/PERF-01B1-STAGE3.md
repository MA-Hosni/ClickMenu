# PERF-01B1 Stage 3 · Keeping Overview across sidebar navigation

**Decision for PR #119** · Retain the existing bounded report coordinator and move ownership into the authenticated branch of AdminPageContent (B). Keep a single implementation. No dependency, migration, new service, client persistence or additional data preload. This supersedes the Club-only lifetime in [the earlier deliveries](PERF-01B1.md). Only Overview changed data ownership.

## What the owner encountered

In the original build Club tabs replaced the section but kept ClubAdmin alive. Going through Tables destroyed the workspace. Its cleanup stopped the store, so returning with the same period restored only a selection. The first red browser assertion on 974f5fc saw one request instead of zero and a skeleton on the first Tables return. This also applies to ordinary history navigation across the route boundary. A genuine document reload should read again.

```mermaid
flowchart TD
  Layout --> AdminProvider
  AdminProvider --> Catalog[Saved catalog and working draft]
  AdminProvider --> Route
  Route --> ClubAdmin --> Reports[Route-owned store]
  Route --> Other[Tables or Orders replaces ClubAdmin]
```

Menu was fast for a different reason. On initialization AdminProvider checks /api/me and loads /api/admin/catalog for the authenticated administrator. It lives in app/admin/layout.tsx. Menu, Categories and Restaurant share a saved snapshot and an editable catalog. A successful save updates the saved revision while protecting edits made during the request. Dirty detection, price and photo drafts, uncertain-save recovery and revision conflict handling stay there. A full save invalidates price review. Returning to Menu reconstructs local controls such as search, selection and editor state. The browser journey observed zero extra full catalog GETs and two separate review reads across two Menu visits. Saved settings determine QR identity. Loading all reports at login would spend resources even for a cashier who never opens Club.

## Ownership and lifecycle

```mermaid
flowchart TD
  Layout --> AdminProvider --> AdminShell --> AdminPageContent
  AdminPageContent -->|authenticated and ready| AdminReadBoundary
  AdminReadBoundary --> Store[One generation in memory]
  AdminReadBoundary --> Route[Current route only]
  Route --> ClubAdmin --> Overview
  Overview -->|subscribe by key| Store
```

The boundary surrounds the route slot, including when a catalog error suppresses Menu. The login route and pending authentication do not own a live store. A lazy state initializer creates the coordinator. Context holds a memoized handle and terminal expiry state. Data changes notify only subscribers to the committed key via useSyncExternalStore. Section changes, language and rail toggles preserve ownership. Strict Mode can reattach in the same commit before deferred disposal. A real unmount releases subscriptions, aborts pending reads and clears entries. No process-global client, private SSR prefetch, dehydration, disk cache, hidden stack of pages or dependency on route caching.

```mermaid
sequenceDiagram
  participant UI as Overview
  participant S as Admin reads
  participant API as Analytics
  UI->>S: Subscribe today
  S->>API: First authenticated read
  API-->>S: Valid report and deadlines
  UI->>S: Leave for Tables and unsubscribe
  UI->>S: Return via Club and subscribe today
  S-->>UI: Eligible fresh report on first render
```

The typed period list and reportQuery normalize period, validated inclusive custom civil dates and nonzero campaign page, independent of parameter order. Default page zero is omitted. Unknown or duplicate fields fail. Never display another page or period as a placeholder. The singleton restaurant, authenticated generation, reporting definition and domain are implicit in the instance. Restaurant midnight invalidates all identities, including custom ranges containing current membership. Comparison and language affect presentation only. The session storage preference carries the selection only. If multiple restaurants, server filters or definitions coexist, isolate their scopes explicitly before reuse. Future domains should own separate typed key builders and invalidators.

```mermaid
flowchart LR
  Match -->|under 30 seconds| Display
  Match -->|stale but eligible| Keep[Display current values] --> Read[One background read]
  Read -->|validated| Replace
  Read -->|transient failure| Retry[Keep eligible values and offer retry]
  Match -->|missing or discarded| Scoped[Scoped placeholder and authorized read]
```

Freshness runs from successful receipt, not last access. A single nearest-deadline timer handles inactive eviction, business date, cooldown, session and recovery. The last subscriber leaving cancels unfinished work after a microtask. Successes stay in access order, trimmed to 12 under the single active Overview contract. Multiple listeners can share a key. Do not expand to arbitrarily many simultaneous active keys without an admission policy. Hard discard after 300 seconds hides values even if a request is pending. An active read can still finish. No inactive polling. A separate 18 second timeout belongs only to each outstanding read. Focus, online and manual refresh coalesce with a matching pending request. Invalidating a mutation cancels obsolete reads, marks inactive entries stale and queues one active pass. Workspace saves and campaign invalidation keep their existing signals. Operational mutations outside that graph can take until revalidation to appear.

```mermaid
flowchart LR
  Logout[Sign-out attempt or replacement] --> Stop
  Denial[Confirmed 401 or session deadline] --> Stop
  Stop --> Abort --> Clear --> Recovery[Session recovery or login]
  Hidden[Hidden or pagehide] --> Purge[Pause and clear]
  Purge -->|visible or restored| Authorize[Read active keys anew]
  Recovery --> New[New generation after authentication]
```

AdminProvider signals before logout and broadcasts after a response. Failed sign-out leaves the initiating report unusable until recovery. Login broadcasts replacement even for the same name. The message contains no report or credential. SessionSync retains responsibility for session reconciliation. Current Tables overview and Orders summary 401s also signal local loss while Club is absent. Aborted or superseded responses cannot publish. A report 403 removes that result, a 401 ends the generation. A hidden page, including persisted page restoration, must recover from an empty store. Browsers can delay timers and cross-tab messages. Server checks remain authoritative and no client can detect an unannounced remote revocation instantly. Report requests use no-store and the existing intent header.

The effective deadline is the earliest of discard, observed session expiry and server midnight adjusted to request start. At rollover, purge the old day before reloading active keys only. An already-expired response cannot publish. Two delayed attempts at 500 and 1,000 ms precede explicit manual recovery. Ordinary failures do not trigger this loop. A shared Retry-After blocks early retries and survives entry cleanup. Session expiry wins. Inactive rollover waits for a real subscriber.

## Why the library pilot stayed isolated

A retained Stage 2 unchanged. B moved ownership. C ran the same UI and authenticated API with exact @tanstack/react-query 5.109.0 and its sole new runtime dependency @tanstack/query-core 5.109.0 (MIT, React 19 peer compatible). Node 26.13.1, npm 12.2.3, Next 16.4.6, React and React DOM 19.3.1, TypeScript 5. The pilot added one manifest entry and 33 lockfile lines. No package changes ship.

C mounted a per-generation QueryClientProvider, used queryOptions with a readonly admin / club / overview / canonical-key tuple and fetchQuery, read the authoritative QueryCache via getQueryState, passed the supplied signal to the transport, and used exact cancellation/removal and prefix invalidation with refetchType none. React subscribed to the deadline-aware selector. No useQuery observers were mounted. This avoided an additional refetch owner but required explicit subscriber accounting. That choice limits conclusions about other integrations.

| v5 behavior reviewed | Pilot decision |
|---|---|
| Stale immediately by default, inactive queries normally collected after five minutes | staleTime 30 s on ordinary reads, zero on manual, failed or rollover reads. gcTime Infinity because one domain sweep removes by absolute deadline and count. GC alone cannot enforce either. |
| Client retries normally three with exponential backoff | retry false. No retryDelay. Only the business-date state machine retries. Expose errors through the existing UI and respect shared 429 cooldown. |
| Stale observers can refetch at mount, focus or reconnect | Imperative fetchQuery only. Observer retryOnMount, refetchOnMount, refetchOnWindowFocus, refetchOnReconnect, enabled and throwOnError do not schedule or throw into React. Eligibility is checked before fetch. Provider managers still mount. |
| Online mode normally pauses disconnected work | networkMode always to surface offline failure through the existing flow. No interval or background interval, no Suspense or hydration of private data. |
| JSON structural sharing and cancellation | structuralSharing true. Equivalent active keys join. Ordinary refetch never cancels a matching in-flight read. Last unsubscribe and explicit invalidation cancel with signal. Generation loss removes the domain. |

Both persistent designs solved route ownership and met ordinary timing targets. C offered useful standard key inspection, structural sharing and future prefix invalidation. It still needed subscriber, recency, recovery and transient status collections, a deadline sweep and signal coordination alongside the client. More importantly, the targeted hard-discard test started a refresh 500 ms before discard. C removed the query at discard, aborting the valid refresh and starting a third request. A and B finished with two total. Retaining the old query behind a display guard would keep private contents beyond retention. Separating in-flight work from discarded data would require additional ownership or a more extensive redesign. Neither brings a simpler foundation for this single domain. This is a limitation of the tested integration, not an inherent impossibility in TanStack. Revisit on independently keyed paginated reads with a different retention contract. Require the same expiry, listener and privacy tests before adoption.

## Reference material

[React state lifetime](https://react.dev/learn/preserving-and-resetting-state) and [Next layouts](https://nextjs.org/docs/app/getting-started/layouts-and-pages), checked against the installed App Router guides. TanStack v5 references follow the documentation redirects. The installed QueryClientProvider, queryClient and query sources and declarations controlled version-specific decisions.

[overview](https://tanstack.com/query/latest/docs/framework/react/overview) · [important-defaults](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults) · [caching](https://tanstack.com/query/latest/docs/framework/react/guides/caching) · [query-keys](https://tanstack.com/query/latest/docs/framework/react/guides/query-keys) · [query-cancellation](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation) · [query-invalidation](https://tanstack.com/query/latest/docs/framework/react/guides/query-invalidation) · [invalidations-from-mutations](https://tanstack.com/query/latest/docs/framework/react/guides/invalidations-from-mutations) · [render-optimizations](https://tanstack.com/query/latest/docs/framework/react/guides/render-optimizations) · [advanced-ssr](https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr) · [testing](https://tanstack.com/query/latest/docs/framework/react/guides/testing) · [useQuery](https://tanstack.com/query/latest/docs/framework/react/reference/functions/useQuery) · [QueryClient](https://tanstack.com/query/latest/docs/framework/react/reference/classes/QueryClient)

## Migration inventory · proposal only

A means a potential future TanStack read, B an existing domain controller, C local React UI, D shared context and E investigation first. These classifications concern state ownership. No timing policy should be copied from Overview without measurement. P1 is the next candidate, P2 a later evaluation, Hold keeps existing behavior. B2, B3 and D denote proposed PERF-01B2, PERF-01B3 and PERF-01D work subject to owner approval. No new milestone is authorized here.

For administration, use memory scoped to a verified generation and restaurant. Clear it on loss or uncertainty. For customers, keep public, registered table and member scopes distinct. Drop protected data on identity, eligibility or visit changes. In the tables, “change” means a committed local write or accepted future invalidation signal. Refresh visible reads once, mark inactive keys stale and validate every command on the server. No realtime channel is proposed for a field that lacks an accepted signal.

| Administration | Current owner, mechanism and return cost | Future scope and freshness | Change and server authority | Class / priority |
|---|---|---|---|---|
| Overview | AdminReadBoundary, lazy analytics GET across routes | 30 s, 5 min cap, 12 entries | Club saves and campaigns today, future settlements and awards. Server totals and business date | B shipped |
| Customer directory | Directory and Workspace, paginated HTTP on mount | Generation + normalized search, filter and cursor. Short bounded PII window | Member edit, join or erasure. Server search and visibility | A P1 B2 |
| Customer profiles | Customer detail and history requests on selection | Member and activity cursor, stricter expiry, clear on switch | Edit, award or reversal. Server identity and balances | A P1 B2 after directory |
| Loyalty settings | Workspace configuration fetch on section entry | Saved program snapshot, recheck on edit, separate draft | Policy save. Server validation and version | A P2 B2 |
| Points | Program editor and member ledger reads rebuild | Saved rules only, live balances require reconciliation | Award or reversal. Server ledger | A rules, B ledger P2 B2 |
| Stamps | Designer and member progress on entry | Saved design per program, protected progress short-lived | Issue, compensate or redeem. Server counts and limits | A design, B progress P2 B2 |
| Membership tiers | Membership editor rebuilds from configuration | Saved thresholds and localized labels, invalidate on change | Policy or progression. Server qualification and frozen benefits | A P2 B2 |
| Rewards | Workspace and reward editors fetch on entry | Saved list by page, drafts local, no reusable redemption authority | Save, reserve or issue. Server stock and conditions | A list, B commands P2 B2 |
| Birthdays | Program configuration and issuance history on demand | Saved rules only. Investigate sensitive date exposure before reuse | Policy, issue or void. Server eligibility | E P2 B2 |
| Campaigns | Campaigns list and editor reload on entry | Short list by filter and page, preserve draft separately | Publish, schedule or cancel. Server publication identity | A list, B delivery P2 B2 |
| Campaign activity | EmailActivity and detail reads by campaign | Short active window by campaign and cursor, redact recipients | Delivery or retry. Server dedupe and uncertainty | E P2 B2 |
| Club Settings | Workspace fetch on mount | Saved Club configuration only. Recheck on edit | Save or URL change. Server canonical membership address | A P2 B2 |
| QR previews | View derives from saved settings on render | Local derived preview, never cache private token bytes | Regenerate on saved address or token rotation. Server validates token | C Hold |
| Menu | AdminProvider initialization GET and saves survive navigation | Retain saved plus draft split, verify revisions | Catalog save or external revision. Server publication | D Hold |
| Categories | Same catalog, route controls rebuilt | Shared draft plus local selection | Reorder and save. Server hierarchy | D Hold |
| Dishes | Same catalog, local editor and photo state | Retain draft and photo ownership | Save or media change. Server price and asset identity | D Hold |
| Availability | Catalog and single-item command with review read | Reconcile on return, never authorize from stale UI | Toggle or full save. Server revision and price-review rules | B Hold |
| Restaurant Settings | Shared catalog, operational settings requests | Retain draft, live ordering mode separately | Save or mode change. Server admission and saved QR address | D and B Hold |
| Tables | ServiceGrid HTTP pages and SessionSync, remount blank | Scoped last view with immediate reconciliation | Order, move, close or reverse. Server occupancy and visit revision | B P2 B3 / D |
| Orders | Dashboard controller and summary read, remount plus monitoring | Retain controller semantics and visible idle monitoring | Ticket or status change. Server transitions, cancellation reason and revision | B P2 B3 / D |
| Kitchen and operations | Current operational feeds and actions, no separate cache assumed | Investigate projection and concurrent staff before sharing | Ticket, status or reconnect. Server command preconditions | E P2 B3 / D |
| Financial History | History reads by range and cursor, rebuild on entry | Separate closed visits from ticket archive. Recheck before action | Close or reversal. Server financial truth | E P2 B3 |

| Customer domain | Current owner, mechanism and lifetime | Future scope and freshness | Change and server authority | Class / priority |
|---|---|---|---|---|
| Public restaurant info | Storefront route and saved settings, document read | Public per restaurant and language where translated. Recheck publication | Settings publish. Server public fields | E P2 future public study |
| Public catalog | Server store and menu UI, route snapshot | Public revision, short availability horizon | Catalog publish or toggle. Server reprices each order | E P2 future public study |
| Table context | Registered /t entry and context endpoint, visit session | Active verified table and visit only. Revalidate on return | QR rotation or visit close. Server active token hash | B Hold |
| Ordering eligibility | Context and checkout guards on demand | Current decision only | Mode change or close. Server open state and visit | B Hold |
| Authentication | Member session and challenge endpoints | Per verified session, clear on loss. No reusable challenge | Login, revoke or logout. Server session | B Hold |
| Membership profile | Customer Club session read on entry | Member-scoped memory, short read, clear on account change | Profile save or erasure. Server identity | A P2 future member study |
| Wallet | Member wallet fetch on entry or transaction | Reconcile on visibility and checkout | Settlement, reversal or grant. Server balances | E P2 future member study |
| Rewards | Wallet selection and checkout reservation | Display only, live check for use | Reserve, redeem or release. Server entitlement | B Hold |
| Points and stamps | Member progress from wallet, stale after changes | Short display by member and program only | Award or compensation. Server ledger | A display P2 future member study |
| Cart | Local edit controls plus synchronized cart controller | Keep cart and tab conflict semantics, reconcile product revisions | Cart edit, catalog or visit change. Server final totals | C UI, B cart Hold |
| Checkout | Submission and recovery controller, idempotent POST and lookup | Operation lifetime including reload, never infer failure from timeout | Acceptance or reconciliation. Server price, eligibility and idempotency | B Hold |
| Tracking | Protected tracking controller and updates | Order-specific authorization and recovery only | Status, cancellation or reconnect. Server token and transitions | B Hold |
| Existing visit | Session bill and context reconciliation on return | Recheck selected visit before further action | New ticket, close or reversal. Server settlement and membership | B Hold |

Redux manages client state. RTK Query adds endpoint caching to Redux. TanStack Query offers server-state reads and invalidation without Redux. None replaces a durable checkout claim, cart arbitration, payment idempotency or reconciliation after an ambiguous response. Redis is a separate server service. The measured duplicate requests came from client unmounts, so neither Redux nor Redis is justified here.

## Future realtime contract

```mermaid
flowchart LR
  Signal[Accepted scoped signal] --> Coalesce[Coalesce affected keys]
  Coalesce --> Active[One shared active read]
  Coalesce --> Inactive[Mark inactive keys stale]
  Reconnect[Foreground or reconnect] --> Reconcile[Existing reconciliation and safety polling]
  Reconcile --> Active --> Server[Authenticated server truth]
```

For PERF-01D, route the existing authorized signal through one owner. Merge bursts before refresh. Ignore stale generations and queue one trailing reconciliation if a newer change arrives during a read. An order placement or cashier transition affects Orders, kitchen, Tables and authorized tracking. Closing a visit affects Tables, Orders, History, Overview and relevant member progress. Reversal also reconciles the payment and compensation ledger. Reward grants affect profile, wallet and Overview. Policy changes invalidate program configuration and affected entitlements. Publication affects campaign list, activity and reports. Reconnect after a gap must reconcile visible scopes even without individual events. Keep existing fallback polling and visibility rules. No event supplies trusted amounts, identity or command authority. Channels, outbox, delivery and polling are unchanged.

## Loading design for later stages

The supplied development screenshots show Tables with text and an empty panel, Customers with one large gray block, Loyalty, Rewards and Campaigns with empty space, and Club Settings with a QR area before the form. They are qualitative observations only. Keep headings, navigation, focus, responsive sizing, localized status and RTL order stable. Give genuine first reads shaped placeholders. Retain eligible matching data through revalidation and distinguish empty, error, unauthorized and retry states. Avoid placeholder animation under reduced motion.

| Future owner | First read and return |
|---|---|
| B2 Customers | Keep search, filters and pagination. Use customer rows. Restore only the matching authorized page and selected search. |
| B2 Loyalty | Keep program tabs and form geometry. Preserve dirty inputs independently of saved rules. |
| B2 Rewards | Use reward-card shapes. Restore saved configuration without overwriting edits. |
| B2 Campaigns | Use campaign rows and restore matching activity. Preserve publication and uncertain-delivery recovery. |
| B2 Club Settings | Keep the QR region stable and use form-shaped placeholders. Distinguish a pending address from a missing saved address. |
| B3 Tables | Use table cards. Show safe prior occupancy while reconciling and verify before commands. |
| B3 Orders | Use ticket shapes and retain eligible tickets during refresh. Preserve prompt realtime reconciliation and unattended visible monitoring. |
| B3 History | Keep date controls, use transaction rows and require exact range, cursor and current financial authority. |

## Owner acceptance on Windows

Use a safe test account and synthetic figures. Run `npm run dev` if the development server is stopped. No reinstall or migration is needed. First visits may compile in development. A hard reload creates a new lifetime and requires another authorized read.

### A · Fresh sidebar return

1. [Sign in](http://localhost:3000/admin/login), open [Club Overview](http://localhost:3000/admin/club?section=overview) and select Today. Wait for the report to finish loading. Note the first revenue amount.
2. Open DevTools → Network, enable Preserve log and filter for `club/analytics`. Keep the application visible. Count only new matching requests after the initial read.
3. Use the sidebar to visit Tables, Orders and Menu. Within 30 seconds of the completed read, click Club (normally opens Settings) and select Overview. Expect the same period and amount immediately with no report skeleton or additional matching read. Route and Settings requests are separate.

### B · Stale background refresh

1. With normal networking, select Today and use Refresh. Wait for completion and note the amount and request count. Visit Tables using the sidebar.
2. Keep the application visible for about 40 seconds after completion. Stay under five minutes and within the same session and restaurant day. Avoid switching tabs. Hiding the page clears protected data and focus or reconnect can recheck an active report.
3. **Before returning to Club**, choose a slow profile such as 3G in DevTools Network. Confirm it is active. The Overview subscription can start the request as soon as the section opens.
4. Return via Club → Overview. After the Settings landing, expect the previous Today amount to stay visible while exactly one new analytics request is pending. Wait for the refresh indicator to clear and confirm the authoritative result. The figure may be unchanged without a settlement.
5. Restore No throttling, even if the check failed. Reloading or losing authorization during this exercise invalidates the comparison.

### C · Visible-window sign-out

1. Arrange two separate windows side by side in the **same browser profile**. Keep both visible throughout. Avoid two tabs in one window, different profiles or a private window paired with a normal one.
2. In A, open [Overview](http://localhost:3000/admin/club?section=overview) and note a loaded Today value. In B, open [Tables](http://localhost:3000/admin/tables) and confirm the same signed-in session. If A was hidden while arranging windows, start again with a loaded report.
3. In B open Account. Immediately before signing out confirm A still shows the figure. Only B needs keyboard focus. A must remain visible and populated.
4. Sign out in B. Watch A lose its report and show session recovery or sign-in. Focus A and use Back and Forward where available. No previous private figures should return.
5. Sign in again. With Network open, revisit Overview and verify a new authorized analytics read before results appear. A new session for the same owner still starts empty.

## Measurements

Local Windows production builds, Chrome and disposable PostgreSQL 17. Each build used five separate 20-cycle sessions with identical synthetic reporting fixtures and the same sign-in path. Batch order rotated across A, B and C. Final timings ran serially after checkout, independently of React profiling. No hosted timing or development-mode inference. Run the [browser protocol](TEST_MATRIX.md#perf-01b1-stage-3) to check the selected implementation. The separate owner archive includes distributions, raw timing samples, earlier diagnostics, videos and the final comparison.

| Build · n=100 each | Median | Mean | p75 | p95 | Max | Population SD | DOM median | Skeletons | Repeat reads / DB calls |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| A · original | 38.70 | 36.58 | 39.3 | 39.7 | 80.6 | 5.90 | 28.0 | 100 | 100 / 1,700 |
| B · selected | 14.30 | 14.22 | 14.6 | 14.8 | 14.9 | 0.50 | 5.0 | 0 | 0 / 0 |
| C · Query | 14.35 | 14.31 | 14.6 | 14.8 | 15.0 | 0.41 | 5.1 | 0 | 0 / 0 |

Milliseconds from the Overview click to two animation frames after the report has layout. DOM time is the proxy for time without a useful report after that click. Navigation removes the old page by design. In B, runner medians from the sidebar through destination readiness were 49.9 ms Tables, 46.2 Orders and 46.4 Menu. Club to its Settings landing was 41.2 / 43.8 / 42.5 ms in A / B / C before the Overview click. These separately sampled costs should not be added as a percentile. Headings and controls remount. The selection preference restores the period and committed dates, with campaign pagination reset to the first page on remount. Separate page keys prevent collisions. Unapplied filters, focus and scroll positions are not promised across routes.

The three runs recorded 668 / 560 / 560 probed responses. Analytics included five cold loads per build and 1,785 / 85 / 85 driver calls overall. All observed analytics responses succeeded. Unrelated calls numbered 2,360 / 2,346 / 2,347. These operations include parallel work and do not establish physical network round trips. The initial campaign-seeded control was excluded from this matched comparison and preserved separately.

### Secondary diagnostics

Within Club, 100 Customers returns per build showed median / p95 of 14.1 / 18.7, 14.1 / 18.4 and 15.55 / 21.3 ms. The old-content gap was zero. Each build spent 20 reads and 340 calls on cold and period setup, none on matching fresh returns. Stage 2 historical figures remain in [the original ledger](PERF-01B1.md). Secondary timings are exploratory. They used the persistent pilot before final context and 401 wiring and some runs overlapped other local validation. Final browser journeys separately exercise the shipped behavior.

For B, 32 returns per individual route gave median / exploratory p95 of 13.85 / 15.5 ms Tables, 13.7 / 14.9 Orders, 13.7 / 15.8 Menu, 13.85 / 15.3 History and 13.9 / 16.6 Restaurant. No fresh read. Period reuse took 10.2 ms median (32), new periods 42.95 (24), campaign return 13.15 (8). Eight samples per simulated 100, 300, 1,000 and 3,000 ms delay showed visible medians of 17.15, 18.85, 15.65 and 16.9 ms. Runner completion took 187, 375, 1,080 and 3,076 ms respectively. One coordinated refresh per return. Six rapid refresh signals generated one request per run and the retained node stayed connected through failure and recovery.

### Delivery and runtime cost

Resource Timing JavaScript encoded / decoded body bytes. Checkout is cumulative in the QR document. Tracking is a new navigation. Cold startup includes routing and authentication.

| Browser route | A | B | C |
|---|---:|---:|---:|
| Tables | 264912 / 841076 | 267057 / 847464 | 275000 / 872632 |
| Overview | 340903 / 1062618 | 340928 / 1063087 | 348890 / 1088291 |
| After multi-route navigation | 401820 / 1264205 | 401882 / 1264759 | 409807 / 1289878 |
| Menu, QR, checkout each | 249084 / 796481 | 249084 / 796481 | 249083 / 796473 |
| Customer Club | 209037 / 663968 | 209037 / 663968 | 209036 / 663960 |
| Tracking | 179653 / 581596 | 179653 / 581596 | 179652 / 581588 |

Overview requested 19 / 19 / 20 scripts and the route sequence loaded four more per build. B shared 13 Overview script names with public Menu. C's query-bearing chunk appeared only in the observed administration loads. Small build metadata differences are not customer speed improvements. B moves code into the shared administration path, adding 2,145 compressed bytes on Tables and 25 on Overview. Median startup observation (five sessions) was 238.6 / 233.1 / 242.6 ms, first contentful paint 80 / 116 / 112 ms and cumulative script execution near initialization 56 / 55 / 58 ms. No isolated React hydration duration. After 20 cycles cumulative script time was 493 / 484 / 489 ms, with no long-task time recorded in those primary batches. Small startup samples cannot rule out variance.

Post-GC heap at cycles 10 → 20 in decimal MB was 8.87 → 9.23, 9.05 → 9.41 and 9.14 → 9.51. DOM nodes stayed at 1,660 / 1,660 / 1,663 and browser listeners at 408 / 408 / 412 over that interval. Route and framework warmup affect these numbers. The deterministic 300-key regression confirms the entry cap and inactive cleanup, not indefinite heap stability.

Separate Next --profile runs recorded one AdminProvider mount and 21 Club and Overview mounts apiece over 20 returns. Report lifetime setup ran 21 / 1 / 1 times through cycle 20. Club commits numbered 123 / 83 / 83. No additional commits appeared over a short 3.2 second idle sample. Active subscriber keys went from one to zero away and back to one. A retained no entry away, B and C retained one. All reached zero entries after loss. Each had two page-level long timeouts (>18 seconds) at cycle 20, including framework work. B dropped to one after loss. These counts are diagnostic, separate from timed runs.
