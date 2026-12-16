# M06-E5 · Administration navigation

[A8 review](../M06_REGISTER.md) · [Plan](../M06_PLAN.md) · [Handoff](../HANDOFF.md)

Open a thumbnail for the original Chrome capture. These are rendered administration components with local synthetic staff, restaurant and API fixtures. The five baseline frames precede the shell changes at c62b3cf. The browser fixtures exercise application interactions. Separate disposable PostgreSQL checks cover persistence.

## Start service

The earlier mobile menu put Tables at the end of six links. With operations enabled, staff now arrive at Tables. The active marker, weight and label identify the current workspace. Account opens the staff identity, customer menu and sign-out actions. Language remains directly accessible.

| 375 × 820 | Before | E5 |
| --- | --- | --- |
| Entry destinations¹ | [<img src="before-entry.jpg" width="196" alt="Menu entry">](before-entry.jpg) | [<img src="tables.jpg" width="196" alt="Operational Tables">](tables.jpg) |
| Settings | [<img src="before-phone.jpg" width="196" alt="Old header">](before-phone.jpg) | [<img src="en375.jpg" width="196" alt="Persistent destinations">](en375.jpg) |
| Secondary controls | [<img src="before-open.jpg" width="196" alt="Old slide-out menu">](before-open.jpg) | [<img src="account.jpg" width="196" alt="Account dialog">](account.jpg) |
| End of Settings | [<img src="before-bottom.jpg" width="196" alt="Saved profile">](before-bottom.jpg) | [<img src="bottom.jpg" width="196" alt="Edited profile with reachable publication">](bottom.jpg) |

¹ Destination views use different service fixtures. The earlier Menu remains the disabled entry. The new operational landing view uses a populated Tables fixture. Redirects are asserted separately. The publication comparison deliberately includes a dirty draft to show the live action.

## Work through a shift

| Orders · FR | Menu · AR | History · EN |
| --- | --- | --- |
| [<img src="orders.jpg" width="196" alt="Orders · FR">](orders.jpg) | [<img src="menu.jpg" width="196" alt="Menu · AR">](menu.jpg) | [<img src="history.jpg" width="196" alt="History · EN">](history.jpg) |

| Tables · Manage | Full payment confirmation | History receipt |
| --- | --- | --- |
| [<img src="manage.jpg" width="196" alt="Tables · Manage">](manage.jpg) | [<img src="settle.jpg" width="196" alt="Full payment confirmation">](settle.jpg) | [<img src="receipt.jpg" width="196" alt="History receipt">](receipt.jpg) |

The management query retains Tables selection. The bottom bar leaves the interaction surface while a sheet or nested payment dialog owns focus. In the receipt test Escape returns focus to the original visit.

## Leave an unfinished dish

| Final editor controls | Continue editing gets focus | Publication conflict |
| --- | --- | --- |
| [<img src="editor-bottom.jpg" width="196" alt="Final editor controls">](editor-bottom.jpg) | [<img src="editor.jpg" width="196" alt="Continue editing gets focus">](editor.jpg) | [<img src="failed.jpg" width="196" alt="Publication conflict">](failed.jpg) |

The whole catalog, including Settings, requires explicit publication. The provider retains editable values and files in memory. Keeping a draft ends the local editing session. Reopen the dish to resume from those values. Discard uses the existing dish snapshot. A failed publication leaves the editor in place. The failure frame shows a simulated revision conflict. The browser assertion also follows a selected file and raw prices through Settings and Back under the actual /admin image policy. Reload and new tabs do not share these drafts.

## Sidebar and keyboard

| Before · 1440 × 940 | Expanded · 1440 × 940 |
| --- | --- |
| [<img src="before-desktop.jpg" width="370" alt="Before · 1440 × 940">](before-desktop.jpg) | [<img src="desktop1440.jpg" width="370" alt="Expanded · 1440 × 940">](desktop1440.jpg) |

| Desktop threshold · 1024 × 768 | Collapsed · Tables focused |
| --- | --- |
| [<img src="desktop1024.jpg" width="365" alt="Desktop threshold · 1024 × 768">](desktop1024.jpg) | [<img src="rail.jpg" width="365" alt="Collapsed · Tables focused">](rail.jpg) |

| Right sidebar · Menu | Categories alias · Menu active |
| --- | --- |
| [<img src="arabic.jpg" width="365" alt="Right sidebar · Menu">](arabic.jpg) | [<img src="categories.jpg" width="365" alt="Categories alias · Menu active">](categories.jpg) |

The rail keeps the restaurant name in the header. Its toggle precedes the destinations in both visual and keyboard order. The label appears beside a focused or hovered icon. The expanded sidebar carries the name, avoiding duplicate branding. Collapse lasts for the mounted shell.

## Narrow screens and reflow

| English · 320 | French · 320 | Double root size · 320 |
| --- | --- | --- |
| [<img src="en320.jpg" width="196" alt="English · 320">](en320.jpg) | [<img src="fr320.jpg" width="196" alt="French · 320">](fr320.jpg) | [<img src="scaled.jpg" width="196" alt="Double root size · 320">](scaled.jpg) |

| French · 375 | Arabic · 375 | Long mixed name · 430 |
| --- | --- | --- |
| [<img src="fr375.jpg" width="196" alt="French · 375">](fr375.jpg) | [<img src="ar375.jpg" width="196" alt="Arabic · 375">](ar375.jpg) | [<img src="ar430.jpg" width="196" alt="Long mixed name · 430">](ar430.jpg) |

| Portrait · 768 × 1024 | Short landscape · 844 × 390 |
| --- | --- |
| [<img src="fr768.jpg" width="272" alt="Portrait · 768 × 1024">](fr768.jpg) | [<img src="en844.jpg" width="388" alt="Short landscape · 844 × 390">](en844.jpg) |

## What changed after inspection

- Equal columns left the final letter of Commandes on its own and broke Paramètres near the end. The longer French labels now get more room and optional hyphens. At 375px all five fit on one line. At 320px the labels can use two lines.
- Enlarged English labels previously fragmented across five narrow columns. The links now reflow into three plus two at doubled root size. The bar uses more space but leaves the full ordering action visible at 320 × 720. A ResizeObserver reserves the actual height, including simulated bottom padding.
- The first desktop pass placed collapse far below the links while it came first in keyboard order. Moving it above the links makes the next Tab predictable. The rail returns 152px to the workspace while the Settings form retains its reading width.

## Measurements and checks

CSS pixels from top of viewport at 375 × 820. These are observations from the capture run, not fixed thresholds. Fixtures use saved prices and operational access where applicable.

| First useful content | Accepted workspace | E5 |
| --- | ---: | ---: |
| Tables · first service card EN | [D](../m06-d/README.md) | 184 |
| Orders · first ticket FR | [250](../m06-e1/README.md) | 233.5 |
| Menu · first dish EN and AR | [314](../m06-e2/README.md) | 297.5 |
| History · first closed visit EN | [233.5](../m06-e3/README.md) | 217.5 |
| Settings · ordering action EN / FR / AR | [158.5 / 216.5 / 161](../m06-e4/README.md) | 142.5 / 200.5 / 145 |

Settings main began at 67.5px. At 375px the bar measured 59.55px with links at least 60.34 × 58.55px across languages. After scrolling to the bottom, the publication region cleared the bar by 36.45px EN and FR and 35.95px AR. At 320px French the bar measured 77.09px. English at double root size with 24px simulated bottom inset measured 177.19px. The 1023px fixture kept the bar. At 1024, 1280 and 1440 the sidebar measured 224px expanded and 72px collapsed, with 48 × 44px rail links.

Automated E5 cases check zero horizontal document overflow, 44px minimum targets, first content in the viewport, one current link, route order, direction, publication clearance, keyboard focus and modal isolation. Settings samples cover 320 × 720, 375 × 820, 390 × 844, 430 × 932, 768 × 1024, 844 × 390, 1023 × 768, 1024 × 768, 1280 × 860 and 1440 × 940. The gallery shows selected widths. Chrome emulation cannot certify physical safe areas, soft keyboards, assistive technology or real browser zoom. Recheck these in integrated validation. A8 awaits independent review.

## E5-R1 · Editor history and discard

The shell and visual direction were accepted in review. A8 awaits final verification of the editor behavior. These six additional 375 × 820 captures use the isolated Chrome fixture on /admin with its existing local image policy. The original 31 captures remain above.

| Existing dish after second discard | Retained new dish after second discard |
| --- | --- |
| [<img src="retained.jpg" width="224" alt="Garden eggs with bowl photo and 14.000 TND preview">](retained.jpg) | [<img src="new-retained.jpg" width="224" alt="Olive plate remains at 4.500 TND">](new-retained.jpg) |

| English | Français | العربية |
| --- | --- | --- |
| [<img src="discard-en.jpg" width="195" alt="Leave the dish editor">](discard-en.jpg) | [<img src="discard-fr.jpg" width="195" alt="Quitter la fiche du plat">](discard-fr.jpg) | [<img src="discard-ar.jpg" width="195" alt="مغادرة محرّر الطبق">](discard-ar.jpg) |

Visual inspection confirmed the restored preview and price, legible explanations and the existing button hierarchy in both directions. The wording now explains that earlier drafts survive. The following results come from browser assertions, including a test-only provider readout and intercepted requests.

| Journey | Observed behavior |
| --- | --- |
| A · Existing dish | Shakshuka at 12.000 with Extra egg at 1.500 became Garden eggs at 14.000 with option input 2.25 and bowl.jpg. A second edit used Terrace eggs, 16.000, 3.500 and toast.jpg. Discard restored the first draft and kept Evening service in Settings. The test compared decoded preview pixels independently of temporary blob URLs. |
| B · Direct Back and Forward | The dirty name, 14.000 input and photo survived. Reopening starts from the retained values. Discarding the next change restored Eggs with mint. No upload or publication. |
| C · New dish | At 9ad107d the retained Olive plate disappeared on the second discard. Menu now remembers which dish IDs arrived with the draft. Reopening a dish carried into Menu restores its opening snapshot even without a published row. The original ID and all eight products survive. Immediate discard during initial creation still leaves seven. No publication. |
| D · Other drafts | Discard restored Breakfast, the empty raw price and the egg option text 2,75. The comma input remains a draft under current validation. Toast special, the French category edit and category reorder survived. Breakfast was protected at zero current dishes. Invalid submission issued no PUT. |
| E · Failure and uncertainty | A 409 kept the editor open. Changes retained after that rejection survived a later discard. A lost response after one upload and one PUT left recovery visible across navigation and discard. Explicit verification read revision 8 and kept the newer dirty name. No replay. |

[<img src="new-warning.jpg" alt="Discard removes this new dish" width="196">](new-warning.jpg)

**When Discard removes a dish.** A new dish created during this Menu visit remains removable even after Done editing and reopening within the same visit. Both the editor and the exit dialog explain this. The first implementation attempt kept every unpublished dish, breaking the existing photo cleanup test. The final correction distinguishes dishes present on entry from those just created. The existing regression verifies that the removed dish and its staged photo stay out of the next save. Browser navigation still uses the native history stack.

A issued **zero** image uploads, catalog PUTs and ordering commands until staff explicitly saved. Then one upload and one PUT carried dish-0 in group-0, name Garden eggs, price 14000, option egg at 2250, the returned uploaded image reference and the edited tagline. Ordering commands stayed at zero. All amounts in requests are integer millimes.

Rapid activation issued one PUT. Leaving via Back while the response was held kept Settings active when it arrived. Escape and Continue editing returned keyboard focus. Logout and session expiry cleared the draft, file and raw buffers. No browser-history interception or persistent draft storage was added.
