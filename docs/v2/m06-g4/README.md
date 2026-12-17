# M06-G4 · Customer cart, footer and homepage

The [G3 audit](../m06-g3/FINDINGS.md) was independently accepted and merged in #71. All four P2 corrections were independently accepted. The capture lifecycle follow-up on [PR #72](https://github.com/MA-Hosni/ClickMenu/pull/72) awaits re-review. S9, S10 and M06 remain open.

## Results

Measurements use CSS pixels, in English / French / Arabic order. Before captures come from G3 or the same synthetic browser fixtures at 3a30e9c. Open a thumbnail for the full viewport.

| Finding | Baseline | Corrected | Verification |
|---|---|---|---|
| G3-01 · obstruction | 4 / 5 / 4 of eight each. French 320 link gaps −7.52 and −52.16 | 0 / 0 / 0. French gaps 73.48 and 146.84. Minimum credit gap 25.55 | Maximum scroll, top/center/bottom hit tests, keyboard outline and single activation |
| G3-02 · label | 0 / 0 / 0 at 320 doubled. Label/amount intersections 4 / 0 / 3 | 163 / 163 / 163 at 320 doubled. Normal 112 / 111 / 111. No intersections | Rendered text ranges, exact amount, accessible action and cart opening |
| G3-03 · homepage width at 320 | Mixed name 468 / 468 / 422. Short name doubled 448 / 448 / 402 | 320 / 320 / 320 for both | Text, photos, captions, CTA containment and hit testing |
| G3-04 · image description | Zero line height. EN and FR wrapped lines share a vertical position | 19.5 normal and 39 doubled in all languages | Accessible image names and line geometry. EN line tops 440.44 and 459.94, FR 421.66 and 441.16, Arabic fits one line |
| Real-asset G2 | [26/27](../m06-g3/ACCEPTANCE.md) | 27/27 | French 320 footer assertion retained |

## Fixed actions and final content

| State | Before | After |
|---|---|---|
| French 320 | [<img src="../m06-g3/cart-fr1.jpg" width="210" alt="French 320 before">](../m06-g3/cart-fr1.jpg) | [<img src="after-fr1.jpg" width="210" alt="French 320 after">](after-fr1.jpg) |
| French 320 doubled | [<img src="../m06-g3/cart-fr2.jpg" width="210" alt="French 320 doubled before">](../m06-g3/cart-fr2.jpg) | [<img src="after-fr2.jpg" width="210" alt="French 320 doubled after">](after-fr2.jpg) |
| English 320 doubled | [<img src="before-en2.jpg" width="210" alt="English 320 doubled before">](before-en2.jpg) | [<img src="after-en2.jpg" width="210" alt="English 320 doubled after">](after-en2.jpg) |
| Arabic 320 doubled | [<img src="../m06-g3/cart-ar320.jpg" width="210" alt="Arabic 320 doubled before">](../m06-g3/cart-ar320.jpg) | [<img src="after-ar2.jpg" width="210" alt="Arabic 320 doubled after">](after-ar2.jpg) |
| 99 items · 1,831.500 TND | [<img src="before-large.jpg" width="210" alt="99 items · 1,831.500 TND before">](before-large.jpg) | [<img src="after-large.jpg" width="210" alt="99 items · 1,831.500 TND after">](after-large.jpg) |
| Add feedback | [<img src="before-notice.jpg" width="210" alt="Add feedback before">](before-notice.jpg) | [<img src="after-notice.jpg" width="210" alt="Add feedback after">](after-notice.jpg) |
| Empty footer · focus differs | [<img src="../m06-g3/empty-en375.jpg" width="210" alt="Empty footer · focus differs before">](../m06-g3/empty-en375.jpg) | [<img src="after-empty.jpg" width="210" alt="Empty footer · focus differs after">](after-empty.jpg) |
| Active rounds | [<img src="../m06-g3/rounds-ar320.jpg" width="210" alt="Active rounds before">](../m06-g3/rounds-ar320.jpg) | [<img src="after-rounds.jpg" width="210" alt="Active rounds after">](after-rounds.jpg) |

A fixed bar contributes no height in document flow. A scoped ResizeObserver shares its measured height with the footer and notification through CSS. Both use the same bottom offset including safe area. Removing the control releases the reservation. The doubled-text notice cleared the bar by 24px. The original live region and timing remain.

The first pass left just 109px for the French label, split *commande* and produced a 214px action. Capping spacing and badge padding while keeping the text scale gave the label 163px. At 320 the regular one-item action is 57px high and the enlarged action measures 129 / 159 / 129. The total takes a separate row when needed. At 99 × 18.500 the original 4 / 0 / 4 intersections fell to zero. The formatter still supplies the locale-specific separators.

## Restaurant identity and photography

| State | Before | After |
|---|---|---|
| English · mixed name | [<img src="../m06-g3/long-en.jpg" width="210" alt="English · mixed name before">](../m06-g3/long-en.jpg) | [<img src="after-identityen320-1.jpg" width="210" alt="English · mixed name after">](after-identityen320-1.jpg) |
| French · mixed name | [<img src="../m06-g3/long-fr.jpg" width="210" alt="French · mixed name before">](../m06-g3/long-fr.jpg) | [<img src="after-identityfr320-1.jpg" width="210" alt="French · mixed name after">](after-identityfr320-1.jpg) |
| Arabic · mixed name | [<img src="../m06-g3/long-ar.jpg" width="210" alt="Arabic · mixed name before">](../m06-g3/long-ar.jpg) | [<img src="after-identityar320-1.jpg" width="210" alt="Arabic · mixed name after">](after-identityar320-1.jpg) |
| French name | [<img src="before-frenchfr320-1.jpg" width="210" alt="French name before">](before-frenchfr320-1.jpg) | [<img src="after-frenchfr320-1.jpg" width="210" alt="French name after">](after-frenchfr320-1.jpg) |
| Arabic name | [<img src="before-arabicar320-1.jpg" width="210" alt="Arabic name before">](before-arabicar320-1.jpg) | [<img src="after-arabicar320-1.jpg" width="210" alt="Arabic name after">](after-arabicar320-1.jpg) |
| Arabic enlarged | [<img src="../m06-g3/scaled.jpg" width="210" alt="Arabic enlarged before">](../m06-g3/scaled.jpg) | [<img src="after-homear320-2.jpg" width="210" alt="Arabic enlarged after">](after-homear320-2.jpg) |
| Arabic 375 | [<img src="../m06-g3/home-ar375.jpg" width="210" alt="Arabic 375 before">](../m06-g3/home-ar375.jpg) | [<img src="after-homear375-1.jpg" width="210" alt="Arabic 375 after">](after-homear375-1.jpg) |
| Primary unavailable | [<img src="../m06-g3/missing.jpg" width="210" alt="Primary unavailable before">](../m06-g3/missing.jpg) | [<img src="after-toasten1.jpg" width="210" alt="Primary unavailable after">](after-toasten1.jpg) |
| Coffee unavailable | [<img src="before-coffeeen1.jpg" width="210" alt="Coffee unavailable before">](before-coffeeen1.jpg) | [<img src="after-coffeeen1.jpg" width="210" alt="Coffee unavailable after">](after-coffeeen1.jpg) |
| Both unavailable | [<img src="before-bothen1.jpg" width="210" alt="Both unavailable before">](before-bothen1.jpg) | [<img src="after-bothen1.jpg" width="210" alt="Both unavailable after">](after-bothen1.jpg) |

| Enlarged composition | Coffee alternative | Both alternatives | RTL fallback |
|---|---|---|---|
| [<img src="after-scaled-art.jpg" width="210" alt="scaled-art">](after-scaled-art.jpg) | [<img src="after-coffee-detail.jpg" width="210" alt="coffee-detail">](after-coffee-detail.jpg) | [<img src="after-both-detail.jpg" width="210" alt="both-detail">](after-both-detail.jpg) | [<img src="after-fallback-rtl.jpg" width="210" alt="fallback-rtl">](after-fallback-rtl.jpg) |

The first fallback pass separated text lines but left the coffee description over the main photo footprint. Moving that alternative into flow provides a dedicated reading area. Logical indentation mirrors the composition. Narrow photo tracks let the captions wrap and the inset move below. The [375 English](../m06-g3/home-en375.jpg), [768 tablet](../m06-g3/home-en768.jpg) and [1440 desktop](../m06-g3/home-en1440.jpg) rerenders matched the original JPEG hashes, so each control is linked once.

**Separate semantic observation.** An allowed empty tagline still produces an empty h1. Consider using the existing restaurant name as the heading when the tagline is blank, subject to approval. No marketing copy or content contract changed.

## Display and reproduction

Chrome profile zoom with visual viewport scale 1 gave [100%](../m06-g3/chromium1.jpg) at 1280×940, 200% at 640×470 ([before](../m06-g3/chromium2.jpg), [after](chromium2.jpg)) and [400%](../m06-g3/chromium4.jpg) at 320×235. Device pixel ratios were 1, 2 and 4. The 100% and 400% images matched the originals. Firefox and WebKit checks used 375×820 emulation.

Run `npm run test:browser:checkout` with one environment setting at a time. [Resilience tests](../../../tests/browser/resilience.mjs) use the local DM Sans and editorial fonts, decoded photos and synthetic catalogs.

- The default suite includes representative G4 checks and the real-asset G2 footer regression. `CLICKMENU_G4=check` runs 19 focused tests. `CLICKMENU_G4=after` saves corrected JPEGs to a fresh ignored `audit-captures/g4-after-<suffix>/` folder. The runner prints its absolute path. The 200% Chrome rerun now stays with the other G3 display images. See [rerun and publication instructions](../m06-g3/README.md#reproduction).
- Phone pairs are 320×720, 375×820, 390×844 and 430×900 at normal and doubled CSS root text. These are separate from Chrome zoom. The home matrix adds 768, 1024, 1280 and 1440 plus doubled 768. Five identities across three languages give 195 successful-image cases plus 18 failure cases.
- `CLICKMENU_G2=check` and `CLICKMENU_G3=check` each passed 27 checks. G3 modes `journey`, `display` and `matrix` passed 23, 3 and 55 respectively. Across 119 integrated samples no document exceeded its viewport. At 375 the first menu item/action began at 288/404 in EN and FR and 298/414 in AR. First ticket/action measured 234/461 in EN and FR and 234/462 in AR.
- Initial probes failed 12/12 on main. The first pass passed 8/12. Expanded runs passed 17/17, 18/18 and 19/19. Review the French footer and enlarged Arabic amount, switch languages, remove the last item and check both photo failures.

Browser fixtures and disposable database tests provide separate evidence. A continuous two-browser database journey, physical safe areas and keyboards, speech, native sharing, printing and native-language review remain [manual or outstanding](../m06-g3/MANUAL_CHECKS.md). M07 release gates remain unchanged.

## Independent review · screenshot retention

At aad0649 a disposable export reproduced [the review finding](https://github.com/MA-Hosni/ClickMenu/pull/72#discussion_r4955412413). Journey and matrix produced no surviving screenshots. Display retained only chromium2.jpg in the G4 gallery, and G4 after wrote directly there too. Playwright removed the other captures with the temporary results.

The [runner](../../../tests/browser/run-checkout.mjs) now creates a separate ignored directory for each explicit capture run. Post-exit checks found 35 journey, 119 matrix, five display and 22 G4 after JPEGs. Repeating display produced five files in a different directory and preserved the first set. Temporary results were removed. These are local rerun counts, independent of the curated gallery above.
