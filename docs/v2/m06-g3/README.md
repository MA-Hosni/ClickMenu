# M06-G3 · Integrated acceptance review

[Acceptance inventory](ACCEPTANCE.md) · [Four reproducible defects](FINDINGS.md) · [Owner verification](MANUAL_CHECKS.md) · [G2 comparison](../m06-g2/README.md)

**Hold final acceptance.** The normal service and dining views retain their hierarchy across languages. The main outstanding risk is at the intersection of localized text size and fixed positioning. A customer can encounter price text over the cart label and a dashboard link under that same button. The homepage needs independent reflow and image failure treatment. No production changes here.

All local thumbnails open fresh synthetic captures. External phase folders below are historical comparisons. The examples use independent restaurant fixtures. Amounts from different fixtures should never be reconciled as one visit.

## 1 · Homepage and discovery

English, French, Arabic from left to right. At 320px the restaurant mark, menu action and opening photo stay together. At 768px the split layout already exposes search. The large food crop, coffee inset and short copy make the primary destination clear. The desktop air around the type carries the identity well. Keep the restrained color and the contrast between the customer serif and service type. Check long captions separately.

**320px**

[<img src="home-en320.jpg" width="195" alt="home en320">](home-en320.jpg) [<img src="home-fr320.jpg" width="195" alt="home fr320">](home-fr320.jpg) [<img src="home-ar320.jpg" width="195" alt="home ar320">](home-ar320.jpg)

**375px**

[<img src="home-en375.jpg" width="195" alt="home en375">](home-en375.jpg) [<img src="home-fr375.jpg" width="195" alt="home fr375">](home-fr375.jpg) [<img src="home-ar375.jpg" width="195" alt="home ar375">](home-ar375.jpg)

**768px**

[<img src="home-en768.jpg" width="298" alt="home en768">](home-en768.jpg) [<img src="home-fr768.jpg" width="298" alt="home fr768">](home-fr768.jpg) [<img src="home-ar768.jpg" width="298" alt="home ar768">](home-ar768.jpg)

**1440px**

[<img src="home-en1440.jpg" width="298" alt="home en1440">](home-en1440.jpg) [<img src="home-fr1440.jpg" width="298" alt="home fr1440">](home-fr1440.jpg) [<img src="home-ar1440.jpg" width="298" alt="home ar1440">](home-ar1440.jpg)

## 2 · Customer menu

First dish and rounded action remain visible without scrolling at 375px. Arabic uses slightly more vertical space without reducing the image or colliding with money. [F1 comparison](../m06-f1/README.md).

[<img src="menu-en375.jpg" width="195" alt="menu en375">](menu-en375.jpg) [<img src="menu-fr375.jpg" width="195" alt="menu fr375">](menu-fr375.jpg) [<img src="menu-ar375.jpg" width="195" alt="menu ar375">](menu-ar375.jpg)

## 3 · Product and cart

Long sheet content scrolls independently. Retain the contrast between the product photo and the quieter line-by-line checkout review. [Earlier cart variants](../m06-f2/README.md).

[<img src="options-ar320.jpg" width="195" alt="options ar320">](options-ar320.jpg) [<img src="checkout-en375.jpg" width="195" alt="checkout en375">](checkout-en375.jpg) [<img src="cart-en375.jpg" width="195" alt="cart en375">](cart-en375.jpg)

## 4 · Checkout and tracking

The frozen attempt has a specific retry and privacy reminder. The enlarged French tracking view wraps even inside the heading. Vertical scrolling is necessary. [Tracking controls](../m06-g2/README.md).

[<img src="uncertain.jpg" width="195" alt="uncertain">](uncertain.jpg) [<img src="track-large-fr.jpg" width="195" alt="track large fr">](track-large-fr.jpg)

## 5 · Bill request and payment acknowledgement

One keyboard request leaves accepted and pending separate. The second fixture shows the separate paid state. Close is primary, restart deliberate. [F4 history](../m06-f4/README.md).

[<img src="requested.jpg" width="195" alt="requested">](requested.jpg) [<img src="paid.jpg" width="195" alt="paid">](paid.jpg)

## 6 · Staff navigation

Login failure retains a labeled field. The landscape handoff returns focus to the Arabic table. The bottom destinations consume meaningful height in landscape, so verify with physical insets. [Collapsed rail and workspace transitions](../m06-e5/README.md).

[<img src="login.jpg" width="195" alt="login">](login.jpg) [<img src="rotated.jpg" width="440" alt="rotated">](rotated.jpg)

## 7 · Tables and QR management

Request text and the amber surface identify the urgent table. Available rows remain quiet. [Historical management](../m06-d/manage.jpg) · [Historical QR layout](../m06-d/qr.jpg). No fresh readable QR published.

[<img src="service.jpg" width="195" alt="service">](service.jpg) [<img src="reconciled.jpg" width="195" alt="reconciled">](reconciled.jpg)

## 8 · Orders

The table leads, totals line up and confirmation is visually stronger than rejection. Retain the compact workspace over a large dashboard header. French keyboard focus and Arabic desktop density below.

[<img src="queue.jpg" width="195" alt="queue">](queue.jpg) [<img src="orders-ar1440.jpg" width="565" alt="orders ar1440">](orders-ar1440.jpg)

## 9 · Settlement

Keep the quiet receipt body, strong whole-session amount and safe initial focus in the nested confirmation. Escape returns through the sheet to the table. No collection through these screenshot steps.

[<img src="review.jpg" width="195" alt="review">](review.jpg) [<img src="confirm.jpg" width="195" alt="confirm">](confirm.jpg)

## 10 · Menu management

Immediate availability, edit and publication remain visually distinct. [Historical categories and upload recovery](../m06-e2/README.md).

[<img src="catalog-en375.jpg" width="195" alt="catalog en375">](catalog-en375.jpg) [<img src="editor-ar320.jpg" width="195" alt="editor ar320">](editor-ar320.jpg)

## 11 · Financial History

Read-only left-edge Arabic receipt retains the paid outcome and collection difference without offering collection. [Historical date filters and large totals](../m06-e3/README.md).

[<img src="collection.jpg" width="390" alt="collection">](collection.jpg)

## 12 · Restaurant Settings

The live switch has a separate region above publication fields. Retain that distinction. [Earlier rate-limit and reconciliation states](../m06-e4/README.md).

[<img src="settings-fr768.jpg" width="390" alt="settings fr768">](settings-fr768.jpg)

## 13 · Accessibility

Single composite focus and genuine Chrome page zoom in isolated profiles. At 400% the CTA falls below the initial fold, reachable by keyboard. Viewport and pixel metrics are in the inventory.

[<img src="search-focus.jpg" width="195" alt="search focus">](search-focus.jpg) [<img src="chromium1.jpg" width="243" alt="chromium1">](chromium1.jpg) [<img src="chromium2.jpg" width="243" alt="chromium2">](chromium2.jpg) [<img src="chromium4.jpg" width="243" alt="chromium4">](chromium4.jpg)

## 14 · Arabic RTL

Firefox and WebKit samples, then English, French and Arabic active navigation at the page end. Compare the tall Arabic text with the cart in section 16. A short gap and an actual overlap have different consequences.

[<img src="firefox1.jpg" width="161" alt="firefox1">](firefox1.jpg) [<img src="webkit1.jpg" width="161" alt="webkit1">](webkit1.jpg) [<img src="rounds-en375.jpg" width="161" alt="rounds en375">](rounds-en375.jpg) [<img src="rounds-fr375.jpg" width="161" alt="rounds fr375">](rounds-fr375.jpg) [<img src="rounds-ar375.jpg" width="161" alt="rounds ar375">](rounds-ar375.jpg)

## 15 · Failure and recovery

The warning preserves the last valid queue. Single and multiple rounds produced byte-identical controls at maximum scroll. Only the twelve-round samples are shown. [Historical held request](../m06-g1/loading.jpg) · [unavailable](../m06-g1/unavailable.jpg).

[<img src="stale.jpg" width="195" alt="stale">](stale.jpg) [<img src="empty-en375.jpg" width="195" alt="empty en375">](empty-en375.jpg)

[<img src="empty-ar320.jpg" width="195" alt="empty ar320">](empty-ar320.jpg) [<img src="rounds-ar320.jpg" width="195" alt="rounds ar320">](rounds-ar320.jpg)

## 16 · Remaining defects

French 320 at 1× and 2×, Arabic 320 at 2×. See [measurements and proposed tests](FINDINGS.md). The button can intercept the center of the link. The enlarged Arabic amount meets the label.

[<img src="cart-fr1.jpg" width="195" alt="cart fr1">](cart-fr1.jpg) [<img src="cart-fr2.jpg" width="195" alt="cart fr2">](cart-fr2.jpg) [<img src="cart-ar320.jpg" width="195" alt="cart ar320">](cart-ar320.jpg)

Long identities, enlarged RTL and the missing toast image reveal separate homepage defects.

[<img src="long-en.jpg" width="165" alt="long en">](long-en.jpg) [<img src="long-fr.jpg" width="165" alt="long fr">](long-fr.jpg) [<img src="long-ar.jpg" width="165" alt="long ar">](long-ar.jpg) [<img src="scaled.jpg" width="165" alt="scaled">](scaled.jpg) [<img src="missing.jpg" width="165" alt="missing">](missing.jpg)

## Reproduction

Use installed dependencies and local Chrome. From the repository root select one mode per process. For example, run the journey in PowerShell with the following commands.

```powershell
$env:CLICKMENU_G3 = "journey"
try { npm run test:browser:checkout } finally { Remove-Item Env:CLICKMENU_G3 }
```

On Linux use `CLICKMENU_G3=journey npm run test:browser:checkout`. Substitute the variable and value for the desired audit. The runner prints the absolute **Audit screenshots** directory before Playwright starts. Open that folder in an image viewer after exit. Each capture run gets a fresh ignored `audit-captures/<mode>-<suffix>/` folder at the repository root. A failed run may contain partial results. Check the exit status before using them.

| Setting | Persistent JPEG folder prefix |
|---|---|
| CLICKMENU_G1_AUDIT=1 | g1- |
| CLICKMENU_G2=before, after or matrix | g2-before-, g2-after- or g2-matrix- |
| CLICKMENU_G3=journey, display or matrix | g3-journey-, g3-display- or g3-matrix- |
| CLICKMENU_G4=after | g4-after- |
| Default suite or G2, G3 or G4 check | None |

Only requested JPEGs persist. Playwright results, traces, browser profiles and the fixture workspace remain temporary. Remove individual local capture folders when finished. The original galleries reflect their historical commits. Current reruns leave all published G1–G4 images untouched. To publish new evidence, inspect the synthetic images for privacy and readability, copy only selected files under new names to the appropriate evidence directory, link them with their fixture and measurements, and review the staged diff.

| CLICKMENU_G3 value | Purpose |
|---|---|
| journey | Hero, fallback, footer geometry, bill, paid, staff, queue and collection. Report arrays use CSS pixels. |
| display | Disposable Chrome page zoom profiles and installed Playwright Firefox/WebKit. Requires those browser binaries. |
| matrix | Run the integrated audit with repository fonts and local hero images. Retain all matrix captures locally. |
| check | Run all G2 assertions with the same assets. The historical G3 result was 26/27. G4 corrected the French footer and passed 27/27. |

[Harness](../../../tests/browser/acceptance.mjs) · [Matrix](../../../tests/browser/integrated-quality.mjs) · [G2 assertions](../../../tests/browser/quality-regressions.mjs). The routine run has no audit flag. It adds an Arabic homepage keyboard smoke test. For the original comparison use CLICKMENU_G2=check and separately CLICKMENU_G2=matrix.
