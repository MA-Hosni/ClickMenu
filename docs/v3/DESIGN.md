# ClickMenu Club | Customer experience and visual acceptance

R16 is a commercial release gate beginning in M02. The owner requires a premium restaurant card, a coherent public and personal experience, accessibility and visual verification. The following reference evidence informs original implementation choices. Exact dimensions, motion timings and composition are engineering recommendations to validate in-browser.

## M02-B counter invitation

Use the administrator language for the sign and keep the destination identical in every language. The saved name, display typography, fine cut border and centered invitation frame a white QR with four clear modules on every side. Browser print isolates the same sign at up to 145 mm wide on portrait A4. The QR is 76 mm wide on A4. Dark ink remains legible with backgrounds off. Never overlay the code with branding. No unpublished benefits belong on the sign.

## M02-A browser implementation

[Club](../../components/customer/club/Club.tsx) serves the invitation, three steps, native FAQ disclosures and final invitation in EN, FR and AR. The first viewport stays stacked through tablet widths. At 1024px the heading, actions and artwork occupy separate grid tracks. Club uses the storefront fonts, theme, olive branch and locale. The two rear materials are anonymous samples with no implied entitlements.

[Card](../../components/customer/club/Card.tsx) renders live text over a brushed finish, engraved plate contours and the restaurant seal. The [local styles](../../components/customer/club/club.module.css) combine a one-shot fan and highlight with a bounded four-degree tilt. Pointer updates share one pending frame. Touch preserves native scroll. Reduced motion shows a static front card. The cashier button opens an opaque fullscreen native dialog with a stationary LTR code and no contact details. A name above 26 Unicode code points gets a shorter visible greeting. The complete name stays in the accessible heading, profile and cashier view. The physical face uses at most two lines for the member name.

[Commercial presentations](../../components/customer/club/Benefits.tsx) accept localized, published terms and read-only member sections. They are exercised only by the isolated test app until authoritative sources exist. The demo uses local state and explains next-visit redemption. No production tier thresholds, stamps, benefit comparison, birthday terms or financial summaries ship with M02-A.

Review used real Chrome with a synthetic Café Olive catalog and disposable accounts. The second pass removed truncated rear lettering, increased Arabic text size, moved the seal clear of long names and corrected the six-digit field at 320px. Check the [test matrix](TEST_MATRIX.md#m02-a-coverage) for remaining device gates.

## Reference evidence

Inspected [Heaven Club](https://chaseheavenstudio.com/pages/heaven-club) in isolated headless Chrome via Playwright. All four public navigations returned HTTP 200. Inspected temporary early, intermediate and settled screenshots, moved the pointer over the cards, hovered the join action, advanced focus with Tab, scrolled the levels, tapped the preview and a disclosure with emulated touch, and operated a disclosure with Enter. Screenshots stay outside the repository. No source, brand artwork, fonts or copy are reused.

| Viewport in CSS pixels | Directly observed |
| --- | --- |
| 1440 × 900 | Narrow black moving announcement strip above a centered wordmark. A pale, softly tinted field with fine motifs and ample open space. Left column begins about 120 px in, with small label, bold two-line sans headline, restrained supporting text, adjacent filled and outlined actions, and small email-code guidance. Three overlapping cards occupy the right half. The next section starts near the fold. |
| 768 × 1024 | Two columns persisted. The oversized stack overlapped the headline, left little space for explanatory text and the join label clipped. This failure is a specific tablet regression case for ClickMenu. |
| 375 × 844 and 390 × 844 | Compact stack above the text, aligned toward the left. Around 16 px side insets, large two-line heading and two full-width actions in sequence. A pronounced pause before the tier section. |
| Desktop and phone scroll | A thin vertical line connects tier stops. A red fill and emphasized stops advance with scroll while upcoming text appears quieter. Desktop separates thresholds and card samples from benefits. On phone the smaller card sits alongside the threshold above the benefits. A ruled comparison table and shared perks precede the help section. |

The front silver card is almost level. Two darker cards recede up and left with increasing rotation. Fine linear texture, wave-like relief, a bright diagonal reflection and diffuse shadows suggest metal. The visible overlap and lighting convey depth. At desktop an intermediate frame showed bright bands across all three cards, absent at rest. The browser reported three concurrent 1300 ms effects with 400 ms delay and linear effect-level timing at load. This supports a timed sheen. It does not establish the exact interpolation of individual keyframes.

Tab from the first action produced a strong outline around login. The FAQ used separated rows and plus signs. A touch sample around 65 ms after opening showed the sign mid-turn with the answer visible, settling into a cross by the later sample. The bottom invitation returned to join and login. The first exact uppercase text lookup timed out. A case-insensitive visible locator allowed the keyboard check.

**Limits.** Pointer passes and one emulated card tap did not establish a repeatable tilt, flip or touch manipulation. The phone capture did not establish the same sheen as desktop. No reliable evidence of a staggered hero entrance, scroll pinning, specific 3D technique or exact FAQ easing. No authentication, private portal, real device, Safari, reduced-motion or performance claims for the reference. No account was created. Its shopping workflows, points, garments and shipping have no place in ClickMenu.

## Original design direction

Use the restaurant's own mark as a small embossed seal. Echo the seal as an ink impression on the stamp card. A single fine etched contour derived from a plate rim runs behind the mark and stops before the name. Keep the surroundings quiet. Let the physical character of the card and editorial typography carry the identity. Avoid extra panels, ornamental icons, generic gradients, glass surfaces, advertising strips and looping movement.

[Existing tokens](../../app/globals.css) provide paper #f8f7f2, ink #252b20, olive #3f4c2f, night #161a13 and pale green #a3b77f. Use the semantic variables so themes remain coherent. Cormorant Garamond for display, Amiri for Arabic display, DM Sans for Latin controls and tabular numbers with the existing script fallback. Start with 36–64 px responsive headings and 16–18 px body. Allow Arabic line-height and diacritics, no tracked Arabic. Use existing focus rings, money formatting and logical start alignment. Preserve the storefront's fixed checkout action and safe-area clearance. Administration keeps its existing navigation, dialogs, sheets and density.

### Public /club

M02-A describes joining, email verification and finding the card. Introduce cashier linking and items 2–7 below only as the corresponding operations and administrator-published benefits become available. Registration earns no stamp. Only an eligible paid visit advances the card, with redemption from the next eligible visit after completion.

1. **Invitation.** Lead with the restaurant identity and a card composition. Suggested headline “A place at our table” with a short statement of the actual program, prominent join, returning login and email-code explanation. Preview conveys tier materials without inventing a member, identification code or balance.
2. **Join, earn, redeem.** A short three-step reading sequence connects verified registration to paid visits and later use. Explain cashier linking before payment.
3. **Tiers.** Present each configured tier's material, threshold, permanent benefit and description in reading order. Use an ordered list with an understated progress edge. Never imply a preview is earned.
4. **Stamps.** A labeled demonstration lets visitors advance and reset a sample card using the active goal, qualification, limit and award. Show the last impression, then explain use on a subsequent visit. No writes to membership state.
5. **Birthday.** Give the actual global gift and local validity their own generous section. Respect disabled policy, and keep personal overrides private.
6. **Comparison.** Use a semantic table with row and column headers. On narrow layouts use equivalent benefit-by-benefit lists or an accessible contained scroller with visible cues. No page-wide horizontal scroll.
7. **Questions.** Keyboard-operated disclosures explain qualifying payments, expiration, exclusions and one benefit per bill from current policy. Keep content available without animation.
8. **Invitation repeated.** Return to registration and login without trapping scroll or losing the visitor's locale.

Render from a single safe published program projection. Never hardcode prices, thresholds, counts or gift values. Provide a retry on configuration failure. No public exposure of private overrides, emails or campaign recipients.

### Personal /club

After verification replace the preview in its reserved space with the actual card and personalized welcome. Returning members see the card immediately. Keep a plainly labeled, selectable code on the face and in a stable cashier view reachable with one action. Allow larger text and a persistent return action. Never require a flip or pointer. The code cannot authenticate or authorize table actions.

Follow with current tier and benefits, eligible lifetime spending, next threshold and accessible progress, then the stamp impression strip and wallet. Explain highest tier without an empty progress bar. Show zero progress for new members, actual partial counts, completed cycle history and a fresh cycle separately. Use available, held, future, redeemed and expired states with text, dates and criteria. Distinguish a protected submitted selection from an expired unused award. Show personalized birthday benefit, recent visits, paginated purchases, name/phone editing, read-only email/birthday and logout.

During loading reserve geometry and hide stale personal content. On failed authentication preserve safe input and move focus to the error. Distinguish delivery delay, cooldown and expired challenge. Never reveal whether a login address exists. Empty states explain the next real action. Never animate success before authoritative confirmation.

### Card construction

- Start near a 1.6 aspect ratio with compact corners. Use a flexible minimum height, never fixed clipping. Place restaurant logo and Club name at the top, full member name and tier at the optical center, issue date labeled as member since and code on a high-contrast baseline. For long names grow the face and reflow metadata. No chip, payment logos, bank-number pattern or implied payment capability.
- Member uses brushed champagne or warm ivory and dark engraved lettering. Silver uses fine silver brushing, restrained reflection and graphite. Gold uses deep obsidian with gold foil on the seal and edge. Use stable theme colors for readable content. Accept configured tier names, extra tiers, logos, branding and validated colors. Use contrast-safe ink and a quiet backing under text where needed.
- Layer a static surface, fine local grain, original SVG seal and etched detail, clipped reflection, live HTML content and a soft contact shadow. Keep light off text. One outer perspective around 1000 px, inner transform for tilt and an independent optional reverse face showing benefits. Hide the inactive face from focus and accessibility APIs. Keep the cashier code accessible outside rotating layers.
- Preview up to three representative surfaces with small angular offsets. Include every tier in the actual list. Avoid duplicated screen-reader output. On phones show one dominant face with a hint of the others. Leave vertical scrolling native.

## Motion and implementation

Use existing 140/280/560 ms tokens and ease-out cubic-bezier(0.23, 1, 0.32, 1). Values below are targets for ClickMenu. Honor reduced motion from first paint by showing the final state immediately, eliminating rotation, travel, fan, shimmer and progress interpolation. Retain text feedback and focus.

| Trigger | Proposed motion and exit |
| --- | --- |
| First public render | Text and actions usable at first paint. Reveal layers with 50 ms offsets, fan once over 560 ms with a single restrained highlight. No recurring animation. |
| Pointer or touch | Cap fine-pointer tilt at 4 degrees and move a bounded reflected band. Touch press gives a small highlight, with no captured pan or scroll prevention. Return to rest on leave, release, cancel or blur in 140 ms. |
| Flip and activation | Explicit button toggles benefits over 280 ms. Cancel cleanly on repeat. After verification crossfade the personalized face over 280 ms without delaying access. |
| Confirmed earning | Ink impression scales from 1.06 to rest in 140 ms. On completion briefly accent the seal and reveal the award over 280 ms. Retain text history. Deduplicate by event ID. |
| Upgrade and spend | Crossfade the material and tier name over 560 ms. Scale a progress fill from logical start over 280 ms. Announce the final value once. |
| Reward selection | Update prices immediately. Fade eligible labels and the single selected state over 140 ms. Removal restores normal values immediately. Preserve focus. |
| Scroll and FAQ | Intersection Observer may reveal a tier accent once over 280 ms. Never hide essential content. Use native disclosure or accessible trigger with expanded state. Rotate the indicator and fade the answer on open, reverse on close within 140–280 ms. |

**Component plan.** Server page composes public program sections or a private no-store member summary. Keep typed display data separate from financial commands. Reuse components/ui buttons, sheets, inputs and dialogs. Keep card surface, comparison, wallet rows and stamp layout presentational under components/customer/club/. Small client islands handle OTP, preview, flip, active selection and focus. Reuse storefront locale, existing reveal conventions and administrator controls. Share one surface renderer with the Club Settings preview.

Prefer existing CSS transitions, 3D transforms, SVG and Intersection Observer. Use Web Animations API only when interrupted sequences need explicit cancellation. Motion for React adds a dependency without a demonstrated gap. No new animation dependency, Three.js, WebGL or GSAP planned. Coalesce pointer updates with requestAnimationFrame and element-local CSS variables under the existing CSP. No React render per movement. Cache geometry outside frame loops, animate transforms and opacity, avoid animated filters, retire listeners and pending frames on unmount. Reserve logo and card dimensions. Fall back to flat static layers when unsupported. Test real low-end Android and mobile Safari for scrolling, memory, layering and text clarity.

## Visual acceptance

- At **320, 360, 375, 390, 430, 768, 1024 and 1440 px** inspect English, French and Arabic with correct RTL. Use stacked hero through 768. At 1024 and above allow two columns only when both fit. At 1440 constrain content near 1200 px. Mirror reading order and progress where appropriate, isolate codes and TND runs with bidi-safe markup. Never mirror logo artwork.
- Exercise long names and tier labels, wide and tall logos, variable stamp goals and tier counts, both themes, zoom, keyboard only, touch only and reduced motion. Keep focus visible, tap targets preferably 44 px, normal text contrast at least 4.5:1 and large text and essential controls at least 3:1. Reject clipping, collisions, inaccessible code, lost focus or hidden actions.
- During M02 capture and inspect actual browser screenshots at rest and intermediate states, including the 768 px hero, activation and FAQ. Repeat for earning, selection, expiry and upgrades as integrated. Record short motion clips where supported. Check traces for repeated layout, dropped frames and movement of controls. Block release on decorative work delaying login, redemption, checkout or payment. Automated assertions alone cannot sign off craftsmanship.
- M02 estimates 3–5 engineer-days including registration, composition, motion, localization and first visual review. Start with M01 contracts and published settings shape. Integrate real M04–M05 state and M06 branding as available. M09 repeats acceptance on the release candidate. No ClickMenu V3 screens have been built or visually accepted in M00.

## M05 wallet

Use the existing Club surface with native keyboard disclosures for source, state, value, local dates and terms. The table menu marks matching dishes. The cart identifies one unit by its options and shows the actual reduction and revised total. The cashier compares alternatives in the existing settlement sheet. Preserve localized price isolation, readable Arabic wrapping, visible selection and reduced motion.

Keep the selector collapsed by default with the number of distinct applicable awards. Use a single inline disclosure, keyboard focus return and a live selected summary. In the dish row, distinguish the original line amount, one rewarded portion, payable extras already included in the line and the final line total. A capped reduction is the actual saving. Show minimum and conditional eligibility separately on the menu. The existing cashier confirmation also covers explicit removal at full price.

## M06 Club workspace

Use the six local navigation choices inside the shared admin layout. Start on Settings to preserve direct QR access. The customer list switches from four columns to stacked contact and financial information on phones. Additional filters are disclosed on demand. The profile separates visits, rewards, gifts, birthday and mail. Tier previews use the customer card artwork. Draft rewards use an illustrative two-unit quote with payable extras. Save and issuance require confirmation. Language follows the dashboard independently of the customer language. Campaigns explains the later release.

## M07 campaign experience

Use Club → Campaigns. Choose a blank draft or a holiday invitation, an audience and optional artwork and reward. Switch EN, FR and AR independently of the administrator locale. The sandboxed preview uses sample names, inline data and the same escaped email structure as delivery. Real artwork uses a content ID. Review values, validity and estimated audience before confirmation. Scheduled means a local start boundary. Ready means eligible for a later worker. Accepted means SMTP acceptance only. Check the actual inbox separately with images off, long names and Arabic content. On small displays the preview follows the fields. Physical phone, assistive technology and mail-client acceptance remain owner checks.

## M08 Club Overview

Show linked collections first, then trends, restaurant reconciliation, retention, tiers, stamps, grants and campaigns. Provide named section jumps, keyboard chart controls and tabular values. Keep current membership distinct from period results across English, French and RTL Arabic. See [reporting](REPORTING.md) for empty values and time labels.

Show the signed absolute difference alongside the baseline. Explicitly distinguish current membership from past activity. Use inclusive date ranges on chart inspection and in the table. Keep six Club tabs in balanced rows on narrow screens and give French labels a wider two-column layout on the smallest phones. Preserve section focus and safe-area clearance.
