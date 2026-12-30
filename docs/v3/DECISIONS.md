# V3 decision record | Final owner amendments

## UX-03B | Owner decisions

B2 implements registration-time credit, prospective rates, configurable milestones and stamp cards. The implementation uses one point per millime as the maximum rate and caps explicit catch-up at 5,000 grants per publication. These are implementation bounds. B3 implements the approved D5 protection below.

1. UX-03B2 defaults to 250 welcome points and five points per eligible TND. A member earns each milestone automatically once. Start with 5 TND at 500 and 10 TND at 1,000, valid for 30 restaurant-local calendar days. Allow additional milestones. Preserve balances and apply welcome changes only to new registrations.
2. Before publishing a new milestone, show how many existing members qualify and let the owner choose retroactive eligibility.
3. Start stamp cards at ten stamps. Allow earning without a prize, preserve completed pending cards and fulfill them when an applicable prize is published. Support all five reward types and honor started cards.
4. UX-03B3 allows renaming, adding and archiving eligible levels, editing thresholds and percentages and sorting automatically by threshold. Keep a mandatory starting level. Protect earned discounts and ranks against reductions and higher thresholds. Grant applicable increases and promote newly eligible members at lower thresholds.
5. UX-03B3 offers curated card finishes and custom colors.
6. UX-03B1 delivers one reusable reward library. Preserve terms on issued gifts.
7. Keep one benefit per bill. Future recommendations should surface the most valuable eligible benefit while retaining customer and cashier choice.
8. Preview locally and require explicit publication. Explain the consequences before consequential actions.

D1–D9 supersede the first M00 proposals. [Requirements](REQUIREMENTS.md) define the product. The owner approves the modular application, feature boundaries, existing order authority, additive migrations, immutable snapshots, discounted settlement, append-only loyalty accounting and transaction/replay design in principle. Tables, routes, motion parameters and tuning in the engineering documents remain implementation choices subject to repository constraints.

## Historical initial completion offer

The restaurant may run membership, association, spending and permanent tier discounts indefinitely without stamps. Enabling association requires separate explicit approval. Each stamp offer needs an explicit goal, reward and validity. Ten stamps, 30 local dates, voucher amounts and the 100% tier fixture are synthetic acceptance data. The later UX-03B decisions above supersede the original deferral of percentage editing and the initial prize requirement.

## Binding decisions

| Decision | Approved scope |
| --- | --- |
| D1 Identity | Require full name, email, phone and civil birthday. Trim and case-fold email, never fold provider aliases. Shared unverified phones allowed. Inherit menu language or resolve storefront locale on direct entry. Verify by email OTP, independent persistent expiring session and secure logout. Member edits name/phone, administrator alone corrects birthday. Email changes deferred. |
| D2 Association | Authenticated order or authenticated cashier linking an existing guest visit before settlement. One immutable recipient across rounds, logout and ordering credential changes. Preserve single ordering browser. No transfers, disputes, splits or later claims. |
| D3 Redemption | Code identifies to staff. Authenticated cashier can inspect, choose and apply eligible benefits directly. No member approval, additional OTP, anti-sharing flow, handshake, queue or redemption notification. No session or table authority from code. Audit and enforce server-side once. |
| D4 Settlement | One benefit at most. Floor percentage once on eligible gross, allocate deterministically, bound by eligible amount. Fixed voucher remainder expires on redemption. Dish extras opt-in. Preserve original prices and exact gross, discount, net, tender, reward cost and reversal evidence. Fully discounted close without payment. |
| D5 Progression | Freeze started card terms through completion, reset with history, N+1 redemption. Use configured restaurant zone, default Africa/Tunis. Earned tier survives threshold increases and inactivity. Upgrade benefits begin on subsequent visits. Reversals may correct invalid eligibility. |
| D6 Reversals | Compensate actual spend and stamps only, no skipped-day backfill. Revoke unused derived awards or carry a deficit for spent ones. Restore applicable redeemed awards within original validity. No new cashier reversal UI. |
| D7 Birthday and expiry | Shared five types and global/individual windows. One award per member and birthday year. February 29 becomes February 28 in common years. Default reminders at seven days, one day and on the date. Submitted selections survive expiry through service. Preserve issued terms. |
| D8 Delivery | Real Nodemailer Gmail SMTP from M01. One configurable account suffices. Prioritize authentication. Automated tests isolated, real smoke owner-triggered only. Campaign activation is separate. |
| D9 Navigation | Add Club alongside all V2 sections with Overview, Customers, Loyalty, Rewards, Campaigns and Settings. See [ownership map](REQUIREMENTS.md#club-administration). |

## D5 protected discounts

The owner approved editing existing percentages. A rate increase applies to every current holder on subsequent visits, even if the member never opens Club during that publication. At 5% → 8% → 3%, Alice retains 8% and Bob newly qualifying receives 3%. An advance to a 6% level leaves Alice at 8%. A subsequent valid 12% benefit raises the effective rate to 12%. Open visits retain pinned terms and historical receipts stay immutable. The protection relies on valid qualifying payments. A reversal that invalidates the original promotion removes the dependent benefit. Independently earned rates remain valid. A threshold increase alone never revokes a promotion. Lower thresholds, new levels and restorations qualify members at publication. Archived cards remain available to their holders.

## Engineering and operational boundaries

- The baseline protects original prices with deferred receipt checks. A net payment alone fails those checks. Use the paired settlement and allocation design in [DATABASE](DATABASE.md). Reject synthetic cash, nominal one-millime payments, repricing tickets and repurposing unpaid waiver. Test both generations before enabling writes.
- [Gmail limits](https://support.google.com/mail/answer/22839?hl=en) describe personal account interruptions above 500 messages/day and possible recovery delays up to 24 hours. Check the actual account before budgeting. [Nodemailer Gmail guidance](https://nodemailer.com/usage/using-gmail/) describes provider blocking risk. Application priority cannot overcome an account lock. Reserve capacity within the same account. No second account required.
- [Google sender rules](https://support.google.com/a/answer/81126?hl=en) include one-click and visible unsubscribe requirements for qualifying bulk marketing. Volume below that threshold alone does not establish permission. Do not infer marketing authorization from OTP verification. Verify sender authentication and an operational suppression process before real campaigns.
- [Vercel Schedules limits](https://vercel.com/docs/schedules/limits) apply to the schedules key in vercel.json. Hobby permits at most every 15 minutes with 15-minute jitter and 5,000 runs per team per billing period. Pro and Enterprise support every minute with one-minute jitter. Repository configuration proves no live entitlement. A daily job cannot guarantee minute-specific campaigns or prompt retry. Verify the installed scheduler and authorized cadence before promising precision. No deployment edits in M00.
- Follow OWASP guidance on [short-lived single-use codes](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) and [session handling](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html). Numeric defaults in [ARCHITECTURE](ARCHITECTURE.md) are tuning proposals. Test restaurant shared-IP load.
- Target zero additional development infrastructure spend. Hosting arrangements, retention, operational privacy review and lawful campaign activation belong to the owner outside the product UI. No new registration, age, account deletion or subscription screens follow from these considerations.
