# M06-G1 · Integrated quality audit

[Open findings and reproduction steps](FINDINGS.md) · [Register](../M06_REGISTER.md) · [Section O](../M06_PLAN.md#o--validation-matrix)

**Review decision requested.** The queue gets staff to a decision quickly and the customer menu keeps photography and prices readable without crowding out actions. The largest gaps occur outside the normal first screen. A long restaurant name widens the document, tracking breaks under text enlargement, the search prompt has insufficient contrast and mixed-direction contact information can be read incorrectly. No P0 or P1 was established in the exercised cases. This is a sample against WCAG 2.2 AA. S9 and S10 remain open.

## How to read and reproduce

118 distinct Chrome viewport captures from the [opt-in tests](../../../tests/browser/integrated-quality.mjs) on the application at `3c6e71281076fd2c13baf5f604d7aa9681fa9677`. Click a thumbnail for the original. Use a clean checkout with the repository dependencies and local Chrome. In PowerShell run:

```powershell
$env:CLICKMENU_G1_AUDIT = "1"
try { npm run test:browser:checkout } finally { Remove-Item Env:CLICKMENU_G1_AUDIT }
```

The original audit generated images in place. Current reruns save JPEGs in a fresh ignored `audit-captures/g1-<suffix>/` folder. See the [capture and publication policy](../m06-g3/README.md#reproduction). The recovered Tables view matched tables-en375 byte for byte and is linked twice instead of storing reconciled.jpg. The default browser suite runs separately. The opt-in suite records even failing geometry in AUDIT rows (name, record top, action top, document excess width, counts below 24 and 44 on either axis, total controls, direction). Passing means the scenario ran. Review the measurements separately.

Real Next components with isolated synthetic data and intercepted network responses. No production requests. The primary matrix uses the F1 café and E1 six-ticket service fixtures, 15 December 2026 at 11:42 UTC, reduced motion, visible hydrated controls, document fonts ready and image decode attempted before capture. JPEG quality 83. Loading shots intentionally hold requests. This is component and interaction evidence. Database behavior is tested independently.

## Menu

Each pair below gives the rounded CSS pixels from viewport top to **first dish / its add control**. The second table uses **first incoming ticket / confirm**. Document excess width was zero in all 48 normal captures. No desktop position cutoff is implied.

| CSS px | English | French | Arabic RTL |
|---|---|---|---|
| 320 × 720 | [<img src="menu-en320.jpg" alt="menu-en320" width="145">](menu-en320.jpg)<br>288 / 404 | [<img src="menu-fr320.jpg" alt="menu-fr320" width="145">](menu-fr320.jpg)<br>313 / 447 | [<img src="menu-ar320.jpg" alt="menu-ar320" width="145">](menu-ar320.jpg)<br>298 / 414 |
| 375 × 820 | [<img src="menu-en375.jpg" alt="menu-en375" width="145">](menu-en375.jpg)<br>288 / 404 | [<img src="menu-fr375.jpg" alt="menu-fr375" width="145">](menu-fr375.jpg)<br>288 / 404 | [<img src="menu-ar375.jpg" alt="menu-ar375" width="145">](menu-ar375.jpg)<br>298 / 414 |
| 390 × 844 | [<img src="menu-en390.jpg" alt="menu-en390" width="145">](menu-en390.jpg)<br>288 / 404 | [<img src="menu-fr390.jpg" alt="menu-fr390" width="145">](menu-fr390.jpg)<br>288 / 404 | [<img src="menu-ar390.jpg" alt="menu-ar390" width="145">](menu-ar390.jpg)<br>298 / 414 |
| 430 × 900 | [<img src="menu-en430.jpg" alt="menu-en430" width="145">](menu-en430.jpg)<br>288 / 404 | [<img src="menu-fr430.jpg" alt="menu-fr430" width="145">](menu-fr430.jpg)<br>288 / 404 | [<img src="menu-ar430.jpg" alt="menu-ar430" width="145">](menu-ar430.jpg)<br>298 / 414 |
| 768 × 1024 | [<img src="menu-en768.jpg" alt="menu-en768" width="145">](menu-en768.jpg)<br>325 / 441 | [<img src="menu-fr768.jpg" alt="menu-fr768" width="145">](menu-fr768.jpg)<br>325 / 441 | [<img src="menu-ar768.jpg" alt="menu-ar768" width="145">](menu-ar768.jpg)<br>335 / 451 |
| 1024 × 768 | [<img src="menu-en1024.jpg" alt="menu-en1024" width="145">](menu-en1024.jpg)<br>341 / 457 | [<img src="menu-fr1024.jpg" alt="menu-fr1024" width="145">](menu-fr1024.jpg)<br>341 / 457 | [<img src="menu-ar1024.jpg" alt="menu-ar1024" width="145">](menu-ar1024.jpg)<br>354 / 470 |
| 1280 × 860 | [<img src="menu-en1280.jpg" alt="menu-en1280" width="145">](menu-en1280.jpg)<br>369 / 485 | [<img src="menu-fr1280.jpg" alt="menu-fr1280" width="145">](menu-fr1280.jpg)<br>369 / 485 | [<img src="menu-ar1280.jpg" alt="menu-ar1280" width="145">](menu-ar1280.jpg)<br>385 / 501 |
| 1440 × 940 | [<img src="menu-en1440.jpg" alt="menu-en1440" width="145">](menu-en1440.jpg)<br>369 / 485 | [<img src="menu-fr1440.jpg" alt="menu-fr1440" width="145">](menu-fr1440.jpg)<br>369 / 485 | [<img src="menu-ar1440.jpg" alt="menu-ar1440" width="145">](menu-ar1440.jpg)<br>385 / 501 |

The culinary photos, inline option descriptions, aligned prices and olive action work together. Keep the restrained restaurant heading and category rail. Arabic uses about ten more pixels before the first dish at 375. Compare [A baseline](../m06-a/menu-375-en.jpg) and [F1](../m06-f1/after-en375.jpg) for hierarchy, with different historical data where applicable.

## Orders

| CSS px | English | French | Arabic RTL |
|---|---|---|---|
| 320 × 720 | [<img src="orders-en320.jpg" alt="orders-en320" width="145">](orders-en320.jpg)<br>234 / 461 | [<img src="orders-fr320.jpg" alt="orders-fr320" width="145">](orders-fr320.jpg)<br>297 / 524 | [<img src="orders-ar320.jpg" alt="orders-ar320" width="145">](orders-ar320.jpg)<br>234 / 462 |
| 375 × 820 | [<img src="orders-en375.jpg" alt="orders-en375" width="145">](orders-en375.jpg)<br>234 / 461 | [<img src="orders-fr375.jpg" alt="orders-fr375" width="145">](orders-fr375.jpg)<br>234 / 461 | [<img src="orders-ar375.jpg" alt="orders-ar375" width="145">](orders-ar375.jpg)<br>234 / 462 |
| 390 × 844 | [<img src="orders-en390.jpg" alt="orders-en390" width="145">](orders-en390.jpg)<br>234 / 461 | [<img src="orders-fr390.jpg" alt="orders-fr390" width="145">](orders-fr390.jpg)<br>234 / 461 | [<img src="orders-ar390.jpg" alt="orders-ar390" width="145">](orders-ar390.jpg)<br>234 / 462 |
| 430 × 900 | [<img src="orders-en430.jpg" alt="orders-en430" width="145">](orders-en430.jpg)<br>234 / 461 | [<img src="orders-fr430.jpg" alt="orders-fr430" width="145">](orders-fr430.jpg)<br>234 / 461 | [<img src="orders-ar430.jpg" alt="orders-ar430" width="145">](orders-ar430.jpg)<br>234 / 462 |
| 768 × 1024 | [<img src="orders-en768.jpg" alt="orders-en768" width="145">](orders-en768.jpg)<br>249 / 571 | [<img src="orders-fr768.jpg" alt="orders-fr768" width="145">](orders-fr768.jpg)<br>249 / 571 | [<img src="orders-ar768.jpg" alt="orders-ar768" width="145">](orders-ar768.jpg)<br>249 / 572 |
| 1024 × 768 | [<img src="orders-en1024.jpg" alt="orders-en1024" width="145">](orders-en1024.jpg)<br>247 / 548 | [<img src="orders-fr1024.jpg" alt="orders-fr1024" width="145">](orders-fr1024.jpg)<br>247 / 548 | [<img src="orders-ar1024.jpg" alt="orders-ar1024" width="145">](orders-ar1024.jpg)<br>247 / 549 |
| 1280 × 860 | [<img src="orders-en1280.jpg" alt="orders-en1280" width="145">](orders-en1280.jpg)<br>255 / 556 | [<img src="orders-fr1280.jpg" alt="orders-fr1280" width="145">](orders-fr1280.jpg)<br>255 / 556 | [<img src="orders-ar1280.jpg" alt="orders-ar1280" width="145">](orders-ar1280.jpg)<br>255 / 557 |
| 1440 × 940 | [<img src="orders-en1440.jpg" alt="orders-en1440" width="145">](orders-en1440.jpg)<br>255 / 556 | [<img src="orders-fr1440.jpg" alt="orders-fr1440" width="145">](orders-fr1440.jpg)<br>255 / 556 | [<img src="orders-ar1440.jpg" alt="orders-ar1440" width="145">](orders-ar1440.jpg)<br>255 / 557 |

At 375 the ticket starts at 234 in every language against approximately 605 in [B](../m06-b/queue-375-en.jpg). [E1 reference](../m06-e1/after-en-375.jpg). Keep the queue’s reading order, quiet connection state and differentiated destructive actions. French wraps at 320 and pushes the ticket lower. The two- and three-column arrangements give long modifiers room on wider displays. Avoid adding another summary row.

## Workspace comparisons

| Surface | EN 375 | AR 320 | FR 768 | AR 1440 |
|---|---|---|---|---|
| Tables | [<img src="tables-en375.jpg" alt="tables-en375" width="130">](tables-en375.jpg) | [<img src="tables-ar320.jpg" alt="tables-ar320" width="130">](tables-ar320.jpg) | [<img src="tables-fr768.jpg" alt="tables-fr768" width="130">](tables-fr768.jpg) | [<img src="tables-ar1440.jpg" alt="tables-ar1440" width="130">](tables-ar1440.jpg) |
| Settlement | [<img src="settle-en375.jpg" alt="settle-en375" width="130">](settle-en375.jpg) | [<img src="settle-ar320.jpg" alt="settle-ar320" width="130">](settle-ar320.jpg) | [<img src="settle-fr768.jpg" alt="settle-fr768" width="130">](settle-fr768.jpg) | [<img src="settle-ar1440.jpg" alt="settle-ar1440" width="130">](settle-ar1440.jpg) |
| Products | [<img src="catalog-en375.jpg" alt="catalog-en375" width="130">](catalog-en375.jpg) | [<img src="catalog-ar320.jpg" alt="catalog-ar320" width="130">](catalog-ar320.jpg) | [<img src="catalog-fr768.jpg" alt="catalog-fr768" width="130">](catalog-fr768.jpg) | [<img src="catalog-ar1440.jpg" alt="catalog-ar1440" width="130">](catalog-ar1440.jpg) |
| Editor | [<img src="editor-en375.jpg" alt="editor-en375" width="130">](editor-en375.jpg) | [<img src="editor-ar320.jpg" alt="editor-ar320" width="130">](editor-ar320.jpg) | [<img src="editor-fr768.jpg" alt="editor-fr768" width="130">](editor-fr768.jpg) | [<img src="editor-ar1440.jpg" alt="editor-ar1440" width="130">](editor-ar1440.jpg) |
| History | [<img src="history-en375.jpg" alt="history-en375" width="130">](history-en375.jpg) | [<img src="history-ar320.jpg" alt="history-ar320" width="130">](history-ar320.jpg) | [<img src="history-fr768.jpg" alt="history-fr768" width="130">](history-fr768.jpg) | [<img src="history-ar1440.jpg" alt="history-ar1440" width="130">](history-ar1440.jpg) |
| Receipt stress | [<img src="large-en375.jpg" alt="large-en375" width="130">](large-en375.jpg) | [<img src="large-ar320.jpg" alt="large-ar320" width="130">](large-ar320.jpg) | [<img src="large-fr768.jpg" alt="large-fr768" width="130">](large-fr768.jpg) | [<img src="large-ar1440.jpg" alt="large-ar1440" width="130">](large-ar1440.jpg) |
| Settings | [<img src="settings-en375.jpg" alt="settings-en375" width="130">](settings-en375.jpg) | [<img src="settings-ar320.jpg" alt="settings-ar320" width="130">](settings-ar320.jpg) | [<img src="settings-fr768.jpg" alt="settings-fr768" width="130">](settings-fr768.jpg) | [<img src="settings-ar1440.jpg" alt="settings-ar1440" width="130">](settings-ar1440.jpg) |
| Checkout | [<img src="cart-en375.jpg" alt="cart-en375" width="130">](cart-en375.jpg) | [<img src="cart-ar320.jpg" alt="cart-ar320" width="130">](cart-ar320.jpg) | [<img src="cart-fr768.jpg" alt="cart-fr768" width="130">](cart-fr768.jpg) | [<img src="cart-ar1440.jpg" alt="cart-ar1440" width="130">](cart-ar1440.jpg) |

Keep stable table locations, compact product rows, calm available states, separate price review, read-only receipts and the separation of ordering preference from draft publication. The wide layouts constrain the reading column. The receipt stress fixture deliberately overrides totals for width testing only. Its item subtotals do not model a ledger. Use PostgreSQL tests for financial conclusions.

## Interaction and stress gallery

### Options

[<img src="options-en375.jpg" alt="options-en375" width="185">](options-en375.jpg) [<img src="options-fr320.jpg" alt="options-fr320" width="185">](options-fr320.jpg) [<img src="options-ar320.jpg" alt="options-ar320" width="185">](options-ar320.jpg) [<img src="options-ar375.jpg" alt="options-ar375" width="185">](options-ar375.jpg)

### Arabic 200% text · menu then queue

[<img src="menu-large-320.jpg" alt="menu-large-320" width="185">](menu-large-320.jpg) [<img src="menu-large-375.jpg" alt="menu-large-375" width="185">](menu-large-375.jpg) [<img src="orders-large-320.jpg" alt="orders-large-320" width="185">](orders-large-320.jpg) [<img src="orders-large-375.jpg" alt="orders-large-375" width="185">](orders-large-375.jpg)

### Arabic 200% text · history and cart

[<img src="history-zoom.jpg" alt="history-zoom" width="185">](history-zoom.jpg) [<img src="cart-zoom.jpg" alt="cart-zoom" width="185">](cart-zoom.jpg)

### Keyboard and search

[<img src="search-focus.jpg" alt="search-focus" width="185">](search-focus.jpg) [<img src="no-match.jpg" alt="no-match" width="185">](no-match.jpg) [<img src="landscape.jpg" alt="landscape" width="185">](landscape.jpg) [<img src="portrait.jpg" alt="portrait" width="185">](portrait.jpg)

### Long identity and contact

[<img src="identity-en.jpg" alt="identity-en" width="185">](identity-en.jpg) [<img src="identity-fr.jpg" alt="identity-fr" width="185">](identity-fr.jpg) [<img src="identity-ar.jpg" alt="identity-ar" width="185">](identity-ar.jpg)

### Short name and last link above cart

[<img src="end-en.jpg" alt="end-en" width="185">](end-en.jpg) [<img src="end-fr.jpg" alt="end-fr" width="185">](end-fr.jpg) [<img src="end-ar.jpg" alt="end-ar" width="185">](end-ar.jpg)

### Tracking at 320 · normal

[<img src="track-en.jpg" alt="track-en" width="185">](track-en.jpg) [<img src="track-fr.jpg" alt="track-fr" width="185">](track-fr.jpg) [<img src="track-ar.jpg" alt="track-ar" width="185">](track-ar.jpg)

### Tracking at 320 · 200% text

[<img src="track-large-en.jpg" alt="track-large-en" width="185">](track-large-en.jpg) [<img src="track-large-fr.jpg" alt="track-large-fr" width="185">](track-large-fr.jpg) [<img src="track-large-ar.jpg" alt="track-large-ar" width="185">](track-large-ar.jpg)

### Service · delayed, failed, recovered

[<img src="loading.jpg" alt="loading" width="185">](loading.jpg) [<img src="unavailable.jpg" alt="unavailable" width="185">](unavailable.jpg) [<img src="tables-en375.jpg" alt="tables-en375" width="185">](tables-en375.jpg)

### Queue and access

[<img src="stale.jpg" alt="stale" width="185">](stale.jpg) [<img src="empty.jpg" alt="empty" width="185">](empty.jpg) [<img src="ticket.jpg" alt="ticket" width="185">](ticket.jpg) [<img src="login.jpg" alt="login" width="185">](login.jpg)

### Confirm payment and ordering preference

[<img src="confirm-en375.jpg" alt="confirm-en375" width="185">](confirm-en375.jpg) [<img src="confirm-ar320.jpg" alt="confirm-ar320" width="185">](confirm-ar320.jpg) [<img src="switch-ar320.jpg" alt="switch-ar320" width="185">](switch-ar320.jpg)

### Submission and shared visit

[<img src="uncertain.jpg" alt="uncertain" width="185">](uncertain.jpg) [<img src="owner.jpg" alt="owner" width="185">](owner.jpg) [<img src="viewer.jpg" alt="viewer" width="185">](viewer.jpg)

## S9 · Interaction and readability

- The keyboard probes traversed four layouts with 13 cart, 29 staff, 12 customer and 8 customization Tab steps each. They sampled hit targets at three vertical points, excluding regions taller than the viewport from the full-obstruction heuristic. No complete obstruction of sampled viewport-sized controls. At 820 × 375 the dish was partly under the top edge and Add Orange cake near the bottom was partially covered. The focus indicator remained partly visible. Recheck scroll padding with real browser chrome. At 375 the owner link bottom was 746–747px with the cart starting at 747px, leaving almost no margin.
- The probes and existing suites exercise skip links, current navigation, reverse traversal, Enter, Space, Escape, dialog labels, safe initial actions, traps, return focus and passive revision invalidation. The failed Tables read has a retry rather than a false empty message. See G1-07 for the gap after success. Names and states were sampled through role locators, DOM and keyboard behavior. This cannot verify spoken announcements or reading order on assistive technology.
- At normal 375px all menu and queue controls sampled at least 24px on both axes. One EN menu and three AR queue controls fell below the 44px product goal. Some editor and option controls also measure below 24 on one axis. The raw counter includes nested native inputs and offscreen links. Check surrounding labels and spacing before assigning a 2.5.8 failure. Keep generous principal actions.
- Computed foreground and effective background samples, sRGB contrast rounded to two decimals. Normal text target 4.5, large text and essential visual distinctions 3. Contrast of a light surface alone does not establish a failure if another cue identifies the control.

| Use | Pair | Ratio |
|---|---|---|
| Main text | #252b20 / #f8f7f2 | 13.55 |
| Olive actions | white / #3f4c2f | 9.19 |
| Focus on cream | #29351e / #f8f7f2 | 12.07 |
| Secondary on card | #666b5f / #eeeee5 | 4.69 |
| Staff supporting text | #656b5f / white | 5.49 |
| Staff input edge | #808675 / white | 3.76 |
| Search hint | #898c83 / #eeeee5 | 2.93 |

## S10 · Arabic and regional presentation

In the matched samples Arabic letters joined naturally, the baseline left space for marks, drawer placement and reading direction mirrored, and numeric amounts stayed grouped with TND and three fractional digits. Check mixed table labels, the RTL close edge, category chevrons and the history date/time against the French and English captures. The enlarged receipt still displays 123.456,789 TND intact but gives the table heading very little room. See G1-04 and G1-05 for direction-sensitive data. No confirmed translation error from these samples. A native-language service review of long action labels, payment vocabulary and mixed dates is still warranted. No exhaustive diacritic or dialect assessment.

## Inventory and evidence boundaries

| Entry or behavior | Evidence and remaining scope |
|---|---|
| /, /menu, /t/[token] | Shared restaurant, category, dietary, unavailable item, customization and checkout components. Matrix uses isolated discovery. No separate new landing hero audit. [Discovery](../m06-f1/README.md) and [checkout](../m06-f2/README.md) cover add, long cart, duplicate submission, interruption and cross-tab persistence. |
| /track/[orderId], shared visit and restart | Tracking and owner/viewer samples above. [F3](../m06-f3/README.md) covers subsequent rounds, lost proof, private receipt, request, cancellation, pages and Retry-After. [F4](../m06-f4/README.md) covers payment, close, failed and deliberate restart, turnover and cross-tab isolation. The nine restart cases and subsequent coverage remain in the regular suite. |
| /admin/login, /admin, /admin/tables, /admin/qr | [Shell](../m06-e5/README.md), expiry, Tables landing, management, QR generation, rotation, download and print layout, ownership reset and settlement. Reuse [Tables evidence](../m06-d/README.md) for protected QR and recovery paths. No credentials republished. |
| /admin/orders | Same queue mounted in the isolated staff fixture. [Orders](../m06-e1/README.md) covers ticket decisions, legacy detail, passive monitoring, disconnect, stale responses, reconnect and concurrent action. |
| /admin/menu, /admin/categories, /admin/restaurant | [Shared draft](../m06-e2/README.md), [Settings](../m06-e4/README.md), photo uncertainty, pricing, availability, retry after navigation and publication. |
| /admin/history | [History](../m06-e3/README.md), paid, zero, unpaid and collection differences, separate sources, pages, renamed tables and disabled behavior. No reversal action added. |

The regular suite supplements the captures with synthetic slow or aborted requests, stale and lost responses, navigation, empty states and authorization changes. PostgreSQL 17 exercises transaction races, rollback, allocation, reversals, approval, blocked intake and compatibility through migration stages three to five. This does not reproduce a physical network outage, live Ably or every failure combination per route.

**Inspection method.** Karpathy Guidelines kept the probes isolated from production. Frontend Design informed the photography, brand and service hierarchy comparison. Impeccable informed the narrow-screen, competing-outline and excess-density critique. Vercel React guidance informed checks after hydration, async reconciliation and focus loss on unmount. Web Design Guidelines informed the keyboard, bidirectional, target geometry and contrast measurements.

**Release checks still open.** 200% root font size is a CSS test. Ctrl+Plus left the automated viewport at 375 × 820 and DPR 1, so actual browser zoom is unverified. Also outstanding are physical touch, notches and safe areas, mobile virtual keyboards, printers, screen readers, forced colors, live delivery and shared-IP capacity. Keep the smoke-discovery and physical rehearsal gates in [the plan](../M06_PLAN.md). No M06-G2 or M07 work in this audit.
