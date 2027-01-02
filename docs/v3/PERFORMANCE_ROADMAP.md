# Performance experiments after PERF-01A

## PERF-01B2B | Stage 1 functional checks

The owner accepted B2S. [Customer profile and activity reuse](PERF-01B2B.md) now has request-count and continuity evidence. Comparative timing, resource and scale measurements remain deferred under the policy below. Configuration and campaign read caching require separate approval.

## PERF-01B2S | Rendering before additional read ownership

Apply the [persistent structure standard and migration inventory](PERF-01B2S.md) to subsequent work. B2S covers presentation in the admin shell, Club, Overview, directory and profile. B2B retains profile and activity ownership. B2C covers configuration and campaigns. B3 covers operations. Follow C, D and E separately. Functional continuity checks belong in Stage 1 and review corrections. Keep costly performance runs for explicit owner acceptance.

## Verification policy for every performance milestone

During implementation and reviewer corrections, run affected functional, financial, authorization and browser checks. Include deterministic assertions for request counts, expiry, cancellation, invalidation, bounds and session isolation. Publish to the existing draft, inspect remote status once and stop.

Reserve timing comparisons, large synthetic cohorts, heap and bundle campaigns, sustained load, benchmark recordings and evidence dashboards for **final pre-merge acceptance**. Start only after reviewer iterations finish and the owner explicitly authorizes that stage. Keep earlier measurements attached to their original revisions. This policy governs the experiments below.

These proposals require separate approval. Keep the requested B → C → D → E order. B can address a deterministic report wait without changing commercial logic. C should establish commit boundaries and latency sensitivity before D changes how staff learn about a commit. E must compare all three changes together.

## B. Keep the staff workspace useful

Use the existing admin layout for the authenticated shell. Start with an in-memory, session-scoped map for **Club reads only**, owned above Workspace's conditional children. Keep one pending read per exact key, subscribe the active view, record generation and revision at dispatch, and reject responses that lose ownership. A small bounded map is enough to test repeated Overview and profile access. Do not create a general server state framework or migrate AdminProvider drafts.

~~~mermaid
flowchart TD
  Input[Navigation or filter] --> Auth{Session generation valid?}
  Auth -->|No| Purge[Abort pending reads and clear private data]
  Auth -->|Yes| Key[Canonical view key]
  Key --> Hit{Matching permitted snapshot?}
  Hit -->|Yes| Keep[Restore content, scroll and focus]
  Hit -->|No| Shell[Stable controls and scoped placeholder]
  Keep --> Fresh{Revalidation due?}
  Fresh -->|Yes| Read[Join or start one scoped request]
  Shell --> Read
  Read --> Check{Still owned and authorized?}
  Check -->|Yes| Update[Replace matching snapshot]
  Check -->|No| Drop[Discard and clear if revoked]
~~~

A private key begins with principal, session generation and domain, never the credential. Include entity, restaurant, canonical search, filters, sort, cursor, page, locale, reporting timezone, absolute dates, definition version and mutation revision where relevant. Resolve relative dates again at local midnight. Keep data in tab memory. Bound by count and expiry, evict inactive entries first. Logout, expiry, 401, revocation or identity change must synchronously hide and clear affected private data, abort reads and reject late completions. Notify peers of invalidation only. Recheck authorization on return before revealing sensitive data when continuity is uncertain. Preserve existing recovery stores separately.

| Domain | Ownership, freshness and invalidation |
|---|---|
| Public configuration | Share only the public projection per revision and locale. Revalidate on reopen and settings change |
| Menu | Request-local server projection and bounded public snapshot per revision, language and availability. Never reuse a table claim. Checkout revalidates |
| Staff session | One current verification in flight per generation. Never use cached status as authorization. Revoke across tabs |
| Tables and Orders | Visible view plus revision and cursor. Coalesce equivalent reads. Mark stale on event, mutation or reconnect. Keep safety checks |
| Financial | Key by visit, generation and bill revision. Re-read before any action. History filters may retain matching read-only values with a freshness indicator |
| Customer identity | Private current generation only. Clear at logout or party turnover. No speculative identity |
| Membership | Member, policy and session generation. Revalidate after profile changes, association or progression |
| Wallet | Member, visit, participant, cart evidence and hold revision. Never reuse eligibility to redeem. Invalidate on cart, hold or settlement |
| Administrative configuration | Separate saved revision from dirty draft and in-flight edits. Do not overwrite edits on background completion |
| Directory and profile | Short session memory per exact query and member. Invalidate affected pages on writes. Never prefetch unrelated people |
| Reports | Keep exact-key results only while session is valid. Revalidate on explicit refresh, business-date change, relevant mutation or stale return. Never display other dates under a new label |
| Campaigns | Campaign, revision, period and page. Refresh active delivery state. Require fresh audience and command confirmation |
| QR | Memoize only derived presentation for saved URL, table revision and format. Drop on rotation. Never persist private token data for speed |

Keep shell controls and heading anchors mounted. Restore focus to the invoking row only when it still exists. Cancel stale filters before applying results. A changed identity needs a scoped loading state. Same-query revalidation can keep the last authorized values with a status and explicit retry. Never reuse expired financial or personal data on error. Reserve chart space. Defer expensive computation only after profiling proves it blocks interaction. Avoid blanket memoization, virtualization or optimistic commercial outcomes.

### Options considered

| Choice | Fit and trade-offs |
|---|---|
| Existing local state | Lowest bundle and integration cost. Abort controllers and version guards already work locally. Conditional unmount discards the result. Copying hand-written effects across sections raises race risk |
| Scoped read map | Recommended first experiment. No new dependency or server singleton. Fits node:test and the existing controller style. Team must test coalescing, cancellation after the last subscriber, expiry, memory bounds, invalidation and stale completions |
| [TanStack Query v5](https://tanstack.com/query/v5/docs/framework/react/guides/important-defaults) | Strong shared lifecycle, key invalidation and [AbortSignal support](https://tanstack.com/query/v5/docs/framework/react/guides/query-cancellation). A provider per generation, explicit retry/focus defaults, mutation policy and hydration tests are required. Reconsider if multiple domains need the same machinery |
| [SWR](https://swr.vercel.app/docs/advanced/cache) | Scoped providers and [mutation coordination](https://swr.vercel.app/docs/mutation) fit read-heavy screens. Define abort ownership in fetchers and bind mutation to the correct provider. Command retries and private isolation still need explicit tests |
| [Next native](https://nextjs.org/docs/app/guides/caching-without-cache-components) | Request memoization and route reuse suit public server reads. Neither restores component state cleared by a client effect nor supplies a private client POST query lifecycle |

Both libraries add client code and provider integration. Quantify incremental route transfer, React 19 peer compatibility and SSR behavior in a separate spike before adoption. No library size estimate here. Never dehydrate private data into a shared cache. Keep the existing staff endpoint checks, commercial command keys and rate limits regardless of client design.

## C. Checkout and PostgreSQL

Compare query spans at equal fixture size and simulated delay. Test consolidation of independent reads only after proving lock order, isolation and error precedence. Examine grouping dependent evidence inserts into one SQL statement with explicit ordering and returned-row assertions. Preserve server validation, rate-limit charging, ownership, frozen prices, membership and reward protection, idempotency, recovery, all financial evidence, outbox durability and commit before success. Avoid parallel commands on one transactional connection. Measure SQL plans before proposing indexes. Compare cold and reused connections separately.

### Database transport by runtime

~~~mermaid
flowchart LR
  R[One Node runtime] --> D{DATABASE_DRIVER}
  D -->|postgres| P[DATABASE_URL]
  D -->|neon or unset| N[DATABASE_URL_POOLED]
  P --> L[Ordinary pg pool max 5]
  P --> T[Transaction pg pool max 5]
  L --> DB[(PostgreSQL)]
  T --> DB
  N --> H[Ordinary Neon HTTP requests]
  N --> W[Neon transaction Pool max 2 via WebSocket]
  H --> E[Provider endpoint]
  W --> E
  E --> B[(Provider backend)]
~~~

[Driver selection](../../db/driver-config.ts) rejects a pooled URL in postgres mode. Only that mode uses two distinct pg pools for these paths. [Ordinary access](../../db/index.ts) and [transactions](../../db/transaction.ts) each reuse their own runtime-global pool, with a 5 s connection timeout, 10 s idle timeout and exit allowed on idle. Explicit close clears the holder. The transaction runner is reset on close.

In default Neon mode the [ordinary Drizzle adapter](../../db/database-clients.ts) uses neon() over HTTP. There is no ordinary application PostgreSQL pool checkout. The dedicated Neon transaction pool is created lazily with max 2, 5 s idle timeout, 300 s maximum lifetime and exit allowed on idle. A transaction checks out a client for BEGIN, work, COMMIT or rollback and release. Separate serverless instances can create separate pools. Provider-side pooling, backend limits and actual connection counts cannot be inferred from these settings.

For C measure ordinary HTTP request latency separately from transaction checkout and sequential command latency. A driver call can include queueing and protocol work. Its count cannot establish physical round trips or SQL executor cost. Injected local pg delay tests sensitivity only. It does not model Neon HTTP, WebSocket setup, TLS, connection establishment, serverless startup or provider pooling. Measure before changing limits.

On the browser keep the table lock, pending-operation persistence and receipt validation. Measure cart handoff and quantity reconciliation before moving work. Only presentation-independent work such as optional telemetry could follow authoritative success. Prove exact replay after dropped acknowledgements, two-tab ownership, stale catalog refusal, successor isolation, reward reservation and zero tender before timing comparisons.

## D. Realtime and polling

~~~mermaid
flowchart TD
  Commit[Committed outbox] --> Publish[Leased dispatch with retry]
  Publish --> Hint[Versioned invalidation]
  Hint --> Gate[One scheduler per active view]
  Timer[Safety timer, online or resume] --> Gate
  Action[Local command revision] --> Gate
  Gate --> New{Newer or potentially missed?}
  New -->|Yes| Read[Join equivalent authorized refresh]
  Read --> Compare[Apply current revision and session only]
  Compare --> Trailing[One trailing read if still behind]
  Trailing --> Timer
~~~

Instrument the number of reads caused by one staff mutation before changing timing. Join initial and reconciliation reads only when their scope, version and freshness requirements match. Keep the separate session check until replacement proves equivalent revocation, expiry, no-input monitoring and failure behavior. Preserve subscription cleanup, bounded deduplication, disconnect fallback, backoff, Retry-After, missed-event recovery and visibility rules. The event never authorizes a financial change. Monitor lease age, retry attempts, terminal failures and oldest pending event. Compare multi-tab coordination only after the single-tab path is correct. No provider cost or free-tier entitlement inferred.

## E. Acceptance

Repeat identical installed versions, power conditions, fixture revisions, modes and workload order on baseline and candidate. Use multiple independent runs with at least 100 warm samples for p95 and larger populations for p99. Report aborted requests, retries, setup and tail failures. CI should gate deterministic counted work, stale-response rejection, no extra listeners and accounting invariants. Keep hardware-sensitive timing gates on a controlled worker. Repeat the 15-minute mixed service and independent tracking pressure waves. Compare instrumented to ordinary runs. Verify RTL, keyboard focus, history traversal, low-end physical phones, receipt recovery, QR scans and actual staff workflows.

Hosted work needs separate authorization and an isolated target. Measure regional RTT, pool queueing, warm and cold invocations, post-response dispatch and provider delivery, field interaction and transfer, actual plan quotas, concurrent staff and reconnect. No release decision follows from this investigation.

## PERF-01B1 | Delivery boundary

[Overview](PERF-01B1.md) and the [PERF-01B2A directory](PERF-01B2A.md) have independent authenticated owners. In two matched local runs warm directory median fell from 30.65 to 8.85 ms and p95 from 39.1 to 11.5 ms. The candidate made zero matching directory reads on 110 eligible returns. Owner acceptance remains open. PERF-01B2B and PERF-01B2C require separate authorization. Profile and activity reads and Club configuration remain outside this delivery.

## PERF-01B1 Stage 3

[Stage 3 inventory](PERF-01B1-STAGE3.md) proposes measuring directory and profile reuse separately in B2. Investigate section-specific operational presentation in B3 and signal-driven reconciliation in D. Preserve controllers for commands, checkout and payments. These are proposals pending owner authorization.

## UX-04 | Customer membership

[UX-04](UX-04.md#local-measurements) covers customer navigation only. Retain follow-up measurement of downloaded JavaScript, checkout wallet work, device performance and extended memory behavior. PERF-01B2A, B2B, B2C, B3, C, D and E remain open and require owner direction.
