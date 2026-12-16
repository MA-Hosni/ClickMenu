# M06-F1 · Discovering a dish

[C1–C3 register](../M06_REGISTER.md) · [Handoff](../HANDOFF.md) · [Earlier visual work](../m06-b/README.md)

Awaiting independent review. Open any thumbnail for the original capture. These are isolated Chrome renders of the application with the [same synthetic catalog](../../../tests/browser/discovery-catalog.ts), local repository photos, reduced motion and no hosted data. The baseline uses the application at f5f8bbc with only browser fixtures added. The long-list view starts at cheesecake. The table label is deliberately longer than a number.

## First screen and dish comparisons

| Reviewed base | F1 |
| --- | --- |
| [<img src="before-en375.jpg" alt="Before English 375×820" width="230">](before-en375.jpg) English 375×820 | [<img src="after-en375.jpg" alt="After English 375×820" width="230">](after-en375.jpg) English 375×820 |
| [<img src="before-fr320.jpg" alt="Before French 320×720" width="230">](before-fr320.jpg) French 320×720 | [<img src="after-fr320.jpg" alt="After French 320×720" width="230">](after-fr320.jpg) French 320×720 |
| [<img src="before-fr375.jpg" alt="Before French 375×820" width="230">](before-fr375.jpg) French 375×820 | [<img src="after-fr375.jpg" alt="After French 375×820" width="230">](after-fr375.jpg) French 375×820 |
| [<img src="before-ar375.jpg" alt="Before Arabic 375×820" width="230">](before-ar375.jpg) Arabic 375×820 | [<img src="after-ar375.jpg" alt="After Arabic 375×820" width="230">](after-ar375.jpg) Arabic 375×820 |
| [<img src="before-en1440.jpg" alt="Before English 1440×940" width="390">](before-en1440.jpg) English 1440×940 | [<img src="after-en1440.jpg" alt="After English 1440×940" width="390">](after-en1440.jpg) English 1440×940 |
| [<img src="before-public.jpg" alt="Before Public menu · English 375×820" width="230">](before-public.jpg) Public menu · English 375×820 | [<img src="after-public.jpg" alt="After Public menu · English 375×820" width="230">](after-public.jpg) Public menu · English 375×820 |
| [<img src="before-last.jpg" alt="Before Desserts · last category" width="230">](before-last.jpg) Desserts · last category | [<img src="after-last.jpg" alt="After Desserts · last category" width="230">](after-last.jpg) Desserts · last category |
| [<img src="before-long.jpg" alt="Before Sold out, missing image and long title" width="230">](before-long.jpg) Sold out, missing image and long title | [<img src="after-long.jpg" alt="After Sold out, missing image and long title" width="230">](after-long.jpg) Sold out, missing image and long title |
| [<img src="before-options.jpg" alt="Before Dish with three extras" width="230">](before-options.jpg) Dish with three extras | [<img src="after-options.jpg" alt="After Dish with three extras" width="230">](after-options.jpg) Dish with three extras |

## Measurements

Rounded CSS pixels from browser rectangles after fonts loaded. Each pair runs from base to F1. Photo, title, price, Add and rail are top coordinates. Header and rail height are measured independently. The height of the introduction between them is rail top minus header height. Search uses a 44px mobile label around the 24px input. Full counts complete products. Started includes partial products. The last column is photo width × height. No horizontal document overflow in these captures. Neither empty-cart baseline nor empty-cart final has a floating control.

| Screen | Photo | Title | Price | Add | Header | Rail | Rail height | Full | Started | Photo size |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| en375 | 494 → 288 | 497 → 288 | 597 → 414 | 587 → 404 | 82 → 64 | 355 → 179 | 65 → 44 | 2 → 3 | 2 → 3 | 112×130 → 135×160 |
| fr320 | 542 → 313 | 545 → 313 | 635 → 417 | 669 → 447 | 82 → 64 | 403 → 204 | 65 → 44 | 0 → 2 | 1 → 3 | 90×130 → 115×178 |
| fr375 | 518 → 288 | 521 → 288 | 621 → 414 | 611 → 404 | 82 → 64 | 379 → 179 | 65 → 44 | 1 → 3 | 2 → 3 | 112×130 → 135×160 |
| ar375 | 522 → 298 | 525 → 298 | 615 → 424 | 605 → 414 | 82 → 64 | 383 → 189 | 65 → 44 | 1 → 3 | 2 → 3 | 112×130 → 135×160 |
| en1440 | 546 → 369 | 549 → 369 | 689 → 495 | 679 → 485 | 110 → 84 | 391 → 252 | 68 → 44 | 2 → 6 | 4 → 6 | 180×180 → 248×160 |
| public | 402 → 296 | 405 → 296 | 505 → 432 | — → — | 82 → 64 | 263 → 187 | 65 → 44 | 2 → 3 | 3 → 3 | 112×130 → 135×160 |

At 375px the first image now starts at 35–36% of the viewport. On French 320px the long table label wraps and Add sits under the price. The first image still starts at 43%. The restaurant name, language, linked hours and table identity remain above the food. Public browsing explains QR access. Extra notices and long names can increase these heights.

## Choosing a composition

| A · Side photo, final | B · Wide photo, exploration only |
| --- | --- |
| [<img src="after-en375.jpg" alt="English 375×820" width="205">](after-en375.jpg) English 375×820 | [<img src="wide-en375.jpg" alt="English 375×820" width="205">](wide-en375.jpg) English 375×820 |
| [<img src="after-fr320.jpg" alt="French 320×720" width="205">](after-fr320.jpg) French 320×720 | [<img src="wide-fr320.jpg" alt="French 320×720" width="205">](wide-fr320.jpg) French 320×720 |
| [<img src="after-fr375.jpg" alt="French 375×820" width="205">](after-fr375.jpg) French 375×820 | [<img src="wide-fr375.jpg" alt="French 375×820" width="205">](wide-fr375.jpg) French 375×820 |
| [<img src="after-ar375.jpg" alt="Arabic 375×820" width="205">](after-ar375.jpg) Arabic 375×820 | [<img src="wide-ar375.jpg" alt="Arabic 375×820" width="205">](wide-ar375.jpg) Arabic 375×820 |

B used a temporary CSS variation in the isolated browser. A wide crop makes the first dish inviting, but cuts the portrait and pushes the second price out of view at 375px. A leaves three complete dishes visible in all three languages there. A wide placeholder would also give missing photography undue weight. The chosen row stacks when text needs more width. Neither layout needs extra images.

The first side-photo pass collapsed short dishes into shallow strips. A minimum image height now gives coffee the same presence as breakfast. The long salad still takes more space to keep its entire name and description. A pressed category used to grow in width, clipping the last focused label. Weight stays constant and an underline, tint and pressed state identify selection. The rail stays in flow to leave scrolling room above the existing cart. On a long menu this trades persistent filter access for more space for food. The old faded edges made the last words hard to read. A directional button now advances the rail and returns to its start at the end.

## Responsive review

| Phone and tablet | Larger widths |
| --- | --- |
| [<img src="after-ar320.jpg" alt="Arabic 320×720" width="340">](after-ar320.jpg) Arabic 320×720 | [<img src="after-en390.jpg" alt="390×844" width="340">](after-en390.jpg) 390×844 |
| [<img src="after-en430.jpg" alt="430×932" width="340">](after-en430.jpg) 430×932 | [<img src="after-en768.jpg" alt="768×1024" width="340">](after-en768.jpg) 768×1024 |
| [<img src="after-en1024.jpg" alt="1024×768" width="340">](after-en1024.jpg) 1024×768 | [<img src="after-en1280.jpg" alt="1280×860" width="340">](after-en1280.jpg) 1280×860 |

## Find, configure and add

| Interaction | Companion view |
| --- | --- |
| [<img src="search.jpg" alt="Toast also matches toasted almonds" width="205">](search.jpg) Toast also matches toasted almonds | [<img src="diet.jpg" alt="Dietary flags only" width="205">](diet.jpg) Dietary flags only |
| [<img src="empty.jpg" alt="Combined filters with reset" width="205">](empty.jpg) Combined filters with reset | [<img src="last-item.jpg" alt="Final dessert above the cart" width="205">](last-item.jpg) Final dessert above the cart |
| [<img src="simple.jpg" alt="No extras" width="205">](simple.jpg) No extras | [<img src="selected-en.jpg" alt="12.000 + 1.500 + 0.750, twice" width="205">](selected-en.jpg) 12.000 + 1.500 + 0.750, twice |
| [<img src="selected-fr.jpg" alt="French decimal comma" width="205">](selected-fr.jpg) French decimal comma | [<img src="selected-ar.jpg" alt="Arabic, isolated amount" width="205">](selected-ar.jpg) Arabic, isolated amount |
| [<img src="long-options.jpg" alt="Final extra and total" width="205">](long-options.jpg) Final extra and total | [<img src="large-detail.jpg" alt="Double root font, last selected option" width="205">](large-detail.jpg) Double root font, last selected option |
| [<img src="large.jpg" alt="Double root font at first dish" width="205">](large.jpg) Double root font at first dish | [<img src="after-last.jpg" alt="Last category keyboard focus" width="205">](after-last.jpg) Last category keyboard focus |

## Evidence boundaries

- The [browser suite](../../../tests/browser/checkout-recovery.spec.mjs) checks real controls and stored lines. Two identical additions produce four units keyed by bread and egg. Removing egg yields a separate two-unit line. The combined 82.500 TND comes from 57,000 + 25,500 millimes. Escape returns focus without adding. The quantity limit is 99. Two synchronous activations of the same customization submission add once. Each direct Add for a simple product adds one unit.
- One delayed square image request retained the same bounding rectangle across decode. The first photo is eager and later photos are lazy. Chrome may fetch nearby lazy images before scrolling. These checks do not measure production transfer times. Portrait and landscape crops depend on the supplied photograph.
- Browser geometry checks include 768×360 landscape, 320px Arabic with doubled root text, keyboard traversal, no unintended page overflow and last-item clearance with the cart. Doubling root text is distinct from browser zoom. Physical device safe areas, touch ergonomics, screen readers and production networks still need verification.
- The browser fixtures isolate table lookup, context and cart interactions. Separate disposable PostgreSQL suites exercise persistence, ordering guards, approval, turnover and settlement. No browser capture establishes database or payment correctness. Cart redesign, contextual navigation and paid restart remain separate F2–F4 work.

## F1-R1 · Clear filters and keyboard recovery

The selected composition is unchanged. These keyboard captures use the same synthetic catalog. The first column shows Desserts selected with focus on the overflow button. The middle column shows focus on Clear filters. In the last column the outline returns to the selected first category, with the arrow pointing toward more categories.

| Final category | No matches | Restored menu |
| --- | --- | --- |
| [<img src="r1-en-last.jpg" alt="English 375px · Desserts" width="210">](r1-en-last.jpg) | [<img src="r1-en-empty.jpg" alt="English 375px · Clear filters" width="210">](r1-en-empty.jpg) | [<img src="r1-en-reset.jpg" alt="English 375px · First category focus" width="210">](r1-en-reset.jpg) |
| [<img src="r1-ar-last.jpg" alt="Arabic 320px · Desserts" width="210">](r1-ar-last.jpg) | [<img src="r1-ar-empty.jpg" alt="Arabic 320px · Clear filters" width="210">](r1-ar-empty.jpg) | [<img src="r1-ar-reset.jpg" alt="Arabic 320px · First category focus" width="210">](r1-ar-reset.jpg) |

[<img src="r1-fr-reset.jpg" alt="French 320px · Tout focused" width="210">](r1-fr-reset.jpg) French 320px · Tout is visible and focused.

**Browser evidence.** At `2b5a148`, Chrome restored nine dishes but left the selected first button outside the rail and focus on the document body. The [regressions](../../../tests/browser/checkout-recovery.spec.mjs) cover keyboard and pointer activation at each size, both from Desserts and after browsing to the end with the first category still selected. All 16 journeys reproduced the failure.

| Viewport | Original rail scrollLeft after reset | Corrected scrollLeft | Focus after correction |
| --- | ---: | ---: | --- |
| English 375×820 | 286 | 0 | Everything |
| French 320×720 | 434 | 0 | Tout |
| Arabic 320×720 | −201 | 0 | الكل |
| Arabic 375×820 | −152 | 0 | الكل |

The recorded offsets are observations in CSS pixels. Automated checks compare the actual button and rail rectangles, focus, selection, search value, dietary toggle, nine restored dishes, unchanged vertical position, page width and both arrow directions. Tab still reaches the last category. A separate regression checks a focused last category during a 768→320px resize and English→Arabic→French changes. The original resize clipped that button.

**Add semantics.** Direct Add is repeatable. Click, Enter, two more clicks and two rapid activations advanced the single toast line through quantities 1, 2, 4 and 6. Two synchronous submissions of one configured dish added one separate egg configuration. The isolated fixture recorded zero order requests. Both behaviors passed on the original commit and remain unchanged.
