# Security verification

The [final local assessment](v3/RELEASE_READINESS.md) records C3 controls and unresolved upstream risks. The owner must review these before activation.

## Local authority checks

Use the [C2 matrix](v3/SECURITY_ACCEPTANCE.md#responsibility-matrix) before changing a session, private response or worker route. Exercise a live member and a separate staff context. Check the returned data and cache policy in addition to status. Use only local fixtures for dispatch and SMTP.

## Review policy

Use [RC-01](v3/RC-01.md) and the [review register](SECURITY_REVIEW.md) to assess known dependency risks. In a clean checkout run `npm ci`, `npm test`, `npm audit` and `npm audit --omit=dev`. Confirm the quality and PostgreSQL integration jobs for the reviewed revision. Record any checks that could not run.

Keep reports private. Share counts and redacted rule references only. Report suspected exposure privately to the owner for containment and credential rotation. Never test credentials, rewrite history or paste report excerpts into reviews.

Block release on suspected secrets or unreviewed High or Critical findings. Investigate changes to previously reviewed inputs and destinations. A passing dependency audit does not establish source or secret scan coverage. Record separately which checks ran, their scope and any gaps. A historical scan requires separate authorization.

## Membership notices

Publication records a durable upgrade intent with the exact highest qualification. The worker verifies event ownership, validity and current membership before using the saved language and recipient. Existing transport, budgets, retry and uncertain-delivery rules apply. A committed intent does not prove delivery. Keep local SMTP captures, recipient information, credentials and review recordings outside version control.

## UX-03C1 | Customer directory privacy

Use the authenticated Club POST body for customer selection and searches. Never add identity, filter text, member codes or profile links to the URL, browser history payload, persistent browser storage or logs. The directory needs a display email but omits phone, birthday, language and revision. Communication rows are limited to purpose, creation time, delivery state and attempt count. No message body, OTP value or transport error enters the view. Keep private no-store responses, anonymous and member denial, admin session expiry and cross-customer replay tests intact.

## UX-03C2 | Birthdays and manual gifts

Birthday correction requires an authenticated staff command, a changed civil date through today, a reason up to 500 characters and the expected revisions. The protected view shows the ten latest corrections. Gift confirmation uses the selected member, pinned version and exact previous staff grant. The private receipt lookup is scoped to the member and administrator operation. Never persist the request, customer identity or correction reason in navigation, local storage or logs. Session loss removes the editor. See [gift recovery](DEPLOYMENT_AND_RUNBOOK.md#ux-03c2--birthdays-and-manual-gifts).

## UX-03C2 corrective review

The private Club POST read accepts a visit and redemption together only for the selected member's Visits view at offset zero. Both staff authorization checks, same-origin handling, request limits and private no-store responses remain. The parameterized read requires the full visit key, matching member and award, a redemption event and an unreversed spent entitlement. A mismatch returns no visit. Member, award and settlement keys stay out of navigation URLs and persisted browser state.
