# Pre-M07 E1 · Owner interactions and table cards

Base [#84](https://github.com/MA-Hosni/ClickMenu/pull/84) at c4c24d2. Both [post-merge checks](https://github.com/MA-Hosni/ClickMenu/actions/runs/50584786724) passed. H4 and the [22 acceptance scenarios](../CONTRACTS.md#acceptance-scenarios) are unchanged. This is a draft for independent acceptance. E2, M07 and deployment remain out of scope.

## What failed

We used the production-mode Windows launcher with a fresh H4 PostgreSQL 17 database, loopback HTTPS and its headed Chrome contexts. A temporary terminal command drove the existing staff page and observed writes. It supplied no native dialog handler. It was removed before commit.

* Creating a fresh table sent one write. Clicking Rotate and Deactivate left the count at one and the active control in place. Delete dish left its editor open. After a full catalog save, clicking the enabled price-review button sent zero review requests. The reproduction used revision 3. The browser regression starts at synthetic revision 7.
* The launcher has no listener for native confirmation. Playwright dismisses these dialogs. Several prior tests explicitly accepted them, hiding the difference between automation and an owner clicking the controls. The launcher also seeds an already reviewed catalog. It does not normally exercise a fresh approval through the UI.
* The SVG was created. Its path was in Playwright's temporary artifacts. The original A4 PDF had two pages. Print CSS hid other content by visibility, retained its layout and forced a 90 mm card with a 60 mm code. The card included management status. There was no screenshot attachment available here.
* Direct discard closed the editor in the reproduction. It never called native confirm. It restores the opening draft or latest publication, which can itself contain earlier edits. The missing-category guard and saving state still apply. Navigation has its own existing draft choices. Done keeps edits in the shared draft. Save changes publishes the entire menu.
* Pausing and resuming changes the ordering preference. A full publication independently clears price approval. The saved revision must be reviewed, and deployment intake must also permit orders. The locked availability-only exception is unchanged.

## Changes

Base UI confirmations cover table replacement, activation, deactivation and deletion, dish and category deletion, price review, destructive reload and dirty sign-out. The browser unload guard remains. Existing settlement, editor navigation and ordering dialogs keep their own protections. No application alert or prompt was found. Direct dish discard now reports completion. Generic labels were removed from the editor and dictionaries. Catalog validation and storage retain tags, and dietary fields, search and table labels are unchanged.

The table client checks revisions on deactivation and deletion. Reactivation uses a conditional rotation from inactive in one database update, so it cannot briefly restore a previous token. The existing recovery request ID remains reusable on response loss. Occupied or stale deactivation now explains the conflict instead of reporting a duplicate label.

## Private downloads

Use `npm run localtest` in a private terminal. Select **Download QR** for SVG or **Download PDF**. The terminal prints each destination in a fresh `ClickMenu-private-…` directory inside the user profile. Paths use random names, exclusive copies and no label or URL. Keep these files private. They survive **stop** so you can inspect them. Delete the files and folder afterward. Regular browsers retain their own download behavior.

The PDF action replaces the table print command. It builds one fixed A4 page locally with a lossless RGB image, browser text shaping and a black QR with at least four modules of white space. No additional runtime package, server request, browser header or management URL is needed. The PDF is image-based. Text is not selectable. Browser print and driver-specific Letter pagination are outside this export path.

## Digital specimens

| Language | File | Rasterized page |
| --- | --- | --- |
| English | [PDF](en.pdf) | [PNG](en.png) |
| French, long names | [PDF](fr.pdf) | [PNG](fr.png) |
| Arabic and Latin | [PDF](ar.pdf) | [PNG](ar.png) |

Poppler reported one 595 × 842 pt page each. ZXing-C++ decoded each 850 px rendering to the corresponding `https://menu.example.invalid/t/sample-…` destination. The first French rendering split words. The revised version wraps around the nearest space and fits long unbroken names by grapheme cluster. No registered capabilities are included.

## Launcher acceptance

The two production-mode sessions used separate builds, databases, storage and pinned browser contexts. The original session used the stock preflight. On this loaded Windows machine, Docker inspection sometimes took longer than the launcher timeout. The follow-up diagnostic session allowed a longer wait for the same checks. Neither that change nor the terminal probe is in the patch. No normal browser was pointed at the temporary certificate.

| Action on disposable data | Observed result |
| --- | --- |
| Add table, download both files, cancel rotation with Escape | Active version 1, customer context available. Cancelling left the table write count at one and restored trigger focus. |
| Rotate, then recover | Active version 2. The previous token returned 404. The new one returned available. Authorized recovery returned the same new URL. |
| Deactivate, reactivate | Inactive version 2 refused the link. Active version 3 accepted the replacement and refused the earlier link. |
| Deactivate, delete QR and regenerate | Deleted version 4 refused the URL. Active version 5 served the regenerated URL. |
| Deactivate an occupied table | The staff page showed the occupancy or stale QR explanation. |
| Competing rotations and stale deactivation | One rotation won, one conflicted. A version 1 deactivation against version 2 conflicted and left the row active. |
| Edit, cancel deletion, discard, reopen | The original name returned. A second edit with Done and Save persisted on reopen. Confirming deletion then reduced the draft from nine dishes to eight. |
| Pause and enable, publish, pause and enable again | The initial reviewed menu resumed. After publication the stored pair was (3, null) and Settings showed Price review required. |
| Escape review, reopen by keyboard, confirm, pause and enable | The pair became (3, 3) and Settings showed New orders enabled. A customer submitted tea through the protected intake flow. The resulting tracking capability still returned the order status after QR rotation. |

PostgreSQL checks read QR status, version and reviewed revision. QR availability checks called the public context handler with the respective tokens. The saved SVG and PDF independently decoded to the same pinned loopback table destination. Files were still present after a clean stop and were then deleted. Both launcher sessions reported clean shutdown. No physical-device, printer or hosted check is claimed.

## Visual comparisons

| Area | Before | After |
| --- | --- | --- |
| Management | [Original](management-before.jpg) | [PDF and SVG](management-after.jpg) |
| Rotation | [Silent cancellation](before.jpg) | [Confirmation](rotate.jpg) |
| Dish actions | [Editor](editor-before.jpg) | [Draft](editor-after.jpg) · [Delete choice](delete.jpg) |
| Price review | [No request](price-before.jpg) | [Revision and choice](price-after.jpg) |
| Guest card | [Technical status](card-before.jpg) | [Customer preview](card-after.jpg) · [Rendered PDF](en.png) |

[English desktop](dialog-en.jpg) · [French dark at 375 px](dialog-fr.jpg) · [Arabic RTL at 320 px with enlarged text](dialog-ar.jpg). Cancel took initial focus in each language. Dialog scroll and client widths matched. The displayed table URLs in the management and card comparisons are synthetic fixtures.

## Validation and limits

* The [initial PR run](https://github.com/MA-Hosni/ClickMenu/actions/runs/50843651322) passed quality and postgres-integration. CI runs TypeScript, ESLint, unit tests, production build with private source-map check and the six disposable PostgreSQL suites. Both interactive builds also checked static assets for source maps. Local TypeScript passed. Local lint found two unused imports which were removed. The initial 595 unit cases passed locally. After adding a stale-version regression, all 31 table cases passed locally.
* Full local Chrome checkout ran all 464 cases. 462 passed. A two-tab customer cart test reported 5 instead of 6 after simultaneous increases. The new admin test matched both the closing dialog button and its identically named opener. It now waits for dialog removal before checking focus. Both cases then passed three isolated repeats each. The full suite was not repeated after that adjustment.
* Earlier attempts encountered resource contention, missing Playwright browsers and the same closing-dialog selector race in the rotation test. After installation and the selector correction, 86 of 90 workflows passed in the three-engine run. Both E1 workflows passed in Chromium, Firefox and WebKit. Firefox exceeded 45 seconds on two-phone ordering. On WebKit, three Scenario 6 stages still showed a dialog after Order something else. A focused run with default limits passed 8/10, with Firefox timing out again and WebKit still showing the pending dialog. A separate diagnostic with a 120-second overall test limit passed all four remaining engine/case combinations. Assertions were unchanged. The longer limit was not committed. Treat the customer-flow instability as unresolved. No storefront behavior was changed.
* CodeRabbit reported that draft review was skipped. No review findings were available. Independent acceptance should repeat the cart and Scenario 6 checks as well as the owner-reported actions on the second Windows computer. Keep M07, E2 and rollout on hold.

## Release correction

Synced #86 from main. Generic PATCH cannot activate credentials, even when a label accompanies the change. Deactivation checks the positive version and active state under the table lock. Deletion checks version and inactive state in the update. The only reactivation path conditionally rotates the credential. Regression tests cover missing and stale versions, replay and rejection of the previous token.

583 unit tests passed. The updated schema and ownership suite passed on PostgreSQL 17 and again with the PostgreSQL 18 runner in a separate checkout. The 15 focused customer cases passed before synchronization changes, so the previous resource-dependent failure was not consistently reproducible. The two-phone test now brings the owner forward and waits for dismissal before opening another cart. Scenario 6 waits for the receipt before continuing. The complete 90 workflows passed across Chromium, Firefox and WebKit with the original limits. No storefront logic or timeout changes.
