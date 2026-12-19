# Pre-M07 Batch A1 | Checkout initialization

[Batch A](../pre-m07-a/README.md) was independently accepted and merged through [#80](https://github.com/MA-Hosni/ClickMenu/pull/80) at `316b484df22704eade879738906a5d4aecc288f5`.

## Reproduction and decision

On the registered table page with a saved configured dish, a second tab held the exclusive table lock. The first tab reloaded, opened checkout and accepted a synthetic name and note while recovery waited. Releasing the lock changed the field lengths from 15 and 14 to zero in all five layouts on each of Chrome, Firefox and WebKit. This required no order submission.

[Initial recovery](../../../features/storefront/useDineInCheckout.ts) applies the storage result with `applyStorageState`. For an empty pending slot, `stateForStorage` starts from `emptyState`. This correctly resets personal fields but previously ran after the customer could type. The table-scoped saved cart uses separate storage.

[Checkout](../../../components/customer/ordering/DineInCheckout.tsx) disables only the personal fields while `pendingStatus` is `loading`. A localized status explains the check. There is no timer, new persistence, focus transfer or dependency on price approval or intake. A held lock can keep the check pending. The customer can close the sheet. A failed read or lock retains the existing explicit recovery interface.

Keeping a second local draft would require distinguishing the same operation, visit, table and storage generation before merging. Gating avoids that merge. Frozen bodies, completed markers, ownership, retry keys, cart edits and settlement remain with their existing owners.

## Verification

The [A1 browser cases](../../../tests/browser/checkout-recovery.spec.mjs) use the real table page and Web Locks with synthetic stores and intercepted API responses. Run `npm run test:browser:checkout` for the Chrome suite or `npm run test:browser:checkout -- --workflows` for selected workflows across three engines. Browser captures stay in a new ignored audit directory on each workflow run.

- Five layouts check disabled fields, accessible labels, close-button focus through unlock, name-to-note tab order, close and reopen, and the exact submitted fields, options and quantities. English 375 also simulates visibility restoration and changes quantity.
- A lost response, blocked storage read, restored access and explicit retry must recover the original body and key. The subsequent round has empty personal fields.
- Separate cases exercise unavailable storage, coordination failure and navigation to a different table while the first table is locked. The original initialized receipt regression remains independent.

The name field retains its autocomplete hint. Synthetic input does not establish native profile autofill or screen-reader behavior. Physical devices remain untested.

## Visual comparison


The strips run left to right from the original delayed state to the corrected delayed state to the initialized form. Each uses the same local synthetic catalog and Chrome viewport. The existing status area explains the wait. The disabled fields retain their dimensions and use the muted surface until ready. The initialized form keeps its prior layout.

| Locale and width | Comparison |
| --- | --- |
| English 375 | [Checkout](en375.jpg) |
| French 375 | [Checkout](fr375.jpg) |
| Arabic RTL 390 | [Checkout](ar390.jpg) |
| English 320 | [Checkout](en320.jpg) |
| English 1440 | [Checkout](en1440.jpg) |

[Entered fields with two configured portions](entered.jpg) · [Frozen operation](frozen.jpg) · [Storage recovery](failure.jpg)

## Scope

Nine additional Chrome cases bring the full inventory from 438 to 447. The five layouts and frozen-operation recovery also join the selected workflows, increasing the three-engine inventory from 54 to 72 executions. The other three cases run in the default suite and were also exercised separately across engines. No existing test retired.

Shared-IP capacity and tracking resilience remain separate. S9, S10, M06, DEAD-3, OPS-1 through OPS-3, owner verification and formal M07 acceptance remain open.
