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
- Physical safe areas, virtual keyboards, browser zoom, real assistive technology and live service latency remain device checks. Command retry identity is memory-only across drawer changes. Full reload continues to rely on authoritative reads. C5 and C6 are accepted within reviewed scope. C7 awaits independent re-review. C8 is outside this change.


## Validation record

- The first browser run exposed a receipt labelled as saved while its pending record was still present. The two-phone regression passed after giving the receipt precedence. Early mobile measurements caught a 44px override. Corrected the primary and navigation minima and repeated the matrix. The fixture now starts its controlled clock before mounting the polling controller and distinguishes the visible heading and exact opener from the dialog label and sheet buttons.
- Type checking caught an existing dictionary key collision. Unit tests identified default cart rendering in the inline harness, the public guard convention and use of the shared Button primitive. These were corrected. A lint pass overlapped browser cleanup and encountered a removed directory. Standalone validation from the staged archive passed TypeScript, lint, 580 unit tests and production build with the private map guard.
- Local isolated Chrome passed 315 tests including 23 new F3 cases. The focused set with the previous two-phone and localized sharing cases passed 26 tests. A final modal visibility adjustment was verified across all 23 F3 cases plus four temporary desktop capture checks. Gallery generation is separate from the committed tests.
- Six disposable PostgreSQL 17 suites passed, including the three-, four- and five-migration compatibility checks and real Chrome owner proof. Interactive administrator CLI checks require Linux and were skipped locally on Windows.


## Independent review corrections

C5 and C6 were independently accepted within the reviewed scope. The C7 visual and financial direction was accepted. Final command approval is pending.

These are isolated Chrome renders of the real customer drawer using synthetic responses. Open an image for full resolution. English phones are 375 × 820, Arabic and French are 320 × 720, and desktop is 1280 × 820.

| Cancelled after lost reply | Restaurant confirmed instead | Still pending |
| --- | --- | --- |
| [<img src="review-cancelled.jpg" width="210" alt="Cancelled after lost reply">](review-cancelled.jpg) | [<img src="review-conflict.jpg" width="210" alt="Restaurant confirmed instead">](review-conflict.jpg) | [<img src="review-uncertain.jpg" width="210" alt="Still pending">](review-uncertain.jpg) |

| Bill request throttled | Cancellation throttled | Bill requested after explicit retry |
| --- | --- | --- |
| [<img src="review-bill.jpg" width="210" alt="Bill request throttled">](review-bill.jpg) | [<img src="review-cancel.jpg" width="210" alt="Cancellation throttled">](review-cancel.jpg) | [<img src="review-recovered.jpg" width="210" alt="Bill requested after explicit retry">](review-recovered.jpg) |

| Arabic uncertainty at 320px | French wait at 320px | Desktop pending order |
| --- | --- | --- |
| [<img src="review-ar.jpg" width="210" alt="Arabic uncertainty at 320px">](review-ar.jpg) | [<img src="review-fr.jpg" width="210" alt="French wait at 320px">](review-fr.jpg) | [<img src="review-desktop.jpg" width="210" alt="Desktop pending order">](review-desktop.jpg) |

**Visual inspection.** The cancelled order shows the exclusion without an alert. The confirmed order shows the changed decision. A pending cancellation names its order. The muted command remains distinct from the available refresh and paging controls. French wraps above pagination, Arabic reads from the right, and the desktop drawer retains the menu behind it. No new image showed clipped controls or horizontal overflow. The recovery picture shows the requested state after an explicit retry, with further ordering still available.

**Executable evidence.** At `6cf769f` a lost reply left one obsolete alert beside the cancelled round. Both command types became available before the server deadline. Access recovery also remounted the floating controls behind the open drawer, exposing a second navigation region. The background navigation is now inert during drawer use.

- Only a matching authoritative cancelled round clears cancellation uncertainty as resolved. The cancellation capability disappears after resolution. The server's chronological round number is scoped to the same table and owner claim. An unrelated cancellation, another page or a failed read does not prove success. A confirmed round gets a changed-status message. The UI does not attribute the decision to any particular actor.
- In the fixture, cancellation reduces pending from 37.000 to 12.500 TND while accepted stays 75.000 TND. Confirmation instead takes accepted to 99.500 TND. The client displays the authoritative amounts.
- Both command types share a per-IP server budget. The mounted client gates both for the returned delay, without synchronizing browsers. The tests hold them through the last millisecond of 8 seconds or the 15-second fallback for missing or malformed headers. Closing, switching, repeated activation and expiry leave one command POST. A deliberate eligible retry makes two in total with the same body and key. The 8-second cases record one reconciliation read before retry. The 15-second cases also see one existing periodic context read. No new polling.
- All 40 focused and 329 full Chrome cases passed, including 14 review regressions. These simulate response loss and throttling. Separately the disposable PostgreSQL 17 schema suite exercised real owner commands, replay, mixed bills, ownership reset and turnover. TypeScript, lint, 580 unit tests, the isolated production build and private source-map guard passed. Physical devices and screen-reader announcement timing remain unverified.


## Final corrections

The nine earlier correction captures were independently accepted. C7 awaits independent re-review of overlapping outcomes. C8 remains open.

| Two cancellations | Only order 1 remains | Both resolved |
| --- | --- | --- |
| [<img src="overlap-both.jpg" width="210" alt="Two cancellations">](overlap-both.jpg) | [<img src="overlap-one.jpg" width="210" alt="Only order 1 remains">](overlap-one.jpg) | [<img src="overlap-resolved.jpg" width="210" alt="Both resolved">](overlap-resolved.jpg) |

| Shared cooldown | After expiry |
| --- | --- |
| [<img src="overlap-wait.jpg" width="210" alt="Shared cooldown">](overlap-wait.jpg) | [<img src="overlap-expired.jpg" width="210" alt="After expiry">](overlap-expired.jpg) |

| French at 320px | Arabic RTL at 320px |
| --- | --- |
| [<img src="overlap-fr.jpg" width="210" alt="French at 320px">](overlap-fr.jpg) | [<img src="overlap-ar.jpg" width="210" alt="Arabic RTL at 320px">](overlap-ar.jpg) |

**Visual inspection.** These synthetic Chrome captures show a single message with localized order references above pagination. At 375 × 820, shorter guidance reduced the combined wait and cancellation text from five lines to three. At 320 × 720, French wraps and Arabic aligns to the right. The resolved view returns to the ordinary Orders layout. No horizontal overflow was observed. Screenshots show the interface, while request timing and identity come from browser assertions.

**Regression evidence.** On `c3d67d3` all four overlap tests failed while isolated cancellation and throttling controls passed. The last unsuccessful command replaced earlier feedback. Each operation now reconciles separately. Only an explicit eligible action sends a retry. The counts below exclude initial context setup and separate mutations from context reads.

| Synthetic sequence | Session POSTs | Context reads | Verified result |
| --- | ---: | ---: | --- |
| Two lost cancellations, page away, reopen, return and refresh | 2 | 5 | Distinct keys. Resolving order 7 leaves order 1 until its own resolution. |
| Lost cancellation then throttled bill request | 2 | 2 | Cancellation remains at expiry. Explicit retry takes counts to 3 and 3. |
| Lost cancellation then throttled cancellation retry | 2 | 2 | Same body and key across all three explicit submissions including the final successful retry. |
| Lost bill request then lost cancellation, failed read, access recovery and two explicit retries | 4 | 6 | Each retry matches its own original request. Cancellation success leaves the bill uncertainty intact. |

Three additional cases cover ownership loss, immediate reuse and external bill resolution during the shared cooldown. An absent page does not prove cancellation. Retry state stays in memory only. These tests simulate network outcomes and do not measure physical screen-reader announcement timing.


## Post-review CodeRabbit corrections

[Review of ccbfedc](https://github.com/MA-Hosni/ClickMenu/pull/67#pullrequestreview-6373944062). The earlier visual acceptance stands. Final F3 approval is pending independent re-review of receipt access, identity and timing.

| Receipt entry after takeover | Private tracking actions | Read-only Bill |
| --- | --- | --- |
| [<img src="post-entry.jpg" width="210" alt="Receipt entry after takeover">](post-entry.jpg) | [<img src="post-en375.jpg" width="210" alt="Private tracking actions">](post-en375.jpg) | [<img src="post-bill.jpg" width="210" alt="Read-only Bill">](post-bill.jpg) |

| Replacement owner | Ordinary viewer | Ambiguous cancellation |
| --- | --- | --- |
| [<img src="post-owner.jpg" width="210" alt="Replacement owner">](post-owner.jpg) | [<img src="post-other.jpg" width="210" alt="Ordinary viewer">](post-other.jpg) | [<img src="post-ambiguous.jpg" width="210" alt="Ambiguous cancellation">](post-ambiguous.jpg) |

| Arabic RTL at 320px | French at 320px | Desktop at 1280px |
| --- | --- | --- |
| [<img src="post-ar320.jpg" width="210" alt="Arabic RTL at 320px">](post-ar320.jpg) | [<img src="post-fr320.jpg" width="210" alt="French at 320px">](post-fr320.jpg) | [<img src="post-en1280.jpg" width="210" alt="Desktop at 1280px">](post-en1280.jpg) |

**Receipt access.** Before correction, both an open and a dismissed drawer lost the receipt when another phone took over. The original tab now uses the existing receipt branch in the first navigation position only while it has a validated unacknowledged receipt. A viewer cannot enter an editable cart. Copy, share and acknowledgement use the original handlers. A failed acknowledgement leaves the receipt available. Success returns a viewer to Bill. The two phone scenarios each made one explicit order POST and zero session commands.

The table supplies no private capability. Shared reads follow the current assignment, including after turnover. A local tracking link remains subject to the tracking endpoint's separate authorization. This change neither checks its server validity in advance nor reconstructs a lost receipt from a QR or retired claim. Paid and restart paths remain separate.

**Cancellation identity.** This supersedes the earlier assumption that a chronological number stays fixed for an owner. Checkout uses application time and a random UUID. Serialization does not force a later timestamp. The PostgreSQL 17 test uses the order service clock injection, real persistence and the protected context read to check equal-time UUID ordering, a subsequent earlier insert, unchanged authority and viewer redaction.

- The owner-only pending ticket identifies retries and moves the displayed reference. A retry must still match the frozen body, including claim and revision, to reuse its key.
- The terminal projection omits the ticket. Under the current append-only visit contract, an unchanged count within the same claim preserves the membership and the immutable time/ID sort order. Only then can the last ticket-bound position and matching submission time identify a terminal result. This depends on the supported write paths, not a database guarantee of monotonic time.
- When membership changes without a new pending-ticket match, the drawer keeps an unnumbered uncertainty. It cannot attribute a cancellation or conflict to a replacement at the former position. The pending ticket may reappear on another page. No server field or extra read was added.
- The original fixture lost the warning for a cancelled replacement or displayed a false conflict for a confirmed replacement. With either insertion, two explicit cancellation POSTs now match exactly across three context reads. Two cancellations moved across a page use three POSTs including one deliberate retry and seven reads through independent resolution.

**Deterministic timing.** [Exact counts](https://github.com/MA-Hosni/ClickMenu/pull/67#discussion_r4948063979) previously observed four reads instead of three when a controlled poll intervened. [Cooldown expiry](https://github.com/MA-Hosni/ClickMenu/pull/67#discussion_r4948064005) observed three instead of four when the poll waited for the lock. Freeze time before measuring. At the fallback deadline, assert the button unlocks with the poll queued, release the table lock and await that read separately. No mutation occurs at expiry. Production polling is unchanged.

**Visual inspection.** Isolated Chrome renders use synthetic data. The first pass showed an inappropriate saved-cart message after checkout. The final captures use a private receipt explanation, preserve one tracking action hierarchy and hide the historical link list in viewer mode. The 375px entry shows keyboard focus. Both 320px translations fit without horizontal overflow. Native sharing, physical keyboards and assistive technology still need device checks.

**Local validation.** All 343 Chrome cases passed, including the previous 336. The focused selection passed 54 cases. Two runs of nine timing cases repeated three times each passed 27/27 each, including the final staged source. TypeScript, ESLint, 580 unit tests, disposable PostgreSQL 17 schema integration with Chrome, production build and private source-map protection passed.
