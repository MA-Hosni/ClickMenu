# M06-E3 · Closed-session History

A11 awaits independent review. Open any thumbnail for its original Chrome capture. All records, names, amounts and reasons here are synthetic. The isolated fixture renders the actual History workspace with local API responses, a fixed clock and reduced motion. The staff fixture mounts the same page at /staff/history as the protected /admin/history route.

[Orders before E3](archive.jpg) showed normalized tickets and retained orders. There was no closed-visit ledger to compare with the new screen. The last row below shows the old starting point and the two separate sources now accessible in History. Orders retains its existing archive.

### Today on phones

| English · 375 × 820 | Français · 375 × 820 | العربية · 375 × 820 |
|---|---|---|
| [<img src="en-375.jpg" alt="English · 375 × 820" width="235">](en-375.jpg) | [<img src="fr-375.jpg" alt="Français · 375 × 820" width="235">](fr-375.jpg) | [<img src="ar-375.jpg" alt="العربية · 375 × 820" width="235">](ar-375.jpg) |

### Narrow and tablet layouts

| 320 × 720 | 390 × 844 | 768 × 1024 |
|---|---|---|
| [<img src="en-320.jpg" alt="320 × 720" width="235">](en-320.jpg) | [<img src="ar-390.jpg" alt="390 × 844" width="235">](ar-390.jpg) | [<img src="fr-768.jpg" alt="768 × 1024" width="235">](fr-768.jpg) |

### Desktop list

| 1024 × 768 | 1280 × 860 | 1440 × 940 |
|---|---|---|
| [<img src="en-1024.jpg" alt="1024 × 768" width="235">](en-1024.jpg) | [<img src="en-1280.jpg" alt="1280 × 860" width="235">](en-1280.jpg) | [<img src="en-1440.jpg" alt="1440 × 940" width="235">](en-1440.jpg) |

### Receipts

| Cash · 11 rounds across two pages | Card · mixed scripts | Free items · zero balance |
|---|---|---|
| [<img src="en-375-detail-0.jpg" alt="Cash · 11 rounds across two pages" width="235">](en-375-detail-0.jpg) | [<img src="en-375-detail-2.jpg" alt="Card · mixed scripts" width="235">](en-375-detail-2.jpg) | [<img src="en-375-detail-3.jpg" alt="Free items · zero balance" width="235">](en-375-detail-3.jpg) |

### Financial distinctions

| Unpaid · synthetic private reason | Reversal · card preserved, net zero | Desktop · excluded work and options |
|---|---|---|
| [<img src="en-375-detail-1.jpg" alt="Unpaid · synthetic private reason" width="235">](en-375-detail-1.jpg) | [<img src="en-375-detail-4.jpg" alt="Reversal · card preserved, net zero" width="235">](en-375-detail-4.jpg) | [<img src="en-1440-detail-0.jpg" alt="Desktop · excluded work and options" width="235">](en-1440-detail-0.jpg) |

### Interaction and localization

| French receipt | Arabic receipt | Keyboard focus on a visit |
|---|---|---|
| [<img src="fr-375-detail-0.jpg" alt="French receipt" width="235">](fr-375-detail-0.jpg) | [<img src="ar-375-detail-0.jpg" alt="Arabic receipt" width="235">](ar-375-detail-0.jpg) | [<img src="focus.jpg" alt="Keyboard focus on a visit" width="235">](focus.jpg) |

### Filtering and historical identity

| Inclusive dates · current table and outcome | Filters collapsed · clear available | No matching records |
|---|---|---|
| [<img src="range.jpg" alt="Inclusive dates · current table and outcome" width="235">](range.jpg) | [<img src="collapsed.jpg" alt="Filters collapsed · clear available" width="235">](collapsed.jpg) | [<img src="filtered-empty.jpg" alt="No matching records" width="235">](filtered-empty.jpg) |

### Recovery

| First read failed | Later read failed · large amounts retained | Detail unavailable · summary only |
|---|---|---|
| [<img src="failed.jpg" alt="First read failed" width="235">](failed.jpg) | [<img src="more-error.jpg" alt="Later read failed · large amounts retained" width="235">](more-error.jpg) | [<img src="missing.jpg" alt="Detail unavailable · summary only" width="235">](missing.jpg) |

### Separate sources

| Baseline · Orders archive before E3 | Normalized order archive in History | Retained order without financial amounts |
|---|---|---|
| [<img src="archive.jpg" alt="Baseline · Orders archive before E3" width="235">](archive.jpg) | [<img src="tickets.jpg" alt="Normalized order archive in History" width="235">](tickets.jpg) | [<img src="legacy.jpg" alt="Retained order without financial amounts" width="235">](legacy.jpg) |

### Reset and empty Today

[<img src="empty.jpg" width="235" alt="Empty Today after clearing the filters">](empty.jpg)

The fixture changes to an empty dataset before switching to Yesterday. Clearing the table and outcome resets the period to Today. The empty message only appears after a successful read.

## Measurements and visual review

The capture runner measured the first record button's bounding rectangle and counted full and partial rows within the initial viewport. Eight rows came back on the first fixture page. All nine cases had zero horizontal document overflow. The permanent geometry tests enforce the 40% upper bound at 375px, check overflow at each width and double the root font size in the 320px case. Exact positions and counts below describe the captures at normal text size.

| Language | Viewport | First row, CSS px | Full | Partial |
|---|---|---:|---:|---:|
| English | 320 × 720 | 233.5 | 3 | 1 |
| English, French, Arabic | 375 × 820 | 233.5 | 4 | 1 |
| Arabic | 390 × 844 | 233.5 | 4 | 1 |
| French | 768 × 1024 | 252.5 | 8 | 0 |
| English | 1024 × 768 | 250.5 | 6 | 1 |
| English | 1280 × 860 | 258.5 | 8 | 0 |
| English | 1440 × 940 | 258.5 | 8 | 0 |

- I inspected each capture. The first pass placed the first phone row at 258px and exposed two refresh actions. Keeping just the History refresh above the list saved 24.5px. The session indicator retains its own check time. Financial dates use Tunis time.
- A mixed-script name initially jumped toward the outcome on English rows. The layout now aligns the wrapper to the interface and isolates the label inside it. On wider screens the amount columns align across records. On phones they sit below the label and outcome. Unpaid rows use a separate outstanding line. At 320px with doubled text a large value extended 38px beyond the receipt summary. Bounded padding leaves room for the number.
- English, French and Arabic keep the three decimal places and localized separators. Check the paid card record with a final amount of 21.900 TND and 0.000 TND collected. No inferred reversal date or reason appears. The unpaid 68.000 TND remains outstanding. Rejected and cancelled rounds retain submitted line prices and an exclusion label. Paging keeps the whole-visit summary.
- The current table filter uses Olive terrace. Its historical rows still say Terrace 5. The selector uses IDs from the full staff table directory. It cannot search an alias absent from that directory. Clear filters returns to Today. A keyboard user can open the focused row, tab inside the receipt, dismiss with Escape and return to the same row.
- Tests delay page and receipt reads, reverse response order, change filters, retry failures and simulate crossing midnight in a Pacific browser. PostgreSQL 17 separately exercises the real history and detail handlers and the same client decoders, including equal timestamps, renamed tables, reuse and reversed payments. Screenshots alone do not verify accounting.
- Physical safe areas, real device date pickers, assistive technology announcements and non-Chromium behavior still need device review. Long labels or expanded text can increase row height.

## Independent review corrections

The 28 original captures above remain the reviewed baseline. These 11 additional Chrome captures use synthetic records in the same isolated components. Open the thumbnails for full resolution.

| Tickets · To only | Tickets · same day | Ordinary paid visit · 375px |
|---|---|---|
| [<img src="review-to.jpg" alt="Tickets · To only" width="235">](review-to.jpg) | [<img src="review-range.jpg" alt="Tickets · same day" width="235">](review-range.jpg) | [<img src="review-en-375-top.jpg" alt="Ordinary paid visit · 375px" width="235">](review-en-375-top.jpg) |

| English list | French list | Arabic RTL list |
|---|---|---|
| [<img src="review-en-375.jpg" alt="English list" width="235">](review-en-375.jpg) | [<img src="review-fr-375.jpg" alt="French list" width="235">](review-fr-375.jpg) | [<img src="review-ar-375.jpg" alt="Arabic RTL list" width="235">](review-ar-375.jpg) |

| English receipt | French receipt | Arabic RTL receipt |
|---|---|---|
| [<img src="review-en-375-receipt.jpg" alt="English receipt" width="235">](review-en-375-receipt.jpg) | [<img src="review-fr-375-receipt.jpg" alt="French receipt" width="235">](review-fr-375-receipt.jpg) | [<img src="review-ar-375-receipt.jpg" alt="Arabic RTL receipt" width="235">](review-ar-375-receipt.jpg) |

| 320px · difference and large amount | Desktop · 1440px | Original receipt · same card payment |
|---|---|---|
| [<img src="review-en-320.jpg" alt="320px · difference and large amount" width="235">](review-en-320.jpg) | [<img src="review-en-1440-top.jpg" alt="Desktop · 1440px" width="235">](review-en-1440-top.jpg) | [<img src="en-375-detail-4.jpg" alt="Original receipt · same card payment" width="235">](en-375-detail-4.jpg) |

### Reading the differences

- In the order archive, To includes both tickets through December 15. Adding From December 15 leaves the 00:30 Tunis ticket. Chrome used America/Los_Angeles. The fixture verifies the date-only query and how the response renders. PostgreSQL coverage below verifies the real filtering.
- Compare the original receipt with the English receipt. The new line follows net collection in the list and the drawer. It aligns with the amount end in each language. The historical Paid and Card fields stay intact, with 21.900 TND final, 0.000 TND net and 0.000 TND outstanding. The response has no explicit reversal field. The note describes the difference without assigning a cause. The full_reversal constraint requires the recorded payment amount, so partial reversals have no fixture.
- I inspected all 11 new captures. The note fits below the figures, including at 320px and in RTL. It leaves ordinary paid, unpaid and zero rows unchanged. The first row still starts at 233.5 CSS px at 320 and at 375 in all three languages tested at 375. It starts at 258.5px on the 1440px desktop. The 375 × 820 view retains four full rows and a partial fifth. The centered list examples were scrolled to the changed row. They are separate from the top-of-page measurements.

### Date evidence

Closed sessions filter by closure time. The normalized archive filters ticket creation time. Retained legacy records stay separate. Only the normalized list SQL changed.

In disposable PostgreSQL 17.12 the original To expression failed with SQLSTATE 42601 at an extra closing parenthesis. The list handler returned 503. The original Today expression extracted an epoch from a timezone-free timestamp. In both UTC and America/Los_Angeles database sessions, December 15, 2026 started at 1797292800000 instead of 1797289200000. This omitted tickets from 00:00 through 00:59:59.999 Tunis time.

The corrected Today lower bound uses timezone-aware truncation. Custom dates use inclusive start and exclusive next Tunis midnight. The transaction fixes the database clock across all reads and rolls back the synthetic orders. For the December 15 run the same-day range included 2026-12-14T23:00:00.000Z through 2026-12-15T22:59:59.999Z. Both neighboring milliseconds were excluded. To-only and combined ranges returned 200. The tests also check first-hour work, search, status, limit, ordering, cursor scope, malformed dates and reversed ranges.

Existing validation is unchanged. An out-of-range month or day 32 returns 400. The existing JavaScript parser normalizes some impossible dates such as 2026-02-29, which can still reach PostgreSQL and produce 503 for a hand-crafted request.
