# M06-D · Tables during service

[Register](../M06_REGISTER.md) · [Implementation plan](../M06_PLAN.md) · [Browser scenarios](../../../tests/browser/checkout-recovery.spec.mjs)

## Same tables, before and after

Local Chrome rendered the existing application components in the isolated staff harness. Synthetic HTTP fixtures supplied the same nine labels, bill request and two rounds to both versions. The old screen showed saved QR records and an inline bill. The new screen shows service status first. Clock text and keyboard focus can vary. PostgreSQL tests run separately.

| Viewport and language | Before · saved tables | After · service | Before · review | After · drawer | Confirm |
|---|---|---|---|---|---|
| 1440 × 940 English | [<img src="before-1440.jpg" width="180" alt="English before at 1440">](before-1440.jpg) | [<img src="grid-1440.jpg" width="180" alt="English grid at 1440">](grid-1440.jpg) | [<img src="before-bill-1440.jpg" width="180" alt="English before-bill at 1440">](before-bill-1440.jpg) | [<img src="bill-1440.jpg" width="180" alt="English bill at 1440">](bill-1440.jpg) | [<img src="paid-1440.jpg" width="180" alt="English paid at 1440">](paid-1440.jpg) |
| 768 × 940 English | [<img src="before-768.jpg" width="180" alt="English before at 768">](before-768.jpg) | [<img src="grid-768.jpg" width="180" alt="English grid at 768">](grid-768.jpg) | [<img src="before-bill-768.jpg" width="180" alt="English before-bill at 768">](before-bill-768.jpg) | [<img src="bill-768.jpg" width="180" alt="English bill at 768">](bill-768.jpg) | [<img src="paid-768.jpg" width="180" alt="English paid at 768">](paid-768.jpg) |
| 375 × 820 English | [<img src="before-375.jpg" width="180" alt="English before at 375">](before-375.jpg) | [<img src="grid-375.jpg" width="180" alt="English grid at 375">](grid-375.jpg) | [<img src="before-bill-375.jpg" width="180" alt="English before-bill at 375">](before-bill-375.jpg) | [<img src="bill-375.jpg" width="180" alt="English bill at 375">](bill-375.jpg) | [<img src="paid-375.jpg" width="180" alt="English paid at 375">](paid-375.jpg) |
| 390 × 820 Arabic | [<img src="before-390.jpg" width="180" alt="Arabic before at 390">](before-390.jpg) | [<img src="grid-390.jpg" width="180" alt="Arabic grid at 390">](grid-390.jpg) | [<img src="before-bill-390.jpg" width="180" alt="Arabic before-bill at 390">](before-bill-390.jpg) | [<img src="bill-390.jpg" width="180" alt="Arabic bill at 390">](bill-390.jpg) | [<img src="paid-390.jpg" width="180" alt="Arabic paid at 390">](paid-390.jpg) |

Open a thumbnail for the full image. The old management list had no occupancy, request or financial summary. The inline review shared its column with label editing. No native browser prompt is presented as a matching custom dialog.

- French at 320 × 820 · [grid](grid-320.jpg), [drawer](bill-320.jpg), [cash confirmation](paid-320.jpg).
- Arabic at 1024 × 940 · [grid](grid-1024.jpg), [inline-end drawer](bill-1024.jpg), [cash confirmation](paid-1024.jpg).

## Service checks at 375 × 820

| [Management](manage.jpg) | [Rotated QR](qr.jpg) | [Ownership reset](reset.jpg) | [Blocked by work](blocked.jpg) |
|---|---|---|---|
| ![Management](manage.jpg) | ![Masked rotation](qr.jpg) | ![Confirm ordering authority reset](reset.jpg) | ![Pending amount and Orders link](blocked.jpg) |
| [Zero balance](zero.jpg) | [Unpaid](unpaid.jpg) | [Uncertain result](uncertain.jpg) | [Stale](stale.jpg) |
| ![Close without payment](zero.jpg) | ![Unpaid reason and outstanding](unpaid.jpg) | ![Retry original confirmation](uncertain.jpg) | ![Last check with retry](stale.jpg) |

[Unavailable on first load](error.jpg) has no invented totals. Compare [previous uncertainty](../m06-a/uncertain.jpg) and [previous QR rotation](../m06-b/rotation.jpg) for context only. The rotation check uses a separate synthetic Terrace fixture. Both the graphic and URL were masked at capture. Short session references are synthetic UUID prefixes.

## Inspection and refinements

- Keep physical order and reserve space for the request cue. Warm amber highlights a requested bill. Quiet available cards preserve access to earlier confirmations. QR state remains independent.
- The first Arabic 768px pass placed the sheet 224px from the left. Explicit language and direction on the portal moved it to the left edge. A logical margin now wraps the isolated line amount so RTL alignment follows the interface.
- The first narrow confirmation split the payment method into letters and left underlying controls visually prominent. A single wrapping action label keeps amounts intact. The nested overlay now dims the drawer. Cancel receives focus.
- Cash, Card and Other open review only. Exceptional closure and reset use separate disclosures. Totals sit outside the scrolling receipt. A short receipt leaves space above the pinned actions so the payment targets stay predictable.
- At 320px with 200% root text size, a 123,456.789 TND test bill initially overflowed the totals grid and dialog. A shrinkable grid column, responsive amount sizes and bounded dialog padding kept them inside the viewport in the repeat test.
- The three locales were exercised at 320, 375, 390, 430, 768, 1024, 1280 and 1440 CSS pixels. These are browser emulations. Physical safe areas, mobile keyboards, screen readers and live providers still need separate verification.

## Open drawer rename regression

[PR #57 review](https://github.com/MA-Hosni/ClickMenu/pull/57#discussion_r4925420822) · [Chrome scenarios](../../../tests/browser/checkout-recovery.spec.mjs)

The isolated Chrome fixture changes the label returned by both protected reads to simulate a second staff client. Before correction, the confirmation said Terrace after renewed review while the drawer still said Table 5. A long Arabic label also failed to appear after a transient overview error.

Three focused cases passed after correction. The same settlement section stays mounted. A name change cancels an open financial confirmation and requires renewed review. Round 11 stays visible after that review when the bill is unchanged. An uncertain Garden payment retains its original encrypted record after another rename and replacement occupancy. Only the explicit retry sends the original visit command. At 320px the recovered Arabic title fits without horizontal drawer overflow.
