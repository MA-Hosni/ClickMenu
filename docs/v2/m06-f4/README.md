# M06-F4 · Payment confirmation and intentional restart

## State and action matrix

| Authoritative state or event | Customer experience | Boundary |
| --- | --- | --- |
| Active owner with rounds | F3 Orders, Bill and eligible checkout | A bill request or empty balance proves no payment. |
| Submitted order | Existing private receipt and tracking link | Only the browser holding the capability. Tracking never grants table authority. |
| Immediately vacated paid table and eligible retiring proof | Payment acknowledgement and thank-you | The context handler checks the retired credential, revocation at closure, previous assignment generation and payment row. No historical bill, method, amount or order data. |
| Zero balance, unpaid, missing proof or earlier reset | Ordinary authorized context | No independent payment message. No public disclosure of closure reasons. |
| Close, Escape or backdrop | Browse with the paid entry available while proof persists | Dismissal performs no command or storage cleanup. It cannot undo a restart already sent. |
| Explicit Order Again | Check the observed paid marker under the existing table lock | Never submit dishes or open an empty visit. |
| Available after restart | Browse with fresh context | Only fresh checkout may create a visit. |
| Occupied by another party | Current read-only Orders and Bill | No old shared data or new authority. |
| Offline, malformed response, throttle or inaccessible storage | Keep the current confirmation while proof remains applicable | Explicit retry only. Respect the context cooldown. Reload rechecks authority. |
| Newer draft, pending operation or completion in another tab | Reread surviving storage under lock | Match the original operation before cleanup. Consume submitted quantities once. Never clear the whole cart. |
| Superseded context | Follow the latest authoritative read | No delayed success, error or dismissal in another visit. |

Historical comparison · [M06-A](../m06-a/paid.jpg) · [M06-B](../m06-b/paid.jpg) · [M06-F3](../m06-f3/paid.jpg)

## Independent review · C8

The starting point was [main after F3](https://github.com/MA-Hosni/ClickMenu/commit/d0675feb9db3df0d27f255f9ad011d339bf2688d). The product list behind the sheet is the real customer application with a synthetic catalog and mocked context responses. Chrome used reduced motion and matching fixture sizes. No live payment, personal data or real credentials were used. Open each thumbnail for the original.

### Design exploration

| Leading mark and stacked actions | Same approach at doubled text | Centered mark and flexible row |
| --- | --- | --- |
| [<img src="option-a-en375.jpg" width="196" alt="option-a-en375">](option-a-en375.jpg) | [<img src="option-a-fr320-zoom.jpg" width="196" alt="option-a-fr320-zoom">](option-a-fr320-zoom.jpg) | [<img src="option-b-fr320.jpg" width="196" alt="option-b-fr320">](option-b-fr320.jpg) |

A moved the primary emphasis to Close and retained the logical drawer edge. The check occupied a text column even at doubled root size. It split the French heading mid-word and left 150px of internal scrolling. The tinted secondary button looked disabled. B gave the heading the full line, balanced the thank-you and made restarting quieter. Its narrow French Close was only 79px wide. The final version reserves room for dismissal and wraps the actions onto separate lines when needed. At 320px in French both are now full width. The surface grows naturally up from the bottom at the existing inline end. Other drawers retain their original sizing.

### Matched comparisons and measurements

All dimensions in CSS pixels, rounded independently. For each sheet, the three vertical numbers are the top inset, the span from the first mark, heading or control to the last action, and the space below it. Targets are Close then Order Again. The baseline close was 44 × 44 on phones and tablets, except 88 × 88 at doubled text. Baseline restart was full content width. All rows had zero measured horizontal and internal vertical overflow before and after. The new tests separately check keyboard reachability and focus containment.

| Language and viewport | Before | After | Before sheet and vertical split | After sheet and vertical split | Final targets |
| --- | --- | --- | --- | --- | --- |
| EN 320 × 720 | [<img src="before-en320.jpg" width="116" alt="before-en320">](before-en320.jpg) | [<img src="after-en320.jpg" width="116" alt="after-en320">](after-en320.jpg) | 320 × 720 · 20 / 124 / 576 | 320 × 233 · 19 / 195 / 19 | 115 × 48, 159 × 48 |
| FR 320 × 720 | [<img src="before-fr320.jpg" width="116" alt="before-fr320">](before-fr320.jpg) | [<img src="after-fr320.jpg" width="116" alt="after-fr320">](after-fr320.jpg) | 320 × 720 · 20 / 108 / 592 | 320 × 289 · 19 / 251 / 19 | 282 × 48, 282 × 48 |
| AR 320 × 720 | [<img src="before-ar320.jpg" width="116" alt="before-ar320">](before-ar320.jpg) | [<img src="after-ar320.jpg" width="116" alt="after-ar320">](after-ar320.jpg) | 320 × 720 · 20 / 108 / 592 | 320 × 216 · 19 / 178 / 19 | 122 × 48, 152 × 48 |
| EN 375 × 820 | [<img src="before-en375.jpg" width="116" alt="before-en375">](before-en375.jpg) | [<img src="after-en375.jpg" width="116" alt="after-en375">](after-en375.jpg) | 375 × 820 · 20 / 124 / 676 | 375 × 216 · 23 / 171 / 23 | 139 × 48, 183 × 48 |
| FR 375 × 820 | [<img src="before-fr375.jpg" width="116" alt="before-fr375">](before-fr375.jpg) | [<img src="after-fr375.jpg" width="116" alt="after-fr375">](after-fr375.jpg) | 375 × 820 · 20 / 108 / 692 | 375 × 240 · 23 / 195 / 23 | 112 × 48, 210 × 48 |
| AR 375 × 820 | [<img src="before-ar375.jpg" width="116" alt="before-ar375">](before-ar375.jpg) | [<img src="after-ar375.jpg" width="116" alt="after-ar375">](after-ar375.jpg) | 375 × 820 · 20 / 108 / 692 | 375 × 223 · 23 / 178 / 23 | 146 × 48, 176 × 48 |
| AR 390 × 844 | [<img src="before-ar390.jpg" width="116" alt="before-ar390">](before-ar390.jpg) | [<img src="after-ar390.jpg" width="116" alt="after-ar390">](after-ar390.jpg) | 390 × 844 · 20 / 108 / 716 | 390 × 225 · 23 / 178 / 23 | 153 × 48, 183 × 48 |
| FR 430 × 900 | [<img src="before-fr430.jpg" width="187" alt="before-fr430">](before-fr430.jpg) | [<img src="after-fr430.jpg" width="187" alt="after-fr430">](after-fr430.jpg) | 430 × 900 · 20 / 108 / 772 | 430 × 247 · 26 / 195 / 26 | 127 × 48, 243 × 48 |
| EN 768 × 1024 | [<img src="before-en768.jpg" width="187" alt="before-en768">](before-en768.jpg) | [<img src="after-en768.jpg" width="187" alt="after-en768">](after-en768.jpg) | 500 × 1024 · 28 / 112 / 884 | 432 × 231 · 30 / 171 / 30 | 160 × 48, 204 × 48 |
| AR 1024 × 768 | [<img src="before-ar1024.jpg" width="187" alt="before-ar1024">](before-ar1024.jpg) | [<img src="after-ar1024.jpg" width="187" alt="after-ar1024">](after-ar1024.jpg) | 500 × 768 · 28 / 112 / 628 | 432 × 238 · 30 / 178 / 30 | 167 × 48, 197 × 48 |
| FR 1280 × 860 | [<img src="before-fr1280.jpg" width="187" alt="before-fr1280">](before-fr1280.jpg) | [<img src="after-fr1280.jpg" width="187" alt="after-fr1280">](after-fr1280.jpg) | 500 × 860 · 28 / 112 / 720 | 432 × 255 · 30 / 195 / 30 | 124 × 48, 240 × 48 |
| EN 1440 × 940 | [<img src="before-en1440.jpg" width="187" alt="before-en1440">](before-en1440.jpg) | [<img src="after-en1440.jpg" width="187" alt="after-en1440">](after-en1440.jpg) | 500 × 940 · 28 / 112 / 800 | 432 × 231 · 30 / 171 / 30 | 160 × 48, 204 × 48 |
| EN 568 × 270 | [<img src="before-en568.jpg" width="187" alt="before-en568">](before-en568.jpg) | [<img src="after-en568.jpg" width="187" alt="after-en568">](after-en568.jpg) | 568 × 270 · 20 / 108 / 142 | 568 × 231 · 30 / 171 / 30 | 228 × 48, 272 × 48 |
| FR 320 × 720 · 200% root | [<img src="before-fr320-zoom.jpg" width="116" alt="before-fr320-zoom">](before-fr320-zoom.jpg) | [<img src="after-fr320-zoom.jpg" width="116" alt="after-fr320-zoom">](after-fr320-zoom.jpg) | 320 × 720 · 40 / 462 / 218 | 320 × 684 · 19 / 646 / 19 | 282 × 96, 282 × 122 |

The baseline gave the only filled action to restarting. In English at 375px it wrapped the payment and thanks together beside the X. The new sheet separates those messages, uses one localized dismissal and keeps the restaurant visible behind the surface. The Arabic desktop comparison shows the left edge. At doubled French root size both actions fit with no forced scroll. Short landscape retains the same priority.

### Intent and recovery

| Scenario | Browser capture | What to check |
| --- | --- | --- |
| Keyboard | [<img src="focus.jpg" width="160" alt="focus">](focus.jpg) | Visible Close focus, followed by Order Again. Escape restores the paid entry. |
| Dismissal | [<img src="dismiss.jpg" width="290" alt="dismiss">](dismiss.jpg) | Paid entry remains available without new ordering authority. |
| Restart pending | [<img src="pending.jpg" width="160" alt="pending">](pending.jpg) | Close remains usable while a single check runs. |
| Failed context request | [<img src="network.jpg" width="160" alt="network">](network.jpg) | The message explains that only starting again is unavailable. |
| Offline · Arabic | [<img src="offline.jpg" width="160" alt="offline">](offline.jpg) | RTL retry guidance remains distinct from payment. |
| Rate limited · French | [<img src="throttle.jpg" width="160" alt="throttle">](throttle.jpg) | A narrow alert wraps above both controls. |
| Fresh authorization | [<img src="fresh.jpg" width="290" alt="fresh">](fresh.jpg) | Menu can accept selections. No automatic order. |
| Replacement party | [<img src="occupied.jpg" width="160" alt="occupied">](occupied.jpg) | Read-only Orders and Bill, no Cart. |
| Current shared Bill | [<img src="replacement.jpg" width="160" alt="replacement">](replacement.jpg) | Only the new visit’s pending work, no previous bill or private link. |
| Another tab’s new draft | [<img src="survivor.jpg" width="160" alt="survivor">](survivor.jpg) | The stale tab rereads the surviving single iced latte. No previous quantities are copied. |

### Verification boundaries

- On the starting code, holding a restart left the action enabled after reopening. A failed restart left an alert on reopening and a malformed paid reply removed the restart controls. Mixed input now sends one restart, dismissal detaches stale feedback and malformed payment proof leaves explicit recovery available.
- Browser tests use controlled time and request interception. A 6-second Retry-After blocks early activation, then a later explicit activation brings the total to two restart checks. During a 60-second cooldown, crossing the 15-second poll adds no read and retains the acknowledgement. Offline and inaccessible storage produce zero restart requests until explicit recovery. No new checkout is sent. A new document on another table cannot consume the prior response.
- Real disposable PostgreSQL 17 tests exercise closure, immediate turnover, retired credentials and new assertions that zero and unpaid closures do not issue payment acknowledgement. Screenshot fixtures do not establish server authorization.
- Physical safe areas, browser chrome, screen reader speech and device touch remain manual checks. C8 awaits independent approval.
