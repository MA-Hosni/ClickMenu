# M06-G2 · Integrated corrections

[Historical G1 findings](../m06-g1/FINDINGS.md) · [Original gallery](../m06-g1/README.md) · [Routine regressions](../../../tests/browser/quality-regressions.mjs) · [Register](../M06_REGISTER.md)

**Independent review requested for all eight corrections.** G1 was accepted and merged as #69 at b08f7eca18ae0d9ad2ef661b81bba3adf6d62894. S9 and S10 remain open. Measurements below are local Chrome results on synthetic fixtures. No release or phase approval is implied.

## Measurements

| Finding | G1 observation | Corrected result | Routine G2 test and evidence | Verification boundary |
|---|---|---|---|---|
| 01 | At 320, footer width 479 EN/FR and 502 AR | 320 in each, full brand link 288. No excess width | identity and brand and prose · [RTL](after-identity-ar.jpg) | Passed. Keyboard cart clearance is small at 375 |
| 02 | 320 at 200% root produced 408 / 431 / 334 EN/FR/AR | 320 in each. Header, both links, title, reference, status, progress and buttons contained | tracking · [French](after-track-fr.jpg) · [reference](after-reference.jpg) | Passed. Long words can break, native zoom outstanding |
| 03 | 2.93:1 placeholder | 4.69:1 empty and focused, 12.45:1 typed | contrast · [prompt](after-search-detail.jpg) | Passed in default Chrome theme |
| 04 | Arabic 375, start/end x = 19/69 in header but 280/222 in information | 19/69 and 222/280. English and French 271/321 and 55/113 | hours · [header](after-top-detail.jpg) · [information](after-hours.jpg) | Passed. Numeric ranges and mixed prose, not a general schedule parser |
| 05 | EN/FR plus, prefix and first group x = 244/217/195. AR 74/47/25 | 52/61/92 and 147/157/188 respectively. Selection and DOM text unchanged | address and brand and prose · [FR](after-identity-fr.jpg) | Passed. Explicit international runs only |
| 06 | Two visible outlines | One 2px solid outline on the composite, inner outline none | search focus · [keyboard](after-focus.jpg) · [forced colors](after-forced.jpg) | Passed in Chrome emulation |
| 07 | Retry disappears, BODY active | First of nine tables focused, or empty status when no tables. One held retry despite repeated Enter | retry · [restored](after-recovered.jpg) | Passed. No speech output tested |
| 08 | Arabic first and last letters of Grande at y = 48/108 | 136/136. EN/FR 46/102 → 134/134. Last money line and Close at least 99% in viewport | receipt · [enlarged](after-large.jpg) | Passed. Long names still scroll |

## Matched captures

Open any thumbnail for the original. Baseline links reuse G1 at the same viewport and state where available. Additional before images use G1 application files with the new test probes. No tracking link, recovery secret or real order is pictured.

| Case | Before | After |
|---|---|---|
| G1-01 · Mixed name, Arabic 320 | [<img src="../m06-g1/identity-ar.jpg" alt="identity-ar" width="204">](../m06-g1/identity-ar.jpg) | [<img src="after-identity-ar.jpg" alt="after-identity-ar" width="204">](after-identity-ar.jpg) |
| G1-01 · Long Arabic identity, two intervals, 320 | [<img src="before-arabic.jpg" alt="before-arabic" width="204">](before-arabic.jpg) | [<img src="after-arabic.jpg" alt="after-arabic" width="204">](after-arabic.jpg) |
| G1-02 · English 320 × 720, 200% | [<img src="../m06-g1/track-large-en.jpg" alt="track-large-en" width="204">](../m06-g1/track-large-en.jpg) | [<img src="after-track-en.jpg" alt="after-track-en" width="204">](after-track-en.jpg) |
| G1-02 · French 320 × 720, 200% | [<img src="../m06-g1/track-large-fr.jpg" alt="track-large-fr" width="204">](../m06-g1/track-large-fr.jpg) | [<img src="after-track-fr.jpg" alt="after-track-fr" width="204">](after-track-fr.jpg) |
| G1-02 · Arabic 320 × 720, 200% | [<img src="../m06-g1/track-large-ar.jpg" alt="track-large-ar" width="204">](../m06-g1/track-large-ar.jpg) | [<img src="after-track-ar.jpg" alt="after-track-ar" width="204">](after-track-ar.jpg) |
| G1-02 · French, reference brought to center | [<img src="before-reference-detail.jpg" alt="before-reference-detail" width="204">](before-reference-detail.jpg) | [<img src="after-reference.jpg" alt="after-reference" width="204">](after-reference.jpg) |
| G1-03 · Search, 375 | [<img src="../m06-g1/menu-en375.jpg" alt="menu-en375" width="204">](../m06-g1/menu-en375.jpg) | [<img src="after-search.jpg" alt="after-search" width="204">](after-search.jpg) |
| G1-04 · Arabic menu hours, 375 | [<img src="../m06-g1/menu-ar375.jpg" alt="menu-ar375" width="204">](../m06-g1/menu-ar375.jpg) | [<img src="after-top-detail.jpg" alt="after-top-detail" width="204">](after-top-detail.jpg) |
| G1-04 · Arabic information, 375 | [<img src="../m06-g1/end-ar.jpg" alt="end-ar" width="204">](../m06-g1/end-ar.jpg) | [<img src="after-hours.jpg" alt="after-hours" width="204">](after-hours.jpg) |
| G1-05 · English, 320 | [<img src="../m06-g1/identity-en.jpg" alt="identity-en" width="204">](../m06-g1/identity-en.jpg) | [<img src="after-identity-en.jpg" alt="after-identity-en" width="204">](after-identity-en.jpg) |
| G1-05 · French, 320 | [<img src="../m06-g1/identity-fr.jpg" alt="identity-fr" width="204">](../m06-g1/identity-fr.jpg) | [<img src="after-identity-fr.jpg" alt="after-identity-fr" width="204">](after-identity-fr.jpg) |
| G1-06 · Keyboard search, 375 | [<img src="../m06-g1/search-focus.jpg" alt="search-focus" width="204">](../m06-g1/search-focus.jpg) | [<img src="after-focus.jpg" alt="after-focus" width="204">](after-focus.jpg) |
| G1-07 · After explicit recovery, 375 | [<img src="before-recovered.jpg" alt="before-recovered" width="204">](before-recovered.jpg) | [<img src="after-recovered.jpg" alt="after-recovered" width="204">](after-recovered.jpg) |
| G1-08 · Arabic History, 320, 200% | [<img src="../m06-g1/history-zoom.jpg" alt="history-zoom" width="204">](../m06-g1/history-zoom.jpg) | [<img src="after-large.jpg" alt="after-large" width="204">](after-large.jpg) |
| G1-08 · Normal scale control | [<img src="../m06-g1/large-ar320.jpg" alt="large-ar320" width="204">](../m06-g1/large-ar320.jpg) | [<img src="after-receipt.jpg" alt="after-receipt" width="204">](after-receipt.jpg) |

### Search detail

Empty placeholder at 375, captured directly with a browser clip. Compare the hint against the adjacent dietary label. The focus pair above includes the entire outline.

[<img src="before-search-detail.jpg" alt="before-search-detail" width="375">](before-search-detail.jpg)

[<img src="after-search-detail.jpg" alt="after-search-detail" width="375">](after-search-detail.jpg)

### Recovery and controls

| Held failure before successful Retry | Forced colors focus | Unbroken label stress |
|---|---|---|
| [<img src="after-retry.jpg" alt="after-retry" width="204">](after-retry.jpg) | [<img src="after-forced.jpg" alt="after-forced" width="204">](after-forced.jpg) | [<img src="after-large-detail.jpg" alt="after-large-detail" width="204">](after-large-detail.jpg) |

**Desktop control.** The normal 1440 × 940 English tracking images matched byte for byte (SHA-256 prefix 61FB213). The normal seventh receipt also matched (227B160). One copy per identical pair is retained. The [G1 desktop menu](../m06-g1/menu-en1440.jpg) and [queue](../m06-g1/orders-en1440.jpg) remain the reference for unchanged primary layouts.

[<img src="after-desktop.jpg" alt="after-desktop" width="570">](after-desktop.jpg)

## What changed after inspection

- The first tracking pass stopped sideways scrolling but left a tall gap between wrapped navigation and the summary. Compact container spacing now preserves type size. The French title can still break inside “commande” when the word is wider than the available line. The reference has its own LTR direction and no content is truncated. The actual tracking schema accepts exactly eight uppercase hexadecimal characters. Tests use 00000000 and FFFFFFFF, plus synthetic copy and share stubs checking the complete private link in memory.
- The first inline isolates preserved sequence but split the second Arabic range and the telephone across lines unnecessarily. Bounded inline blocks now move coherent groups together where they fit. Only numeric clock ranges with a dash and clearly prefixed international numbers are targeted. Other prose, punctuation, street numbers and postal codes remain text. Phone selection was checked with the browser selection API, not the operating system clipboard.
- The first enlarged receipt exposed part of a fourth line at the divider. A container-relative threshold now moves the heading below Close and budgets three lines at the tested size. Header and body still scroll independently. Verified mixed labels, a supplemental unbroken label, the 123.456,789 TND geometry stress record, zero, unpaid and net-collection difference records. No financial calculations changed.
- Focus moves to the first table because it is the next actionable object after the retry banner, with an empty status as fallback. Only a successful explicit read that still owns keyboard focus can request restoration. The effect checks the document again after commit. Passive refresh, a delayed response after Shift+Tab, navigation to management and another failure were tested. Existing abort and Retry-After handling remain authoritative.
- The secondary color composites to RGB 102,107,95 against 238,238,229. The ordinary outer focus indicator remains olive. Forced colors were emulated in Chromium. Header and footer share the same intrinsic wrapping approach without page-level clipping.

## Reproduction and coverage

Use a clean checkout, local Chrome and the repository’s isolated runner. In PowerShell set `$env:CLICKMENU_G2` to one value below, run `npm run test:browser:checkout`, then clear the variable with `Remove-Item Env:CLICKMENU_G2`. Leave CLICKMENU_G1_AUDIT unset. The following instructions apply to current reruns. See the [capture and publication policy](../m06-g3/README.md#reproduction).

- **check** runs the 27 permanent cases without screenshots. They also run when no switch is supplied.
- **after** captures current synthetic states in `audit-captures/g2-after-<suffix>/`. **before** uses `audit-captures/g2-before-<suffix>/` and names the same captures for use only with baseline application files in a disposable export. Neither switch selects a Git revision. Curate new files before committing. Supplemental detail images used the export with a search-area viewport clip, a top-of-menu capture or a replacement synthetic table label.
- **matrix** runs all 55 integrated G1 scenarios, asserts zero excess document width at every capture and retains JPEGs in `audit-captures/g2-matrix-<suffix>/`. The historical G1 mode remains available separately. G1 files have not been regenerated in this branch.

All 119 measured states had zero document overflow. The 48 primary menu and queue captures cover English, French and Arabic at 320, 375, 390, 430, 768, 1024, 1280 and 1440. First-record y positions match G1. At 375 the first dish starts at 288/288/298 and the first ticket at 234 in all three languages. Tracking covers six sizes per language from 320 × 720 to 1440 × 940 at both 100% and 200% CSS root text. At 375 the footer action ends at y=746.36–746.95 above the cart starting at 747. Device chrome and physical safe areas need separate checks.

**Test development.** An initial baseline run had 21 failures, including a passive event sent inside normal backoff. Moving the controlled clock past backoff gave 20 failing and six passing cases against G1. All eight issues were reproduced. First pass 26/26. With navigation coverage and stricter last-line checks, 26/27 passed. French end alignment left 98.69% of the line intersecting the viewport. The test now scrolls the actual receipt body to its maximum and retains the 99% requirement. Final focused result 27/27. Supplemental isolated export 4/4 after, with the unbroken-label control also passing before.

**Limits.** CSS size and viewport emulation do not establish actual browser zoom, speech, physical-device keyboard, notch or native sharing behavior. Native-language review and physical release checks remain open. The shared-IP and smoke discovery gates in [the plan](../M06_PLAN.md) are unchanged.
