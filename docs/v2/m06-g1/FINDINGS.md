# M06-G1 · Findings

[Gallery and reproduction command](README.md) · [Test entry points](../../../tests/browser/integrated-quality.mjs)

All eight observations reproduced in isolated Chrome against 3c6e712. All are open. No production code was modified. P0 covers financial, privacy, authorization or critical service failures. P1 covers blocked or materially misleading essential workflows. Neither was established. P2 covers significant accessibility, responsive or localization problems. P3 covers smaller usability and consistency problems. WCAG references are review targets, not certification. Proposed tests belong with any later approved correction.

## G1-01 · P2 · A restaurant name can widen every menu screen

**Where.** /menu and /t/[token], [RestaurantFooter](../../../components/customer/restaurant/RestaurantFooter.tsx#L20). EN, FR, AR at 320 × 720.

**Reproduce.** Run deep identity with the [valid mixed-script catalog name](../../../tests/browser/discovery-catalog.ts#L113). Wait for fonts. Compare document scroll width to inner width, then go to the bottom. The footer’s inline brand never wraps. Its 320px box needs 479px in [English](identity-en.jpg) and [French](identity-fr.jpg) and 502px in [Arabic](identity-ar.jpg). Compare [short Arabic name](end-ar.jpg).

**Impact and expected result.** The page can pan sideways and the restaurant identity runs offscreen. Only the category strip should scroll horizontally. Reflow target 1.4.10.

**Smallest correction and test.** Bound the brand link, allow the name to shrink and wrap, retain the mark. Assert no document excess and a fully contained link for mixed and long unbroken names. Do not mask overflow on the page.

## G1-02 · P2 · Active tracking loses reflow with larger text

**Where.** /track/[orderId], [CustomerOrderTracking header and summary](../../../components/customer/ordering/CustomerOrderTracking.tsx#L168). EN, FR, AR at 320 × 720.

**Reproduce.** In deep active tracking open the synthetic preparing order, then set the document root to 200% (16 to 32px). Compare [EN](track-en.jpg) → [408px](track-large-en.jpg), [FR](track-fr.jpg) → [431px](track-large-fr.jpg), [AR](track-ar.jpg) → [334px](track-large-ar.jpg). All start at 320. Header links crowd the unwrapped brand, the French heading exceeds its column and the reference/status row has insufficient space.

**Impact and expected result.** A customer following a ticket must pan to read it. Enlarging text should retain the heading, reference, progress and return route within the viewport. Targets 1.4.4 and 1.4.10. This combined stress case does not establish failure at native zoom alone.

**Smallest correction and test.** Let the header and reference row wrap or stack, permit breaks on the heading and identifier where necessary. Verify width and individual bounding boxes in all locales at both sizes without cutting or changing the reference.

## G1-03 · P2 · Search prompt is too faint

**Where.** /menu and /t/[token], [MenuSearch](../../../components/customer/menu/MenuSearch.tsx#L26), [Input](../../../components/ui/input.tsx#L10). EN at 375 × 820 measured, same treatment visible in [French](menu-fr375.jpg) and [Arabic](menu-ar375.jpg).

**Reproduce.** In contrast and state leave the query empty. Inspect [the visible prompt](menu-en375.jpg) with getComputedStyle on ::placeholder. The 16px hint uses oklab(0.279392 -0.0140228 0.0161366 / 0.5) over #eeeee5. The high contrast probe composites this in canvas to RGB 137,140,131. Relative luminance gives **2.93:1**.

**Impact and expected result.** The programmatic label does not help a sighted guest who cannot read the only search instruction. Normal text needs 4.5:1 under 1.4.3.

**Smallest correction and test.** Use the existing opaque secondary text color locally (#666b5f gives 4.69:1). Assert composited contrast with empty input before and during focus.

## G1-04 · P2 · Hours appear in opposite directions in one menu

**Where.** /t/[token], [MenuSection](../../../components/customer/menu/MenuSection.tsx#L133) and [RestaurantInfo](../../../components/customer/restaurant/RestaurantInfo.tsx#L88). AR 375 × 820.

**Reproduce.** Read the [menu hours](menu-ar375.jpg) then reach [restaurant information](end-ar.jpg) with the same 08:00 – 22:00 data. The top isolates the range LTR. The lower range inherits RTL and places 22:00 on the left instead of 08:00. [English control](end-en.jpg).

**Impact and expected result.** Customers encounter two visual conventions for the same operating window. Keep the numeric sequence consistent. Reading sequence review under 1.3.2, no evidence of incorrect stored times.

**Smallest correction and test.** Reuse the same isolated inline treatment for numeric hours while retaining Arabic prose direction. Compare the x positions of opening and closing numerals at both sites in RTL and LTR.

## G1-05 · P2 · A mixed address reorders the phone prefix

**Where.** /menu and /t/[token], [RestaurantInfo address](../../../components/customer/restaurant/RestaurantInfo.tsx#L75), EN and FR 320 × 720.

**Reproduce.** In deep identity use the synthetic address ending in Arabic text followed by a separator and +216 00 000 000. Scroll to Find us in [English](identity-en.jpg) or [French](identity-fr.jpg). The first line visually groups the prefix as “00 216+” and the remaining groups wrap below. This uses free text, not a separate telephone field.

**Impact and expected result.** Reading or transcribing the phone number can yield the wrong sequence. Preserve the digit groups and leading plus sign in their original order. Review under 1.3.2.

**Smallest correction and test.** Isolate clearly identifiable international phone runs LTR in displayed mixed prose without rewriting stored text or treating arbitrary numbers as phones. Verify visual group order and exact copied text across scripts, including ordinary addresses with no number.

## G1-06 · P3 · Two keyboard outlines for one search field

**Where.** /t/[token], [MenuSearch](../../../components/customer/menu/MenuSearch.tsx#L26) and [shared focus style](../../../app/globals.css#L403). EN 375 × 820.

**Reproduce.** Tab out of search to the dietary control, then Shift+Tab. [Two rings](search-focus.jpg) frame the input and its surrounding label simultaneously.

**Impact and expected result.** The extra outline suggests nested controls and takes space beside the filter. Focus remains visible. This is a refinement, not a 2.4.7 failure.

**Smallest correction and test.** Keep one clear indicator on the whole field, with a local exception only if the outer indicator is reliably present. Check reverse tabbing and forced colors before changing global rules.

## G1-07 · P3 · Retry removes the focused element

**Where.** /admin/tables, [ServiceGrid error branch](../../../components/admin/tables/ServiceGrid.tsx#L90), EN 375 × 820.

**Reproduce.** Hold overview reads in [loading](loading.jpg), return 503, focus [Retry](unavailable.jpg), permit the next read, press Enter and wait for [nine tables](tables-en375.jpg). The deep loading failure recovery probe logs RETRY BODY followed by NEXT true. Focus drops to the document when the alert unmounts. One Tab reaches the first table.

**Impact and expected result.** A keyboard user briefly loses their location. The path is recoverable. Check continuity under 2.4.3 and status feedback under 4.1.3, without inferring screen reader output.

**Smallest correction and test.** After user-initiated recovery, focus the restored heading or first card if focus was still on Retry. Verify no focus theft after moving elsewhere or during background refresh.

## G1-08 · P3 · Enlarged history header breaks a table name mid-word

**Where.** /admin/history, [Detail](../../../components/admin/history/Detail.tsx#L36), Arabic UI with a long Latin table label at 320 × 720.

**Reproduce.** Open the seventh history record with Enter, compare [normal](large-ar320.jpg) to [200% text](history-zoom.jpg). The 28dvh scrollable header reserves 5rem on one side. “Grande” breaks into “Grand” and “e” and only part of the next word fits before the divider.

**Impact and expected result.** Reading the table identity requires a separate scroll. The amount remains intact. No evidence of permanent loss. Review for 1.4.4 usability.

**Smallest correction and test.** Let the label use the full width below Close when space runs out. Retain the reachable close control and scrollable receipt. Check the first word stays intact at 320px with 32px root text and that the last receipt line remains reachable.

## Recommended order for independent assessment

Prioritize G1-02 and G1-01 for reading access. Address G1-03 locally. Review G1-04 and G1-05 with an Arabic reader using the paired screenshots. Consider G1-06 through G1-08 separately. Preserve the existing grid density, money formatting, hospitality typography and action hierarchy. These are recommendations only.
