# M06-E4 · Restaurant Settings

[A12 in the register](../M06_REGISTER.md) · [Plan](../M06_PLAN.md) · [Handoff](../HANDOFF.md)

Open any thumbnail for its full capture. These are local Chrome renders of the actual admin components with the isolated Playwright harness, synthetic Café Olive data and intercepted API responses. No production data. The original restaurant editor at 9eaed41 had **no ordering control**. The comparison matches locale, viewport and profile fields. The full-page captures extend below the initial viewport.

## Matched restaurant editor

| Viewport | Before | Settings |
| --- | --- | --- |
| English · 375 × 820 | [<img src="before-en375.jpg" width="195" alt="Original English · 375 × 820">](before-en375.jpg) | [<img src="settings-en375.jpg" width="195" alt="Settings English · 375 × 820">](settings-en375.jpg) |
| French · 375 × 820 | [<img src="before-fr375.jpg" width="195" alt="Original French · 375 × 820">](before-fr375.jpg) | [<img src="settings-fr375.jpg" width="195" alt="Settings French · 375 × 820">](settings-fr375.jpg) |
| Arabic RTL · 375 × 820 | [<img src="before-ar375.jpg" width="195" alt="Original Arabic RTL · 375 × 820">](before-ar375.jpg) | [<img src="settings-ar375.jpg" width="195" alt="Settings Arabic RTL · 375 × 820">](settings-ar375.jpg) |
| English · 1440 × 940 | [<img src="before-en1440.jpg" width="370" alt="Original English · 1440 × 940">](before-en1440.jpg) | [<img src="settings-en1440.jpg" width="370" alt="Settings English · 1440 × 940">](settings-en1440.jpg) |

## First screen

Top edges in CSS pixels measured from the viewport at normal text size with reviewed prices, a saved On preference and site permission. The ordering action, status and saved preference are visible immediately at 375 × 820 in all three languages. French wraps the action to a second line. The shared publication action follows the fields and requires scrolling on phones.

| Locale and viewport | Effective status | Ordering action | First profile field |
| --- | ---: | ---: | ---: |
| en · 375 × 820 | 176.5 | 158.5 | 342.25 |
| fr · 375 × 820 | 176.5 | 216.5 | 398.25 |
| ar · 375 × 820 | 179.5 | 161 | 344.25 |
| en · 320 × 720 | 176.5 | 216.5 | 398.25 |
| ar · 390 × 844 | 179.5 | 161 | 344.25 |
| fr · 768 × 1024 | 183.5 | 165.5 | 349.25 |
| en · 1024 × 768 | 181.5 | 163.5 | 347.25 |
| en · 1280 × 860 | 189.5 | 171.5 | 355.25 |
| en · 1440 × 940 | 189.5 | 171.5 | 355.25 |

| Narrow English | Arabic RTL | French tablet |
| --- | --- | --- |
| [<img src="settings-en320.jpg" width="180" alt="320 phone">](settings-en320.jpg) | [<img src="settings-ar390.jpg" width="180" alt="390 RTL phone">](settings-ar390.jpg) | [<img src="settings-fr768.jpg" width="280" alt="768 tablet">](settings-fr768.jpg) |

| Compact desktop | Desktop |
| --- | --- |
| [<img src="settings-en1024.jpg" width="385" alt="1024 compact">](settings-en1024.jpg) | [<img src="settings-en1280.jpg" width="385" alt="1280 desktop">](settings-en1280.jpg) |

## Operational decisions

English, French and Arabic at 375 × 820. Keyboard activation opens with focus on the safe action. Escape returns focus to the trigger.

| English | French | Arabic RTL |
| --- | --- | --- |
| [<img src="confirm-en.jpg" width="180" alt="Go back focused">](confirm-en.jpg) | [<img src="confirm-fr.jpg" width="180" alt="Confirmation in French">](confirm-fr.jpg) | [<img src="confirm-ar.jpg" width="180" alt="Mirrored confirmation">](confirm-ar.jpg) |

All examples below use English at 375 × 820. During the request the last checked preference remains visible. The pause takes effect in this view after an authoritative read. The restaurant can record a preference during a deployment block. An enabled preference cannot bypass that block, price review or server checkout checks.

| Pending | Paused and checked | Saved On, site blocked | Menu prices need review |
| --- | --- | --- | --- |
| [<img src="pending.jpg" width="180" alt="Saving">](pending.jpg) | [<img src="paused.jpg" width="180" alt="Paused with local edits">](paused.jpg) | [<img src="restricted.jpg" width="180" alt="Site restriction">](restricted.jpg) | [<img src="prices.jpg" width="180" alt="Full publication cleared approval">](prices.jpg) |
| Setup required | Read failed | Concurrent edit | Lost response |
| [<img src="setup.jpg" width="180" alt="Missing settings">](setup.jpg) | [<img src="failure.jpg" width="180" alt="Unknown status">](failure.jpg) | [<img src="conflict.jpg" width="180" alt="Stale revision">](conflict.jpg) | [<img src="uncertain.jpg" width="180" alt="Original retry or read-only check">](uncertain.jpg) |

## Publication and recovery

| Shared Menu draft · en 1280 × 860 | Conflict and long content · fr 390 × 844 | Uncertain photo save · en 375 × 820 |
| --- | --- | --- |
| [<img src="shared.jpg" width="365" alt="Unpublished menu edits and address">](shared.jpg) | [<img src="catalog-conflict.jpg" width="180" alt="Draft retained after conflict">](catalog-conflict.jpg) | [<img src="catalog-uncertain.jpg" width="180" alt="Separate publication check">](catalog-uncertain.jpg) |

The first view contains a category translation, product changes and a local address. Pausing left them unpublished. The publication button covers all of them. A conflict keeps the draft until an explicit reload. A photo save with an unknown outcome exposes the existing check-only action. New edits survive reconciliation.

## Review notes

- **Manual inspection.** The former header Save did not describe shared publication. Desktop dedicated much of the row to explanatory copy. Arabic reversed the synthetic hours and street number. The new layout uses two working columns on desktop, automatic text direction for profile values and LTR for the URL. The first pass looked read-only because controls lacked border width. The final pass restores visible edges, limits the desktop width to 960px, removes a redundant refresh action and distinguishes uncertain publication from dish availability.
- **Automated browser coverage.** The nine responsive cases check horizontal overflow and keyboard confirmation dismissal. At 375px they assert saved preference and status visibility and the ordering action in the top 40%. At 320px they also check doubled root text size. Additional cases exercise unknown, blocked, paused, conflict, replay, draft and authentication states. The exact measurements above are observations.
- **Persistence.** Separate disposable PostgreSQL 17 tests exercise protected operations, revision races, receipt replay, tracking, order progression, settlement, history and disabled migration stages. Screenshots cannot establish database correctness.
- **Still to verify.** Physical keyboards and touch devices, real safe areas, virtual keyboards, screen-reader speech and hosted connectivity. Full browser reload loses in-memory drafts and retry keys. Recheck authoritative status before any fresh operation. No automatic replay.
