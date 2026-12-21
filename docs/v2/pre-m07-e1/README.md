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
