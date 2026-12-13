# ClickMenu V2 | Owner-approved requirements

Approved 2026-12-13. Read [handoff](HANDOFF.md) and [engineering plan](ENGINEERING.md) with this file. Each numbered line is binding. Later owner choices supersede earlier options. No Qwen transcript or chat memory required. No V2 application work is implied by this document.

## Product and ownership • 01–10

01. Staff activation only. Permanent table QR opens browsing. Staff may activate explicitly or by approving the first guest. No activation on scan or first order. Configurable modes belong to V3.
02. Staff approval is mandatory for each customer device. Anyone with a QR can request access. Possession of the link alone never grants access to orders, bills, service requests or a visit. No open or customer PIN mode in V2.
03. Customers can cancel individual pending items they own. Their previous rounds remain visible and never enter the cart automatically. Every fresh submission sends only the new cart as a separate kitchen ticket.
04. Pending → confirmed → preparing → ready → served. Ready means awaiting delivery. Served means delivered. Pending may be rejected or cancelled. Confirmed cancellations require approval. No direct cancellation from preparing onwards. C2 permits staff to correct an erroneous preparing state to confirmed only when cooking never started, with explicit confirmation, reason and audit. C3 permits audited discarded only for physically discarded preparing or ready quantities during exceptional closure. Retain their charges in the closure ledger.
05. Show personal total first. Separate shared bill button subject to 44. Personal totals do not create individual payment obligations.
06. One combined settlement of the full outstanding balance. No partial, per-person or split tender payments.
07. Warn on confirmed, preparing or ready quantities and require explicit confirmation to pay early. Kitchen work continues after payment. Apply 24 and 66.
08. Manual release plus atomic Pay & Release. Payment alone leaves the table occupied. Enforce 25 before either part of the combined action.
09. Staff may take verbal orders without a customer phone or account. Same pricing, availability, kitchen, visit and billing rules.
10. Assistance types include waiter, water, cutlery, bill and other help. Bill requests use the same workflow everywhere. One request blocks new orders for everyone until staff reopen. Existing fulfillment continues. Staff may settle directly after a verbal request.

## Exceptions • 11–25

11. Staff move a whole visit to an available table. Preserve participants, bill, payments and ticket history. Release old assignment and notify kitchen of current destination. No individual transfers.
12. Combine available tables before ordering under one visit. Every assigned QR supports approved joining. No merging visits with orders.
13. Reject unavailable pending quantities individually with a reason. Notify affected guest, remove rejected amount and leave other items intact. No automatic substitutions.
14. Reduce own pending quantity, e.g. five to three. Preserve two cancelled units. Increases require a new order.
15. Guest may request cancellation of confirmed items. Staff approve or deny before preparation. Never retroactively cancel preparing food. The first committed change wins. Hold only the confirmed quantity under cancellation review.
16. Reverse a payment only with confirmation, reason and permanent history. A released visit stays separate from subsequent occupants, even after reversal.
17. Exceptional unpaid closure records reason and amount. Distinguish walkout, waiver, erroneous visit and other with explanation. Preserve charges and distinguish losses from waivers. No silent auto-close. Maintain a live end-of-day unresolved visit list.
18. Staff may reopen ordering after payment while still occupied. Paid 60 DT plus new coffee 4 DT leaves 4 DT due. Never overwrite the first payment. Customer may request reopening.
19. Require staff verification for every new arrival, including occupied tables. Show staff current occupancy before approval. Never silently attach the next party. Resolve forgotten visits before admitting a different party.
20. Keep cart, exact submitted payload and original idempotency key through connectivity loss. Show awaiting verification, offline, confirmed submission or rejected outcome distinctly. Reconcile and retry with the same key. Never replay into a later visit.
21. One active assistance request per visit and type. Requested → acknowledged → resolved, with cancellation before resolution. Show acknowledgement to guests. Default reminder cooldown is 60 seconds. Repeated bill requests do not generate repeated alerts.
22. No discounts, promotional systems or complimentary items. Exceptional closure accounting in 17 is distinct.
23. Staff orders default confirmed, with pending option. Associate with existing guest or new unnamed guest without device.
24. Resolve every pending item and outstanding cancellation request affecting settlement before payment. Refresh warnings if the bill changes.
25. Block normal release until all quantities are served, cancelled or rejected and the balance is settled. No automatic release. Never use unpaid closure to silently discard unfinished work.

## Interfaces • 26–45

26. Shared admin navigation and dedicated Overview, Tables, Kitchen, Cashier, Assistance, New Order, Menu, History and Settings pages. All authenticated staff can switch freely. History covers visits, orders and payments. Reviews deferred to V3.
27. Remember last operational page per device. Default to Overview after authentication. Never restore an arbitrary redirect.
28. Live overview includes occupied/total tables, pending orders, preparing and ready quantities, bill and assistance requests, today's collections, outstanding balance and unpaid losses. Distinguish reversals. No advanced analytics.
29. Filterable table card grid with label, duration, balance, fulfillment and active requests. Include available, occupied, bill requested, paid but occupied and needs attention indicators. No floor plan.
30. Flat table list only. Zones deferred to V3.
31. Desktop side panel, mobile full-screen sheet and optional detail view. Show participants, rounds, statuses, balance, payments and assistance. Expose add order, transfer, bill request/reopen, settlement, release and exceptional closure subject to guards.
32. Desktop kitchen Kanban with pending, confirmed, preparing and ready. Compact mobile list. Keep ticket, table, quantities and age clear when states differ. Served items move to history.
33. Individual and bulk confirm, prepare and ready actions for eligible quantities. Individual rejection. Waiter can mark served. Never advance hidden, ineligible or already transitioned quantities by accident.
34. Configurable preparation stations with product assignments and optional display filters. Provide all-stations view including unassigned items. No station permissions.
35. Elapsed timers with configurable visual thresholds. Default to warnings at 10 minutes and critical at 20 minutes per stage. No repeated escalation.
36. Cashier tabs for requested bills, active tables and payments including reversals. Staff breakdown by guest and round. Table panel delegates to identical actions.
37. Manually record cash, bank card or other. No gateway, card details or automatic money movement.
38. Optional cash received field, quick amounts and calculated change. For 76.500 DT due and 100 DT received, return 23.500 DT. Record 76.500 DT as payment.
39. Digital bill only. No receipt printing, printer integration or fiscal certification claims.
40. Mobile bottom navigation for Menu, My orders, Bill and Assistance. Floating cart when nonempty. Preserve browsing without joining.
41. Personal timeline grouped by round and submission time. Show individual quantities, prices, states and eligible actions.
42. In-app updates, optional sound and supported vibration. No background push. Keep visual alerts usable without audio.
43. Automatic Guest numbers with optional nickname. No mandatory identity details or customer accounts.
44. Only approved participants see anonymous shared itemized totals with quantities. No guest grouping, nicknames, identifiers, notes or ownership metadata in the shared API response. Keep differently priced variants distinct.
45. Paid screen shows confirmation, own order history, final summary, thanks and request to order again while occupied. No feedback invitation, reviews or redirect. Release ends live access.

## Access and operations • 46–60

46. Let customers browse and build a cart first. Trigger approval on first attempted submission or protected action. Preserve cart through approval. Approval itself does not submit an order.
47. Temporary matching number on phone and staff screen for physical comparison. Handle collisions among active requests. The number is never a password or sufficient for authorization.
48. First approval and visit activation are atomic. Allow explicit activation for staff service. Concurrent first approvals cannot create competing visits.
49. Expire pending requests server-side after five minutes. Allow retry without losing cart. Staff may reject. Do not disclose other guests.
50. Keep authorization through reload, browser restart or network loss until visit ends or credential is revoked.
51. Staff can revoke one participant immediately without deleting orders or affecting other guests.
52. Physically verify before restoring an existing guest to another device. Replace old authorization atomically. Preserve guest ownership and history.
53. One active join request per device/table, cooldown, server rate limits, temporary abuse restrictions and no visit data before approval. Keep existing intake and rate controls.
54. Single shared admin password, no staff roles or per-person accounts. Twelve-hour sessions, logout and revoke-all. Preserve credential version invalidation.
55. Record significant operational, administrative and financial actions with timestamp, device reference, target, outcome and required reasons. Optional device labels. Never imply employee attribution or log credentials.
56. Routine approval, confirmation and ready actions immediate. Confirm transfer, payment and QR rotation. Require confirmation plus reason for reversal or unpaid closure. Require current password for password change and revoke-all.
57. Open permits ordering. Neither paused nor closed permits activation of empty tables or new orders from staff or guests. Paused allows staff-approved joining for service, billing and recovery only. Closed permits existing guest recovery but no new joins. Browsing and existing visit service continue in both modes. Server intake flag remains authoritative. Never close visits by timer.
58. Quick product availability changes from Kitchen and Menu. Revalidate new submissions server-side. Preserve accepted orders and protect concurrent catalog drafts.
59. Dashboard manages restaurant details, logo, contacts, timezone, branding, languages, table labels and QR, operational mode and limits, stations and thresholds, assistance types and cooldowns, device sound and volume, password, sessions and devices. Owner clarification 2026-12-13 (UX-2, option A) supersedes the earlier staff storage settings. Image capacity counts, lifecycle records and audit diagnostics remain technical-operator-only. Keep staff photo selection, replacement, removal and actionable upload errors without exposing diagnostic data through staff APIs or UI. Infrastructure secrets stay server-side.
60. Single restaurant per installation. Keep restaurant-specific configuration behind feature boundaries. No tenant selector, SaaS management, role matrix or speculative tenant migration.

## Engineering • 61–74

61. Modular monolith in existing Next.js application. No separate backend, microservices or Redis.
62. Historical visit-to-table assignments with exclusive active occupancy per physical table.
63. Independent visit, settlement and fulfillment states. Staff controls ordering after settlement.
64. Quantity-based fulfillment groups with exact conservation of original line quantity.
65. Immutable payment snapshots and separate reversal entries. Server-calculated integer millimes.
66. For an otherwise cancellable paid quantity, reverse its affected combined payment before approving cancellation, then settle corrected balance. Staff handles actual money separately. Never reverse unrelated payments.
67. Separate guest identity and revocable device credentials. Bind access to the visit using a revocable, host-only Secure HttpOnly SameSite=Lax cookie. Preserve access through table transfers and use current assignments for new rounds without rescanning.
68. Owner amendment 2026-12-13. Vercel hosting and Ably Free from the outset, with PostgreSQL outbox and polling fallback. Total development and device testing budget is 0 TND. No paid activation or overage. Provider changes and future upgrades require explicit owner approval.
69. Minimal private invalidation events and fresh authorized reads. Never broadcast bill or customer payloads.
70. Database constraints, transactions, deterministic locks, explicit revisions and idempotent commands.
71. Feature modules within existing repository boundaries. No gratuitous file moves or parallel UI system.
72. **One canonical schema and migration chain.** Owner amendment 2026-12-13 supersedes parallel generation and baseline selection in D02 and C8. V2 and V3 are roadmap milestones only. Use Next.js and TypeScript on Vercel, Neon PostgreSQL, Drizzle ORM and Ably Pub/Sub within BR-68. There are no customers. Production is exclusively for owner device tests. Preserve committed migrations and working checkout during development. No import or fabricated relationships. Records are disposable. Only the owner clears data at the reviewed cutover gate. No second hosted database or storage purge.
73. Comprehensive automated tests in existing CI, including real PostgreSQL concurrency and multi-device browser scenarios.
74. Incremental reviewable PRs and flags. Durable repository plan, current checkpoint, evidence, next action and explicit owner decisions required across agent changes. No agent-selected product changes, scope expansion, automatic merges or silent deviations.
