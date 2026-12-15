# Menu workspace · M06-E2

[A10 review](../M06_REGISTER.md) · [Handoff](../HANDOFF.md) · [Orders](../m06-e1/README.md) · [Tables](../m06-d/README.md)

Open a thumbnail for the original Chrome capture. The starting point is [merged E1](https://github.com/MA-Hosni/ClickMenu/commit/d4feeea5b75ae8e9b34e583dc01de815c73ac5c1). Both passes use real components, local photos, a fixed clock and the same synthetic seven dishes and three categories. Isolated responses simulate saves, availability, review and conflicts. The separate PostgreSQL suites exercise actual persistence.

## Finding a dish

Window-relative top edges in CSS pixels at initial scroll, with saved prices reviewed. Each cell shows before → after. Counts use product rows fully or partially inside the viewport. Neither pass had horizontal page overflow in these captures.

| Locale and width | Product | Availability | Edit | Full rows | Partial rows |
|---|---:|---:|---:|---:|---:|
| en 320 | 518 → 314 | 557 → 387 | 604 → 387 | 1 → 3 | 1 → 1 |
| en 375 | 494 → 314 | 533 → 387 | 580 → 387 | 2 → 4 | 1 → 1 |
| fr 375 | 540 → 314 | 579 → 387 | 626 → 387 | 1 → 4 | 1 → 1 |
| ar 375 | 476 → 314 | 515 → 387 | 562 → 387 | 2 → 4 | 1 → 1 |
| ar 390 | 476 → 314 | 515 → 387 | 562 → 387 | 2 → 4 | 1 → 1 |
| fr 768 | 475 → 311 | 505 → 337 | 503 → 337 | 5 → 7 | 1 → 0 |
| en 1024 | 473 → 309 | 503 → 335 | 501 → 335 | 3 → 4 | 1 → 1 |
| en 1280 | 481 → 317 | 511 → 343 | 509 → 343 | 4 → 5 | 1 → 1 |
| en 1440 | 481 → 317 | 511 → 343 | 509 → 343 | 4 → 6 | 1 → 1 |

At 375 × 820 the first product starts at 38% of the screen in all three languages. The first iteration started at 332px in English and Arabic and 356px in French. The search field lost its outline against the paper surface, the controls sat apart and the French session strip wrapped. A defined input border, actions aligned beside the photograph and a shorter visible time label with accessible context made space for the fourth full row. Required warnings still take space.

| State | Before | After |
|---|---|---|
| Narrow English · 320 × 720 | [<img src="before-en-320.jpg" alt="Before · Narrow English · 320 × 720" width="196">](before-en-320.jpg) | [<img src="after-en-320.jpg" alt="After · Narrow English · 320 × 720" width="196">](after-en-320.jpg) |
| English · 375 × 820 | [<img src="before-en-375.jpg" alt="Before · English · 375 × 820" width="196">](before-en-375.jpg) | [<img src="after-en-375.jpg" alt="After · English · 375 × 820" width="196">](after-en-375.jpg) |
| French · 375 × 820 | [<img src="before-fr-375.jpg" alt="Before · French · 375 × 820" width="196">](before-fr-375.jpg) | [<img src="after-fr-375.jpg" alt="After · French · 375 × 820" width="196">](after-fr-375.jpg) |
| Arabic · 375 × 820 | [<img src="before-ar-375.jpg" alt="Before · Arabic · 375 × 820" width="196">](before-ar-375.jpg) | [<img src="after-ar-375.jpg" alt="After · Arabic · 375 × 820" width="196">](after-ar-375.jpg) |
| Arabic · 390 × 844 | [<img src="before-ar-390.jpg" alt="Before · Arabic · 390 × 844" width="196">](before-ar-390.jpg) | [<img src="after-ar-390.jpg" alt="After · Arabic · 390 × 844" width="196">](after-ar-390.jpg) |
| French · 768 × 1024 | [<img src="before-fr-768.jpg" alt="Before · French · 768 × 1024" width="196">](before-fr-768.jpg) | [<img src="after-fr-768.jpg" alt="After · French · 768 × 1024" width="196">](after-fr-768.jpg) |
| English · 1024 × 768 | [<img src="before-en-1024.jpg" alt="Before · English · 1024 × 768" width="310">](before-en-1024.jpg) | [<img src="after-en-1024.jpg" alt="After · English · 1024 × 768" width="310">](after-en-1024.jpg) |
| English · 1280 × 860 | [<img src="before-en-1280.jpg" alt="Before · English · 1280 × 860" width="310">](before-en-1280.jpg) | [<img src="after-en-1280.jpg" alt="After · English · 1280 × 860" width="310">](after-en-1280.jpg) |
| English · 1440 × 940 | [<img src="before-en-1440.jpg" alt="Before · English · 1440 × 940" width="310">](before-en-1440.jpg) | [<img src="after-en-1440.jpg" alt="After · English · 1440 × 940" width="310">](after-en-1440.jpg) |

## Publication and price review

At 375 × 820, a clean operational list offers immediate changes. With a draft, the toggle edits the draft. Only the dedicated availability command can carry existing valid approval forward. Full publication requires review of the saved revision.

| State | Before | After |
|---|---|---|
| Immediate availability · approval carried to revision 8 | [<img src="before-quick.jpg" alt="Before · Immediate availability · approval carried to revision 8" width="196">](before-quick.jpg) | [<img src="after-quick.jpg" alt="After · Immediate availability · approval carried to revision 8" width="196">](after-quick.jpg) |
| Unsaved name · full catalog save required | [<img src="before-dirty.jpg" alt="Before · Unsaved name · full catalog save required" width="196">](before-dirty.jpg) | [<img src="after-dirty.jpg" alt="After · Unsaved name · full catalog save required" width="196">](after-dirty.jpg) |
| Second dish switched off locally | [<img src="before-draft.jpg" alt="Before · Second dish switched off locally" width="196">](before-draft.jpg) | [<img src="after-draft.jpg" alt="After · Second dish switched off locally" width="196">](after-draft.jpg) |
| Required review · include unavailable dishes and options | [<img src="before-review.jpg" alt="Before · Required review · include unavailable dishes and options" width="196">](before-review.jpg) | [<img src="after-review.jpg" alt="After · Required review · include unavailable dishes and options" width="196">](after-review.jpg) |
| No matches · return to all dishes | [<img src="before-search.jpg" alt="Before · No matches · return to all dishes" width="196">](before-search.jpg) | [<img src="after-search.jpg" alt="After · No matches · return to all dishes" width="196">](after-search.jpg) |

## Editor and photos

Phones use 375 × 820. Desktop uses 1440 × 940. The options comparison shows the lower form at the end of the scroll range. Previewing a file locally does not establish storage persistence.

| State | Before | After |
|---|---|---|
| English editor | [<img src="before-editor-en-375.jpg" alt="Before · English editor" width="196">](before-editor-en-375.jpg) | [<img src="after-editor-en-375.jpg" alt="After · English editor" width="196">](after-editor-en-375.jpg) |
| French editor | [<img src="before-editor-fr-375.jpg" alt="Before · French editor" width="196">](before-editor-fr-375.jpg) | [<img src="after-editor-fr-375.jpg" alt="After · French editor" width="196">](after-editor-fr-375.jpg) |
| Arabic editor | [<img src="before-editor-ar-375.jpg" alt="Before · Arabic editor" width="196">](before-editor-ar-375.jpg) | [<img src="after-editor-ar-375.jpg" alt="After · Arabic editor" width="196">](after-editor-ar-375.jpg) |
| Desktop editor and preview | [<img src="before-editor-en-1440.jpg" alt="Before · Desktop editor and preview" width="310">](before-editor-en-1440.jpg) | [<img src="after-editor-en-1440.jpg" alt="After · Desktop editor and preview" width="310">](after-editor-en-1440.jpg) |
| Create a dish | [<img src="before-create.jpg" alt="Before · Create a dish" width="196">](before-create.jpg) | [<img src="after-create.jpg" alt="After · Create a dish" width="196">](after-create.jpg) |
| Invalid dish and option prices · scrolled to options | [<img src="before-options.jpg" alt="Before · Invalid dish and option prices · scrolled to options" width="310">](before-options.jpg) | [<img src="after-options.jpg" alt="After · Invalid dish and option prices · scrolled to options" width="310">](after-options.jpg) |
| Local replacement preview | [<img src="before-replacement.jpg" alt="Before · Local replacement preview" width="310">](before-replacement.jpg) | [<img src="after-replacement.jpg" alt="After · Local replacement preview" width="310">](after-replacement.jpg) |
| Remove photo | [<img src="before-removal.jpg" alt="Before · Remove photo" width="310">](before-removal.jpg) | [<img src="after-removal.jpg" alt="After · Remove photo" width="310">](after-removal.jpg) |

## Categories and recovery

At 375 × 820, compare the original separate section page with the Categories tab. Linked dishes protect their category. Failed saves retain edits in memory. Explicitly reloading the saved catalog can replace those edits.

| State | Before | After |
|---|---|---|
| Categories · deletion disabled for linked dishes | [<img src="before-categories.jpg" alt="Before · Categories · deletion disabled for linked dishes" width="196">](before-categories.jpg) | [<img src="after-categories.jpg" alt="After · Categories · deletion disabled for linked dishes" width="196">](after-categories.jpg) |
| Move Breakfast below Drinks | [<img src="before-reorder.jpg" alt="Before · Move Breakfast below Drinks" width="196">](before-reorder.jpg) | [<img src="after-reorder.jpg" alt="After · Move Breakfast below Drinks" width="196">](after-reorder.jpg) |
| Failed save · edited name retained | [<img src="before-failed.jpg" alt="Before · Failed save · edited name retained" width="196">](before-failed.jpg) | [<img src="after-failed.jpg" alt="After · Failed save · edited name retained" width="196">](after-failed.jpg) |
| Revision conflict · reload warning | [<img src="before-conflict.jpg" alt="Before · Revision conflict · reload warning" width="196">](before-conflict.jpg) | [<img src="after-conflict.jpg" alt="After · Revision conflict · reload warning" width="196">](after-conflict.jpg) |

## Keyboard and scaling

[<img src="after-focus.jpg" alt="Keyboard focus on Edit" width="196">](after-focus.jpg)

The visible ring marks the keyboard destination. Browser assertions check list, editor and category page widths and focus on entering the editor. At 375px they also bound the first row at 328px and check both actions in the viewport. At 320px with doubled root text the large amount originally reached x=360. It now gets a full line in narrow containers. Exact coordinates above are measurements from the gallery run. Longer translations, dirty notices and text enlargement can move controls down.

A local axe scan of main content in three languages at 375px found no automated violations on the list, editor or categories. Physical keyboards, mobile browsers, screen readers, real zoom and device safe areas still need hands-on checks.

## Independent review corrections

Independent visual review accepted the layout above. Those images preserve the first submission, including the former “Section” labels. These 375 × 820 captures show the corrected terms and recovery states in isolated Chrome with synthetic catalog responses.

| Language | Empty category protected by editor | Discarded move · restored category | Lost photo save · check before toggling |
|---|---|---|---|
| English | [<img src="review-en-held.jpg" width="205" alt="en · Temporary protection with zero products">](review-en-held.jpg) | [<img src="review-en-restored.jpg" width="205" alt="en · Restored assignment in editor">](review-en-restored.jpg) | [<img src="review-en-recovery.jpg" width="205" alt="en · Explicit recovery with availability paused">](review-en-recovery.jpg) |
| French | [<img src="review-fr-held.jpg" width="205" alt="fr · Temporary protection with zero products">](review-fr-held.jpg) | [<img src="review-fr-restored.jpg" width="205" alt="fr · Restored assignment in editor">](review-fr-restored.jpg) | [<img src="review-fr-recovery.jpg" width="205" alt="fr · Explicit recovery with availability paused">](review-fr-recovery.jpg) |
| Arabic RTL | [<img src="review-ar-held.jpg" width="205" alt="ar · Temporary protection with zero products">](review-ar-held.jpg) | [<img src="review-ar-restored.jpg" width="205" alt="ar · Restored assignment in editor">](review-ar-restored.jpg) | [<img src="review-ar-recovery.jpg" width="205" alt="ar · Explicit recovery with availability paused">](review-ar-recovery.jpg) |

[<img src="review-en-released.jpg" width="205" alt="en · Delete enabled after finishing the move">](review-en-released.jpg)

**After Done editing**, Breakfast still shows zero dishes and its delete button is enabled. Compare the first English capture. Temporary protection follows the category ID available to Discard. Reordering leaves that identity unchanged.

**Reproduction on 791ee73.** Moving the only dish, deleting its original category and discarding restored a missing ID. The select displayed Drinks while validation rejected the dish before any PUT. The corrected test saves the restored dish and a separate French category edit, then finishes a second move, deletes the empty category and verifies the saved references.

**Save recovery.** With either a committed or uncommitted lost photo save, discarding the replacement previously showed Saved and offered immediate availability. Clicking sent no command. Check save status now reads the catalog without publishing. A failed check keeps the controls paused. Tests verify one upload and one original PUT, followed by an explicit availability command at the verified revision. Newer name and invalid option input survive a check.

The clean matched list still measured 313.5 CSS pixels to the first row in all three languages (314 rounded). The automated limit stays at 328px. The reviewed-price disclosure now updates within a persistent polite status region. Browser checks cover its DOM semantics. Physical screen-reader speech remains unverified.
