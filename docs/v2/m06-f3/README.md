# M06-F3 · Customer navigation, Orders and Bill

## Ownership and destination matrix

| Authoritative context | Destinations and permitted intent |
| --- | --- |
| Available | Browse and review Cart. Only explicit eligible checkout creates a visit. |
| Owner | Cart, Orders, Bill. Pending cancellations require the server target and confirmation. Requesting the bill leaves checkout available. |
| Other phone | Direct Orders and Bill only. Retain unsent selections without exposing private recovery or mutation controls. |
| Unowned active | Shared reads and Cart. Only fresh checkout can acquire ordering access. |
| Changed | Show the change and require an explicit check before using new authority. No automatic submission. |
| Unavailable | Hide uncertain shared data and allow a context check. |
| Paused or frozen | Preserve existing checkout recovery separately from the shared view. No new submissions while paused. |
| Paid | Keep F2 dismissal and explicit restart. C8 stays open. |

The QR context controller owns session, authority and page. Cart, private tracking and the saved request remain separate. The sheet selects a view only. Read accepted and pending directly from the visit ledger. Ten-round pages are chronological, with recorded configuration and unit prices. No summing pages or inferring closure.

Design constraint: keep the warm paper (#f8f7f2), ink (#252b20), olive (#3f4c2f), muted text (#666b5f) and rules (#dedfd5). Use the existing display face for destination titles and sans for actions and receipt figures. Use [Cart | Orders | Bill] at the safe edge and [table and title | close] above a start-aligned sheet. A viewer skips Cart. Keep amounts aligned at inline end and group by round with rules instead of nested panels.


## What changed

Synthetic Chrome captures of the actual menu and drawer. Select any image to open it. The starting build was fd40b19. Owners and viewers previously reached the ledger through the shopping bag. The empty cart and suggestion to keep exploring preceded the money. The new Orders and Bill views have no standalone predecessor.

| English 375 × 820 | Before | After |
| --- | --- | --- |
| Owner menu | [<img src="before-menu.jpg" width="255" alt="Before Owner menu">](before-menu.jpg) | [<img src="en375-menu.jpg" width="255" alt="After Owner menu">](en375-menu.jpg) |
| Viewer menu | [<img src="before-viewer.jpg" width="255" alt="Before Viewer menu">](before-viewer.jpg) | [<img src="viewer.jpg" width="255" alt="After Viewer menu">](viewer.jpg) |
| Owner bill | [<img src="before-cart.jpg" width="255" alt="Before Owner bill">](before-cart.jpg) | [<img src="en375-bill.jpg" width="255" alt="After Owner bill">](en375-bill.jpg) |

## Service states and languages

| Owner orders | Owner bill | Second page with excluded rounds |
| --- | --- | --- |
| [<img src="en375-orders.jpg" width="205" alt="Owner orders">](en375-orders.jpg) | [<img src="en375-bill.jpg" width="205" alt="Owner bill">](en375-bill.jpg) | [<img src="last.jpg" width="205" alt="Second page with excluded rounds">](last.jpg) |

| Retained draft | Viewer bill | Available with cart |
| --- | --- | --- |
| [<img src="retained.jpg" width="205" alt="Retained draft">](retained.jpg) | [<img src="viewer-bill.jpg" width="205" alt="Viewer bill">](viewer-bill.jpg) | [<img src="available.jpg" width="205" alt="Available with cart">](available.jpg) |

| Changed access | After reset | Unavailable page |
| --- | --- | --- |
| [<img src="changed.jpg" width="205" alt="Changed access">](changed.jpg) | [<img src="unowned.jpg" width="205" alt="After reset">](unowned.jpg) | [<img src="failure.jpg" width="205" alt="Unavailable page">](failure.jpg) |

| Confirm cancellation | Stale confirmation result | Keyboard at 320 |
| --- | --- | --- |
| [<img src="confirm.jpg" width="205" alt="Confirm cancellation">](confirm.jpg) | [<img src="conflict.jpg" width="205" alt="Stale confirmation result">](conflict.jpg) | [<img src="keyboard.jpg" width="205" alt="Keyboard at 320">](keyboard.jpg) |

| Pending only | Requested | New cart after request |
| --- | --- | --- |
| [<img src="only-pending.jpg" width="205" alt="Pending only">](only-pending.jpg) | [<img src="requested.jpg" width="205" alt="Requested">](requested.jpg) | [<img src="continued.jpg" width="205" alt="New cart after request">](continued.jpg) |

| Paused recovery | Existing paid acknowledgement | Doubled root font |
| --- | --- | --- |
| [<img src="frozen.jpg" width="205" alt="Paused recovery">](frozen.jpg) | [<img src="paid.jpg" width="205" alt="Existing paid acknowledgement">](paid.jpg) | [<img src="scaled.jpg" width="205" alt="Doubled root font">](scaled.jpg) |

| English 320 | French 320 | Arabic 320 |
| --- | --- | --- |
| [<img src="en320-bill.jpg" width="205" alt="English 320">](en320-bill.jpg) | [<img src="fr320-orders.jpg" width="205" alt="French 320">](fr320-orders.jpg) | [<img src="ar320-bill.jpg" width="205" alt="Arabic 320">](ar320-bill.jpg) |

| French 375 | Arabic 375 | Arabic bill 375 |
| --- | --- | --- |
| [<img src="fr375-bill.jpg" width="205" alt="French 375">](fr375-bill.jpg) | [<img src="ar375-menu.jpg" width="205" alt="Arabic 375">](ar375-menu.jpg) | [<img src="ar375-bill.jpg" width="205" alt="Arabic bill 375">](ar375-bill.jpg) |

| Arabic 390 | Long French 430 | Tablet 768 |
| --- | --- | --- |
| [<img src="ar390-orders.jpg" width="205" alt="Arabic 390">](ar390-orders.jpg) | [<img src="fr430-orders.jpg" width="205" alt="Long French 430">](fr430-orders.jpg) | [<img src="en768-bill.jpg" width="205" alt="Tablet 768">](en768-bill.jpg) |

## Wide layouts

| Arabic landscape 1024 × 768 | French desktop 1280 × 900 |
| --- | --- |
| [<img src="ar1024-orders.jpg" width="390" alt="Orders on the left">](ar1024-orders.jpg) | [<img src="fr1280-bill.jpg" width="390" alt="Bill on the right">](fr1280-bill.jpg) |

[<img src="en1440-menu.jpg" width="760" alt="English 1440 × 940 menu">](en1440-menu.jpg)

| Orders at 1440 | Bill at 1440 |
| --- | --- |
| [<img src="en1440-orders.jpg" width="390" alt="Desktop Orders">](en1440-orders.jpg) | [<img src="en1440-bill.jpg" width="390" alt="Desktop Bill">](en1440-bill.jpg) |

## Measurements and critique

Baseline positions are approximate from the 375 × 820 image. The accepted amount started around y=480 and Request bill around y=565. New values are rounded CSS pixels from rendered rectangles with twelve rounds. The customer sees the table, accepted total, pending total and request action without scrolling.

| Width and locale | Accepted y | Pending y | Request y |
| --- | ---: | ---: | ---: |
| 320 English | 147 | 184 | 224 |
| 320 Arabic | 154 | 191 | 231 |
| 375 English and French | 147 | 189 | 229 |
| 375 Arabic | 154 | 196 | 236 |
| 768 English, 1280 French and 1440 English | 147 | 191 | 231 |

- At 375 English the first Orders round begins at y=260. The owner menu's first dish starts at y=317. At 375 Arabic it starts at y=326. The navigation buttons start at y=752 and end 20px above the bottom in both captures with zero emulated inset. The fixed strip can cover intermediate content while scrolling. Keyboard targets have scroll margin and the restaurant information and footer follow the last dish.
- The initial mobile rule overrode the intended 48px action height with 44px. The new primary and navigation controls now measure at least 48px high. A selected destination has an underline. Flexible widths fixed a broken word in enlarged English. On desktop the underlying action strip is hidden during modal interaction. The receipt takes priority over the retry label while its record still exists.
- Twelve viewport/locale combinations cover all widths above plus 320 French, 390 Arabic, 430 French and 1024 Arabic. Document and sheet horizontal overflow checks passed, including doubled root font in all three languages at 320. Real Tab and Shift+Tab reached cancellation, with its confirmation inside the visible area below the header. Focus moves to the shared section on passive eligibility loss. Escape returns to the opener or a menu control after turnover. Ordinary buttons use aria-current. No browser history interception.

## Authority and request evidence

- Switching from menu to Orders to Bill adds zero reads and zero writes. The viewer reaches Bill with one activation. No shared destination renders the private tracking link, notes or name fields. The Cart position can instead return the diner to a frozen attempt or their receipt.
- A double request with a delayed lost reply sends one session POST across dismissal and reopening. Explicit retry sends a second identical body and key. Two tabs reconciled a request with one command. A double cancellation confirmation sends one POST with the reviewed ticket and revision. Changed eligibility removes confirmation. No mutation result supplies client totals.
- The controller retains its existing visibility, offline, throttling and 15-second active refresh policy. A failed page read hides shared data until reconciliation. Later, retry, refresh after another round and Earlier requested pages 1, 1, 1 and 0. The last two excluded rounds still show 75.000 accepted and 37.000 pending for the visit. An incoming confirmed round updates accepted to 87.500. Changed authority requires a deliberate access check, never just a page switch.
- The isolated fixtures verify rendered outcomes, intercepted requests and storage behavior. The separate PostgreSQL 17 rounds integration exercises real context and command handlers, including mixed statuses, immutable prices, owner checks, reset, cancellation and identical totals on both pages of an eleven-round visit. The paid capture uses the existing synthetic restart harness. No hosted data or credentials were used.
- Physical safe areas, virtual keyboards, browser zoom, real assistive technology and live service latency remain device checks. Command retry identity is memory-only across drawer changes. Full reload continues to rely on authoritative reads. C5–C7 await independent approval. C8 is outside this change.


## Validation record

- The first browser run exposed a receipt labelled as saved while its pending record was still present. The two-phone regression passed after giving the receipt precedence. Early mobile measurements caught a 44px override. Corrected the primary and navigation minima and repeated the matrix. The fixture now starts its controlled clock before mounting the polling controller and distinguishes the visible heading and exact opener from the dialog label and sheet buttons.
- Type checking caught an existing dictionary key collision. Unit tests identified default cart rendering in the inline harness, the public guard convention and use of the shared Button primitive. These were corrected. A lint pass overlapped browser cleanup and encountered a removed directory. Standalone validation from the staged archive passed TypeScript, lint, 580 unit tests and production build with the private map guard.
- Local isolated Chrome passed 315 tests including 23 new F3 cases. The focused set with the previous two-phone and localized sharing cases passed 26 tests. A final modal visibility adjustment was verified across all 23 F3 cases plus four temporary desktop capture checks. Gallery generation is separate from the committed tests.
- Six disposable PostgreSQL 17 suites passed, including the three-, four- and five-migration compatibility checks and real Chrome owner proof. Interactive administrator CLI checks require Linux and were skipped locally on Windows.
