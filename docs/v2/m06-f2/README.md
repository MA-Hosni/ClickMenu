# M06-F2 · Cart, checkout and receipt recovery

[C4 review](../M06_REGISTER.md) · [Handoff](../HANDOFF.md) · [Accepted menu](../m06-f1/README.md)

**Awaiting independent review.** Open any thumbnail at its original resolution. These are isolated Chrome renders of RestaurantPage and the checkout drawer with synthetic catalog, table, response and storage fixtures. Baseline captures come from f174958 after #65. Captures use reduced motion and omit personal input. No live endpoint, QR credential or private tracking link appears in the images.

## From menu to order

| Service view | Main | F2 |
|---|---|---|
| Two Shakshuka configurations · EN 375×820 | [<img src="base-pair.jpg" width="197" alt="Main Two Shakshuka configurations · EN 375×820">](base-pair.jpg) | [<img src="cart-pair.jpg" width="197" alt="F2 Two Shakshuka configurations · EN 375×820">](cart-pair.jpg) |
| Notes focused · EN 375×820 | [<img src="base-pair-notes.jpg" width="197" alt="Main Notes focused · EN 375×820">](base-pair-notes.jpg) | [<img src="cart-pair-notes.jpg" width="197" alt="F2 Notes focused · EN 375×820">](cart-pair-notes.jpg) |
| FR 320×720 | [<img src="base-french.jpg" width="197" alt="Main FR 320×720">](base-french.jpg) | [<img src="cart-french.jpg" width="197" alt="F2 FR 320×720">](cart-french.jpg) |
| AR 375×820 | [<img src="base-arabic.jpg" width="197" alt="Main AR 375×820">](base-arabic.jpg) | [<img src="cart-arabic.jpg" width="197" alt="F2 AR 375×820">](cart-arabic.jpg) |
| One toast · EN 375×820 | [<img src="base-one.jpg" width="197" alt="Main One toast · EN 375×820">](base-one.jpg) | [<img src="cart-one.jpg" width="197" alt="F2 One toast · EN 375×820">](cart-one.jpg) |
| Empty · EN 375×820 | [<img src="base-empty.jpg" width="197" alt="Main Empty · EN 375×820">](base-empty.jpg) | [<img src="cart-empty.jpg" width="197" alt="F2 Empty · EN 375×820">](cart-empty.jpg) |
| Three lines · EN 1440×940 | [<img src="base-desktop.jpg" width="197" alt="Main Three lines · EN 1440×940">](base-desktop.jpg) | [<img src="cart-desktop.jpg" width="197" alt="F2 Three lines · EN 1440×940">](cart-desktop.jpg) |
| Seven dishes · EN 375×820 | [<img src="base-long.jpg" width="197" alt="Main Seven dishes · EN 375×820">](base-long.jpg) | [<img src="cart-long.jpg" width="197" alt="F2 Seven dishes · EN 375×820">](cart-long.jpg) |
| Last line and keyboard focus · EN 375×820 | [<img src="base-long-notes.jpg" width="197" alt="Main Last line and keyboard focus · EN 375×820">](base-long-notes.jpg) | [<img src="cart-long-notes.jpg" width="197" alt="F2 Last line and keyboard focus · EN 375×820">](cart-long-notes.jpg) |

The first six units are four portions with bread and egg at 14.250 TND each and two with just bread at 12.750 each. The line amounts are 57.000 and 25.500. **This order** is 82.500 TND. Option adjustments are per portion. The footer covers this unsent selection only. The shared session bill remains separate.

## Choosing the action region

| Service view | A · integrated | B · in flow |
|---|---|---|
| Same six units | [<img src="a-pair.jpg" width="197" alt="A · integrated Same six units">](a-pair.jpg) | [<img src="b-pair.jpg" width="197" alt="B · in flow Same six units">](b-pair.jpg) |
| Long list | [<img src="a-long.jpg" width="197" alt="A · integrated Long list">](a-long.jpg) | [<img src="b-long.jpg" width="197" alt="B · in flow Long list">](b-long.jpg) |
| Mirrored layout | [<img src="a-arabic.jpg" width="197" alt="A · integrated Mirrored layout">](a-arabic.jpg) | [<img src="b-arabic.jpg" width="197" alt="B · in flow Mirrored layout">](b-arabic.jpg) |

These are intermediate browser experiments. Both kept the same editing controls, quantities, photos, field order and deliberate submit button. B used a stronger divider and tinted summary below the optional fields. Its clear sequence works for short orders and the keyboard can reach it normally. It pushes the action from y=693 to 724 on the English pair, 700 to 731 in Arabic and 760 to 1358 on seven dishes. A keeps costs visible while editing or correcting the list, without requiring a trip to the end. This makes submission easier to reach, so the action stays separated from quantity controls and typing never submits. Only A ships. Short and enlarged layouts release the footer into normal flow.

**Refinement after inspection.** The initial optional fields looked like blank space. F2 adds input outlines and inset text, retains labels when filled and lets an empty Arabic field inherit RTL. [French keyboard focus](cart-french-notes.jpg) brings the field past the sticky footer. Secondary receipt actions looked disabled with filled grey backgrounds, so now they have outlines. Unavailable products keep their photos and explanation, while the total and normal sending hint are withheld. In the long cart the next line can be partially visible behind the footer. Scrolling exposes it completely, including the last photograph, controls and notes. The double-size view takes more scrolling to prioritize legibility.

## Geometry

CSS pixels rounded to the nearest integer. Each pair reads baseline → final. First line is the article top. Full lines count only complete rows above the action region on opening. Total uses the first amount summary (formerly Subtotal). Action is the placement button top, then its width × height. Clearance is viewport height less button bottom, negative when below the fold. Each valid cart has one primary action. No horizontal document or drawer overflow was measured in this matrix.

| View | First line | Full lines | Total | Action | Size | Clearance |
|---|---:|---:|---:|---:|---|---:|
| EN 375 one | 91 → 82 | 1 → 1 | 268 → 460 | 732 → 524 | 327×51 → 335×44 | 38 → 252 |
| EN 375 pair | 91 → 82 | 2 → 2 | 448 → 629 | 912 → 693 | 327×51 → 335×44 | −142 → 83 |
| FR 320 pair | 110 → 82 | 2 → 2 | 467 → 576 | 951 → 660 | 272×51 → 288×44 | −282 → 16 |
| AR 375 pair | 95 → 89 | 2 → 2 | 452 → 636 | 895 → 700 | 327×51 → 335×44 | −126 → 76 |
| EN 1440 three | 101 → 82 | 3 → 3 | 583 → 812 | 1047 → 876 | 452×51 → 460×48 | −157 → 16 |
| EN 375 seven | 91 → 82 | 4 → 4 | 1236 → 696 | 1700 → 760 | 327×51 → 335×44 | −930 → 16 |

Pair checks at additional sizes, with the final action top in pixels.

| Phone | Larger layouts |
|---|---|
| [FR 375×820 · 693](cart-fr375.jpg) | [768×1024 · 718](cart-w768.jpg) |
| [AR 320×720 · 660](cart-ar320.jpg) | [1024×768 · 704](cart-w1024.jpg) |
| [390×844 · 693](cart-w390.jpg) | [1280×860 · 718](cart-w1280.jpg) |
| [430×932 · 698](cart-w430.jpg) | [844×390 landscape · 718 in flow](cart-land.jpg) |

[<img src="cart-scale.jpg" width="197" alt="Doubled root text at 320">](cart-scale.jpg) [<img src="cart-stress.jpg" width="197" alt="Long title, missing image, 99 portions">](cart-stress.jpg) [<img src="cart-french-notes.jpg" width="197" alt="French focused textarea">](cart-french-notes.jpg)

The 320px samples cover doubled root text, a missing image with a long unbroken title and 99,000.000 TND, and visible keyboard focus. Automated checks also exercise a 48px simulated bottom inset, 490 characters plus a newline, focus return, mixed scripts, the last line, long option names and a 32px root font. Physical zoom, real keyboards, cutouts, screen readers and native share targets still need device review.

## Permissions and review

| Service view | Main | F2 |
|---|---|---|
| Sold out with a second valid dish | [<img src="base-sold.jpg" width="197" alt="Main Sold out with a second valid dish">](base-sold.jpg) | [<img src="cart-sold.jpg" width="197" alt="F2 Sold out with a second valid dish">](cart-sold.jpg) |
| Fresh intake paused | [<img src="base-paused.jpg" width="197" alt="Main Fresh intake paused">](base-paused.jpg) | [<img src="cart-paused.jpg" width="197" alt="F2 Fresh intake paused">](cart-paused.jpg) |
| Another device owns ordering | [<img src="base-viewer.jpg" width="197" alt="Main Another device owns ordering">](base-viewer.jpg) | [<img src="cart-viewer.jpg" width="197" alt="F2 Another device owns ordering">](cart-viewer.jpg) |

- Missing products and sold-out products share one unavailable state. Missing or duplicate option IDs require removal and reselection. Invalid line data never contributes a pretend zero. Invalid stored quantities outside 1–99 are rejected on restore.
- A matching ID can pick up a new label or price in a fresh catalog. The server validates its own prices. The client has no historical quote or separate change-confirmation contract. A rejected selection can be edited through the existing explicit action. Missing price review and a menu that is not ready share the refresh path.
- Ordering settings and deployment restrictions share effective availability. Exact authorized session recovery can still work while new intake is paused. Other-device ownership, changed context, inactive QR and terminal conflict retain their existing gates. Closure and turnover stay with the existing session lifecycle.

## Sending and recovery

| Service view | Main | F2 |
|---|---|---|
| First POST held | [<img src="base-sending.jpg" width="197" alt="Main First POST held">](base-sending.jpg) | [<img src="cart-sending.jpg" width="197" alt="F2 First POST held">](cart-sending.jpg) |
| Response interrupted | [<img src="base-lost.jpg" width="197" alt="Main Response interrupted">](base-lost.jpg) | [<img src="cart-lost.jpg" width="197" alt="F2 Response interrupted">](cart-lost.jpg) |
| Saved operation after reload | [<img src="base-reload.jpg" width="197" alt="Main Saved operation after reload">](base-reload.jpg) | [<img src="cart-reload.jpg" width="197" alt="F2 Saved operation after reload">](cart-reload.jpg) |
| Received, awaiting staff | [<img src="base-receipt.jpg" width="197" alt="Main Received, awaiting staff">](base-receipt.jpg) | [<img src="cart-receipt.jpg" width="197" alt="F2 Received, awaiting staff">](cart-receipt.jpg) |
| Link acknowledged | [<img src="base-ack.jpg" width="197" alt="Main Link acknowledged">](base-ack.jpg) | [<img src="cart-ack.jpg" width="197" alt="F2 Link acknowledged">](cart-ack.jpg) |

[<img src="cart-failed.jpg" width="197" alt="Failed acknowledgement with tracking still available">](cart-failed.jpg)

A persisted operation exists during the first send. The baseline incorrectly shows a previous-attempt warning there. F2 labels the active first send and explicit retry separately, then shows a saved attempt if delivery is uncertain. Saved quantities come from the frozen request. Dish and option names are current menu hints. The request has no quoted amounts. No replacement price or historical total is supplied. The private link opens tracking in a new tab. Copy, share and acknowledgement are separate. If acknowledgement fails the link and retry protection remain available.

## How to verify the evidence

[Browser cases](../../../tests/browser/checkout-recovery.spec.mjs) use synthetic responses and exercise actual hooks, Web Locks and browser storage. The images show layout. Request counts, identity, focus and recovery come from assertions.

| Journey | Observed checks |
|---|---|
| A–B · edit and send | Two rapid increments originally moved 4 to 5. Now they reach 6. Decreasing the second variant to 1 produces 98.250 total. Removing the first leaves only one bread-only portion in storage and the POST. An independent held first send submits both original configurations once, with no duplicate button or early warning. The receipt uses the returned order reference. |
| C–D · uncertain delivery | One simulated commit with a lost reply. Closing, reopening and reloading into paused intake leave the count at one. One explicit retry sends the identical key and serialized body. Two requests map to one fixture receipt. Offline before send produces zero requests and one deliberate online retry. Server errors and rate limits keep safe explicit retry. No new order-write scheduler or automatic replay. |
| E–F · changed catalog and intake | A fresh bread-only pair moves from 25.500 to 27.800 after repricing. Missing approval freezes the request. Returning to the old menu shows no TND until explicit rejection and editing. The two POST bodies match. A removed dish, sold-out cake and missing option can each be removed without losing toast. Paused intake, owner changes and invalid QR keep new writes blocked. |
| G · two tabs | The second retry waits for the exclusive lock. One request while held, two identical requests after release, one returned order identity. Existing storage tests cover newer pending operations, completion, unreadable storage, lock failure and terminal markers. Abandoning local recovery cannot cancel a restaurant order. |
| H · privacy | Simulated clipboard success and denial, supported and missing sharing, failed and successful acknowledgement. Acknowledgement replaces retry details with a completion marker. Tracking remains usable. No capability is rendered as text. |
| I–J · isolation and interaction | Existing stale context, reset, replacement occupancy, cross-tab restart and session bill tests remain separate. New checks cover drawer description, no enabled duplicate submit, response focus, Escape, reopening, long notes, scroll clearance and no horizontal overflow. |

**Persistence evidence.** The disposable PostgreSQL 17 suites independently test actual first-order creation, lost-response replay, competing ownership, frozen history, rollback, cancellation, settlement and immediate reuse. Browser routing cannot establish database writes. No schema, pricing contract, production setting or hosted data changed.

## Independent review corrections

C4 awaits independent re-review on [draft #66](https://github.com/MA-Hosni/ClickMenu/pull/66). These additional isolated Chrome captures use synthetic fixtures. The images show what a customer sees. Request counts below come from browser assertions against intercepted endpoints.

| Saved operation discovered after Place | Unsaved cart | Completed with access unavailable |
| --- | --- | --- |
| [<img src="review-intent.jpg" width="195" alt="Review before deliberately retrying">](review-intent.jpg) | [<img src="review-storage.jpg" width="195" alt="Cart changes could not be saved">](review-storage.jpg) | [<img src="review-access.jpg" width="195" alt="Completed marker and access check">](review-access.jpg) |

| State | English | French | Arabic RTL |
| --- | --- | --- | --- |
| Missing dishes and option | [<img src="review-missing-en.jpg" width="195" alt="Distinct unavailable lines">](review-missing-en.jpg) | [<img src="review-missing-fr.jpg" width="195" alt="French narrow lines">](review-missing-fr.jpg) | [<img src="review-missing-ar.jpg" width="195" alt="Arabic line names">](review-missing-ar.jpg) |
| Saved-attempt disclosure | [<img src="review-retry-en.jpg" width="195" alt="English recovery">](review-retry-en.jpg) | [<img src="review-retry-fr.jpg" width="195" alt="French recovery">](review-retry-fr.jpg) | [<img src="review-retry-ar.jpg" width="195" alt="Arabic recovery">](review-retry-ar.jpg) |
| Keyboard near footer | [<img src="review-keyboard-en.jpg" width="195" alt="English focus">](review-keyboard-en.jpg) | [<img src="review-keyboard-fr.jpg" width="195" alt="French focus">](review-keyboard-fr.jpg) | [<img src="review-keyboard-ar.jpg" width="195" alt="Arabic focus">](review-keyboard-ar.jpg) |

[<img src="review-desktop.jpg" width="460" alt="Desktop recovery with menu behind drawer">](review-desktop.jpg)

### Review checks

Against d700ae0, Place sent one unintended order POST on discovering either an identical or different saved selection. Retry sent a replacement operation or a changed body under the same key. Two synchronous activations of the unchanged retry sent two requests. The controller now checks the reviewed key and frozen payload under the existing table lock.

| Action and slot after waiting | Order POSTs after correction |
| --- | --- |
| Place discovers either saved selection | 0 until a deliberate retry, then 1 matching the discovered operation |
| Retry finds another operation, a changed key alone or changed body alone | 0 until a deliberate retry of the newly displayed selection, then 1 |
| Retry finds an empty slot, completion or terminal conflict | 0, unchanged from baseline |
| Two synchronous activations of unchanged retry | 1 with the original key and exact body |
| Two tabs each deliberately retry the same unchanged operation after an uncertain response | 2 serialized attempts with identical identity and one resulting order, as in G above |

- With five blocked cart writes, two increments from nine now show eleven instead of ten. Two more rapid increments and a decrement leave twelve in memory and nine persisted. Place stays disabled until recovery. After saving, double activation sends one order for twelve. A sibling change requires explicit loading of the saved cart before replacing the local edits. Unsaved changes cannot survive a reload reliably.
- Four unavailable configurations previously produced only two unique article names. Localized positions now distinguish the affected lines and removal controls without revealing identifiers. Removal targets the selected configuration. Doubled root text checks exercise horizontal fit in all three languages.
- A completed marker previously lacked an access check after a failed context read. Three deliberate checks exercise continued failure, another owner and restored availability. Each sends one context POST and no order. The saved-attempt notice already described local retention of name and notes. It now explains loss on clearing browser data, without displaying those fields.
- At 320×720 in all three languages, Tab and Shift+Tab traverse six lines, name, notes and submission without test-driven scrolling. Control rectangles cleared the header and footer. Focus wraps and Escape returns to the trigger. No footer layout change was necessary. Screenshots cannot establish physical keyboard, mobile IME or assistive technology behavior.
