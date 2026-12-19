# Pre-M07 Batch A | Browser verification

H5 was independently accepted and merged through [#79](https://github.com/MA-Hosni/ClickMenu/pull/79) at `a5d785c60485478f775084713a96b0793c16e6a1`. Batch A changes verification only.

## Discovery and execution

The old smoke glob selected six tests. The four helpers and infrastructure response passed. Application health failed because only its own runner provisions the health route and token. The smoke config now selects only the two infrastructure files.

| Command | Local evidence |
| --- | --- |
| `npm run test:e2e:smoke` | 5 passed across helpers and smoke |
| `npm run test:e2e:app-health` | 1 passed against the isolated health route |
| `npm test` | 574 passed, up from 573. [Discovery](../../../tests/e2e/discovery.test.mjs) lists the real configurations without starting browsers, checks file separation and required titles, and verifies a checkout sentinel. |
| `npm run test:browser:checkout` | 434 existing Chrome cases plus four additional-round cases. No removals. |
| `npm run test:browser:checkout -- --workflows` | 18 tagged cases per engine. Run separately from other capture modes with local Chrome and matching Playwright Firefox and WebKit installed. |

The opt-in run uses real components with synthetic table and catalog stores, intercepted API responses and local assets. No CI browser matrix. Each engine exercises registered entry, French options, checkout validation, submission, stored tracking, delayed and lost responses, exact retry across reload, bill request, payment and deliberate restart. Staff coverage includes login, navigation, transitions, cancellation dismissal, settlement, read-only detail, receipt focus and expiry.

The first 42-case run exposed missing Web Audio in Windows WebKit. A standalone probe found both AudioContext and OscillatorNode undefined. Only in that case the board fixture counts oscillator starts through a synthetic audio boundary. Chrome and Firefox retain native instrumentation. This verifies notification dispatch, not audible playback. The initial expanded run passed 45/54 because the new test targeted a transient header cart during hydration. It now waits for the active visit's navigation and draft count.

## Open defect for independent review | Early checkout edits disappear

The next expanded run passed 53/54. In WebKit a submitted request omitted both optional fields. Eight independent diagnostic runs produced five passes, two missing-field failures while pending state was still loading and one separate cold-route Fast Refresh navigation interruption. No automated retries.

Reproduce on the original H5 registered-table page with a saved coffee selection and no pending operation.

1. Warm the same registered menu in two tabs sharing a browser context. In the second tab hold the exclusive Web Lock used by [table coordination](../../../features/storefront/dine-in-order.ts) until explicitly released.
2. Reload the first tab and open its restored cart. While placement is disabled, fill the editable name and notes with synthetic strings of lengths 15 and 14.
3. Release the lock and wait for placement to become enabled. Both values change to empty in Chrome, Firefox and WebKit (three of three independent retention assertions failed). No submission is needed to reproduce.

The [checkout hook](../../../features/storefront/useDineInCheckout.ts) applies a fresh empty state when the initial lookup reports no pending operation (lines 93–96, 167–186 and 330–348). [Checkout](../../../components/customer/ordering/DineInCheckout.tsx) allows edits during that lookup. This can lose a guest's instructions, including allergy notes. Review gating edits until initialization or retaining early edits only for an unchanged empty operation on the same table. Never overwrite a recovered frozen operation.

The separate receipt-replay test now waits for initialization and verifies both entered and frozen fields. It does not establish early-input safety. No product correction in Batch A.

## [Scenario 6](../CONTRACTS.md#acceptance-scenarios)

Test pending, confirmed and preparing, plus completed while the visit remains open. Cancelled and rejected are terminal exceptions. The [browser cases](../../../tests/browser/checkout-recovery.spec.mjs) start with iced latte, acknowledge it, add orange cake and reload. Only cake remains at 7.500 TND. Exactly two POSTs carry distinct keys and the appropriate claims.

[PostgreSQL settlement](../../../tests/integration/settlement.mjs) uses separate synthetic prices. Run `npm run test:integration:schema` with disposable PostgreSQL 17. The initial fixture reused a paginated overview and then hit the busy settlement table's 20-order limit. A dedicated registered table and direct visit reads isolate the workload with unchanged limits.

| Coffee stage when cake arrives | Accepted / pending millimes | Final / collected / outstanding after completion |
| --- | --- | --- |
| Pending | 0 / 7500 | 7500 / 7500 / 0 |
| Confirmed, preparing or completed | 3000 / 4500 | 7500 / 7500 / 0 |

All four passed. Replaying coffee after cake returns the original ticket. The first snapshot remains unchanged, the second contains one cake at 4500, and both share the original visit through closure. Separately, `npm run test:e2e:visit` passed the real browser and database journey with two orders, one bill request, one 23.200 TND card payment and a distinct new visit.

## Visual review

Each strip shows Chrome, Firefox, then WebKit from left to right. The runner retains separate local captures under a fresh ignored `audit-captures/workflows-*` directory.

[French options](options.jpg) · [Checkout](checkout.jpg) · [Cake-only round](cake.jpg) · [Payment](paid.jpg) · [Order detail](drawer.jpg) · [Arabic receipt](receipt.jpg)

French option text wraps without hiding the action amount. The Arabic mixed-script heading wraps its separator differently in WebKit. The amounts and close focus ring remain clear. The desktop payment action can still be initializing at capture time. All three engines completed the explicit restart.

Desktop engines and viewport emulation leave physical devices and assistive technology untested. Shared-IP context and tracking capacity and recovery, S9, S10, M06, DEAD-3 external verification, OPS-1 through OPS-3 and formal M07 acceptance stay open. Preserve the [mixed-build cutover](../../DEPLOYMENT_AND_RUNBOOK.md#pre-launch-visit-cart-cutover). No commercial activation.
