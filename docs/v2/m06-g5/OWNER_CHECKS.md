# Owner walkthrough · M06

Allow about 105 minutes. Start each row at **NOT TESTED**. Mark PASS or FAIL only after observing the result. Repeat failed rows after a correction. Record date, build, device, OS, browser, language, orientation, text size and assistive software version.

Use this checklist for sign-off. Record separate results per device, language and browser. A group stays open if any required pass is missing.

Ask the test facilitator to prepare an approved, device-reachable **private synthetic** restaurant, two phones, a throwaway staff login, a disposable table, one unavailable dish, options, a long name, a pending order and a closed receipt. For recovery and expiry ask them to stage the failure. No database work is needed from the reviewer. The automated G5 runner is loopback-only and tears itself down. Do not tunnel it, expose a device service publicly or use production. Without an approved private setup leave the row NOT TESTED.

### Facilitator setup

Use disposable fixtures only. Stage these before handing the devices to the reviewer.

- A blank tagline, mixed-script restaurant name, street address with a +216 number, two intervals (08:00 – 12:00 and 14:00 – 22:00), a simple item and a configurable item with optional extras. Provide a no-results search and a saved cart with a now-unavailable option plus a valid line.
- Owner and viewer access to one table, an accepted round plus a pending round, a rejected example, a requested bill, and a separate settlement-ready table. Prepare two paid acknowledgement opportunities to compare Close and Order again, unacknowledged private receipts for each device and a fresh printable QR. Reset between independent passes.
- A recoverable customer failure with Retry, a failed Tables read that succeeds on retry and an expiring staff session.
- Three different closed History entries matching the [isolated History fixture](../../../tests/browser/checkout-recovery.spec.mjs). Supply each with an authorized synthetic setup or fixture preview. Values below are final / net collected / outstanding in TND.
  - Paid cash with full collection — 42.500 / 42.500 / 0.000.
  - Paid card with a recorded reversal — 21.900 / 0.000 / 0.000. The original outcome and method remain. Expect a collection difference, no new debt and no inferred refund reason. Stage this record ahead of time. There is no reversal action for the owner to perform.
  - Unpaid departure — 68.000 / 0.000 / 68.000 with no payment method.

If a fixture is unavailable, leave the corresponding check NOT TESTED. Never substitute the ordinary paid visit for the reversed one.

### Record results

Crop evidence to the control under test. Exclude browser chrome, credentials, codes, address bars, private links, notes, receipts with personal details and share targets. Never send a link or scan a live table. Clear test clipboard and destroy printed test codes after testing.

| Group and time | Walkthrough | Pass conditions and failure signals | Evidence | Result |
|---|---|---|---|---|
| A · Android Chrome · 10 min | Set French and maximum font/display size. Search, clear, add a simple dish, scroll to the last dashboard link and tap. Return, open cart, type a synthetic name and notes, dismiss keyboard with Back and reopen. | Link opens once, price and action remain distinct, both fields survive. An intercepted tap, obscured field or lost draft fails. | Effective width and cropped screen recording | NOT TESTED |
| B · iPhone Safari · 10 min | Use a notched phone in Arabic with large text. Open the table, choose an option, add twice, rotate, reach the footer, focus notes, dismiss keyboard and submit once. | Complete amount and action clear the inset, one receipt. Clipping, stuck scroll or two orders fail. | Portrait and landscape crops with keyboard up and down and order count | NOT TESTED |
| C · Arabic and Tunisian French · 25 min | Have native reviewers repeat each language on both phones. Read aloud the identity, full address, telephone prefix, both opening intervals, modifiers and rejection. In Bill compare pending with accepted charges and request the bill. In staff History read all three prepared receipts. On separate paid visits try Close and Order again. Read the recovery message and retry once. | Natural reading order in RTL and LTR, correct prefix and opening before closing in each interval. Pending is separate from accepted. Requested does not mean paid. All three amounts and outcomes match the staged examples to three decimals. Close starts nothing, Order again deliberately opens fresh ordering without submission. Retry explains uncertainty and does not duplicate the action. Flag ambiguous or misleading language. | Device, screen, language, exact label, dictionary key with facilitator help and proposed wording | NOT TESTED |
| D · Desktop keyboard and zoom · 15 min | In Chrome, Firefox and Safari where available start near 1280px. Use the browser menu at 100%, 200% and 400% where supported. Tab and Shift+Tab through home, cart, staff Orders and the last receipt row. Activate with Enter or Space and dismiss with Escape. | Focus stays visible and returns, totals wrap without document pan. Missing controls or focus loss fails. | Browser zoom, inner width, pixel ratio, viewport scale and last control, unsupported levels separately | NOT TESTED |
| E · VoiceOver and TalkBack · 15 min | Test each phone separately. Swipe from blank-tagline home through the restaurant heading and menu. Reach search, select the last category, clear a no-result search, configure optional extras and dismiss. In the staged invalid cart check that submission is blocked, remove the affected line and check recovery. Open Bill as viewer then owner. | One named primary heading, accurate state, option group and error speech, modal containment, focus return. Repeated totals, silent validation or viewer commands fail. | Separate redacted speech and swipe sequences | NOT TESTED |
| F · NVDA and Firefox · 10 min | On Windows sign in by keyboard. Skip to content, retry a failed Tables read, review a payment method without confirming, Escape twice, open History and repeat after session expiry. | Single meaningful recovery announcement, safe initial focus, return to method then table, protected details concealed. Repeated timers or retained private details fail. | Keys and redacted speech transcript | NOT TESTED |
| G · Native sharing · 5 min | On each phone open its own synthetic receipt, copy, invoke native share, cancel, reopen and acknowledge once. | Correct private destination and no extra order. Wrong order, lost acknowledgement or duplicated command fails. | Outcome only, no clipboard or share sheet | NOT TESTED |
| H · Physical QR · 15 min | In Tables management create a disposable code, preview, download and print at actual size. Scan in restaurant lighting on both phones. Rotate, retry the old print and scan a new print. | Sharp, complete code and matching table. Old code rejected, new code accepted. Clipping, stale access or wrong table fails. | Printer, paper, scale, scan outcomes and masked margin crop | NOT TESTED |

**Required-choice subcheck from G3.** On each phone, if a required group is available, try adding without a choice, listen for the requirement and error, then correct it. Record the swipe and announcement sequence. Silent errors fail. The [current option model](../../../components/customer/menu/MenuItemDetails.tsx) has optional checkboxes only. Mark that subcheck NOT APPLICABLE on this build. Do not count the invalid-cart exercise as a pass for a mandatory group.

Historical source only — [G3 manual checks](../m06-g3/MANUAL_CHECKS.md). Production rehearsal remains in M07.
