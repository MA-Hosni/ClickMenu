# M06 visual improvement register

[Approved plan](M06_PLAN.md) · [M06-A baseline](m06-a/README.md) · [M06-B comparison](m06-b/README.md) · [Handoff](HANDOFF.md)

Every M06 agent must update this register and handoff with evidence, remaining limitations and the next review gate. Keep earlier findings and the December 14 amendments. “Review” means implemented in the indicated phase and awaiting independent review. “Open” means the full acceptance evidence is still required. A baseline screenshot, existing API or shared primitive does not complete a future interface.

The phase assignments translate the plan's slices into a review sequence. B covers foundations. C covers protected data, ordering configuration and history foundations. D covers the Tables workspace. E covers staff workflows and navigation. F covers diner integration. G covers integrated validation. B merged in #55. C merged in #56. D merged in #57. E1 Orders was independently accepted and merged in #60. E2 Menu was independently accepted and merged in #61. E3 History was independently accepted and merged in #62. E4 Settings was independently accepted and merged in #63. E5 navigation and visual direction were accepted. A8 awaits independent E5-R1 re-review. M06-E remains open.

## M06-B review corrections · awaiting independent verification

- S3/S6 · [Press and price evidence](m06-b/README.md#focused-review-corrections). Keep the floating cart centered throughout pointer activation. Respect reduced motion while preserving ordinary press feedback. Check option prices at the logical end of both interactive and browsing rows with long labels.
- S7 · Initial and retried table reads must finish successfully before creation. Keep typed input editable and exercise Enter, direct form submission, failed creation, retry, label drafts across language changes, reload and navigation.
- S4 · Check the rotated graphic inside the QR container, its changed content, size, ready state, print visibility, download, exact clipboard value, narrow layout and return focus. A visible close icon cannot satisfy the graphic check.

## M06-C server evidence · merged in #56

The protected overview and History reads support A2. Ordering preference, closed-only initialization and checkout locking support A3. See [contracts](../API_REFERENCE.md#m06-c-operational-reads-and-ordering) and [handler tests](../../tests/integration/operations.mjs). No visual item is closed by these server tests. The filter UX, switch presentation and all E–G acceptance evidence remain open.

## M06-D · merged in #57

See the [matched gallery](m06-d/README.md) and [Chrome regressions](../../tests/browser/checkout-recovery.spec.mjs). The visual sign-off remains with the owner.

- A4 · Check the [mixed grid](m06-d/grid-1440.jpg), [stale summary](m06-d/stale.jpg) and [failed read](m06-d/error.jpg). The tests exercise cursor navigation, stable request cues, loss of access and no prefetch of settlement detail.
- A5 · Compare [Manage](m06-d/manage.jpg), [masked QR](m06-d/qr.jpg) and [reset](m06-d/reset.jpg). Keep management independent of turnover. The browser suite checks QR rotation and stale reset context. PostgreSQL covers actual reclaim races.
- A6 · Inspect [mobile](m06-d/bill-375.jpg), [Arabic desktop](m06-d/bill-1024.jpg), [blocked](m06-d/blocked.jpg) and [recovery](m06-d/uncertain.jpg). Verify the eleventh round against the unchanged total and the original encrypted retry after reoccupation.
- A7 · Compare [cash](m06-d/paid-375.jpg), [zero](m06-d/zero.jpg) and [unpaid](m06-d/unpaid.jpg). Verify focus, dismissal, duplicate submission and a changed revision at the same total.

## Shared foundations

| ID | Phase / status | Work and required evidence |
|---|---|---|
| S1 | B · Review | Typography and spacing. Preserve editorial type on the menu, readable sans-serif operational figures, Arabic line height and long labels. Compare the menu, editor, ticket and QR sheets. |
| S2 | B · Review | Semantic color. Distinguish state with text, verify muted, danger, notice and input contrast on actual surfaces. Check non-color cues and keyboard rings. |
| S3 | B · Review | Buttons, inputs and safe areas. Show wrapping labels, editable fields at 16px on phones, frequent 44px targets, bottom inset and a reachable last action. Physical keyboard/inset checks remain in G. |
| S4 | B · Review | Generated QR must fit without hiding overflow. Check long synthetic links at eight widths, unchanged clipboard value, SVG download, print media, rotation and return focus. |
| S5 | B · Review | Complete French review instructions, buttons, errors, account and table strings. Exercise approved, unapproved, failed and stale states. Verify English and Arabic parity with typed dictionary and browser tests. |
| S6 | B · Review | RTL logical end and motion for customer and staff sheets, full phone width, mixed-direction numbers, directional arrows and localized controls. Verify Escape, focus return and reduced motion. |
| S7 | B · Review | Loading, empty, stale, success, failure, disabled, pending and uncertain states. Failed table reads must offer a retry without an empty prompt. Keep original settlement recovery available. |
| S8 | B · Review | Responsive visual evidence. Check English, Arabic and French menus and queues at 320, 375, 390, 430, 768, 1024, 1280 and 1440px. Include enlarged text and targeted automated accessibility checks. |
| S9 | G · Open | Recheck every integrated state with actual focus order, keyboard navigation, text scaling, browser zoom, safe areas, virtual keyboards, screen readers, reduced motion, contrast and long/empty lists. Record defects by locale and viewport with new visual pairs. Carry physical release gates to M07. |
| S10 | G · Open | Run a dedicated Arabic typography and RTL pass. Check shaping, line height, clipping, mirrored placement and mixed-direction prices. Repeat narrow layouts with scaled text, keyboard focus and physical safe areas. Record screenshots and verify financial readability in each language. |

## Customer

| ID | Phase / status | Work and required evidence |
|---|---|---|
| C1 | B · Review | Long names, title and price alignment, wrapping Add action and bounded mobile category rail. Check 320px French, Arabic currency isolation and keyboard access to last category. |
| C2 | F · Open | Give food photography greater prominence and clarify the hierarchy of product name, description, price and action. Improve mobile category navigation and verify discoverability of the active and last categories in both directions. Compare tall photos, missing images, sold-out, long names and extra options at phone and desktop sizes. Retain search and dietary filters. |
| C3 | F · Open | Customization. Review readable option names, adjustments, selection, quantities, live total, long scroll and safe dismissal in all languages. |
| C4 | F · Open | Cart and checkout refinement. Keep unsent quantities, notes, server price and availability errors, blocked state, retry and private tracking clear. Test disconnected checkout and return. |
| C5 | F · Open | Contextual Cart, Orders and Bill. Exercise available, owner, read-only, unowned, frozen and paid contexts. Read-only viewers need direct bill access without an irrelevant empty cart or unauthorized actions. |
| C6 | F · Open | Explain ownership, reset and loss without identifying diners. Preserve another phone's draft and require deliberate fresh intent. Test stale tabs and turnover. |
| C7 | F · Open | Status and bill hierarchy. Show time, status, options, distinct variants and excluded charges in independent rounds. Separate accepted from pending. Verify owner-only cancellation and nonblocking bill request over multiple pages. |
| C8 | F · Open | [Paid confirmation](m06-b/paid.jpg). Remove excessive empty space. Compose a restrained success indicator, clear payment confirmation, welcoming thank-you, visible dismissal and explicit Order Again. Preserve all M05 financial, recovery and ownership safeguards. Distinguish dismissal, recovery and intentional fresh ordering. Rerun all restart cases, including concurrent tabs, lost network and 429. No previous-party exposure. |

## Administration

| ID | Phase / status | Work and required evidence |
|---|---|---|
| A1 | B · Review | Professional hierarchy. Check ticket table, elapsed time, status and totals without overlap. Compare active, reviewed and interrupted states on compact screens. |
| A2 | C · Open | E3 exercises the existing list and historical detail against PostgreSQL 17, including snapshot labels, tied timestamps, reversals and Tunis midnight. See [A11 evidence](m06-e3/README.md). Protected batch table overview and closed-session history list. Verify stable pagination and Africa/Tunis midnight, rename snapshots, distinct outcomes, reversals, no joined-line multiplication and no per-card requests. |
| A3 | C · Open | Ordering switch foundation. E4 exercised both switch races, receipt replay, deployment precedence, paused tracking, processing, cancellation, bill request, settlement and paid history in disposable PostgreSQL 17. Hosted preparation stays separate. Apply [approved initialization](M06_PLAN.md#p--owner-decision-for-m06-c) explicitly. Race initializers and new rounds, preserve existing settings, deployment gate, replay and all non-intake service. |
| A4 | D · Merged | Operational Tables landing content and responsive cards. Differentiate occupied, available, unknown and QR status. Show amount, count, elapsed, bill request and unfinished work. Check fresh and stale summaries. |
| A5 | D · Merged | Separate management from service. Exercise label, create, deactivate, QR recovery, rotation, print and ownership reset. Retain same QR after normal turnover. |
| A6 | D · Merged | Settlement drawer with all pages, immutable totals, eligibility, blocking work and explicit recovery. Check mobile and mirrored desktop. Exercise lost response after replacement occupancy. |
| A7 | D · Merged | Custom accessible financial confirmation. Show original table, amount, method or exception and reason. Require explicit action, safe initial focus, double-submit prevention and conflict review. Test paid, zero and unpaid paths. |
| A8 | E5 · Review | [Navigation evidence](m06-e5/README.md). [E5-R1](m06-e5/README.md#e5-r1--editor-history-and-discard) restores a reopened unpublished dish after discard. Verify the original ID, editing snapshot, photo and unrelated drafts. Tables entry with operations, Menu otherwise. At 375px the five-link bar measures 59.55px. Settings publication clears it by at least 35px. The desktop rail at 1024px and above returns 152px to the workspace. Verify collapsible desktop sidebar, fixed mobile bar, aliases, language, sign-out, drafts, keyboard and RTL order. |
| A9 | E1 · Accepted | [Matched Orders evidence](m06-e1/README.md). First ticket **250px** in English, French and Arabic at 375 × 820. First primary action at **477 / 477 / 478px**. Independent review accepted the composition and positioning. Independent re-review accepted [locked-ticket feedback, passive focus and the three captures](m06-e1/README.md#independent-review-corrections). [Legacy drawer invalidation](m06-e1/README.md#legacy-drawer-confirmation) and the clarified responsive evidence were accepted in #60. Automated position limits apply only at 375px. Original target follows. [375×820 Orders](m06-b/queue-375-en.jpg) starts the first ticket about 605px down. Move incoming work significantly higher, aiming for the first third of a typical phone screen where practical (about 273px here). Measure again across languages. Consolidate redundant refresh controls, reduce technical connection detail prominence and shrink summary and filter height. Keep status, recovery and filters accessible with readable labels, keyboard focus and comfortable touch targets. Retain responsive cards, details, reasons and notifications. Prove M04-A passive monitoring, hidden pause, recovery, optional sound deduplication and stale protection. |
| A10 | E2 · Accepted | [Product, editor, price review and category comparisons](m06-e2/README.md). At 375 × 820 the first product moved from 494/540/476px to 314px in English/French/Arabic. Availability and Edit start at 387px with four complete rows visible. At 320px check doubled text and the full-width amount. Independent review accepted the composition and positioning. [Accepted corrections in #61](m06-e2/README.md#independent-review-corrections) protect the discard category, expose read-only photo-save recovery, align terminology and restore review announcements. Original scope follows. Integrated Products and Categories. Compact approved price-review information so products and availability controls get immediate priority. Verify first-screen visibility, accessible controls and prominent warnings when review is required. Refine editing, options, image lifecycle and save scope. Show revision conflict and genuine review states. Prove M04-B carry-forward versus full-save invalidation. |
| A11 | E3 · Accepted | [Closed visits and receipts](m06-e3/README.md). First record at 233.5px, four full and one partial on all three 375 × 820 fixtures. The protected list uses A2 server dates, net collection and stable cursors. Detail is visit-specific. Independent review accepted the layout. [Accepted corrections](m06-e3/README.md#independent-review-corrections) cover normalized creation dates, the first Tunis hour and a paid-only net collection note. Closed-session dates and retained legacy records remain separate. A11 independently accepted at 9eaed41. Financial History UI. Check Today, Yesterday, range, table and outcome filtering, read-only detail, paid, zero and unpaid records, private reason, older sources kept separate. |
| A12 | E4 · Accepted | [Restaurant Settings](m06-e4/README.md) separates live ordering from publishing all catalog changes. At 375 × 820 the action begins at 158.5px EN, 216.5px FR and 161px AR. Visual direction accepted. [E4-R1 and E4-R2](m06-e4/README.md#independent-review-corrections) cover navigation during rejected writes and cooldowns. A12 accepted with the deferred reads, retry identity and draft preservation corrections in #63. Physical-device validation remains open. Preserve restaurant details and distinguish the saved switch from effective deployment blocks. Verify existing orders, bill requests and settlement while intake is off. |

No transfer, participant management, split settlement, analytics, new primary destinations or other deferred V3 functionality belongs to this register.
