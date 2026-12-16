# Integrated findings at 0042f83

Four confirmed P2 usability defects. No observed P0 integrity or P1 workflow loss in these samples. A passing probe means the measurements were collected. All four remain open. No application patch in this audit.

Use [journey mode](README.md#reproduction) in desktop Chrome, synthetic discovery catalog, default zoom, 16px root unless marked 2× (32px). Coordinates are CSS pixels. The isolated route /browser-test/discovery mounts the registered table experience for /t/[token]. No real credentials are required.

## G3-01 · P2 · Fixed cart intercepts the footer link

[French normal](cart-fr1.jpg) · [French doubled](cart-fr2.jpg) · [Arabic doubled](cart-ar320.jpg) · [English control](cart-en375.jpg)

[RestaurantPage lines 125–138](../../../components/customer/restaurant/RestaurantPage.tsx#L125) places the fixed action independently of [RestaurantFooter lines 17–38](../../../components/customer/restaurant/RestaurantFooter.tsx#L17). Select the third dish once in cart mode, wait for add feedback to clear, Tab from the brand to the owner link and scroll to the absolute end. The complete target and focus ring should be above the action. At 320×720 FR the normal link spans y602.52–646.52 and the bar starts at 639. At 2× the link spans 485.16–573.16 and the bar starts at 521. Hit testing at 50% and 90% of link height misses the link in the latter case. The operator can accidentally open the cart. Enter still produces one intercepted link activation. This is partial obstruction, insufficient to claim complete keyboard loss.

13 of 24 cart samples overlap. FR 2× loses the center at all four widths. The 12 enlarged samples lose the lower edge across EN, FR and AR. The same French normal failure occurs with the G2 mixed-name fixture at [quality-regressions.mjs:190](../../../tests/browser/quality-regressions.mjs#L190) when supplied the real assets. The 48 active navigation samples retain positive clearance, sometimes only 1.02px. The branding credit below the action is covered in populated states.

Reserve the measured fixed region, inset and focus offset below the footer while present. Avoid a single assumed line height. Recheck after G3-02. Promote the maximum-scroll test with fonts, all link edges, pointer hit and keyboard focus into routine validation. Check WCAG 2.4.7 and 2.4.11 on devices.

## G3-02 · P2 · Enlarged cart label collides with its price

[Arabic at 320](cart-ar320.jpg) · [French at 320](cart-fr2.jpg). Same table steps at 2×. [RestaurantPage lines 131–135](../../../components/customer/restaurant/RestaurantPage.tsx#L131) combines a shrinkable label with a fixed money span, quantity and arrow. At 320px the label has zero client width in all three locales. Its text still occupies 64/136/55px EN/FR/AR. DOM Range text rectangles intersect the 6.500 TND equivalent at EN 320/375/390/430 and AR 320/375/390. French stacks words around the figure without intersecting its text rectangles. Document excess remains zero, so a page-width assertion misses the problem. The action should communicate quantity, purpose and total without having to disentangle overlapping text. No change to the underlying price was observed.

Allow the label its intrinsic width and move the amount to its own line when necessary. Preserve isolated money and the whole button target. Assert nonintersecting glyph ranges, positive label width and footer clearance with a larger valid amount. WCAG 1.4.4 and 1.4.10.

## G3-03 · P2 · Homepage spills sideways

[EN](long-en.jpg) · [FR](long-fr.jpg) · [AR](long-ar.jpg) · [AR 2×](scaled.jpg). On / at 320×720 load identity mode with a permitted mixed restaurant name and empty tagline. The mobile caption in [RestaurantHero lines 91–102](../../../components/customer/restaurant/RestaurantHero.tsx#L91) stays on one line beside substantial inline padding. Document width becomes 468/468/422 EN/FR/AR. The RTL initial view loses part of the CTA and brand. Repeat with normal Café Olive, translated tagline and both photos loaded at 2×. Widths are 448/448/402. The short normal controls are 320. Users should be able to read the composition and action without panning. This is a separate homepage path from the repaired menu footer.

Allow the caption to flow below the inset image at constrained widths, permit wrapping, and size the image stack to its grid track. Verify the RTL inset and intrinsic image width independently. Assert document and child bounds and CTA access with both fixtures. WCAG 1.4.10 and 1.4.4.

## G3-04 · P2 · Unavailable hero image overprints its description

[English 404](missing.jpg). Serve / at 320×720 with the normal tagline and return 404 only for toast.jpg. [RestaurantHero line 70](../../../components/customer/restaurant/RestaurantHero.tsx#L70) supplies zero line height to the [DishPhoto fallback](../../../components/customer/shared/DishPhoto.tsx#L33). Two English text fragments occupy the same y525.94 and French fragments y507.16, each 17px tall. Arabic had one fragment with zero computed line height. The visible English and French alternative becomes illegible even though the image retains an accessible name. Restore normal line height locally on fallback text and keep the inset clear. Assert distinct line boxes and unchanged accessible image name on failure.

## Review judgment

An allowed blank tagline leaves the homepage h1 empty ([catalog validation](../../../features/catalog/catalog-validation.ts#L158), [hero](../../../components/customer/restaurant/RestaurantHero.tsx#L16)). The brand and menu link remain. Ask whether a localized default heading should be used before changing editorial behavior. Treat this as a semantic review item. No confirmed translation error from the mixed synthetic content.
