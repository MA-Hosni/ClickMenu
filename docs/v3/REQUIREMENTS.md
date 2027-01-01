# ClickMenu V3 | Commercial scope

## UX-03B3 | Lifetime levels

A restaurant starts with Member, Silver and Gold. Only a zero-spend starting level is mandatory. All names, translated descriptions, finishes and percentages are configurable. Thresholds are exact millimes, unique among active levels. The editor accepts up to two decimal places for a percentage in the range 0–100. Restore an archived identity by resolving any threshold conflict before publishing. A similarly named new level has its own identity. The [approved D5 rule](DECISIONS.md#d5-protected-discounts) governs existing holders. The public schedule excludes archived offers. Members see their own benefit and next active target.

## UX-03B2 | Published terms

The initial active stamp offer requires ten stamps, one positive qualifying millime and at most one stamp per restaurant day. A custom minimum and daily limit apply to new cards. A started card retains its terms. The introductory free-meal phrase for an unassigned prize is marketing copy. A completed unpriced card remains pending until the first applicable reward is published. No entitlement is fabricated. The confirmation counts waiting cards.

The initial points program grants 250 on registration and five points per qualifying TND. Rates are integer 1–1,000, up to one point per millime. Turning off welcome grants zero to future registrations. Pausing points leaves earned balances, settlements, stamps and tiers intact. Default milestones at 500 and 1,000 pay 5 and 10 TND respectively for 30 restaurant-local calendar days. All rewards use their own frozen validity. An award never deducts points or repeats. See [eligibility and publication](ARCHITECTURE.md).

Owner contract for one restaurant. [Final decisions](DECISIONS.md) supersede earlier proposals. Preserve [V2 service](../v2/CONTRACTS.md) except for the explicit membership and benefit additions below. Membership is optional for ordering. The historical [backlog](../v2/V3_BACKLOG.md) grants no further scope. Deliver working, accessible, localized flows with real persistence, empty and failure states, recovery and tests. No production fixtures or unfinished screens.

## Member journey

- **R1 Join and return.** Require full name, email, phone and birthday. Inherit current menu language automatically, using existing storefront language resolution for direct QR and URL entry. Enforce unique trimmed case-insensitive email without provider alias folding. Phones may be shared and remain unverified. Store birthday as a civil date. Members edit name and phone, only administrators correct birthday. Verify email by OTP at registration and use email OTP for passwordless return. Persistent, expiring member session with secure logout, independent of administrator and table credentials. Support English, French and Arabic throughout, including RTL and all mail.
- **R2 Entry.** Permanent membership QR, menu link and direct portal URL converge. Admin can display, download and print the QR. It carries no ordering authority.
- **R3 Portal.** [Premium visual acceptance](DESIGN.md) is mandatory from M02. Mobile-first digital card with name, unique staff identification code, current tier, permanent benefits, lifetime eligible spend and next threshold progress. Show visual stamps, available, redeemed and expired rewards, visit and purchase history, profile and logout. Code alone authenticates nobody and discloses nothing.
- **R4 Exactly two association paths.** An authenticated member places a valid table QR order and links automatically. Alternatively, a guest with an existing ClickMenu order joins and verifies via membership QR at payment or opens their existing card. Staff enter the code in the current Tables payment flow, confirm enough identity and link before settlement. One member per visit across rounds, logout and credential reset. Both paths share a single successful settlement operation. No transfers of ownership, multiple recipients, splits, external receipts or standalone loyalty sales.

## Commercial rules

- **R5 Stamps.** The administrator may leave stamps off indefinitely. Membership, association, eligible spending, permanent tiers and their discounts work independently. To offer stamps choose a positive goal N, completion reward and positive validity in restaurant-local dates including issuance. Ten stamps and 30 dates are synthetic examples only. Use the restaurant timezone, initially Africa/Tunis. With the initial qualification rules one positive eligible payment per local date earns a stamp, even at one millime. Free bills earn none. Other positive payments still increase spend. Freeze started terms through completion. At N−1 the card is incomplete. Stamp N completes it and issues one reward for a subsequent eligible visit, never the generating visit. Begin the next cycle under applicable terms if available. Retain completion history and multiple unused awards. Retries and reversals must conserve credit.
- **R6 Shared rewards.** Stamp, birthday, campaign and manual gifts use one engine. Offer percentage, fixed TND voucher, one admin-selected dish, one customer choice in a configured category, or one customer choice anywhere at any price. Support localized name and description, active state, optional minimum, optional maximum discount, expiry, target and premium extras inclusion. No mandatory value cap. Preserve issued terms. Server validates eligibility and computes all monetary effects in integer millimes.
- **R7 Dish selection.** Member explicitly activates a reward. Mark eligible choices free, then mark exactly one selected unit free. All other choices and extra quantities show regular prices. Show any payable extras. Remove or replace without losing the award. Saved catalog prices never change.
- **R8 Birthday.** Global admin policy supports every reward kind, day only, configurable days either side or custom dates in restaurant time. Per member inherit, personalize, disable or restore default. Issue at most once per member and birthday year. Map February 29 to February 28 in common years. Default to seven days before, one day before and birthday-day messages. Retry missed sends only while relevant and within validity.
- **R9 Lifetime tiers.** Start with Member at 0 TND and 0%, Silver at 150 TND and 5%, Gold at 500 TND and 10%. Admin edits names, thresholds, discounts, card colors, appearance and benefit descriptions and can add tiers. Count actual eligible payments after discount. Keep earned status through inactivity and threshold increases. New benefits start on subsequent visits. Only financial correction may invalidate earned eligibility. Protect existing benefits under [D5](DECISIONS.md#d5-protected-discounts). Maintain historical facts through changes and reversals.
- **R10 Exclusivity.** Authenticated staff may use the code to find, link, inspect and directly apply a single eligible benefit for the entire bill, including a permanent tier discount. No stacking or silent consumption. Other benefits remain until expiry. Earning is independent of redemption. No customer confirmation step. A valid submitted selection stays protected through service across expiry. Expired unused rewards are ineligible.

## Operations

- **R11 CRM.** Protected searchable, filterable directory. Show identity and contacts, joined date, tier, lifetime spend, average bill, last visit, visits, purchases, frequent dishes, stamps, current and historical rewards, birthday override and simple email history by date, purpose or subject and sent/failed. Never show codes from authentication mail. Support manual gifts and audited loyalty corrections.
- **R12 Delivery.** From M01 use one environment-configurable server-only Gmail SMTP sender via Nodemailer for registration and login OTP, welcome, tier upgrades, stamp completion, awards, birthday notices and invitations, holiday offers and custom campaigns. Localized, deduplicated, bounded retries, authentication capacity protected, local capture without external delivery. Payment remains committed through mail failures.
- **R13 Campaigns.** Name, audience, subject, message, optional image and optional reward. Preview, test send, send now or schedule and see basic results. Target all, new, tier, inactive, upcoming birthday, close to stamp completion or spending thresholds.
- **R14 Analytics.** Registered, new, returning, active and inactive members, lifetime spend, average bill, visit frequency, tier distribution, stamp issuance, issued/redeemed/expired rewards, birthday redemptions, discounts, member-linked revenue and campaign award results. Reconcile to History. Association does not establish incremental revenue.

## Club administration

**R15** adds Club to existing administration, preserving Tables, Orders, Menu, History and restaurant Settings. Use shared permissions and responsive navigation in EN/FR/AR. Each setting has one editor. Deep-link from other views.

| Club area | Owns |
| --- | --- |
| Overview | R14 analytics, growth, returning customers, loyalty performance and commercial indicators |
| Customers | R11 directory, profiles, membership management, birthday correction and override, visits, purchases, manual gifts and communication history |
| Loyalty | Stamp goals and qualification, progression, permanent tier names, thresholds, colors, appearance, rates and benefits |
| Rewards | Reusable definitions, stamp completion award, stamp compensation, global birthday policy, personalized gift definitions and issue/redemption history. Select individual overrides in Customers. |
| Campaigns | R13 composition, audiences, scheduling, tests, delivery history and basic results |
| Settings | Club identity, branding, shared card appearance, permanent membership QR display/download/print and general configuration |

**R16** requires the [public landing, personal portal and motion contract](DESIGN.md) with browser-reviewed responsive and localized presentation.

## Exclusions

Defer email changes. No deletion UI, age management or verification, additional identity verification, reassignment, disputes, secondary redemption OTP, approval requests, queues, handshakes, redemption confirmation notifications or dedicated anti-sharing. No consent checkbox, subscription, unsubscribe or preference interface in this release. No post-payment popup, retroactive claim window or other late link. No manual cashier orders, POS, non-ClickMenu transactions, notes on customer profiles, chat, read receipts, engagement tracking, reviews, feedback, reservations, referrals, AI, wallet integrations, WhatsApp, SMS, Resend or paid messaging. No tenants, organizations, SaaS billing, microservices or separate paid infrastructure. See the [release constraints](DECISIONS.md) before enabling bulk mail.

## M05 acceptance boundary

A stamp completion, birthday, personal gift or campaign can grant a percentage, TND voucher, named dish, choice in one category or any one dish. Each benefit competes with tier pricing. A positive effect is required. Cover exactly one unit with its selected options, charging extras unless included. Keep the rest of a multi-unit line payable. No default birthday offer, spending floor beyond positive qualifying tender, or new tier percentage editing decision.

An accepted order protects its selection through expiry and logout. A cashier may instead explicitly select another eligible benefit without the customer's phone. Reconcile the final bill across rounds, preserve original prices and prohibit double consumption. A birthday override can disable, replace or inherit. Existing grants keep their version and window.

## M06 operating boundaries

D9 keeps six destinations under Club. Settings remains the entry point for existing QR links. Customer profiles own personal overrides, audited civil-date corrections, individual gifts and the replacement of an unusable retired gift. Rewards owns definitions, the global birthday window and issuance history. Loyalty owns stamp qualification, points and tier schedules. D5 covers both new and existing rates under the [member protections](DECISIONS.md#d5-protected-discounts). D6 compensates financial reversals through the existing ledger. No independent manual spend, stamp balance or rank edit is defined.

## M07 delivery boundary

R13 uses one editor for announcements, invitations, targeted offers and optional versioned gifts. Publication fixes membership before any later schedule. A recipient claim starts gift validity, even if the email subsequently fails. Membership verification alone grants no marketing permission. Keep delivery off pending the [D8 release checks](DECISIONS.md) and [owner runbook](../DEPLOYMENT_AND_RUNBOOK.md#m07-communications). M08 owns comprehensive reconciliation and M09 owns release readiness.

## M08 R14 acceptance

Use the [metric dictionary and matched fixtures](REPORTING.md) for acceptance. Compare current membership separately from period cash, lifetime eligibility and publication cohorts. Apply the approved D5 rule to edits of existing percentages. Compare the displayed offer, individual protected benefit and settled rate separately.

## UX-03C1 | Customer management

The administrator can submit a name, email, phone or membership code, refine the directory by level, registration and last visit dates, birthday month, spend, applicable stamps and usable grants, then return to the same page. Empty values remove constraints. Zero is valid. Filters combine with AND. Level identity survives rank changes. Registration remains a customer action.

A private profile shows the customer's saved card, rate actually earned, any lower published rate, retained status and next attainable active level. Read-only financial, points, stamps, purchase, reward and communication views accompany the existing gift, replacement and birthday actions. UX-03C2 owns birthday configuration, overrides and gift composition and recovery. UX-03C3 owns campaigns, audiences, scheduling and global communications.

## UX-03C2 | Birthdays and manual gifts

Club → Rewards shows the default birthday offer ahead of the library. Unconfigured, disabled, expired and unavailable are distinct. Staff explicitly publish the reward version and calendar rule. An off policy stores no draft offer. Individual settings either follow the restaurant, replace its terms or suppress future birthday grants. A member can have a personal offer while the default is off.

Use the same five reward kinds and immutable versions for gifts and birthday policies. A separate gift requires reviewing the latest committed staff gift. An uncertain result must never start a separate issuance. See the [recovery procedure](../DEPLOYMENT_AND_RUNBOOK.md#ux-03c2--birthdays-and-manual-gifts). Owner approval, UX-03C3 communications and UX-03D cross-application consistency remain separate.

## UX-04 | Customer membership

[UX-04](UX-04.md) preserves optional guest names, recognizes the member under the existing association gate, protects accepted order names on replay and limits profile edits to name and phone. A display snapshot grants no ordering or redemption authority.
