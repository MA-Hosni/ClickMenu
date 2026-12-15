# M06-E1 · Orders during service

[Visual register](../M06_REGISTER.md) · [Plan](../M06_PLAN.md) · [Browser tests](../../../tests/browser/checkout-recovery.spec.mjs) · [M06-B phone](../m06-b/queue-375-en.jpg) · [M06-D Tables](../m06-d/README.md)

**At 375 × 820, the first ticket now starts at 250 CSS pixels in each language.** The full confirmation button fits above the fold. Staff can compare separate rounds at Table 5 and read the modifiers and mixed-language note on Table 8. Select a thumbnail to inspect the original capture.

## Phone comparison

| Screen | Before | After |
| --- | --- | --- |
| English · 375 × 820 | [<img src="before-en-375.jpg" width="210" alt="English · 375 × 820 before">](before-en-375.jpg) | [<img src="after-en-375.jpg" width="210" alt="English · 375 × 820 after">](after-en-375.jpg) |
| French · 375 × 820 | [<img src="before-fr-375.jpg" width="210" alt="French · 375 × 820 before">](before-fr-375.jpg) | [<img src="after-fr-375.jpg" width="210" alt="French · 375 × 820 after">](after-fr-375.jpg) |
| Arabic · 375 × 820 | [<img src="before-ar-375.jpg" width="210" alt="Arabic · 375 × 820 before">](before-ar-375.jpg) | [<img src="after-ar-375.jpg" width="210" alt="Arabic · 375 × 820 after">](after-ar-375.jpg) |

## Measurements

The numbers are rounded top edges relative to the viewport, measured with Playwright on the first ticket and its primary button before scrolling. The reference goal was roughly 273px for the ticket on an 820px phone. The action follows the full submitted item list, including options and notes. It moves down on long tickets. At wider widths actions align across a row, so a longer neighboring ticket can add space above the total.

| Screen | Ticket before | Ticket after | Action before | Action after |
| --- | ---: | ---: | ---: | ---: |
| English · 375 × 820 | 605 | 250 | 793 | 477 |
| French · 375 × 820 | 629 | 250 | 816 | 477 |
| Arabic · 375 × 820 | 613 | 250 | 800 | 478 |
| English · 320 × 720 | 629 | 250 | 854 | 477 |
| Arabic · 390 × 844 | 613 | 250 | 800 | 478 |
| French · 768 × 1024 | 512 | 265 | 651 | 587 |
| English · 1024 × 768 | 432 | 263 | 572 | 564 |
| English · 1280 × 860 | 440 | 271 | 580 | 572 |
| English · 1440 × 940 | 440 | 271 | 580 | 572 |

## Narrow phone through desktop

| Screen | Before | After |
| --- | --- | --- |
| English · 320 × 720 | [<img src="before-en-320.jpg" width="275" alt="English · 320 × 720 before">](before-en-320.jpg) | [<img src="after-en-320.jpg" width="275" alt="English · 320 × 720 after">](after-en-320.jpg) |
| Arabic · 390 × 844 | [<img src="before-ar-390.jpg" width="275" alt="Arabic · 390 × 844 before">](before-ar-390.jpg) | [<img src="after-ar-390.jpg" width="275" alt="Arabic · 390 × 844 after">](after-ar-390.jpg) |
| French · 768 × 1024 | [<img src="before-fr-768.jpg" width="275" alt="French · 768 × 1024 before">](before-fr-768.jpg) | [<img src="after-fr-768.jpg" width="275" alt="French · 768 × 1024 after">](after-fr-768.jpg) |
| English · 1024 × 768 | [<img src="before-en-1024.jpg" width="275" alt="English · 1024 × 768 before">](before-en-1024.jpg) | [<img src="after-en-1024.jpg" width="275" alt="English · 1024 × 768 after">](after-en-1024.jpg) |
| English · 1280 × 860 | [<img src="before-en-1280.jpg" width="275" alt="English · 1280 × 860 before">](before-en-1280.jpg) | [<img src="after-en-1280.jpg" width="275" alt="English · 1280 × 860 after">](after-en-1280.jpg) |
| English · 1440 × 940 | [<img src="before-en-1440.jpg" width="275" alt="English · 1440 × 940 before">](before-en-1440.jpg) | [<img src="after-en-1440.jpg" width="275" alt="English · 1440 × 940 after">](after-en-1440.jpg) |

## Staff decisions and recovery

English, 1440 × 940. The queue starts with sound off. The following sequence enables it, reviews destructive choices without submitting them, interrupts the ticket read, restores polling and finally returns an empty queue. Compare the warning above retained work with the empty state. Realtime disconnection and reconnect are exercised separately with the local Ably fixture.

| State | Before | After |
| --- | --- | --- |
| Sound enabled · keyboard focus | [<img src="before-focus.jpg" width="275" alt="Sound enabled · keyboard focus before">](before-focus.jpg) | [<img src="after-focus.jpg" width="275" alt="Sound enabled · keyboard focus after">](after-focus.jpg) |
| Reject a whole ticket | [<img src="before-reject.jpg" width="275" alt="Reject a whole ticket before">](before-reject.jpg) | [<img src="after-reject.jpg" width="275" alt="Reject a whole ticket after">](after-reject.jpg) |
| Cancel with a reason | [<img src="before-reason.jpg" width="275" alt="Cancel with a reason before">](before-reason.jpg) | [<img src="after-reason.jpg" width="275" alt="Cancel with a reason after">](after-reason.jpg) |
| Failed refresh · retained tickets | [<img src="before-stale.jpg" width="275" alt="Failed refresh · retained tickets before">](before-stale.jpg) | [<img src="after-stale.jpg" width="275" alt="Failed refresh · retained tickets after">](after-stale.jpg) |
| Polling recovers · sound stays on | [<img src="before-recovered.jpg" width="275" alt="Polling recovers · sound stays on before">](before-recovered.jpg) | [<img src="after-recovered.jpg" width="275" alt="Polling recovers · sound stays on after">](after-recovered.jpg) |
| Empty active queue | [<img src="before-empty.jpg" width="275" alt="Empty active queue before">](before-empty.jpg) | [<img src="after-empty.jpg" width="275" alt="Empty active queue after">](after-empty.jpg) |

## Review notes

- Local Chrome rendered the actual Orders components at [the merged baseline](https://github.com/MA-Hosni/ClickMenu/commit/c0987463c96a5e2a911924e2ee6bc2b2f7393c0b) and on this branch. The isolated staff fixture used the same synthetic HTTP responses, fixed clock, locale cookies and reduced motion. Screens contain no production records or credentials. These are viewport captures. PostgreSQL concurrency, authorization and rollback are separate integration checks.
- The previous queue showed two refresh actions, two clock readings and a large completed-value block. The new header keeps the pending count visible and exposes secondary figures through its disclosure. Completed value describes work, not collections. Service and Archive use separate data paths.
- The initial implementation left icons above their labels and a display face on the operational heading. The second pass removed redundant glyphs, aligned the sound and refresh controls, restored sans-serif headings and gave destructive confirmation labels room to wrap. The order heading now exposes its visible content to assistive technology. A focused axe check of the final main region at 375px reported zero violations in English, French and Arabic.
- Across all nine viewport and language combinations, Playwright checks that the first primary action is visible and the document has no horizontal overflow. Visibility alone does not guarantee that the button is above the fold.
- Only the 375 × 820 English, French and Arabic tests enforce position thresholds. Measured from the top of the viewport and rounded to CSS pixels, the ticket must start at y ≤ 273 and the first action at y < 700. At 320px in English, the test also doubles the root font size and rechecks visibility and horizontal overflow.
- The table reports measured positions. The default-scale screenshots were inspected manually. Other widths have no automated position thresholds. Pending requests, failures, long content and large text can displace the first ticket. Physical safe areas, browser zoom, screen readers and audio permissions on service hardware still need device verification.
- Review A9 independently before sign-off. Menu, financial History, Settings and primary navigation remain separate phases.

## Independent review corrections

A staff member tries to cancel a completed, unpaid order at Table 5. Another staff member closes the session first. The isolated Chrome fixture returns HTTP 409 and refreshes Finished with the same ticket locked. These captures show the actual Orders components using synthetic responses. No live settlement was made.

| English · 375 × 820 | Arabic RTL · 375 × 820 | English · 1440 × 940 |
| --- | --- | --- |
| [<img src="locked-en-375.jpg" width="210" alt="Completed order with one conflict warning and no cancellation action">](locked-en-375.jpg) | [<img src="locked-ar-375.jpg" width="210" alt="Arabic read-only ticket with localized warning below the total">](locked-ar-375.jpg) | [<img src="locked-en-1440.jpg" width="380" alt="Finished queue with the locked Table 5 ticket and its conflict warning">](locked-en-1440.jpg) |

At `78419f6` all three locked cases lost the warning. The corrected workspace shows one alert inside a retained ticket, even when its controls disappear. A removed ticket uses the panel alert. Changing the filter after reconciliation clears the old warning. Neither the private reason nor the internal response detail appears in the alert.

The [browser regressions](../../../tests/browser/checkout-recovery.spec.mjs) also check passive updates. A revision change during rejection or cancellation, or a lock without a revision change, previously left focus on the document body. Focus now returns to that ticket's heading if its departing controls held focus. Staff who already moved to another control keep their place.

## Legacy drawer confirmation

[<img src="legacy-confirmed.jpg" width="235" alt="After Escape, the confirmed ticket heading has focus, the list refresh warning remains visible and Start preparing is the only card action.">](legacy-confirmed.jpg)

English, 375 × 820, isolated Chrome. Staff opened rejection on a pending legacy card and then confirmed the order through the detail drawer. The successful PATCH supplied no revision. A synthetic 503 prevented the list refresh from replacing revision 4. At `004dbf4` the confirmed ticket still offered **Yes, reject**. The corrected card offers **Start preparing**. The test records only confirmation and preparation commands. Focus stays in the drawer after confirmation and returns to the heading on Escape. Another test checks that updating a different ticket preserves a valid cancellation draft and its input focus.
