# ClickMenu acceptance inventory

## Current inventory

[Contract scenarios 1–22](../CONTRACTS.md#acceptance-scenarios) is authoritative. Each row links to that section by scenario number. Use distinct A and B browser contexts and authenticated staff, isolate fixtures and inspect durable records as well as the UI. **All 22 require full M07 replay.** The final column identifies particular checks within that replay. The hosted checks and owner observations in this table remain pending. Retained automated evidence only covers the indicated scope. No row is a final launch pass.

**Implementation key.** [Ownership](../../../features/orders/ownership.ts), [Session](../../../features/orders/session.ts), [Checkout](../../../features/storefront/useDineInCheckout.ts) with [server service](../../../features/orders/order-service.ts), [Settlement](../../../features/orders/settlement.ts), [Delivery](../CONTRACTS.md#delivery) with [tracking](../../../features/storefront/watch-tracking.ts), [H4](../M06_H4.md).

**Automated evidence key.** At the [accepted Batch B merge](https://github.com/MA-Hosni/ClickMenu/tree/764eeefa9692d136662fc78ebbf256e09e1d32a6), O [ownership](../../../tests/integration/ownership.mjs), R [rounds](../../../tests/integration/rounds.mjs), P [processing](../../../tests/integration/processing.mjs), S [settlement](../../../tests/integration/settlement.mjs), T [tracking recovery](../../../tests/integration/tracking-recovery-postgres.mjs), D [ordering and pause](../../../tests/integration/operations.mjs), I [installation](../../../tests/integration/schema-postgres.mjs) and B [browser regressions](../../../tests/browser/checkout-recovery.spec.mjs). V is the [G5 local visit](README.md). “Automated” means the named local behavior has retained automated evidence. “Partial” flags additional gaps in the full sequence. No database or restaurant rehearsal was run locally in Batch C. The [historical inventory](#historical-g5-record) describes earlier execution. Later evidence comes from [F4](../m06-f4/README.md), [A](../pre-m07-a/README.md), [A1](../pre-m07-a1/README.md), [Wi-Fi](../pre-m07-b/CORRECTIONS.md) and [H4 installation safety](../M06_H4.md#installation-safety-and-coverage).

| Contract | Scenario | Implementation · automation | Local status | Owner/device pending | Hosted and M07 replay pending |
|---|---|---|---|---|---|
| [1](../CONTRACTS.md#acceptance-scenarios) | Scan both phones without activation | Ownership · O, V | Automated | Camera and vacant state on both | QR origin, no visit or assignment |
| [2](../CONTRACTS.md#acceptance-scenarios) | Invalid then valid checkout | Checkout · O, B, A1 | Automated | Early edits survive initialization | One owner, ticket and conserved lines |
| [3](../CONTRACTS.md#acceptance-scenarios) | Concurrent first submissions | Ownership · O, B | Automated | Losing cart retained | Distinct keys, one winner and conflict |
| [4](../CONTRACTS.md#acceptance-scenarios) | Viewer isolation | Session · O, R, B, Wi-Fi | Automated | Shared lines only, clear explanation | No secrets, deny submit, cancel and bill request |
| [5](../CONTRACTS.md#acceptance-scenarios) | Credential continuity | Ownership · O, B | Partial | Terminate browser, relaunch and reconnect | Same proof, session and authority |
| [6](../CONTRACTS.md#acceptance-scenarios) | Coffee then cake | Checkout · A, R, S, V | Automated | Repeat at pending, confirmed, preparing and completed while open | Second ticket only cake, reconcile each ledger |
| [7](../CONTRACTS.md#acceptance-scenarios) | Reject first ticket | Session · P, B | Automated | Same owner can reorder | Session and owner survive rejection |
| [8](../CONTRACTS.md#acceptance-scenarios) | Pending cancellation | Session · R, P, B | Automated | Bill and cancelled history | Race confirmation, one transition, accepted totals intact |
| [9](../CONTRACTS.md#acceptance-scenarios) | Staff reset | Ownership · O, B | Automated | Review occupied table and audit | Identical visit, orders and balance, no owner |
| [10](../CONTRACTS.md#acceptance-scenarios) | Reject stale writes | Ownership · O | Automated | B deliberately claims | Deny A before and after B submits |
| [11](../CONTRACTS.md#acceptance-scenarios) | Bill request then another round | Session · R, P, V | Automated | Indicator and continued ordering | No reopening, correct combined bill |
| [12](../CONTRACTS.md#acceptance-scenarios) | Changed settlement review | Settlement · S | Automated | Refresh stale review | No payment on old revision even at equal amount |
| [13](../CONTRACTS.md#acceptance-scenarios) | Unfinished work | Settlement · S | Automated | Check blocking explanation | All three open ticket stages block paid, zero and unpaid |
| [14](../CONTRACTS.md#acceptance-scenarios) | Competing payments | Settlement · S, Wi-Fi | Automated | One staff outcome, reconcile retry | Different keys, winner replay, one immutable allocation set |
| [15](../CONTRACTS.md#acceptance-scenarios) | Paid release | Settlement · S, V, Wi-Fi | Automated | Verify C8 thanks and Close | Atomic payment, closure, revocation, release |
| [16](../CONTRACTS.md#acceptance-scenarios) | Turnover | Ownership · O, S, V | Automated | Fresh party scans same QR | No prior data, stale queued writes refused |
| [17](../CONTRACTS.md#acceptance-scenarios) | Deliberate restart | Checkout · B, F4 | Automated | Two paid tabs, two products preserved | Race, occupancy change, reload and disconnect, distinct bill only on submit |
| [18](../CONTRACTS.md#acceptance-scenarios) | Unpaid departure | Settlement · S | Automated | Reason and outstanding receipt | Reject missing reason, no collection |
| [19](../CONTRACTS.md#acceptance-scenarios) | Zero closure | Settlement · S | Automated | Check rejected-only and free visits | Finished balance zero, no payment, immediate release |
| [20](../CONTRACTS.md#acceptance-scenarios) | Lost acknowledgements | Checkout · O, R, B, A1, T | Automated | Recover first and later receipts | Original key, one ticket each, owner and private tracking retained |
| [21](../CONTRACTS.md#acceptance-scenarios) | Realtime degradation | Delivery · B, P, Wi-Fi | Partial | Observe polling, reconnect and payment | Exhaust/disconnect mock, reconcile without duplicates, live only if authorized |
| [22](../CONTRACTS.md#acceptance-scenarios) | Commercial installation and continuity | H4 · I, D, H4 | Partial | Owner-led M07 sequence below | Fresh install, repeat, refusal, populated increment and dashboard enable, pause and resume |

### Current decisions

- Scenario 6 supersedes the G5 stage coverage gap. Batch A exercised pending, confirmed, preparing and completed while the visit remained open. Rejected and cancelled cases remain distinct. [A1](../pre-m07-a1/README.md) protects early name and note edits during initial recovery classification without changing exact replay.
- C8 payment acknowledgement was independently accepted in [#68](https://github.com/MA-Hosni/ClickMenu/pull/68). Close and Order Again remain distinct. Native sharing, S9 accessibility and S10 language acceptance remain open with the [owner](OWNER_CHECKS.md).
- [Batch B](../pre-m07-b/CORRECTIONS.md) was independently accepted and merged via [#82](https://github.com/MA-Hosni/ClickMenu/pull/82) at `764eeefa9692d136662fc78ebbf256e09e1d32a6`. Retained local evidence covers 80 real Chrome customer contexts, five staff contexts, 30 tables and 15 minutes on a shared customer IP. Browser-associated request clients sent 20 simultaneous submissions. Ten competing payment pairs produced ten single winners. No unintended 429, duplicate or lost confirmed write, unauthorized disclosure or duplicate payment was observed in ordinary operation.
- The historical 767 ms context and 568 ms tracking synchronized p95 results exceeded 500 ms. Both are accepted local stress exceptions. Preserve [wave data](../pre-m07-b/pressure.md) and [original evidence](../pre-m07-b/README.md). The subsequent [counter correction](../pre-m07-b/CORRECTIONS.md#final-postgresql-accounting-correction) verified delayed and concurrent charges separately. It did not rerun the restaurant journey. Preserve terminal recovery, independent aggregate windows, rollout overlap exposure and clock synchronization requirements. Real networks, device browsers, hosted latency and provider quotas remain unverified.
- Scenario 22 replaces the historical prefix exercise. H4 automation covers empty PostgreSQL 17, unchanged repeat schema, ledger and data, incompatible or incomplete targets and a future increment preserving populated records and constraints. **Owner-led M07 still required.** Initialize administrator, sign in, manage table and register QR, verify catalog access, publish and review prices. Disable optional realtime and check fallback. In the isolated rehearsal, enable new orders from restaurant settings and submit an authorized visit order. Pause new orders in the dashboard and reload to verify the saved state. Confirm browsing, tracking, exact recovery, processing and settlement still work while a fresh checkout is refused. Resume in the dashboard and verify a fresh eligible checkout succeeds. Settle the test visit, restore the intended mode and sign out. Rehearse live delivery only if applicable and separately authorized.
- Digital QR camera verification remains NOT TESTED. Optional browser printing remains available. Printer ownership, paper, print completion and physical print quality are OUTSIDE APPROVED SCOPE. Earlier paper requirements below are historical only.

## Historical G5 record

The following original assessments retain their G5 meaning and are superseded for current decisions by the inventory above. Prior pending tasks, printing references and migration prefixes do not define today's release scope.

**Keep S9, S10 and M06 open.** Accept the demonstrated local transaction and homepage semantics for independent review. Run the [owner checks](OWNER_CHECKS.md) before final sign-off. No new confirmed application blocker in the tested flow.

## Reading the evidence

The [G3 record](../m06-g3/ACCEPTANCE.md) remains the historical source for each row, including measurements and the original 26/27. PASS recommends retaining the stated scope only. PARTIAL requires the named missing evidence. FAIL denotes a reproduced defect. Prior results are carried forward where the relevant behavior did not change.

- S source, V visual inspection, I [G3 measurements](../m06-g3/README.md), J [G3 scenarios](../../../tests/browser/acceptance.mjs). Historical captures and display measurements are distinct from fresh tests.
- B [isolated browser suite](../../../tests/browser/checkout-recovery.spec.mjs), Q [G2 browser assertions](../../../tests/browser/quality-regressions.mjs), [G4 checks](../../../tests/browser/resilience.mjs), H [heading cases](../../../tests/browser/acceptance.mjs). These use controlled fixtures.
- P [PostgreSQL integrations](../../../tests/integration), T [real browser transaction](../../../tests/e2e/visit.mjs) with [walkthrough and independent ledger](README.md). Only T connects the browsers to the same local restaurant.
- [Plan K–O](../M06_PLAN.md) and [register](../M06_REGISTER.md). A–H in manual limitations refer to the owner checklist.

## Safeguards, register, journeys, scenarios and G2

| Requirement | G3 | G5 recommendation | Verification and limits |
|---|---|---|---|
| Reuse, feature separation, demand loading | PASS | PASS | S diff limited to fixture/testing and docs. P overview five statements at both 1 and 50 tables. Existing drawers and refresh ownership preserved |
| Immutable money, stale composition, variants and free lines | PASS | PASS | B F2, D and E3. P settlement includes replay, same-total conflict, rollback, allocations and turnover |
| Legacy versus session transitions | PASS | PASS | B E1, P processing and dine-in. Reasoned staff cancellation while unpaid differs from legacy rules. Customer pending only |
| Catalog review, availability, drafts | PASS | PASS | B E2/E5 and P catalog-review, image-lifecycle. Revision conflicts, option coverage, upload recovery and discard |
| QR tradeoff, ownership and reconciliation | PASS | PASS | P ownership, rounds and B F2–F4. Shared reads remain possible via valid permanent entry, actions require separate authority |
| S1 typography and spacing | PARTIAL | PASS | G4 responsive cart, long hero and fallback typography. V matched heading pairs and visit |
| S2 semantic color | PARTIAL | PARTIAL | Q and G3 sampled contrast. Exhaustive disabled, border and photographic contrast remains outside the measured sample |
| S3 inputs, buttons, safe areas and small screens | FAIL | PARTIAL | G4 clears fixed actions. Device insets and virtual keyboards pending A/B |
| S4 QR | PARTIAL | PARTIAL | B generation, rotation, download/print handling. Paper scan and native print NOT TESTED |
| S5 French | PARTIAL | PARTIAL | G4 clears FR footer. Native wording review pending C |
| S6 logical sheets | PARTIAL | PARTIAL | V left RTL History, phone confirmation, B nested focus, reduced motion. Real rotation/insets pending |
| S7 transient states and alerts | PARTIAL | PARTIAL | I and B transient and ambiguous states. G4 image recovery passes. Announcement speech pending E/F |
| S8 primary matrix | PASS | PASS | I 48 primary and 71 secondary historical results, G4 targeted reflow checks |
| S9 integrated accessibility | FAIL | PARTIAL | Q, G4, H and keyboard coverage. Complete device, keyboard and speech checks A–F |
| S10 Arabic | FAIL | PARTIAL | Q geometry, G4 Arabic cart and hero, H long Arabic heading. Native language and device checks A–C and E remain |
| C1 discovery | PASS | PASS | B F1 rail and reset, search, dietary, empty recovery |
| C2 products | PASS | PASS | B/V images, unavailable and mixed product cards. Homepage fallback separate |
| C3 customization | PASS | PASS | B configuration with optional extras, repeated simple additions, configured duplicate protection. T also covers the successful path |
| C4 cart and placement | PARTIAL | PASS | B frozen intent, tabs and storage recovery. G4 fixed bar and T configured cart and placement |
| C5 contextual navigation | PASS | PASS | J footer, B owner and viewer destinations |
| C6 authority | PASS | PASS | P ownership and B private receipt transfer, reset, proof loss, retained viewer draft. T also covers the successful path |
| C7 rounds and bill | PASS | PASS | B/J requested and pending, cooldown and overlapping uncertainty, P rounds. No inferred payment. T also covers the successful path |
| C8 completion | PASS | PASS | B restart cases and J paid Close, zero restart commands. Physical sharing pending separately. T also covers the successful path |
| A1 staff hierarchy | PASS | PASS | V tickets, elapsed state, amount and primary action above secondary actions |
| A2 history and overview endpoints | PASS | PASS | P operations and B E3 cursor isolation and detail binding |
| A3 ordering foundations | PASS | PASS | P switch races, fail closed and approved initialization on disposable data only |
| A4 Tables | PASS | PASS | B load/error, stale recovery, rename and replacement. Q explicit vs passive focus |
| A5 management | PARTIAL | PARTIAL | B QR lifecycle and reset, P generation isolation. Physical printing remains |
| A6 settlement | PASS | PASS | B drawer pages and recovery. P whole-visit eligibility and encrypted recovery boundaries. T also covers the successful path |
| A7 financial confirmation | PASS | PASS | J Escape and safe focus, B outcomes and stale review. P atomic close. T also covers the successful path |
| A8 staff navigation | PASS | PASS | B E5 default, deep links, login/logout, history, draft retention, expanded and collapsed navigation |
| A9 Orders | PASS | PASS | I ticket positions, B stale legacy confirmation, locked failure feedback, sound and 30-minute virtual clock. T also covers the successful path |
| A10 Menu | PASS | PASS | B E2 category protection, availability and failed publication. P approval and image integrity |
| A11 History | PASS | PASS | B E3 normalized and retained sources, V collection difference, P Tunis boundaries and historical labels. T also covers the successful path |
| A12 Settings | PASS | PASS | B E4 navigation during writes, trailing read and cooldown. P paused service |
| A paid visit | PARTIAL | PASS | T one continuous two-round paid visit, including History. Synthetic local card record only |
| B turnover | PASS | PASS | T distinct visit, verified retired credential on viewer request, no carried cart or owner authority, original receipt retained. P label snapshot. Public reads remain authorized |
| C shared | PASS | PASS | P ownership and real cookie proof, B multiple contexts, lost proof, exact retry, viewer restrictions and restart |
| D failures | PARTIAL | PARTIAL | B injected errors, offline, blocked reads, out-of-order responses, reconnect, expiry, conflicts and recovery. P rollback and stale authority. Live provider outage NOT TESTED |
| E pause | PASS | PASS | P operations checks both races, blocked reclaim, original recovery, cancellation, bill, settlement and History. B ordering versus publication, catalog conflict, P approval and disabled gates |
| 1–3 vacant, invalid, simultaneous acquisition | PASS | PASS | P ownership and rounds, B F2 competing tabs |
| 4 viewer | PASS | PASS | P denied writes and B no private capability or action controls |
| 5 proof continuity | PARTIAL | PARTIAL | B reload/navigation/reconnect, P cookie proof. Full device browser termination NOT TESTED |
| 6 additional tickets | PARTIAL | PARTIAL | B repeated and pending orders, P distinct rounds. Every possible intervening preparation stage not individually traced. T also covers the successful path |
| 7 rejection | PASS | PASS | P processing and B E1 whole pending ticket |
| 8 pending cancellation | PASS | PASS | P staff race and B F3 overlapping, late, missing-page and reordered feedback |
| 9 reset | PASS | PASS | P same bill and revoked authority, B latest review |
| 10 stale writes | PASS | PASS | P ownership and replay after reclaim |
| 11 requested bill | PASS | PASS | J requested, P subsequent work and B staff indicator. T also covers the successful path |
| 12 changed review | PASS | PASS | P stale and equal-total rejection |
| 13 unfinished work | PASS | PASS | P pending through preparing across paid, zero and unpaid |
| 14 competing payments | PASS | PASS | P race, one payment, exact replay and immutable allocations |
| 15 paid release | PASS | PASS | P closure, release and revocation, J close. T also covers the successful path |
| 16 fresh party | PASS | PASS | P available then reuse, B stale restart and previous-party isolation. T also covers the successful path |
| 17 deliberate restart | PASS | PASS | B existing nine restart regressions retained, F4 tabs, offline, interrupted and delayed restart |
| 18 unpaid | PASS | PASS | P reason validation, outstanding preserved, collection excluded |
| 19 zero | PASS | PASS | P no payment on rejected-only and zero close |
| 20 lost responses | PASS | PASS | B original frozen identity and private retrieval, P checkout and tracking-recovery |
| 21 disconnected | PARTIAL | PARTIAL | B passive Orders 30-minute clock, polling, trailing refresh and sound, P mocked delivery failures. Live Ably DEFERRED TO M07 |
| 22 disabled | PASS | PASS | P migration prefixes 3/4/5 including login, tables, QR, catalog, checkout, tracking, retry, status and logout. Deployment guard and B disabled cases |
| G1-01 | PASS identity, FAIL adjacent clearance | PASS | Q asset-backed identity and adjacent clearance now pass in all languages |
| G1-02 | PASS | PASS | Q 320 at both sizes, complete reference, header and status contained across locales |
| G1-03 | PASS | PASS | Q empty and focused 4.695, entered 12.454 |
| G1-04 | PASS | PASS | Q Arabic header opening/closing x19→76 and information 212→277. Multiple ranges and prose controls retained |
| G1-05 | PASS | PASS | Q exact string, Arabic + / prefix / digits x134→143→172. EN/FR 52→61→89 |
| G1-06 | PASS | PASS | Q one composite keyboard outline in both directions including forced colors |
| G1-07 | PASS | PASS | Q success first table, empty status, deliberate movement, passive refresh, failure and navigation. I Retry → button and next Tab |
| G1-08 | PASS | PASS | Q seventh record Grande endpoints share y130 EN/FR and y132 AR. Close and final money at least 99% in viewport |

## G4 and G5 follow-up

| Requirement | Earlier result | Recommendation | Evidence and boundary |
|---|---|---|---|
| G3-01 footer | FAIL | PASS | [G4](../m06-g4/README.md) obstruction 13/24 → 0/24, Q 27/27. Physical insets separate |
| G3-02 cart | FAIL | PASS | G4 enlarged label 0 → 163px at 320px, all three locales. T uses real totals |
| G3-03 homepage | FAIL | PASS | G4 long identity 468/468/422 → 320px. H checks containment again |
| G3-04 fallback | FAIL | PASS | G4 zero line height → 19.5/39px at 100/200% root size |
| Capture retention | FAIL on temporary outputs | PASS | [Policy](../m06-g3/README.md#reproduction), [unit tests](../../../tests/browser/audit-captures.test.mjs) and separate retained H and T directories after exit |
| Heading | G3 observation | PASS | H one named primary heading and region, menu link activated. Speech remains NOT TESTED |

## Plan N and O

| Slice or matrix | Historical coverage | Current recommendation | Evidence still needed |
|---|---|---|---|
| N1 shared | G3 S1–7 | PARTIAL | G4 and Q address layout. Paper QR, speech and device review |
| N2 reads | A2 | PASS | P paging, dates and disabled migration stages. Disposable only |
| N3 gates | A3/A12 | PASS | P races and B recovery. No hosted activation |
| N4 Tables | A4–7 | PARTIAL | T paid, B/P other outcomes. Physical QR still pending |
| N5 workspaces | A9–12 | PASS | B and P, T tickets and receipt. Provider delivery separate |
| N6 shell | A8 | PARTIAL | B links and draft retention. Physical safe areas pending |
| N7 customer | C1–8 | PARTIAL | B and T independent contexts. Physical phones and native sharing pending |
| N8 integrated | S9/S10 | PARTIAL | [Owner A–H](OWNER_CHECKS.md) is the single sign-off checklist, including the G3 manual requirements. Complete each platform separately, including the three staged financial outcomes in C and the required-choice applicability check in E |
| O phones 320/375/390/430 | I and G3 failures | PARTIAL | G4 phone matrix and H 320/375. Real keyboards and scans pending |
| O tablet 768/1024 | I and B rotation | PARTIAL | Physical touch, orientation and drawer insets |
| O desktop 1280/1440 | I and G3 browser zoom | PARTIAL | H 1280 CSS scaling, T staff desktop. Owner D/F keyboard, zoom and NVDA |

## Decision boundaries

**Engineering coverage gap.** Scenario 6 verifies subsequent work, including a completed first round in T. No exhaustive browser trace for every intervening preparation state. Preserve separate P and B evidence. No claim of exhaustive contrast coverage or a live disconnected-provider rehearsal.

**NOT APPLICABLE** to the approved permanent QR model is a requirement to hide all current shared items from a former diner still holding the QR. [Ownership rules](../CONTRACTS.md) protect private information and mutations. Changing shared visibility requires a separate product decision.

**NOT TESTED** in G5 are physical phones, native sharing, printing, hardware scanning, speech and native linguistic sign-off. **DEFERRED TO M07** are shared-IP capacity analysis, smoke discovery, hosted preparation, production device rehearsal, live providers, server Sentry ingestion, private maps and symbolication and remaining release gates. M07 has not started.
