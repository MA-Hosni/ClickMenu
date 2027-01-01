# PERF-01A investigation guide

Use the [Stage 2 corrections](PERFORMANCE_CORRECTIONS.md) for current driver results, response-close semantics and comparisons. The [transport diagram](PERFORMANCE_ROADMAP.md#database-transport-by-runtime) separates local pg and Neon.

Baseline reference is the owner merge of [RC-01](RC-01.md), 97c6d43361321cd9f6c5e73ae7785274ece9c508. No runtime changes. Read the [measurements](PERFORMANCE_BASELINE.md) with the [findings and next experiments](PERFORMANCE_FINDINGS.md). This is local laboratory evidence only.

## Reproduce safely

Use a disposable clean checkout without environment files or provider credentials, Node 26, npm ci, Docker PostgreSQL 17, local Chrome and OpenSSL. Use the CI build settings in [ci.yml](../../.github/workflows/ci.yml) for npm run build. Never use an application database. The visit runner owns a new password, loopback port, version check, Drizzle migration, seed, server, browser, TLS ingress and teardown. The production run uses the build in the checkout. Development copies source and runs Next dev with its default bundler. Existing Club integration uses loopback SMTP capture.

~~~sh
npm ci
git diff --exit-code -- package-lock.json
npm run build
node --test tests/perf/metrics.test.mjs tests/e2e/load-meter.test.mjs
npm run perf:baseline -- --iterations=30 --warmup=2
npm run perf:baseline -- --probe --iterations=30
npm run perf:baseline -- --member --probe --iterations=30
npm run perf:baseline -- --matrix --iterations=3 --cycles=0
npm run perf:baseline -- --member --matrix --iterations=3 --cycles=0
npm run perf:baseline -- --idle=300 --iterations=1 --cycles=0 --probe
npm run perf:baseline -- --development --realtime --lag=300 --iterations=3 --cycles=0
npm run perf:report -- test-results/perf-OLD/baseline.json test-results/perf-NEW/baseline.json
npm run test:e2e:visit -- --capacity
npm run test:e2e:visit -- --pressure
~~~

Keep only one workload active. Replace OLD and NEW with run suffixes. Compare identical configurations and engine versions. Keep test-results private, especially optional --video captures. Do not distribute raw captures. Report failures alongside valid runs. A zero process exit and passed JSON are both required. An interruption before browser work may leave only a setup log. See [operations](OPERATIONAL_READINESS.md) for workload gates and [reporting](REPORTING.md) for scale fixture assumptions.

- One first order, configurable warmup then measured samples. The server warms, each customer starts a fresh context with a distinct active table. The application already handled staff login and health before the first order. Two Shakshukas with Olives plus tea are 19,000 millimes per first order. Repeat orders, settlement and recovery belong to the separate visit fixture. The ten M09-B members include seeded entitlements. Member runs reuse one valid member identity on distinct tables. Concurrent waves use --concurrency=1 to 5 for guests.
- Browser time starts at capture of submit. Changed button or disabled state approximates feedback. Fetch invocation, Resource Timing requestStart and responseEnd, visible heading insertion and two animation frames bound preparation, transfer and presentation. Frames are a paint opportunity, never a hardware presentation timestamp. LCP and CLS are observed to the sampling point. This does not measure field INP. Resource totals exclude the navigation document. CDP forced GC checkpoints perturb navigation. Do not pool recordings, development, profiling and ordinary production.
- Request ledger owns each API call at admission. Query strings, request and response bodies, headers and dynamic identifiers stay out of exports. Unexpected status, cancellation and incomplete calls invalidate a run except the specifically identified Tables setup abort followed by a successful GET to the identical URL during setup. The report keeps that attempt in the error count. Multiple calls to the same path can reflect different cursors or filters. Do not call them duplicates without checking identity. The M09-B meter separately checks setup, late drain, overlap, exact settlement conflicts and endpoint coverage.
- --probe preloads a loopback-only observer in the child. HTTP request to response close is a server interval. Pool wait and driver spans are nested. Driver time includes transport and queueing. It differs from SQL executor time. The matrix delays completion once per query, including transaction commands. Check ms minus native as a control. This simulates serial wait, excluding wire protocol details and connection setup. It cannot reproduce Neon's network, pooling or cold start. Compare sequence and durations within each clock. Never subtract server time origins from browser ones.
- --development --realtime uses the repository WebSocket fixture, a disposable publisher URL and a synthetic grant. --failure returns 503. --suppress removes only the healthy periodic schedule in that copy. --lag sets provider delay in ms. Node observations of response, publish, delivery, event, read and ticket include Playwright transport. The status label alone cannot prove convergence.
- --cycles controls directory and report round trips. Respect 30 reports per device per fixed minute and 90 per IP, including initial load and four period changes. Do not retry 429 to inflate sample counts. For prolonged work pace interactions across windows.
- Median averages the middle pair. Dispersion is population standard deviation. Nearest ranks p75, p95 and p99 require 20, 100 and 500 observations respectively here. Existing M09-B gates retain their own rules. Sample counts below these thresholds give exploratory evidence only.

## Current paths

~~~mermaid
sequenceDiagram
  Customer->>Browser: Place dine-in order
  Browser->>Browser: Acquire table lock, reconcile operation, persist draft
  Browser->>API: POST order with claim and idempotency key
  API->>Database: Limit, lock, validate and write
  Database-->>API: Commit
  API-->>Browser: 201 or replay 200
  par Customer
    Browser->>Browser: Validate receipt, consume cart and display
  and Enabled new order
    API->>Dispatcher: after response close
  end
~~~

~~~mermaid
sequenceDiagram
  Dispatcher->>Postgres: Clean old rows and lease up to 50 due
  Dispatcher->>Provider: Publish newest per aggregate
  Provider-->>Staff: Versioned invalidation
  Dispatcher->>Postgres: Fence by attempt and record result
  Staff->>API: GET me
  par Visible Orders
    Staff->>API: Ticket page
  and Summary
    Staff->>API: Operational counts
  end
  Staff->>Staff: Reconcile and schedule next check
~~~

~~~mermaid
flowchart TD
  Layout[Admin layout and provider] --> Me[Session then catalog]
  Me --> Workspace
  Workspace --> Change[Push history or restore popstate]
  Change --> Clear[Abort prior request and clear section data]
  Clear --> Club[POST section read]
  Clear --> Overview[Overview waits 150 ms]
  Overview --> Report[GET analytics]
  Report --> Match{Query and version current?}
  Match -->|Yes| Results[Keyed report]
  Match -->|No| Pending[Loading or error]
  Club --> Directory[Directory toolbar can survive search]
~~~

~~~mermaid
flowchart LR
  IP[IP charge] --> Begin[Acquire and BEGIN]
  Begin --> Key[Lock key and look up replay]
  Key --> Catalog[Catalog and effective ordering]
  Catalog --> Table[Lock seat and claim visit]
  Table --> Limit[Table charge]
  Limit --> Lines[Order header then items and evidence]
  Lines --> Member[Associate member and bind reward]
  Member --> Outbox[Optional outbox insert]
  Outbox --> Commit[COMMIT then response]
  Key --> Replay[Existing receipt requires ownership check]
~~~

## Request and screen inventory

Paths below omit /api. Full route contracts live in [API reference](../API_REFERENCE.md). The route source is app/api plus the named path and route.ts. Paths marked staff require current authorization. Sizes, call frequencies and cancellation counts only apply to sampled runs. Unobserved sizes and duplicate rates are unknown.

| Scope and trigger | HTTP and caller | Current lifecycle |
|---|---|---|
| Public menu, QR and tracking brand | GET catalog, catalog/name, images/[id]. useStorefront:72, tracking-brand:4 | menu/page.tsx shares a request-local catalog read with metadata. Table route validates the bearer. Client fallback aborts on disposal |
| Customer ownership and bill | POST dine-in/context, dine-in/session. useDineInCheckout:237, SessionBill:246 | private claim, restart and polling. Customer polling starts at 12–15 s then 15 s with failure backoff |
| Order and private tracking | POST dine-in/orders, GET dine-in/orders/[id]/tracking. dine-in-order:829 | exact pending operation for retry. Tracking capability independent of membership. Retired POST orders cannot replace this flow |
| Member | POST club/challenges, challenges/verify, account, logout and wallet. GET club/session. customer/club/api:21 and useWallet:44 | challenge, session generation and wallet draft are private. No shared response replay |
| Staff entry | POST auth/login and signout, GET me then admin/catalog. SignInPanel:11 and AdminProvider:143–173,355 | initial global loading, session then catalog. Memoized value at 369 still changes with dependencies |
| Staff account | GET admin/activity and sessions, POST admin/auth/change-password and sessions/revoke-all, GET/POST admin/ownership/reset | security operations need fresh evidence. Revoke invalidates every private view |
| Staff operational board and kitchen actions | GET admin/dine-in/orders, [id], summary. POST admin/operations. DineInOrdersPanel:99,132–180,232–241 | initial controller and summary, action refresh plus registered background pair. Waits for busy controller. No separate kitchen route |
| Staff Tables and cashier | GET admin/tables/overview and admin/settlement, POST admin/settlement and settlement/member. ServiceGrid:53, Settlement:70,217,279 | cursor-specific reads, abort and compatibility restart on 400. Fresh quote, revision, idempotent settlement and recovery |
| Staff financial History | GET admin/history. history/reads:14,48–76 and HistoryPage:25–43 | retains old data during loading and error. Sessions and ticket archive switch trees. Source selector remains distinct from operational commands |
| Staff catalog, availability and settings | GET/PUT admin/catalog, GET/POST admin/catalog/review and admin/settings/ordering, POST admin/operations and images, GET/POST images/cleanup | menu and categories share AdminMenuPage. Provider owns saved snapshot and dirty draft. Photo preparation precedes save. Review state cannot survive a full save |
| Staff QR and table management | GET/POST admin/tables, PATCH/DELETE [id], POST rotate, GET recover. useTableManagement:99–360 | mounted management fetch, recovery and rotation sensitive. QR uses saved URL only |
| Staff Overview | GET admin/club/analytics. Overview:109–183,257–275 | query, version, visibility, pageshow and midnight. Debounced, aborted on replacement. Admission transaction, aggregate transaction and staff recheck at report-admission:103–141 |
| Staff directory, profile, loyalty, tiers, stamps, points, rewards, birthday and settings | POST admin/club. Workspace:131–145,199–225,355–434,573–608 | section change resets data. Directory toolbar exception. Draft guards and return target survive selected transitions. Designers and membership also submit directly |
| Staff campaigns and activity | POST admin/club/campaigns. Campaigns:206,351 and EmailActivity:55 | section-specific preview, mutations and activity. Do not cache recipient evidence across generations |
| Staff synchronization | POST realtime/auth, GET me. staff-client:14–94, SessionSync:19–65 | lazy SDK after grant, renewal callback, two event names on one channel. Hidden pauses and closes. Non-Orders inactivity timer 300 s. Visible Orders stays active |
| Service | GET health/live, health/db, maintenance/communications | operational checks and protected maintenance. Keep out of browser caches |

The product uses a persistent admin layout. Switching routes changes children, and switching Club sections changes local conditional trees even without a route request. The menu and categories share implementation, not necessarily component instance lifetime. History retains data in the hook but Summary.tsx:89 may still take a loading branch. Repeated fetches, remounts and visible gaps require separate evidence.

## PERF-01B1 | Overview delivery

[Measured results](PERFORMANCE_BASELINE.md#perf-01b1-results) distinguish useful frames from network completion. [Ownership and manual acceptance](PERF-01B1.md) cover the first production consumer. Earlier investigation remains historical.

## PERF-01B1 Stage 3

Use the [Stage 3 protocol](PERF-01B1-STAGE3.md) to separate sidebar routing, matching report restoration and authoritative completion. Retain the initial load and count analytics and unrelated calls separately. Performance figures remain local.

## UX-04 | Customer membership

[UX-04](UX-04.md#private-read-ownership) reuses customer presentation for 15 seconds on session data, 10 on rewards and 30 on one history page. The five-minute ceiling and earlier server deadlines limit retention. Review [wallet cost and script growth](UX-04.md#local-measurements) alongside warm navigation.
