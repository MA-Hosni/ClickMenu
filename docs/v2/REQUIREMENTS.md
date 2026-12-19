# ClickMenu V2 | Daily restaurant ordering

## Owner amendments of 14 December 2026 following M04 review

These decisions supersede the original general idle and review rules only in the following cases.

- **M04-A.** A visible, authenticated Orders screen must keep receiving tickets even after hours without input. Pause hidden screens, refresh on return and retain all session limits. Other admin screens and customer inactivity rules are unchanged.
- **M04-B.** Removing or restoring one reviewed dish through quick availability must keep other reviewed dishes orderable. Preserve the existing approval only for a verified availability-only change under the [catalog contract](CONTRACTS.md#m04-restaurant-processing). Never create an approval this way. Full saves still require fresh review.


**Owner amendment · 14 December 2026 · target 20 December 2026.** This specification supersedes conflicting decisions in the [original 74 requirements](https://github.com/MA-Hosni/ClickMenu/blob/487b193545e754cf85fcfebf4494b0c1dede3000/docs/v2/REQUIREMENTS.md) and cancels V04 and the rest of the original implementation queue. Deliver a complete ordering, billing and table reuse cycle first. The [roadmap](ENGINEERING.md) defines sequencing, the [contracts](CONTRACTS.md) define safeguards and acceptance, and the [handoff](HANDOFF.md) distinguishes shipped work from plans. Only the owner can change scope.

## Digital QR acceptance · owner clarification

Verify generation, preview, digital download, native camera scanning from a screen, replacement after rotation and reuse after turnover through the [owner walkthrough](m06-g5/OWNER_CHECKS.md). Printer integration, paper, printed replacement cards, native print completion and physical print quality are outside acceptance. Existing browser printing is optional. No physical scan has been signed off.

## Table and access

One physical table has at most one active session, one ordering browser at a time, one combined bill and at most one final payment. The permanent QR survives turnover. Scanning a valid QR opens browsing without activating anything. No manual activation, registration, accounts, identification, names, guest numbers, joining, approval or matching step. No transfers, combinations or staff entry. A group orders on one phone.

Every valid table QR holder may see only the current session's shared orders, statuses and itemized bill. **Accepted risk:** a copied QR can be used remotely to view this information or attempt the first order at a free table. Never share customer information, private notes, ownership metadata, tracking links, secrets or past sessions. The QR alone cannot control an owned session. Keep validation, server authorization, abuse limits and secure revocable credentials.

The first successful checkout commits the session, assignment, exclusive browser authority, first ticket and dependent records together. Invalid or rejected checkout creates none. Concurrent first orders have one winner. A later staff rejection of that ticket preserves the session and owner. Keep authority through refresh, restart and disconnection while the credential remains valid. A losing phone keeps its cart, sees why another device manages the order and cannot submit.

Only authorized staff can explicitly reset ownership for an unavailable phone. Audit and revoke authority immediately. Preserve the active session, every ticket and outstanding bill. The next fresh successful submission may claim it. Never restore a revoked credential or convert a stale request into a claim after reset or turnover.

## Tickets and service

- Only the owner can add rounds, cancel a whole pending order or request the bill. Allow unlimited independent submissions even during pending, confirmed, preparing or completed rounds. Send only new cart contents. Group history by round and time. No customer edits, quantity changes or cancellation after confirmation.
- Keep products, options, validation, order-level notes, multilingual catalog, server pricing and immutable submitted snapshots. Preserve cart, exact pending request, idempotency key, tracking and recovery. Distinguish offline, awaiting verification, accepted submission and failed submission.
- Staff accept or reject a whole pending ticket. Normal path **Pending → Confirmed → Preparing → Completed**. Rejected and Cancelled end processing. Staff can cancel an unpaid order with a mandatory reason. Preserve history. Never alter a closed session or paid record. No item decisions, partial processing, cancellation approvals, ready/served steps, stations or bulk actions.
- Revalidate availability on submission. Quick changes preserve existing orders and concurrent catalog edits. Show elapsed time, live visual updates and optional staff sound. No configurable thresholds.

## Bill and closure

Show one itemized bill in integer millimes from submitted prices, including confirmed, preparing and completed orders. Show pending work separately without adding it to the accepted amount. Exclude rejected and cancelled tickets. Keep differently priced variants distinct. A bill request simply notifies staff. Ordering continues and staff may settle without a request.

Every closure requires all tickets completed, rejected or cancelled. Resolve unfinished work explicitly. Never discard work or close by timer. Serialize with new orders and require fresh reviewed amounts. Reject changed bills for renewed review, even on concurrent attempts.

| Staff action | Required result in one commit |
| --- | --- |
| Positive balance paid | Explicitly confirm the entire current amount as Cash, Card or Other. Record one immutable payment with allocations and close. |
| Zero balance | Explicitly close without a payment. |
| Unpaid departure | Explicitly confirm with mandatory reason. Preserve outstanding amount and unpaid outcome. Never count it as collected revenue. |

Every closure immediately releases the table, ends ownership and live access, preserves financial and order history and isolates the next party. Reuse the same QR. After payment show confirmation, thanks and **Order Again**. That action starts fresh ordering. Only a successful new submission creates another session with a separate bill.

No early, multiple, partial, split or individual payments, reopening, reversal UI, calculator, gateway, card details, automatic money movement, printer integration or required PDF. Keep digital bills without fiscal certification claims. No discounts, promotions or complimentary-item workflow. Legitimate zero-priced products and options remain valid.

## Interfaces

Keep the current single-page menu, selection, cart and checkout. Contextual floating actions expose orders and bill to viewers and additionally new rounds, eligible cancellation and bill request to the owner. Explain read-only mode and hide unauthorized controls. Preserve mobile accessibility, keyboard use, English, French, Arabic and RTL. No assistance, waiter calls or reviews.

Exactly five primary admin sections under shared administrator authentication, without individual accounts or roles.

| Section | Daily tasks |
| --- | --- |
| Tables | Responsive cards show label, available/occupied, current amount, order count, duration and bill request. Drawer or modal shows details, tickets and statuses, itemized bill, payment, zero/unpaid closure and ownership reset. |
| Orders | Improve the existing dashboard incrementally with filters, clear whole-order actions, elapsed time, visual updates and optional sound. |
| Menu | Preserve catalog management and add quick availability. |
| History | Sessions by date and table with orders, final amount, payment method where applicable and paid, zero-balance or unpaid outcome. Keep older history sources separate. |
| Settings | Preserve existing restaurant configuration. Add simple ordering on/off. Off prevents first and additional submissions while browsing and ongoing service continue. Server intake remains authoritative. |

Keep staff photo controls and actionable upload errors. Capacity, lifecycle and audit diagnostics remain operator-only under UX-2. No separate overview, analytics, kitchen, cashier, assistance, staff entry, advanced reports, device management, floor plan or zones.

## Original decision register

Each row classifies the original decision as a whole. I = already implemented at the PR #48 baseline, R = retained in simplified V2, M = modified by the owner amendment, P = partially retained, D = deferred to V3, S = superseded. A target is a delivery obligation, never proof of completion. See [V3 backlog](V3_BACKLOG.md) for deferred portions.

| Original | Status | Disposition |
| --- | --- | --- |
| BR-01 | M | Staff activation becomes first successful submission (M02) |
| BR-02 | M | Device approvals become QR reads and exclusive owner writes (M02–03) |
| BR-03 | P | New tickets and cart isolation stay, cancellation covers whole pending tickets (M03) |
| BR-04 | M | Whole orders end at completed, replace quantity stages and C2/C3 exceptions (M04) |
| BR-05 | S | Personal totals replaced by one shared bill (M03) |
| BR-06 | R | Full combined settlement (M05) |
| BR-07 | D | Early payment and warnings |
| BR-08 | M | Payment always closes and releases (M05) |
| BR-09 | D | Staff order entry |
| BR-10 | P | Bill notification only, no ordering lock or help queue (M03) |
| BR-11 | D | Visit transfer |
| BR-12 | D | Table combination |
| BR-13 | M | Reject the entire pending ticket, no substitutions (M04) |
| BR-14 | D | Pending quantity reduction |
| BR-15 | D | Confirmed cancellation requests and approval holds |
| BR-16 | P | Keep immutable reversal infrastructure, defer correction workflow (M05) |
| BR-17 | P | Unpaid amount and reason stay, defer classifications and day-end queue (M05) |
| BR-18 | S | New session replaces paid reopening (M05–06) |
| BR-19 | S | No verification of arrivals, close explicitly before reuse (M02–05) |
| BR-20 | R | Preserve cart, request, key and recovery across failures (M02–03) |
| BR-21 | D | Assistance lifecycle and reminders |
| BR-22 | R | No promotions, discounts or comp workflow (M05) |
| BR-23 | D | Staff order defaults and guest allocation |
| BR-24 | M | Resolve all work and check fresh bill before payment (M05) |
| BR-25 | M | Terminal tickets required, closure releases immediately (M05) |
| BR-26 | M | Five admin sections only (M06) |
| BR-27 | D | Remembered operational page and landing preferences |
| BR-28 | D | Live overview metrics |
| BR-29 | P | Responsive occupancy cards and bill indicator, omit advanced states (M06) |
| BR-30 | R | Flat table list (M06) |
| BR-31 | P | Session drawer and guarded actions, omit guest and transfer tools (M06) |
| BR-32 | P | Retain readable existing board, defer kitchen redesign (M04) |
| BR-33 | M | Whole-ticket staff actions only (M04) |
| BR-34 | D | Preparation stations |
| BR-35 | P | Elapsed time only (M04) |
| BR-36 | P | Settlement in Tables, defer cashier tabs (M05–06) |
| BR-37 | R | Manual cash, card or other (M05) |
| BR-38 | D | Cash tender and change calculator |
| BR-39 | R | Digital bill only (M03–06) |
| BR-40 | M | Floating actions on existing single page (M06) |
| BR-41 | M | Shared round timeline replaces personal timeline (M03–06) |
| BR-42 | P | Live visuals and optional staff audio, defer vibration (M04) |
| BR-43 | P | Anonymous use stays, defer guest numbering and nicknames (M02) |
| BR-44 | M | Redacted current bill for all valid QR holders (M03) |
| BR-45 | M | Thanks and explicit Order Again after paid release (M05 functionality, M06 integration) |
| BR-46 | P | Browse and preserve cart, no approval step (M02–06) |
| BR-47 | D | Physical matching number |
| BR-48 | M | First order replaces approval in atomic activation (M02) |
| BR-49 | D | Join expiry and rejection |
| BR-50 | R | Persistent revocable browser authority (M02) |
| BR-51 | M | Staff reset replaces participant revocation (M02) |
| BR-52 | D | Verified identity recovery |
| BR-53 | P | Keep rate and intake guards, omit join controls (M02) |
| BR-54 | I | Shared admin authentication and 12-hour sessions (I03) |
| BR-55 | P | Device and audit foundation exists, integrate every new mutation (M02–06) |
| BR-56 | P | Keep credential, rotation, settlement and unpaid safeguards, defer advanced actions (M02–06) |
| BR-57 | M | Simple ordering switch under server gate (M06) |
| BR-58 | R | Quick availability and checkout revalidation (M04) |
| BR-59 | P | Existing configuration and operator-only diagnostics stay, defer advanced settings (M06) |
| BR-60 | I | Single restaurant per installation |
| BR-61 | I | Modular monolith |
| BR-62 | P | D02 assignment constraints exist, implement occupancy lifecycle (M02–05) |
| BR-63 | M | Keep separate state records but payment always ends ordering (M05) |
| BR-64 | P | D02 conservation stays, synchronize groups per ticket (M02–04) |
| BR-65 | P | D02 immutable receipt guards exist, implement full allocation (M05) |
| BR-66 | D | Paid cancellation and resettlement |
| BR-67 | P | Visit-bound proof stays, defer personal identity and transfers (M02) |
| BR-68 | I | Vercel and Ably Free foundation, 0 TND ceiling (I03) |
| BR-69 | P | Staff invalidation exists, extend to operations (M04–05) |
| BR-70 | P | Reuse locks, receipts and revisions in new commands (M02–06) |
| BR-71 | I | Existing feature boundaries and UI system |
| BR-72 | I | Canonical chain and migration compatibility (D02/I03), retain owner cutover gate |
| BR-73 | R | Extend CI through multi-device release rehearsal (M02–07) |
| BR-74 | R | Reviewable milestones, flags and evidence at each handoff (M01–07) |
