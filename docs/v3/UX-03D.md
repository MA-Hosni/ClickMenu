# UX-03D | Cross-workspace review

## Stage 2 | Cashier reflow and checkout reliability

Continuation of [draft #116](https://github.com/MA-Hosni/ClickMenu/pull/116) from `d048e8827f6f8a624b74c6bb218e29a3a1877b77`. The [single review thread](https://github.com/MA-Hosni/ClickMenu/pull/116#discussion_r5111841839) identified an 8vw cap. The same cap affected confirmation and the action repeated the amount at up to 7vw. Global money styling intentionally keeps prices together. In this sheet the combination prevented enlargement and reflow.

| Chrome at 320 CSS px | Original 100% | Original 200% | Corrected 100% | Corrected 200% |
| --- | ---: | ---: | ---: | ---: |
| Outstanding | 24 | 25.6 | 24 | 48 |
| Confirmation | 20 | 25.6 | 20 | 40 |
| Action | 14 | 22.4 | 14 | 28 |

Font sizes in CSS pixels. At 320×640 with the app fonts, the English 23.200 TND outstanding box grew from 136×30 to 145×32 before the fix, and to 258×60 after it. Confirmation grew from 113×26 to 143×33 before and to 211×52 after. Document overflow behind the sheet reached 41px for English and 37px for French with 999,999.999 TND at 200%. The first diagnostic before asset routing reached 47px with fallback fonts. The matching before and after captures use real local fonts.

The Chrome matrix measured 1,680 combinations across eight widths (320, 360, 375, 390, 430, 768, 1024, 1440), five root sizes (16, 20, 24, 28, 32), three locales, two surfaces and seven values from 0 to 999,999,999 millimes. The display fixture overrides the amount independently of the sample rounds. It does not submit a transaction. All expected sizes matched. No measured horizontal overflow in the document or open surface. A separate 36-observation short-viewport comparison used all three engines. Vertical scrolling remains necessary for enlarged labels, the complete confirmation and payment actions.

Use text-relative sizes, preserve LTR isolation inside RTL and permit a line break before the currency. Keep the end-aligned total together on its own line when necessary. Restrict wrapping to service and settlement, including the repeated value on the final action. Short sheets scroll as one bill so enlarged headings and the footer cannot consume all the space for order details. Allow payment methods to wrap as whole buttons. Recheck focus after changing text size inside confirmation.

The product changes are presentation and focus only. No financial calculation, authorization, submission or delivery behavior changed. D01–D11 and the approved email renderer remain intact. See [verification](TEST_MATRIX.md), [financial checks](COMMERCIAL_ACCEPTANCE.md) and the private corrective review archive. Hardware, native zoom, assistive technology and owner acceptance remain separate.

## Decision and scope

GitHub main at `54d228e25bb5fdaba19d38bfc40f1001c05c527c` includes the owner merge of [#115](https://github.com/MA-Hosni/ClickMenu/pull/115). The first-parent sequence is UX-01 #107, UX-02 #108, UX-03A #109, B1–B3 #110–112 and C1–C3 #113–115. This review covers the interface on top of that sequence. Owner visual acceptance, remote validation and commercial authorization are separate decisions. [Release conditions](RELEASE_READINESS.md) still apply.

The audit started on a clean archive in local Chrome with a disposable PostgreSQL 17 database and loopback mail capture. Café Olive has a multilingual 20-dish menu, three categories, optional extras, unavailable food, active and inactive codes, synthetic people, five reward types and scheduled, paused, published and canceled campaigns. Staff and guests used actual protected UI flows for two rounds, service, payment and an unpaid visit. Dedicated fixtures supply empty states, artwork, extreme histories, enrollment, protected terms, stamp cycles, reversals, conflicts and interrupted operations. A single preview does not contain all these histories. The synthetic mail rows used for visual density are not evidence of delivery.

## Page and interaction inventory

These are the 15 production page entries. API handlers, test routes and overlay states are excluded from the page count.

| Entry | Workspaces and secondary interactions | State boundaries |
| --- | --- | --- |
| `/`, `/menu` | Restaurant hero and details, sticky header, language, Club entry, category rail, search, dietary toggle, item details and option inspection | Loading, missing photo, unavailable food, no matches, read failure and retry. Neither path accepts table identity from query strings. |
| `/t/[token]` | Registered entry, dish dialog, extras, quantity, cart sheet, wallet and discounted unit, optional name and notes, submission, receipt, orders and bill views | Active, invalid, paused, owned elsewhere, repeat round, changed catalog, pending restart, unknown receipt, replay, closed and successor party |
| `/track/[orderId]` | Private tracking, status, supported cancellation and return | Missing proof, recovery, expired access and terminal status. Never share a real tracking link in evidence. |
| `/club` | Public invitation, FAQ, card deck, thresholds and stamp samples. Join and sign-in dialogs, OTP, profile, member card, progress and wallet | Guest, expired code, resend, recovery, member, sign-out and sibling invalidation. Auth does not grant ordering rights. |
| `/admin`, `/admin/login` | Entry redirects to Tables. Login, account actions, language, skip link, sidebar, icon rail and mobile navigation | Loading, unauthenticated, expired session, sign-out with drafts, live connection, fallback polling, paused monitoring and retry |
| `/admin/restaurant` | Ordering preference and impact confirmation, identity, location, contact and public link, shared publication | Incomplete URL, price check, pending preference, failure, stale or unconfirmed save |
| `/admin/menu`, `/admin/categories` | Products and Categories tabs, filters, availability, localized dish editor, preview, image choice and replacement, extras, decimal inputs, move and remove controls, exit dialog and price review | Empty and failed reads, incomplete drafts, last or referenced category, stale edits, saving, conflict, reload, discard and in-flight edits |
| `/admin/tables`, `/admin/qr` | Service grid and settlement sheet. QR redirects to `/admin/tables?manage=1`. Creation, saved tables, include inactive, edit label, download, print, copy, rotation, recovery, deactivation and QR deletion | QR status and visit occupancy are independent. Bill has pending and accepted amounts, lookup, benefits, reset, tender, no tender, unpaid reason, confirmation and recovery. |
| `/admin/orders` | Service queue, summary, sound, filters, ticket details, confirm, prepare, complete, reject and reasoned cancellation. Read-only archive | Separate rounds, elapsed time, new ticket, blocked actions, stale status, refresh and history scopes. Kitchen uses Orders. |
| `/admin/history` | Closed sessions, business date and range, filters, cursor navigation, receipt detail and ticket archive | Collected, waived, unpaid, reversed and historical evidence. Cashier uses Tables. Reversal evidence is read-only here. |
| `/admin/club` | Overview, Customers, Loyalty, Rewards, Campaigns, Settings, plus nested flows below | Navigation API and fallback history, restored directory and profile, dirty exit, session loss, stale review, uncertain mutation and exact retry |

Club subviews use the existing section selector. Overview includes reports, trends, comparisons and history drill-down. Customers includes search, filters, pages, profile, visits, birthday correction and override, gift choice, confirmation and acknowledgement. Loyalty offers points, milestones, stamps, levels, the card designer and impact review. Rewards includes the library, guided editor, eligibility picker, usage, history, archive and birthday program. Campaigns includes the directory, audience and reward choice, localized content and artwork, preview, test, scheduling, lifecycle confirmation, results and email activity. Settings has identity and membership QR. The Club destination is distinct from a table QR. There is no separate kitchen route, tender dashboard, customer inbox or invented option-group editor.

## Prioritized audit and dispositions

The local review index pairs screenshots by view. The register groups repeated manifestations of the same problem. All rows are corrected in scope. P0 = 0, P1 = 2, P2 = 6, P3 = 3. Severity denotes the observed impact on a task. No financial calculation defect was found.

| ID | Role, reproduction and impact | Observed problem and required correction | Verification and evidence |
| --- | --- | --- | --- |
| D01 P1 | Kitchen, either width, any locale. Open Reject in dark mode. | White on salmon made the irreversible choice hard to read. Use a dedicated foreground paired to each error surface. | `reject` comparison, keyboard Escape and focus return, color calculation below. Same pair on menu removal. |
| D02 P1 | Guest, 320px, double the text size and scroll to the Arabic Club timeline. | Fixed 11rem sample extended beyond the viewport. Limit it to its column while keeping the artwork ratio. | `large-club`, 443 to 320 CSS px document width. Added 200% text regression for three languages. |
| D03 P2 | Cashier, open Tables with an unconfirmed ticket, all languages. | A sighted user saw a bare zero beside unfinished work. Expose the existing Accepted label and distinguish the outstanding amount in the sheet. | `occupied`, `cashier`, `combined`, payment and History. No change to pending totals. |
| D04 P2 | Manager, create a QR, then open a recovered code and deny clipboard access. | No copy action on creation, duplicate controls in the drawer and silence on failure. Give each destination one labeled action and a localized manual fallback. | `qr-actions`, `manual-copy`, generated and rotated QR test, late success after a newer denial. |
| D05 P2 | Editor, edit a dish or empty category, choose delete, then cancel by keyboard. | Browser confirmation used browser language and offered no product-specific button. Show the actual target and publication consequence, focus Cancel, preserve the draft. | `extras`, `delete`, `category-dialog`, UX03D and E2 keyboard tests. Native prompt cannot appear in a page screenshot. |
| D06 P2 | Menu owner, open price review after saving, EN/FR/AR. | Internal revision and storage terms competed with the task. Show checked or needs checking. Test the revision independently from visible copy. | `menu320`, French review, conflict and availability tests. Publication still clears approval. |
| D07 P2 | Guest, search inside a category with Vegetarian selected. | Browser-specific clear glyph had no consistent keyboard stop. Provide a localized action that keeps filters and restores search focus. | `search`, F1 combined and keyboard reset. Constrain the grid after enlarged text exposed intrinsic-width overflow during development. |
| D08 P2 | Staff, switch between Tables and Menu on narrow screens, particularly French. | The timestamp and Refresh wrapped differently, and long navigation labels broke with space available. Use compact local time, keep the label accessible, use intrinsic label widths where space permits. | `fr-1`, `tables320`, Arabic navigation, E5 and monitoring regressions. At smaller widths wrapping remains intentional. |
| D09 P3 | Kitchen, read multiple quantities and extras on one ticket. | Quantity and option hierarchy was weak. Align numeric blocks and indent extras without hiding them. | `kitchen`, `tickets`, two separate rounds and multi-language ticket checks. |
| D10 P3 | Manager, compare Settings, QR and Club headings on phone or desktop. | Two older headings inherited storefront display type. Restore the staff sans serif and use logical workspace margins. | `restaurant320`, `create`, `fr-1`, RTL and tablet review. |
| D11 P3 | Cashier, compare a reversal and a paid line in History. | Both used the same emphasis. Retain the text and signed evidence and add the attention color to reversals. | Accounting fixture and History detail, including dark Arabic. No color-only status. |

## Design decisions and references

- [Dashboard blocks](https://ui.shadcn.com/blocks/dashboard), [application example](https://ui.shadcn.com/examples/dashboard), [fields](https://ui.shadcn.com/docs/components/base/field), [area charts](https://ui.shadcn.com/charts/area) and [alert dialog](https://ui.shadcn.com/docs/components/base/alert-dialog) informed the review of view hierarchy, actions and confirmation wording. Keep the installed Base UI implementation.
- [Shopify Polaris](https://shopify.dev/docs/api/app-home/latest/web-components), [Stripe Dashboard](https://docs.stripe.com/dashboard/basics), [Linear filters](https://linear.app/docs/filters) and [Vercel navigation](https://vercel.com/changelog/dashboard-navigation-redesign-rollout) informed the distinction between persistent navigation, scoped filters and individual records. The generic examples landing page and specific Polaris table link were unavailable. These were public docs, not authenticated merchant accounts.
- [Square KDS](https://squareup.com/us/en/point-of-sale/restaurants/kitchen-display-system), [Toast](https://pos.toasttab.com/hardware/kitchen-display-system), [Lightspeed](https://www.lightspeedhq.com/pos/restaurant/kitchen-display-system/) and [Square QR ordering](https://squareup.com/us/en/online-ordering/qr-code-ordering) informed the review of ticket scanning, action targets and ordering context. No external artwork, code or operational behavior was imported.

Keep operational pages dense, forms bounded and the existing semantic palette. Retain Arabic direction and script, restaurant branding, dark-mode choice, protected customer typography, Club card finishes, campaign composition and approved mail templates. Keep explicit recovery feedback and existing browser guards for unload, sensitive QR actions, session exit and revision review. Menu removal is scoped to the keyed editor or category. Its button only changes a draft. Do not generalize the control to live financial commands.

## Acceptance boundaries

The [test matrix](TEST_MATRIX.md) records fresh checks. The [commercial ledger](COMMERCIAL_ACCEPTANCE.md) describes the amounts and attribution. Desktop evidence is private to the owner. It is independent of the draft PR and hosted checks.

Owner walkthrough priorities are a narrow French shift, Arabic ordering, the price check before opening, a pending order with zero accepted total, refusal of a clipboard write, two rounds, an unpaid close, restored rewards and a campaign with uncertain delivery. Check the actual printer and camera, phone keyboard, screen reader, paper sizes and restaurant lighting. A simulated viewport or optical decoder cannot settle these. Preserve the documented security, backup, capacity, sender, plan and deployment gates.
## Final critique and measurements

The strongest operational improvement is that the cashier can distinguish zero accepted from a free bill before opening a table. The dark rejection label changed from 2.23 to 7.92 against its background by relative luminance. The 320px review still shows the menu actions and six navigation destinations. French can wrap at the narrowest size. Enlarged text checks include the Club sample, populated search and seven staff views. Text scaling and narrow CSS viewports are proxies for browser zoom. Real users should check dense labels, QR handling and right-to-left money and name combinations during service. The approved Club workflows, charts and imagery did not warrant a visual rewrite.

Local production Chrome medians in ms, after one warm-up and three measured navigations per path. Timing ends at a menu article, Club heading or admin navigation, before all data necessarily settles. Earlier concurrent runs were slower. Results include server and machine noise.

| Target | Main | UX-03D |
| --- | ---: | ---: |
| Customer menu | 80 | 84 |
| Club | 94 | 100 |
| Admin menu | 80 | 92 |
| Open editor | 27 | 28 |
| Tables | 80 | 94 |
| Orders | 84 | 89 |
| History | 82 | 90 |
| Club workspace | 80 | 95 |
| Customers | 85 | 93 |
| Campaigns | 74 | 92 |

All route medians increased in this sample. Decoded static resources grew by 185–957 bytes per measured route, including 1,237,381 to 1,237,734 bytes on Club administration. These are not transfer sizes. Reusing locale formatters reduced the median of six Node runs of 3,000 formats from 126.77 to 1.76 ms with equal output lengths. No amount or customer record is cached. This isolated gain does not demonstrate a page speedup. Retain earlier M09-B capacity evidence for unchanged operational paths. Recheck on representative hardware before release.

## Acceptance evidence

See [verification and failure analysis](TEST_MATRIX.md) and [exact reconciliation](COMMERCIAL_ACCEPTANCE.md). The full checkout run passed 549/550 with an unchanged 9/9 targeted replay. Cross-engine workflows passed 84/84. Two rounds, automatic and cashier association, partial and full rewards, unpaid closure, recovery and reversal used separate isolated journeys. Physical review, production authorization and hosted capacity remain open.
