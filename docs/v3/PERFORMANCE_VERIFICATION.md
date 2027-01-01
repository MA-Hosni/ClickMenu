# PERF-01A verification ledger

This ledger records Stage 1. See [Stage 2 verification](PERFORMANCE_CORRECTIONS.md#verification-and-limits) for fresh tests and retained evidence.

Base 97c6d43361321cd9f6c5e73ae7785274ece9c508. Application, migrations, lockfile and CI unchanged. The temporary clone used the same source as the review branch for the changed test and benchmark files. Checkout ran against the base before adding the independent perf runner. Checkout application, fixtures, cases, timeout settings, browser invocation and dependency tree remained identical. The source-only React profiling build was discarded and the ordinary production build repeated.

| Gate | Local outcome |
|---|---|
| Install | Clean npm ci, 691 packages. Lockfile diff empty, npm ls depth zero inspected. Existing ESLint 9 deprecation and blocked esbuild install script warning retained |
| Quality | TypeScript, lint and full node:test suite passed. 777 tests, 56 suites, zero failures or skips including security-report regressions, six new metrics checks and the session-free seeding regression |
| Build | npm run build passed including check-private-maps. Zero static maps in inspected ordinary build. Both full and production npm audit reported zero vulnerabilities. This does not retire RC-01's separate advisory review |
| PostgreSQL 17 | Tracking recovery 34, transactions 5, dine-in 37, catalog 10, image lifecycle 14 passed |
| Schema | Guarded fresh and populated paths, incompatible ledger, rollback and no generation drift passed. Included member authentication, captured mail, association races, grant/redemption, pricing, reversal, compensation, tier, stamps, points, campaigns, reporting and CRM. Linux util-linux interactive CLI skipped on Windows |
| Checkout | Unfiltered 553/553 in 16.3 minutes. Single execution, no added retries or timeouts. Cross-engine 93/93 in 5.9 minutes, 31 each Chrome, Firefox and WebKit |
| Additional | HTTPS ingress 2, smoke 5, health 1 passed. Guest, automatic, cashier, commercial, Club administration with campaigns and analytics, accounting, large cart and unpaid visit passed. Realtime withheld event, disconnected polling and reconnect passed |
| Capacity | 900.99 seconds passed. Pressure and recovery passed separately. Recovery dump 159 ms, restore 585, check 400. Matched inventory and all 11 migration names and hashes |
| Harness | Red-first metrics export and ownership, missing endpoint and late completion, status and redaction, interruption cleanup and exact replaced-read classification. Existing meter and lifecycle tests retained. Production guest/member, five-way guest wave, delay matrix, React profile, 100 section switches, simulated provider and recovery fixtures executed |

## Commercial amounts

The independent two-round checks are not added to the capacity ledger. Each gross is 23,200 integer millimes.

| Fixture | Discount | Tender |
|---|---:|---:|
| Guest | 0 | 23200 |
| Automatic association | 0 | 23200 |
| Cashier association | 0 | 23200 |
| Birthday with extras | 6800 | 16400 |
| Selected 15% | 3480 | 19720 |
| Second round tea | 4200 | 19000 |
| Oversized voucher | 23200 | 0 |
| Explicit removal | 0 | 23200 |

The oversized voucher required no artificial payment. Visit checks included exact replay, interrupted retry, cart preservation, turnover and historical totals. See tests/e2e/visit.mjs and rewards.mjs. The integration suites exercise signup, progression, frozen terms, protected discounts, compensation and competing issuances. They do not establish production financial safety for every schedule.

## Failure record

- A first profile waited for Overview at the bare Club URL. The response was a section POST. Set the explicit overview query. A later drain failed on an aborted Tables request. It was already superseded before leaving the route. See PERF-004. The exception requires the same URL, method, phase and eventual 200. HTTP errors, missing endpoints and unreplaced cancellations still fail.
- The HTTP dev fixture could not install the production secure cookie. The directory-only path now seeds identities without sessions. No change to secure cookies. The browser probe initially missed the replaced submit button. It now observes the busy section too.
- Closing the routed socket triggered a session read during teardown. The runner unloads and drains before closing. A delayed session event incorrectly satisfied the order counter. The disposable trace now distinguishes operations. Reran disabled, healthy, suppressed, delayed and failed transport cases. The earlier samples with incomplete observations are excluded.
- A member repetition closed during a late wallet request. Wait for the post-acceptance wallet or context response outside the timer. Fresh 30-order guest and member repetitions passed. A separate temporary reward browser probe observed a 409 and an incomplete browser request and remains invalid for latency conclusions. Full reward acceptance is independent.
- The supplementary HTTP reward sweep initially used a fresh API context without the local certificate exception. No response was recorded. Reusing the disposable HTTPS fixture setting allowed all six independent cases to complete.
- M09-B's stamp assertion failed. Independent execution showed six stamps. The UX-02 migration installs a ten-stamp starter policy, unlike M09-B's original no-stamps phase. The fixture explicitly selects initial before the existing publication, with a guard on the fresh policy. Kept the four-stamp assertion. The first restore passed the inventory comparison then expected nine migrations. Now compare all names and hashes to the installed chain. Both corrected runs passed.
- The initial interrupted voucher case passed settlement replay and cart recovery but failed during server cleanup. The lifecycle wrapper did not retain the underlying Windows shutdown reason. The identical command on a fresh fixture and the ordinary voucher case both passed. Treat the shutdown failure as unresolved intermittent harness evidence.

## Acceptance gaps

| Objective | Evidence and decision |
|---|---|
| Feedback within 100 ms | Both 30-order follow-ups at or below 2.7 ms for DOM change. Encouraging lab proxy only |
| Cached navigation under 100, profile under 150 | No general private cache. Ten Overview returns at 189 median miss by 89. Two profile observations under 150 still refetch |
| No unnecessary replacement, focus or scroll loss | Replacement demonstrated. Focus, scroll and draft checks have functional coverage only. No full per-control timing |
| Warm checkout p95 under 1000 | Insufficient tail samples. Delay experiments exceed 1000 including member and guest at 50 ms. Hosted RTT unknown |
| Healthy commit to staff p95 under 500 | Response-to-ticket observations under 56 in the six healthy development observations. Exact commit-to-paint p95 unknown. Delivery delay matters |
| Action confirmation p95 under 500 | Local operational HTTP p95 20 under load. Does not include rendered confirmation. Settlement at +30 ms took 1124 in one controlled API example |
| No redundant work and bounded recovery | Initial duplication confirmed. Polling recovered missed updates, with seconds of wait. See PERF-004 and PERF-005 |
| LCP 2500, shift .1, interaction 200 | Available local LCP and shift below targets at observation. Tracking LCP absent. No field INP. Development and some report interactions exceed 200 |

No hosted telemetry, provider costs, physical slow phones or real service acceptance. No full factorial matrix across all devices, languages, CPU/network combinations and features. Complete per-endpoint wire bytes, timers, detached nodes, JS execution by chunk, precise hydration, every individual mutation's commit counts, full lock attribution, real provider backlog and actual restaurant growth remain unmeasured unless explicitly reported. No production optimization, deployment or release approval.
