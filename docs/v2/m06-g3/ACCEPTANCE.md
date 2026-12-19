# Historical G3 acceptance inventory

Use the [current inventory](../m06-g5/ACCEPTANCE.md#current-inventory) for release decisions. Earlier references to printing below record the old scope only.

Baseline 0042f83c38305e452c325a3aa5c0236e32104356, [#70](https://github.com/MA-Hosni/ClickMenu/pull/70), [both main jobs green](https://github.com/MA-Hosni/ClickMenu/actions/runs/49923693815). All eight G2 corrections independently accepted. The extra asset-backed run exposes a remaining clearance failure. **Keep S9, S10 and M06 open.**

[Plan K–O](../M06_PLAN.md) · [Register](../M06_REGISTER.md) · [Contract scenarios](../CONTRACTS.md) · [Gallery and commands](README.md) · [Findings](FINDINGS.md) · [Manual checks](MANUAL_CHECKS.md)

PASS applies only to the stated evidence. FAIL means reproduced. PARTIAL identifies missing evidence. NOT TESTED and DEFERRED TO M07 are explicit below. B = automated [browser assertions](../../../tests/browser/checkout-recovery.spec.mjs) with injected responses, V = visual inspection, Q = [focused checks](../../../tests/browser/quality-regressions.mjs), J = [journey and display](../../../tests/browser/acceptance.mjs), I = [integrated measurements](../../../tests/browser/integrated-quality.mjs), P = [disposable PostgreSQL handlers](../../../tests/integration), U = unit, S = source. Earlier acceptance decisions stand within their reviewed scope. Screenshots sample the states and do not establish server behavior.

## K–M and register

| Requirement | Status | Evidence and boundary |
|---|---|---|
| Reuse, feature separation, demand loading | PASS | S diff limited to fixture/testing and docs. P overview five statements at both 1 and 50 tables. Existing drawers and refresh ownership preserved |
| Immutable money, stale composition, variants and free lines | PASS | B F2, D and E3. P settlement includes replay, same-total conflict, rollback, allocations and turnover |
| Legacy versus session transitions | PASS | B E1, P processing and dine-in. Reasoned staff cancellation while unpaid differs from legacy rules. Customer pending only |
| Catalog review, availability, drafts | PASS | B E2/E5 and P catalog-review, image-lifecycle. Revision conflicts, option coverage, upload recovery and discard |
| QR tradeoff, ownership and reconciliation | PASS | P ownership, rounds and B F2–F4. Shared reads remain possible via valid permanent entry, actions require separate authority |
| S1 typography and spacing | PARTIAL | V normal menu, queue and history strong. Enlarged hero and cart fail below |
| S2 semantic color | PARTIAL | J/Q measured sample below. No exhaustive disabled, border or image-background contrast certification |
| S3 inputs, buttons, safe areas and small screens | FAIL | G3-01/02. Physical insets and virtual keyboards NOT TESTED |
| S4 QR | PARTIAL | B generation, rotation, download/print handling. Paper scan and native print NOT TESTED |
| S5 French | PARTIAL | V discovery, ordering, queue and settings. FR 320 clearance fails. Linguistic sign-off outstanding |
| S6 logical sheets | PARTIAL | V left RTL History, phone confirmation, B nested focus, reduced motion. Real rotation/insets pending |
| S7 transient states and alerts | PARTIAL | I loading/empty/stale/failure, B pending/uncertain, P authorization. Image fallback fails. Speech pending |
| S8 primary matrix | PASS | All 48 fresh measurements below and 71 secondary records |
| S9 integrated accessibility | FAIL | G3-01–04, outstanding individual keyboard and AT checks. Approval pending |
| S10 Arabic | FAIL | G3-02/03 in Arabic. Native-language and device checks pending |
| C1 discovery | PASS | B F1 rail and reset, search, dietary, empty recovery |
| C2 products | PASS | B/V images, unavailable and mixed product cards. Homepage fallback separate |
| C3 customization | PASS | B required and optional choices, repeated simple additions, configured duplicate protection |
| C4 cart and placement | PARTIAL | B frozen intent, same-key recovery, concurrent tabs, storage failures. G3-01/02 outside drawer |
| C5 contextual navigation | PASS | J footer, B owner and viewer destinations |
| C6 authority | PASS | P ownership and B private receipt transfer, reset, proof loss, retained viewer draft |
| C7 rounds and bill | PASS | B/J requested and pending, cooldown and overlapping uncertainty, P rounds. No inferred payment |
| C8 completion | PASS | B restart cases and J paid Close, zero restart commands. Physical sharing pending separately |
| A1 staff hierarchy | PASS | V tickets, elapsed state, amount and primary action above secondary actions |
| A2 history and overview endpoints | PASS | P operations and B E3 cursor isolation and detail binding |
| A3 ordering foundations | PASS | P switch races, fail closed and approved initialization on disposable data only |
| A4 Tables | PASS | B load/error, stale recovery, rename and replacement. Q explicit vs passive focus |
| A5 management | PARTIAL | B QR lifecycle and reset, P generation isolation. Physical printing remains |
| A6 settlement | PASS | B drawer pages and recovery. P whole-visit eligibility and encrypted recovery boundaries |
| A7 financial confirmation | PASS | J Escape and safe focus, B outcomes and stale review. P atomic close |
| A8 staff navigation | PASS | B E5 default, deep links, login/logout, history, draft retention, expanded and collapsed navigation |
| A9 Orders | PASS | I ticket positions, B stale legacy confirmation, locked failure feedback, sound and 30-minute virtual clock |
| A10 Menu | PASS | B E2 category protection, availability and failed publication. P approval and image integrity |
| A11 History | PASS | B E3 normalized and retained sources, V collection difference, P Tunis boundaries and historical labels |
| A12 Settings | PASS | B E4 navigation during writes, trailing read and cooldown. P paused service |

## N and O

N1 PARTIAL (S1–S7), N2 PASS (A2), N3 PASS (A3/A12), N4 PARTIAL (A4–7, physical QR), N5 PASS (A9–12), N6 PASS (A8), N7 PARTIAL (C1–8), N8 PARTIAL (this audit). No new policy decisions. G1 [historical evidence](../m06-g1/README.md) remains unchanged.

### Responsive measurements

CSS top of first item / action after hydration, font readiness and visible image decoding. Frozen menu/Orders fixture time. All 48 have document width equal to viewport. All 119 integrated records have zero document excess. Homepage and footer probes are additional. All 48 normal pairs agree with the repeated G2 harness. At 2× AR 320 and 375 menu positions are 952/1509 and 903/1460, queue 592/1339 and 524/1183. At 375 the original harness placed that enlarged queue action at 1223. The 40px difference occurs with repository assets and unchanged ticket top, consistent with changed wrapping. No production layout changed.

| CSS px | Menu EN | FR | AR | Orders EN | FR | AR |
|---|---|---|---|---|---|---|
| 320×720 | 288/404 | 313/447 | 298/414 | 234/461 | 297/524 | 234/462 |
| 375×820 | 288/404 | 288/404 | 298/414 | 234/461 | 234/461 | 234/462 |
| 390×844 | 288/404 | 288/404 | 298/414 | 234/461 | 234/461 | 234/462 |
| 430×900 | 288/404 | 288/404 | 298/414 | 234/461 | 234/461 | 234/462 |
| 768×1024 | 325/441 | 325/441 | 335/451 | 249/571 | 249/571 | 249/572 |
| 1024×768 | 341/457 | 341/457 | 354/470 | 247/548 | 247/548 | 247/549 |
| 1280×860 | 369/485 | 369/485 | 385/501 | 255/556 | 255/556 | 255/557 |
| 1440×940 | 369/485 | 369/485 | 385/501 | 255/556 | 255/556 | 255/557 |

O phones FAIL for documented obstruction and reflow. O tablet PARTIAL, 768→1024 and Arabic 390→844 rotation in emulation, physical touch pending. O desktop PARTIAL, rail and queue exercised, actual zoom limited to homepage. O all-surface states PARTIAL, sampled empty, failed, offline, expired, loading, 429 and stale across suites. No exhaustive cross product.

Homepage PASS for short, translated normal copy in 24 samples with zero document excess. CTA y at 320/375/1440 is 284/267/510 EN, 265/248/428 FR, 298/286/554 AR. Hero title, link, first article and footer reported zero local scroll excess there. Long identity and doubled text FAIL separately. Loading behavior PARTIAL, held Tables requests and broken hero asset covered, no measured hero loading performance.

### Maximum scroll

Signed CSS gap between last /admin link bottom and fixed top (viewport bottom when empty). Each pair is 1× and 2× CSS root size. Empty uses long mixed identity, cart uses long Arabic name/address, active uses one round and rounds uses twelve. Both active variants show shared navigation. Standalone private receipt states are covered behaviorally in F3, their footer geometry remains NOT TESTED.

| Locale/state | 320 | 2× | 375 | 2× | 390 | 2× | 430 | 2× |
|---|---|---|---|---|---|---|---|---|
| en-empty | 73.61 | 147.16 | 73.55 | 146.69 | 73.45 | 147.34 | 73.05 | 146.75 |
| en-cart | 0.61 | -12.84 | 0.55 | -13.31 | 0.45 | -12.66 | 0.05 | -13.25 |
| en-active | 1.73 | 3.41 | 1.67 | 2.94 | 1.58 | 2.59 | 1.17 | 3 |
| en-rounds | 1.73 | 3.41 | 1.67 | 2.94 | 1.58 | 2.59 | 1.17 | 3 |
| fr-empty | 73.48 | 146.84 | 73.14 | 146.75 | 73.05 | 146.97 | 73.89 | 146.56 |
| fr-cart | -7.52 | -52.16 | 0.14 | -52.25 | 0.05 | -52.03 | 0.89 | -52.44 |
| fr-active | 1.61 | 3.34 | 1.89 | 3.25 | 1.17 | 2.72 | 1.02 | 3.06 |
| fr-rounds | 1.61 | 3.34 | 1.89 | 3.25 | 1.17 | 2.72 | 1.02 | 3.06 |
| ar-empty | 73.73 | 147.16 | 73.27 | 147.2 | 73.17 | 147.28 | 73.14 | 146.7 |
| ar-cart | 0.73 | -12.84 | 0.27 | -12.8 | 0.17 | -12.72 | 0.14 | -13.3 |
| ar-active | 1.86 | 3.16 | 1.14 | 3.33 | 1.05 | 3.41 | 1.02 | 2.83 |
| ar-rounds | 1.86 | 3.16 | 1.14 | 3.33 | 1.05 | 3.41 | 1.02 | 2.83 |

96/96 reached zero remaining scroll, 2px link outline and one intercepted Enter activation per sample. Center hit failed four times. Full link and fixed rectangles, lower inset, hit tests and label widths are emitted by J. [Reproduction](FINDINGS.md).

## Integrated journeys and scenarios

[Settlement](../../../tests/integration/settlement.mjs) · [Operations](../../../tests/integration/operations.mjs) · [Rounds](../../../tests/integration/rounds.mjs) · [Ownership](../../../tests/integration/ownership.mjs) · [Transitions](../../../tests/integration/processing.mjs) · [Disabled stages](https://github.com/MA-Hosni/ClickMenu/blob/3a30e9ca0e79374c746f797bf6c4520a141cea7a/tests/integration/migration-stages.mjs)

| Journey | Status | What crossed a real boundary |
|---|---|---|
| A paid visit | PARTIAL | B configures, places, monitors and progresses tickets. J one bill command, 75.000 accepted and 37.000 pending, separate paid fixture closes with no restart. P follows real protected handlers through three rounds, staff review 21000 millimes, allocations 0 + 10000 + 11000 and historical collected 21000. The zero line preserves its quantity. Browser fixtures and this ledger have different data. No single browser pair ran all 14 steps against that database |
| B turnover | PASS | P same QR, immediate release and replacement, generation checks, prior payment and label snapshots. B private receipt and deliberate restart |
| C shared | PASS | P ownership and real cookie proof, B multiple contexts, lost proof, exact retry, viewer restrictions and restart |
| D failures | PARTIAL | B injected errors, offline, blocked reads, out-of-order responses, reconnect, expiry, conflicts and recovery. P rollback and stale authority. Live provider outage NOT TESTED |
| E pause | PASS | P operations checks both races, blocked reclaim, original recovery, cancellation, bill, settlement and History. B ordering versus publication, catalog conflict, P approval and disabled gates |

| Contract | Status | Evidence |
|---|---|---|
| 1–3 vacant, invalid, simultaneous acquisition | PASS | P ownership and rounds, B F2 competing tabs |
| 4 viewer | PASS | P denied writes and B no private capability or action controls |
| 5 proof continuity | PARTIAL | B reload/navigation/reconnect, P cookie proof. Full device browser termination NOT TESTED |
| 6 additional tickets | PARTIAL | B repeated and pending orders, P distinct rounds. Every possible intervening preparation stage not individually traced |
| 7 rejection | PASS | P processing and B E1 whole pending ticket |
| 8 pending cancellation | PASS | P staff race and B F3 overlapping, late, missing-page and reordered feedback |
| 9 reset | PASS | P same bill and revoked authority, B latest review |
| 10 stale writes | PASS | P ownership and replay after reclaim |
| 11 requested bill | PASS | J requested, P subsequent work and B staff indicator |
| 12 changed review | PASS | P stale and equal-total rejection |
| 13 unfinished work | PASS | P pending through preparing across paid, zero and unpaid |
| 14 competing payments | PASS | P race, one payment, exact replay and immutable allocations |
| 15 paid release | PASS | P closure, release and revocation, J close |
| 16 fresh party | PASS | P available then reuse, B stale restart and previous-party isolation |
| 17 deliberate restart | PASS | B existing nine restart regressions retained, F4 tabs, offline, interrupted and delayed restart |
| 18 unpaid | PASS | P reason validation, outstanding preserved, collection excluded |
| 19 zero | PASS | P no payment on rejected-only and zero close |
| 20 lost responses | PASS | B original frozen identity and private retrieval, P checkout and tracking-recovery |
| 21 disconnected | PARTIAL | B passive Orders 30-minute clock, polling, trailing refresh and sound, P mocked delivery failures. Live Ably DEFERRED TO M07 |
| 22 disabled | PASS | P migration prefixes 3/4/5 including login, tables, QR, catalog, checkout, tracking, retry, status and logout. Deployment guard and B disabled cases |

## Eight G2 corrections

Original 27 focused tests run unconditionally in normal browser validation. The separate asset-backed run applies identical assertions. Existing [G1 evidence](../m06-g1/FINDINGS.md) is unchanged.

| ID | Status | Direct result |
|---|---|---|
| G1-01 | PASS identity, FAIL adjacent clearance | I 320/320 document and 288 link EN/FR/AR. G2 identity fr passes identity then fails clearance with fonts |
| G1-02 | PASS | Q 320 at both sizes, complete reference, header and status contained across locales |
| G1-03 | PASS | Q empty and focused 4.695, entered 12.454 |
| G1-04 | PASS | Q Arabic header opening/closing x19→76 and information 212→277. Multiple ranges and prose controls retained |
| G1-05 | PASS | Q exact string, Arabic + / prefix / digits x134→143→172. EN/FR 52→61→89 |
| G1-06 | PASS | Q one composite keyboard outline in both directions including forced colors |
| G1-07 | PASS | Q success first table, empty status, deliberate movement, passive refresh, failure and navigation. I Retry → button and next Tab |
| G1-08 | PASS | Q seventh record Grande endpoints share y130 EN/FR and y132 AR. Close and final money at least 99% in viewport |

## S9 and S10 evidence

- **Keyboard PARTIAL.** B and I Tab/Shift+Tab, dialog trapping, filters, disabled and removed actions, Escape, stale review, async errors and return. J Enter from hero, footer and Tables, Space on method, safe initial focus and nested Escape. Some scripts position focus directly before the sequence. Landscape probes missed one edge of two controls while center points remained available. Staff skip navigation and complete uninterrupted keyboard-only journeys need manual confirmation.
- **Semantics PARTIAL.** Playwright ARIA snapshots show a named h1 region and menu link in three locales, a French list item with table, status, time, item list, 19,500 TND and named actions, and an Arabic table button with accepted amount, QR and bill state. B checks alert counts, dialogs and focus. Error descriptions, icon names, selected navigation, busy states and live announcements need a complete speech pass. I flags sub-24px geometry in 29 states including local inline controls. Spacing and WCAG exceptions require individual review. These counts alone do not establish violations.
- **Contrast PARTIAL.** Computed foreground and first opaque background, sRGB linear luminance, opaque samples. Search canvas composites alpha. Search #666b5f on #eeeee5 4.69, filled 12.45. Login and Settings boundary #808675 on white 3.76. Muted settlement money #656b5f on white 5.49. Ticket and primary inverse #252b20 with white 14.53, rejection #9a302d on white 7.41. Requested table #252b20 on #fdf3df 13.19, border #7a4b00 6.73. Keyboard outline #29351e against white 12.94 at 2px. Normal text threshold 4.5, large and essential geometry 3. Disabled controls require usability review even where exempt. Forced colors and reduced motion emulated.
- **Zoom PASS for Chrome Arabic homepage only.** J uses Chrome persistent profiles with default page zoom level log(factor)/log(1.2), same window, no device scale override. At 100/200/400% measured inner dimensions 1280×940, 640×470, 320×235. DPR 1/2/4, visualViewport.scale 1 throughout, scroll widths 1280/640/320. Menu link works. Separate CSS root at 200% retains device dimensions and exposes G3-01–03. Firefox and WebKit Playwright homepage and anchor smoke passed at 375×820 with DPR 1. No device equivalence implied.
- **Arabic PARTIAL.** DM Sans, Cormorant Garamond and Amiri loaded in the Arabic home run. Joined text and punctuation legible in sampled headings, product options, table labels, left drawer, historical dates, request state and close choice. Arabic 320/375 enlarged positions above. Directional actions and price isolation survive ordinary layouts. Retain decimal precision and collection distinction. Enlarged cart collision and hero clipping are confirmed rendering issues. No verified dictionary error or specific copy replacement. Latin fixture names, reference numbers and TND are expected. Native judgment remains for diacritics, register, idioms, dates and recovery wording.
- **NOT TESTED** physical Safari/Android, screen-reader speech, physical touch and keyboard, native share, print/scan, cutouts and virtual keyboard. [Procedures](MANUAL_CHECKS.md). **DEFERRED TO M07** shared-IP demand (320 vs 240 scheduled reads/min), app-health.spec.ts discovery, hosted preparation, production rehearsal, live providers, server Sentry, private map upload and symbolication. No hosted application exercised.

## Review discipline

Karpathy limited the diff to evidence and separated fixture effects from application failures. Anthropic Frontend Design guided comparison of the serif hero, inset crop and service density. Impeccable informed the second pass at real font metrics and narrow localized labels. Vercel React Best Practices informed inspection of provider ownership, hydration and asynchronous focus. Web Design Guidelines informed keyboard order, visible targets, motion, text reflow and dialog return. The installed Next testing guidance informed the isolated fixture boundaries.

## Validation ledger

PowerShell on Windows, synthetic fixtures only. Clean git-tree exports without local environment files, loopback disposable configuration, telemetry disabled. Playwright coverage is local and outside the two hosted jobs.

| Command | Observation |
|---|---|
| npm ci --ignore-scripts --no-fund --no-audit --prefer-offline | Locked export installed. Existing ESLint 9 deprecation warning |
| npx tsc --noEmit --incremental false · npm run lint · npm test | PASS, 580 passed in 59 suites, zero skipped |
| npm run db:generate · npm run build | PASS, unchanged migration hashes and no schema drift, production build includes node scripts/check-private-maps.mjs |
| npm audit --omit=dev · npm audit | Both report zero vulnerabilities |
| npm run test:integration:schema with CLICKMENU_TEST_CHROME=1 | PASS disposable PostgreSQL 17, clean runs, upgrade, 3/4/5, browser cookie, handlers, M04–C. Expected injected failures. Linux interactive CLI skipped on Windows |
| npm run test:integration:catalog-review · npm run test:integration:image-lifecycle · npm run test:integration:transactions | PASS 10, 12 and 5 assertions |
| npm run test:integration:tracking-recovery · npm run test:integration:dine-in-orders | PASS 34 and 37 assertions |
| npm run test:browser:checkout with CLICKMENU_G2=check then matrix | PASS 27 and 55 |
| Same command with CLICKMENU_G3=matrix | PASS 55, repeated for curated output. 119 measurements per pass |
| CLICKMENU_G3=check | FAIL 1/27 as detailed in G3-01. Unmodified assertion, excluded from routine run by separate environment selection |
| CLICKMENU_G3=journey | PASS 23 twice. First draft 21/22 used an exact shorter bill label. Matched actual status wording and isolated the paid fixture before rerun |
| CLICKMENU_G3=display | PASS 3 engines. Initial profile setup inherited Chrome channel in other engines. Explicit engine selection restored the cross-browser probes |
| npm run test:browser:checkout without flags | PASS 396/396 including 27 G2 regressions and the new homepage entry smoke test |

[Workflow](../../../.github/workflows/ci.yml) covers quality and disposable PostgreSQL. Review the PR checks on the exact audit head. M06 final acceptance requires independent review.
