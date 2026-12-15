# M06-B visual review

[Visual register](../M06_REGISTER.md) · [M06-A originals](../m06-a/README.md) · [Approved direction](../M06_PLAN.md)

Local Chrome with synthetic service data, disposable PostgreSQL 17 and five migrations. No hosted services. The replacement editor capture uses the repository’s isolated Chrome staff fixture with synthetic catalog and session responses. The failure, empty list and paid context use controlled responses. Sensitive QR content and links were masked at capture. Each column links to a full capture. Widths describe the current view in CSS pixels. The original audit supplies the baseline except for the empty list captured before this change. Compare layout and states across runs. Fixture names, timestamps, orders and development indicators can differ.

| Screen | Before | After | Review focus |
|---|---|---|---|
| French menu · 320 | [Before](../m06-a/menu-320-fr.jpg) | [After](menu-320-fr.jpg) | Long titles and quick add fit the row |
| Menu · 1280 | [Before](../m06-a/menu-1280-en.jpg) | [After](menu-1280-en.jpg) | Retain photography, cream surface and display type |
| Orders · 375 | [Before](../m06-a/queue-375-en.jpg) | [After](queue-375-en.jpg) | Status, elapsed time and amount stay readable |
| Orders · 1280 | [Before](../m06-a/queue-1280-en.jpg) | [After](queue-1280-en.jpg) | Compact operational type and restrained hierarchy |
| Product editor · 1024×820 | [Before](../m06-a/editor.jpg) | [After](editor.jpg) | Shakshuka editor, field edges, Breakfast section and 10.500 TND photo preview |
| Generated QR · 375 | [Before](../m06-a/qr-overflow.jpg) | [After](qr.jpg) | Wrap long links inside the grid |
| Rotated QR · 375 | [Before](../m06-a/rotation.jpg) | [After](rotation.jpg) | Square preview, controls and logical close |
| French price review · 375 | [Before](../m06-a/fr-products.jpg) | [After](french.jpg) | Localized guidance and current approval |
| Arabic customer cart · 1280 | [Before](../m06-a/ar-cart.jpg) | [After](ar-cart.jpg) | Left edge and isolated amounts |
| Arabic staff detail · 1024 | [Before](../m06-a/ar-detail.jpg) | [After](ar-detail.jpg) | Left edge and mirrored dismissal |
| Paid confirmation · 390 | [Before](../m06-a/paid.jpg) | [After](paid.jpg) | Keep close separate from Order Again |
| Arabic load failure · 390 | [Before](../m06-a/error.jpg) | [After](error.jpg) | Actionable retry without an empty prompt |
| Arabic empty list · 390 | [Before](empty-before.jpg) | [After](empty.jpg) | Empty prompt only after a successful read |

## Focused review corrections

Additional local Chrome captures at 375×820 use the isolated synthetic menu fixture, Arabic and reduced motion. Both cart captures show the pointer held down. The product dialog shows the first option selected and a wrapping second label. No QR values appear.

| Case | Before | After | Measured result |
|---|---|---|---|
| Floating cart | [Before](cart-before.jpg) | [After](cart-after.jpg) | Before the fix the 337.5px button jumped from x=18.75 to 187.5 on press. It now stays at 18.75. |
| Option prices | [Before](options-before.jpg) | [After](options-after.jpg) | Price left edges moved from 187.22, 36 and 193.78px to a common 36px. The amount remains LTR within the RTL row. |

The cart regression measures before, held and released rectangles at 320, 375 and 390px in English and Arabic with both motion preferences. The option regression checks geometry in English, French and Arabic for browsing and ordering. These focused cases supplement the original 13 comparisons.

## Observations and limits

- Independent review caught a product-list loading frame in the original editor comparison. The replacement matches the M06-A viewport and dish. Capture followed the saved review response, opening Edit, font readiness and photo decoding. Both frames show the individual form and preview. The isolated staff route uses a synthetic account and does not highlight the production Menu route.

- Before editing, a real generated link grew the 375px document to 511px (518px in M06-A). After correction it stayed at 375px. A separate browser test uses a longer synthetic URL at all eight widths and checks SVG geometry, download, print visibility, exact rotated clipboard value, Escape and focus return.
- Rechecked menu and Orders in English, French and Arabic at 320, 375, 390, 430, 768, 1024, 1280 and 1440px. All 48 final document widths matched their viewports. The second pass addressed cramped controls and text overflow. At 200% root text size on 320px, French menu and Tables measured 406 and 438px before refinement and 320px each thereafter. Arabic Orders stayed at 320px.
- Sampled light-theme contrast ratios included 5.11 to 1 for muted menu text on paper, 5.49 to 1 for muted staff text on white and 3.53 to 1 for the staff control boundary. Axe-core initially reported missing titles. After localization it reported zero violations under the selected WCAG A/AA tags on French menu, Tables, product list and Arabic Orders at 320px. This is a sample, not a conformance claim.
- The paid state still has spare vertical space. Read-only cart context, staff navigation and mobile queue density need their dedicated phases. Reserve physical printing, real safe areas, soft keyboards, browser zoom and screen reader checks for integrated validation.
