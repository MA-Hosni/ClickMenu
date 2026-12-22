# M06-G5 · One table, two rounds, one settlement

[Acceptance inventory](ACCEPTANCE.md) · [Owner walkthrough](OWNER_CHECKS.md) · [Previous corrections](../m06-g4/README.md)

Café Olive, table 5. The customer, staff and replacement party used separate Chrome contexts against one running Next application and one fresh PostgreSQL 17 database. Both original runs passed. **Keep M06, S9 and S10 open** pending independent review and device checks.

## Reproduce locally

Use Node with the repository's TypeScript loader support (tested on Node 26), installed project dependencies, local Google Chrome and Docker with postgres:17 available. From the repository root run `npm run test:e2e:visit`. Allow several minutes for compilation. No existing database or application environment file is needed.

The [runner](../../../tests/e2e/run-visit.mjs) creates a temporary app copy and a disposable database on dynamic loopback ports, checks PostgreSQL version and the disposable loopback database URL, runs committed migrations and seeds an approved catalog, open service and hashed table entry. Fixture setup seeds the initial credential and audit event using the production password hasher. It does not exercise the interactive bootstrap CLI. Staff sign in through the normal form and cookie flow. Local route warm-up uses GET. Browser requests outside the local app are blocked. No API interception substitutes for orders, authorization, billing or persistence. The synthetic menu uses no private product photos. External delivery, uploads and monitoring are outside this exercise.

The [scenario](../../../tests/e2e/visit.mjs) loads Orders for each incoming round and revisits the table for current status and Bill. After staff payment the open customer page reconciles normally. No forced acknowledgement or action replay. It checks browser requests and independently reads SQL rows. Failures report stage and source location without dumping payloads. Each run retains its own ignored `audit-captures/g5-visit-*` folder and disposes of the browser, app, connections, database container and temporary copy.

An earlier repeat under concurrent validation timed out waiting for the staff confirmation control. The runner now waits for the actual table after login and allows up to 30 seconds for UI assertions. Two consecutive fresh runs took 80.47 and 79.33 seconds. No matching containers or temporary app copies remained. The inspected walkthrough below comes from the first successful continuous run before that readiness adjustment. Open each image for the full frame.

## Independent reconciliation

All amounts use integer millimes. The expected amounts come from fixed fixture inputs. Browser checks use three decimal places and TND. The restaurant timezone is Africa/Tunis. Card records staff collection only. No processor or funds are involved.

| Stage | Independent calculation | Customer and staff evidence | Persistence |
|---|---:|---|---|
| Shakshuka with olives | (6,800 + 600) × 2 = 14,800 | Options and ticket 14.800 | Two at 7,400 with original option |
| Mint tea | 4,200 × 1 | Cart includes tea | One at 4,200 |
| Round one | 19,000 | Cart, queue and completed Orders 19.000 | One completed order |
| Round two | 4,200 | Cart and staff queue 4.200 | One more tea, same visit |
| Bill and settlement | 23,200 | Bill and staff confirmation 23.200 | Zero payments before confirmation, one card record after. Three matching allocation rows |
| Closed visit | 23,200 − 23,200 = 0 | History 23.200 final and collected, 0.000 outstanding | Original visit closed after request, no reversal |
| New party | 4,200 | Empty entry then one tea | Distinct open visit, one pending order |

The first party sent two placement POSTs and one bill command. Staff signed in once and made six ticket transitions (confirm, prepare, complete twice) and one settlement POST. Closing the paid message left two orders and one closed visit. Only the next party's deliberate placement created the third order. History remained bound to the original visit and snapshots.

**Turnover boundary.** The former customer can still read the new shared 4.200 TND order through the valid permanent table entry. This is the approved [shared QR model](../M06_PLAN.md). The former browser is a viewer with no owner controls. The replacement party's synthetic private note was persisted and absent from the viewer response and UI. Total concealment of shared data from a valid QR holder would require a different access policy.

| Journey | Real browser capture |
|---|---|
| 1. Home with identity but no tagline | [<img src="01-home.jpg" width="226" alt="Home with identity but no tagline">](01-home.jpg) |
| 2. Table 5 menu | [<img src="02-menu.jpg" width="226" alt="Table 5 menu">](02-menu.jpg) |
| 3. Two portions with olives | [<img src="03-options.jpg" width="226" alt="Two portions with olives">](03-options.jpg) |
| 4. First cart | [<img src="04-cart.jpg" width="226" alt="First cart">](04-cart.jpg) |
| 5. Order acknowledged | [<img src="05-received.jpg" width="226" alt="Order acknowledged">](05-received.jpg) |
| 6. Incoming ticket | [<img src="06-queue.jpg" width="610" alt="Incoming ticket">](06-queue.jpg) |
| 7. Confirmed ticket | [<img src="07-confirm.jpg" width="610" alt="Confirmed ticket">](07-confirm.jpg) |
| 8. Customer sees completion | [<img src="08-status.jpg" width="226" alt="Customer sees completion">](08-status.jpg) |
| 9. Second round cart | [<img src="09-second.jpg" width="226" alt="Second round cart">](09-second.jpg) |
| 10. Bill requested | [<img src="10-bill.jpg" width="226" alt="Bill requested">](10-bill.jpg) |
| 11. Settlement review | [<img src="11-settle.jpg" width="610" alt="Settlement review">](11-settle.jpg) |
| 12. Paid acknowledgement | [<img src="12-paid.jpg" width="226" alt="Paid acknowledgement">](12-paid.jpg) |
| 13. Closed History row | [<img src="13-history.jpg" width="610" alt="Closed History row">](13-history.jpg) |
| 14. Receipt with original options | [<img src="14-receipt.jpg" width="610" alt="Receipt with original options">](14-receipt.jpg) |
| 15. Fresh table entry | [<img src="15-fresh.jpg" width="226" alt="Fresh table entry">](15-fresh.jpg) |

## Homepage accessibility

The catalog permits an empty tagline and trims whitespace. On the homepage the hero supplies the primary heading and the embedded menu uses level two. The standalone menu retains its own level one. Previously an empty tagline left the hero's labelled region and heading unnamed. [RestaurantHero](../../../components/customer/restaurant/RestaurantHero.tsx) now uses the existing identity in a visually hidden span for empty or whitespace-only content. The heading and section share the existing label relationship. Custom content and localized defaults are unchanged.

| Accessible tree excerpt | Before | After |
|---|---|---|
| Hero | `region` | `region "Café Olive"` |
| Only level one | `heading [level=1]` | `heading "Café Olive" [level=1]` |

Run `npm run test:browser:checkout` with environment variable `CLICKMENU_G5=heading` for [three focused tests](../../../tests/browser/acceptance.mjs) and ignored `audit-captures/g5-heading-*` images. Without the flag the same semantic checks run in the full suite. The initial diagnostic found unnamed headings across all languages for blank content, including the mixed and long Arabic names. Translated default, custom and multiline cases already had names. All 21 combinations now verify one named heading, matching hero and Enter to the menu. The extended run checks 126 document widths at 320×720, 375×820 and 1280×940 with 100% and 200% CSS root text. This is distinct from browser zoom or speech.

The first hidden treatment inherited no wrapping and failed three G4 text-range checks. Allowing the hidden span to wrap restored all 19 G4 checks. The visible identity, photography, menu action and RTL placement stayed aligned. Each 375×820 pair matched byte for byte. No visible second brand line was added.

| Language | Before | After | SHA-256 prefix for both |
|---|---|---|---|
| en | [<img src="before-en.jpg" width="205" alt="en empty before">](before-en.jpg) | [<img src="after-en.jpg" width="205" alt="en named after">](after-en.jpg) | 63F95FF4C188 |
| fr | [<img src="before-fr.jpg" width="205" alt="fr empty before">](before-fr.jpg) | [<img src="after-fr.jpg" width="205" alt="fr named after">](after-fr.jpg) | 0A1B8CDEA378 |
| ar | [<img src="before-ar.jpg" width="205" alt="ar empty before">](before-ar.jpg) | [<img src="after-ar.jpg" width="205" alt="ar named after">](after-ar.jpg) | 4B3C35F83ED9 |

## Original submission validation

- Isolated checkout runs with G5 heading 3/3, G4 focused 19/19, asset-backed G3 check of G2 27/27 and unfiltered 413/413.
- Clean export with TypeScript, lint, 582/582 unit tests, schema generation without drift, production build, private map guard and both npm audits clean.
- Disposable integration scripts for schema (18 reported PASS groups including compatibility), catalog review (10), image lifecycle (12), transactions (5), tracking recovery (34) and dine-in orders (37). Chrome cookie proof enabled. Windows local execution excludes the Linux interactive terminal case.

The visual review covered the selected synthetic frames only. The compact cart amount, queue controls and receipt figures remained readable. Device keyboards, native sharing, digital QR scans, assistive speech and production providers require separate evidence. Physical printing was not tested and is now outside scope.

## Independent review follow-up

[Review of af121ec](https://github.com/MA-Hosni/ClickMenu/pull/73#pullrequestreview-6386588201) · [Runner lifecycle](../../../tests/e2e/lifecycle.mjs) · [Failure tests](../../../tests/e2e/lifecycle.test.mjs)

The owner accepted the heading, visual composition, continuous architecture, ledger agreement and historical receipt. The changes here concern verification and documentation only. The original captures and timings above remain the initial evidence.

| Review concern | Correction and test boundary |
|---|---|
| [Manual coverage](https://github.com/MA-Hosni/ClickMenu/pull/73#discussion_r4958454546) | [Owner checks A–H](OWNER_CHECKS.md) incorporate G3. Read both hours and the address, distinguish pending, accepted and requested, compare Close with Order again, and hear recovery and retry on both phones. The current menu supports optional extras only. E records how to exercise invalid-cart recovery and when mandatory-choice validation applies. |
| [History setup](https://github.com/MA-Hosni/ClickMenu/pull/73#discussion_r4958454554) | C needs three separate prepared receipts. A recorded reversal preserves Paid and the original method while reducing collection. The runner's fully collected visit alone cannot test this. |
| [Blocking processes](https://github.com/MA-Hosni/ClickMenu/pull/73#discussion_r4958454564) | Asynchronous CLI calls with hard termination deadlines. Creation including image pull 300s, start 60s, port lookup and ownership lookup 15s each, removal 30s, Windows process-tree shutdown 15s. Even a failed launch triggers lookup by unique run label. Only a single full matching container ID is eligible for removal. Shutdown uses independent deadlines after interruption. |
| [Established connections](https://github.com/MA-Hosni/ClickMenu/pull/73#discussion_r4958454569) | Runner pool only. Connection 3s, server statement 30s, client read 35s, drain 5s. Interrupts destroy owned sockets. Checked-out clients handle disconnect events during migration. A drain timeout destroys the transport and reports failure, then container and directory cleanup still run. |
| [Response races](https://github.com/MA-Hosni/ClickMenu/pull/73#discussion_r4958454575) | Register exact local POST response waits before login and turnover actions and handle both promises together. Timeout 45s. The previous document is unloaded before navigation to exclude background polls. No resubmission. |
| Retired proof | After first placement match the browser's HttpOnly credential to the active visit digest. At reuse match the same credential to the revoked record. Check the outgoing context cookie privately for that exact pair and exclude the replacement credential. Assert distinct active ownership, shared viewer response without claim or cancellation permission, no owner actions, private-note exclusion and original receipt identity. No injected proof. |

Run `node --test tests/e2e/lifecycle.test.mjs` for 12 checks. Local helper processes exercise startup errors, nonzero exit, deadlines and cancellation. Controlled Docker calls cover partial provisioning, ambiguous selection and removal failure. A loopback protocol stub accepts pg startup then withholds results. A checked-out client initially emitted an unhandled disconnect in two probes when the test listener was removed. The runner now handles this directly. Simulated browser failures cover synchronous throws, rejected actions and response timeout.

Additional local fault injections used fresh disposable containers. A substituted failing start command exited 1 in 1.71s. Injected Node SIGINT during startup and SIGTERM during delayed readiness and migration queries exited 1 in 1.74s, 4.58s and 4.01s respectively. These were controlled signal events in the runner, not physical console tests. Sanitized stage messages identified the failure. No owned containers remained. An unavailable Docker daemon can prevent cleanup. A failed cleanup results in a nonzero exit and needs local inspection. No broad resource sweep is attempted.

Two fresh `npm run test:e2e:visit` runs on the corrected runner passed in 82.12s and 71.31s. Both verified the original reconciliation above, including two original placements, six staff transitions, one bill command, one settlement, one card payment of 23.200 TND, three allocations, no reversals and zero outstanding. Only the next party's deliberate order opened a new visit. The browser sent the original retired credential on both checks. The valid QR still allowed shared reads without transferring owner authority or private details.

The focused homepage checks passed 3/3, lifecycle checks 12/12 unit tests 594/594 and the complete isolated browser suite 413/413. All six PostgreSQL integration commands passed again, as did TypeScript, lint, build, map guard, schema drift and both dependency audits. The published galleries are unchanged. Manual device and language review remains open.
