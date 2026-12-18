# HTTP API reference

This describes implemented routes. The [14 December MVP contracts](v2/CONTRACTS.md) govern session workflows. Existing QR checkout and status rules remain in effect with the master flag off.

Route handlers live under app/api/. JSON responses use a generic { "error": "..." } body for handled errors. Mutations require an Origin header matching the request origin. Protected admin routes require the singleton administrator identity validated from the hashed session cookie.

## M06-C operational reads and ordering

These routes require CLICKMENU_V2_ENABLED=true and a current device-backed administrator session. They use secure transport and private, no-store responses. Disabled routes return 404 before touching storage. Missing, expired or revoked authority returns 401. Invalid filters and malformed inputs return 400. Existing QR management, ownership reset and encrypted settlement recovery are unchanged.

### GET /api/admin/tables/overview

Optional limit (default 25, integer 1–50) and cursor. Results contain serverTime in epoch milliseconds, tables in ascending tableId order and nextCursor (null at the end). Each row includes tableId, label, qrStatus, qrVersion, occupied, visitId, generation, revision, billRevision, startedAt, requested, accepted, pending, count and unfinished. Generation, QR version and revisions are decimal strings. Occupancy comes from an unreleased assignment. Available tables have null visit fields, zero amounts and counts, and requested false. Use serverTime minus startedAt for elapsed time.

The statement pages physical tables, computes the M03 ledger per selected visit and then joins one aggregate per card. Counts include rejected and cancelled rounds. Accepted millimes include confirmed, preparing and completed quantities only. Invalid line totals, missing or duplicate fulfillment groups or mismatched quantities fail closed. This snapshot cannot authorize a payment. Open GET /api/admin/settlement?tableId=…&page=0 for fresh detail, validation and the recovery headers. Keep the existing ownership/reset route and commands.

### GET /api/admin/history

Use period=today (default), period=yesterday or both from and to in YYYY-MM-DD form. Never combine period and dates. The server resolves the calendar in Africa/Tunis with an inclusive first midnight and exclusive midnight following the last date. Optional tableId is a canonical table UUID. Optional outcome is paid, zero or unpaid. The same limit and cursor bounds apply as above. Read nextCursor with the same filters. Reset when filters change or a relative day rolls over. The cursor is a validated position, never a credential. Unknown or repeated query keys and mismatched cursors fail with 400.

Returns resolved from, to, sessions and nextCursor. Seek by closedAt then visitId descending. Each closed session contains visitId, closedAt, tableId, label from its first submitted ticket, outcome, method, paidAt, finalAmount, outstanding and collected. Monetary fields are integer millimes. Times are epoch milliseconds. A reversed payment retains its historical gross and method with the reversal deducted from collected. Exceptional closure preserves the outstanding amount and contributes zero. No reasons, customer notes or prior tracking credentials appear in summaries. Use GET /api/admin/settlement?visitId=…&page=0 for authorized immutable detail including unpaid reason. Legacy history remains separate.

### GET and POST /api/admin/settings/ordering

GET takes no parameters. Returns savedEnabled, revision (decimal string or null when uninitialized), deploymentEnabled and effectiveEnabled. Only open is enabled. Missing settings fail closed and cannot be created through POST. Effective intake requires both saved and deployment permission. Additional QR, ownership and catalog checks always apply.

POST accepts only `{"enabled":true,"expectedRevision":"1"}` or the corresponding false value and current revision. Require same origin, JSON up to 8192 bytes and Idempotency-Key (32 random bytes encoded as 43 canonical unpadded Base64URL characters). Shares the staff operations IP budget and Retry-After behavior. Returns resourceId "1", revision and status 200. Identical authorized replay returns the original receipt. A missing or malformed `expectedRevision` returns HTTP 400 `invalid_request`. Supply a positive decimal string without leading zeros within the safe integer range. For a fresh command with a valid revision, either a mismatch or a missing settings singleton returns HTTP 409 `stale_revision`. Changed input under the same key returns HTTP 409 `idempotency_conflict`. Reread GET to display current state. No implicit retry with new inputs.

POST /api/dine-in/context adds only orderingEnabled for the combined intake gate. A successful context never guarantees checkout. The server authorizes exact recovery first, then checks new session submissions under the settings lock. An unavailable gate returns 503 ordering_disabled. Keep the cart and existing recovery key. Tracking, bill requests, cancellation, processing, settlement and closure remain available.

## Global browser response headers

Matched responses receive `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin`, and `Cross-Origin-Resource-Policy: same-origin`. CSP is emitted as `Content-Security-Policy-Report-Only` by default; `SECURITY_HEADERS_CSP_MODE=enforce` switches the same directives to `Content-Security-Policy`. The uploaded-image route retains its stricter `default-src 'none'; sandbox` CSP, and tracking routes retain `no-referrer`. Existing route-specific `Cache-Control` and `Retry-After` headers remain in place. Vercel supplies HSTS; the application does not set it.

## Customer routes

### GET /api/catalog

- Returns The Hood's singleton catalog. Legacy `shop` query parameters are ignored and never select data.
- 200: The Hood's saved singleton catalog, or a blank catalog with no categories/dishes when initial setup has not saved a row yet. Catalog payloads contain no currency field.
- Menu items include `dietaryFlags`, an ordered array containing only `vegetarian`, `vegan`, `gluten_free`, and `spicy`; free-text `tags` remain independent and do not imply dietary flags. Existing disposable stored catalogs missing the field receive an empty array; reset or re-save dummy catalogs as needed.
- A menu item's `image` is `null`, `{ "kind": "uploaded", "imageId": "<32 lowercase hex>" }`, or `{ "kind": "external", "url": "https://…" }`. Uploaded IDs may be shared across items. External URLs cannot identify an application-owned `/api/images/<id>` route. Legacy URL-string image values are rejected. Stop if pre-lifecycle data is present and consult the [deployment prerequisites](DEPLOYMENT_AND_RUNBOOK.md#first-deployment).
- 422: the saved catalog is invalid. 503: database or other infrastructure error.

### POST /api/orders

This legacy creation endpoint is retired and always returns 410. It does not parse the request, read the catalog, or write an order. New order creation is available only through the QR-gated normalized dine-in endpoint.

### POST /api/dine-in/context

With CLICKMENU_V2_ENABLED off, context, session and reset routes return 404. Use same-origin JSON over HTTPS in production. Send `tableToken` and optionally a zero-based integer `page` (8 KiB maximum). Active QR required. No-store. Dedicated trusted-IP limit of 240 reads per fixed minute before body parsing. Malformed QR strings and unknown or inactive QRs also share a separate 120 failures per IP per ten minutes. HTTP 429 includes Retry-After in seconds. Returns state `available`, `unowned` (reset), `owner` or `other`. Except for `other` and the departing paid owner, responses return a 64-character lowercase hex `claim` for the exact observed checkout context. A persistent HttpOnly candidate cookie may be issued. Browsing creates no visit or authority. Do not log cookies, capabilities or request bodies.

The private, no-store `session` is null at vacancy. Otherwise it contains page, count, billRevision (decimal string), requested, accepted and pending amounts in millimes, and up to ten chronological rounds per page. Each shows number, time, status, total and items with name, quantity, unit, total and options (name and price adjustment). Order by submission time then ticket ID. Totals always cover the entire current visit. The owner alone receives a cancel target (ticket and decimal revision) on pending rounds. No names of customers, notes, staff, device/participant data, tracking, recovery or receipt material in shared output.

### POST /api/dine-in/session

Owner-only same-origin JSON, HTTPS in production, 8 KiB maximum and 200 commands per IP per ten minutes. Send the current tableToken, owner claim, protected cookie and standard Idempotency-Key. Use action `request` to signal the bill, or action `cancel` with the exact ticket and revision from the owner's pending round. No item or quantity input. Success and authorized replay return 200 with a decimal result revision. Malformed requests return 400, invalidated tables 404, stale ownership, ineligible tickets and key conflicts 409, rate limits 429. The authenticated admin table list includes billRequested when enabled.

### POST /api/dine-in/orders

**M03 override when CLICKMENU_V2_ENABLED=true.** Include the observed `claim` in addition to the fields below and send the same browser cookies. QR-only requests fail with 400. Vacancy and fresh unowned claims bind ownership. Existing owners use the distinct owner claim from context to add independent tickets. Store the original payload including claim and retry it unchanged. The claim is a concurrency check, insufficient for authorization without the bound cookie. Active QR and current proof are required for receipt replay. A stale or unauthorized claim returns 409 `stale_revision`. Reconcile and preserve the cart for deliberate review. Use a new key only for deliberate new rounds. No legacy status change or confirm-and-prepare is available on a session ticket.

**Existing checkout contract** (applies unchanged with the master flag off).

Creates a normalized dine-in order from the saved, reviewed catalog. The registered-table customer checkout calls this endpoint, but order intake remains disabled by default. Requests must be same-origin JSON over HTTPS in production and are rate-limited per client IP.

The server-only environment variable `DINE_IN_ORDER_INTAKE_ENABLED` must equal the exact lowercase string `true` to enable intake. Missing, `false`, differently capitalized, whitespace-padded, or any other value leaves intake disabled. In legacy mode while disabled, the endpoint returns HTTP 503 with `{ "code": "ordering_disabled", "error": "Ordering is temporarily unavailable." }` before transport/origin checks, request parsing, rate limiting, or order persistence. The setting is never read from request data. Keep it absent or set to `false` until both customer checkout and staff order management are ready. Enabling it does not by itself establish production readiness.

In legacy mode the server-rendered public table-menu bootstrap for `GET /t/[token]` includes `intakeEnabled`, derived from the same server-only setting. The customer checkout uses this value to show the unavailable state and disable submission while keeping menu browsing and cart building available; the server endpoint remains authoritative.

Order intake remains disabled by default. The development-only browser checkout harness uses synthetic data and a mocked transport; it does not connect to this route's persistence service or change the intake setting.

Required header: `Idempotency-Key`, a canonical unpadded Base64URL encoding of 32 random bytes. The body accepts only `tableToken`, optional `customerName`/`notes`, and `items` containing `productId`, `quantity`, and `optionIds`. Prices, names, currency codes, table identity, totals, status, catalog revision, and review state are rejected by the domain validator.

Success returns `{ "orderId": "…", "trackingToken": "…", "status": "pending", "createdAt": 0 }`. `orderId` is the random UUID order reference; the tracking token remains the separate customer capability. A new order returns 201; a matching retry returns 200 with the same order reference, tracking token, status, and order timestamp. Reusing a key for different canonical order contents returns 409 with code `idempotency_conflict`; an unready or changed catalog returns 409 with code `catalog_not_ready` or `catalog_not_reviewed`. The raw idempotency key is never stored. Keep the key stable while retrying an uncertain request; a new key means a distinct order is allowed. The tracking token is returned in this response and encrypted for server-side retry recovery. After a successful receipt, the browser stores the token per order and an order reference in a capped, table-scoped recent-order index. Choosing “Order something else” safely acknowledges and clears only that completed retry record; it creates a new idempotency key on the next submission. Tracking links place the token in the URL fragment, which is not sent in HTTP requests. Do not log either token or forward it to analytics. Browser storage can be cleared or unavailable; cross-device recovery is unsupported without the private tracking link.

Fresh session checkout checks ordering availability before QR lookup, after resolving authorized exact retries. When ordering is disabled, even a well-formed unknown QR can return HTTP 503 `ordering_disabled`. This response says nothing about QR validity. With ordering enabled and other prerequisites satisfied, an unknown or inactive QR reaches lookup and returns HTTP 404 `table_unavailable`.

400 indicates invalid input/key, 409 carries a stable `code` distinguishing a catalog review conflict from `idempotency_conflict`, 413 an oversized request, 429 rate limiting, and 500 a generic persistence failure. Rate-limit responses include integer `Retry-After` seconds, rounded up to the reset of the rejecting fixed window. The IP backstop is 200 requests per 10 minutes; new orders also have a 20-per-10-minute quota keyed by the server-validated table row, which survives QR rotation. Invalid table requests use only the IP backstop; matching idempotent retries use the IP backstop but do not consume the new-order table quota. Legacy intake-disabled requests return 503 before either quota. Session requests still pass transport, origin and IP checks before replay. A blocked fresh order consumes no table quota. The client coordinates pending retry data and cleanup through localStorage, IndexedDB, and Web Locks; if required storage or locks are unavailable it fails closed. The server's idempotency enforcement prevents a matching retry from creating a duplicate. Browser storage can be cleared or evicted. Order history is permanent; this endpoint exposes no deletion operation.

### GET /api/dine-in/orders/[id]/tracking

Requires `Authorization: Bearer <trackingToken>`. The random order UUID identifies the lookup target but is not authorization; the server hashes the capability and matches both values. All requests share a 600-per-IP-per-10-minute backstop; malformed or unknown capabilities also share a 120-per-IP-per-10-minute failure quota; successful lookups are limited to 60 per token fingerprint per 10 minutes. Raw tracking tokens are never used as limiter keys. Invalid IDs, absent/wrong tokens, and unknown orders retain the same generic 404 response. Rate-limit responses include integer `Retry-After` seconds, rounded up to the rejecting fixed-window reset. Success returns only `{ orderReference, status, updatedAt }`; it excludes customer data, order items, table details, internal notes, and token material. `orderReference` is the first eight characters of the order UUID in upper case, the same short reference the customer receipt, the customer's own order list, and the admin order drawer show. The tracking UI refreshes from the server and stops polling after a terminal status.

### GET /api/images/[id]

Returns an attached uploaded JPEG, PNG, or WebP image. IDs must be 32 lowercase hexadecimal characters. A provisional image is visible only to an authenticated administrator with `Cache-Control: private, no-store`; unknown and delete-pending IDs share the not-found response. Attached images retain the immutable one-year cache and `default-src 'none'; sandbox` CSP.

- 404: invalid ID or image not found.
- 503: database or infrastructure failure.

### GET /t/[token]

Resolves an opaque table QR token server-side and renders the menu and customer checkout UI only when its table is active. Invalid, unknown, and inactive tokens use the same not-found response. The client receives the table label and opaque QR token needed to submit the order request; table database IDs and token hashes are not exposed. The order API remains disabled unless the server-only `DINE_IN_ORDER_INTAKE_ENABLED` setting is explicitly `true`; checkout UI presence does not mean customer orders are currently accepted in production.

The development-only browser harness uses synthetic data and a mocked transport; it is not a production persistence test. Checkout controls may be present in a valid table context while the server intake flag is disabled; submissions remain rejected until the server flag is explicitly enabled.

## Admin and session routes

### GET and POST /api/admin/ownership/reset

M02 staff only. GET with `?tableId=<UUID>` returns the current owned table context as tableId, visitId, generation and expectedRevision (both counters as decimal strings). No credential data. POST that exact JSON object plus `confirmed: true` with the standard 32-byte Base64URL Idempotency-Key. Same origin, 8 KiB maximum, 120 per IP per ten minutes. Both operations require current device-backed staff authentication. The response to a successful reset or matching authorized retry contains resourceId, revision and status 200. Reuse the same key on lost response. Changed input, different stale commands and wrong occupancy conflict (409). A repeated reset receipt never revokes a replacement owner. No staff UI yet.

### GET /api/me

Returns { "user": null } without an authenticated session or the current user summary when signed in.

### POST /api/auth/login

Requires same origin and JSON { "password": "..." }. The server verifies against the singleton administrator credential, applies a 10-attempt-per-IP/15-minute bucket to all attempts and a 30-failed-password-attempts-per-account/15-minute bucket. Account failures are serialized across instances; successful authentication clears only the account failure bucket. Rate-limit responses include integer `Retry-After` seconds, rounded up to the rejecting fixed-window reset. The server returns a display-only administrator identity with a 12-hour HttpOnly session cookie on success. Sessions expire at the earlier of stored expiry or 12 hours from issuance. Login also accepts an optional deviceLabel (up to 40 characters without control or format characters). A fresh random reference identifies this browser session on migrated databases. It carries no authority and does not identify an employee.

### POST /api/auth/signout

Requires same origin, deletes the current session when one is present, and clears the session cookie.

### Staff foundations

These routes return 404 unless CLICKMENU_V2_ENABLED is exactly true. They require a current administrator session with a device reference. Responses are private and no-store. New POSTs require same origin and JSON up to 8192 bytes. Errors include a stable code. Examples include authentication_required (401), forbidden (403), invalid_request (400), body_too_large (413), rate_limited (429 with Retry-After) and unavailable (503).

| Method and path | Request and result |
|---|---|
| GET /api/admin/sessions | Up to 100 newest active sessions with deviceId, optional deviceLabel, createdAt, expiresAt and current. |
| GET /api/admin/activity | Up to 50 events, newest first. Pass the previous nextCursor as cursor until null. |
| POST /api/admin/sessions/revoke-all | currentPassword. Invalidate all sessions including this one, clear cookie and return signedOut. |
| POST /api/admin/auth/change-password | currentPassword and newPassword. Same invalidation and response. Existing password policy applies. |
| POST /api/realtime/auth | Only audience equal to staff. Returns channel and a subscribe-only JWT valid for at most five minutes and bounded by session expiry. Requires REALTIME_ENABLED and isolated Ably configuration. Renew via the same endpoint. |

Sensitive credential operations use separate IP and account buckets with login limits, charging authenticated attempts to the account. Grants allow 120 attempts per IP per 10 minutes. Auth operations never cache credentials or replay login or grant responses from command receipts.

### GET and POST /api/admin/settlement

Requires CLICKMENU_V2_ENABLED, secure production transport and current device-bound staff authorization. Disabled routes return 404. Private no-store reads take exactly one target and optional zero-based page, ten rounds per page.

- GET with tableId returns null for an available active table or a review with tableId, label, visitId, generation, expectedRevision, billRevision, requested, count, page, rounds, accepted, pending, outstanding, unfinished and eligible. Each round has time, status, items with quantities, submitted pricing and options, and total. All money uses integer millimes. Totals and eligibility span every page.
- Successful table reads, including a vacant result, supply `X-Settlement-Scope` and `X-Settlement-Key` over the private no-store response. HKDF-SHA256 derives separate scope and AES-GCM key bytes per staff session and table. Keep the key in memory only. Never log these headers. History and failed authorization do not supply them.
- The Tables client includes `X-Settlement-Scope` on initial POST and explicit replay. A supplied scope that no longer matches the request session and table returns 401. All commands still require normal staff authorization, including existing callers without this optional binding. Neither header is an authentication credential.
- GET with visitId is staff-only closed history. It adds outcome (paid, zero, unpaid), finalAmount, method, paidAt, closedAt, outstanding, reason and collected net of any recorded reversal. No customer history endpoint.
- POST uses same origin, JSON up to 8 KiB, the same Idempotency-Key format and error envelope as staff operations and a separate 200 attempts per trusted IP per ten minutes. Required fields are tableId, visitId, generation, expectedRevision and billRevision as strings, amount as an integer, confirmed true and outcome. Only paid adds method (cash, card or other). Only unpaid adds reason (trimmed nonblank, at most 500 code points). Zero adds no fields. No client line selection or partial amount.
- HTTP 200 returns resourceId (closed visit), revision and status. On response loss retry the identical command and key. HTTP 409 stale_revision, bill_changed or unfinished_items requires fresh review. Changed input under the same key yields idempotency_conflict. Never silently substitute newer values.
- POST /api/dine-in/context may return available with paid true, null session and no claim for the immediately departing owner only. That response includes an opaque 64-character lowercase hex `restart` marker. Explicit Order Again echoes the marker with the table token. For local recovery, send the frozen order's Idempotency-Key header or the acknowledged order UUID as `completed` with the marker. The server checks the retiring cookie, QR and generation under lock. Only a matching paid context returns `restarted: true` and a `submitted` boolean indicating whether the supplied reference belongs to that paid visit. Stale callers receive current context without cleanup permission. The marker grants no authority. No order, ownership or session is created by this read.

### POST /api/admin/operations

M04 requires CLICKMENU_V2_ENABLED=true, a current device-bound administrator session, secure production transport, same origin, JSON up to 8 KiB and an Idempotency-Key containing 32 random bytes as unpadded base64url. The trusted-IP bucket is separate from checkout and allows 200 attempts per ten minutes.

Send exactly one of the following bodies. Use the decimal string form of the revision actually displayed. Never automatically replace a stale revision.

- Ticket command `{"ticket":"<order UUID>","expectedRevision":"1","status":"confirmed"}`. Allowed targets are confirmed, rejected, preparing, completed and cancelled. Only cancelled adds a required nonblank `reason` of up to 500 code points after trimming. See [transition rules](v2/CONTRACTS.md#m04-restaurant-processing).
- Availability command `{"product":"<saved dish id>","expectedRevision":"7","available":false}`. Uses the saved catalog revision. M04-B (14 December 2026) carries forward only valid approval of the locked revision for a single availability toggle, including re-enabling a reviewed dish. No new review event or timestamp. Full saves still invalidate review. Read /api/admin/catalog/review for authoritative status.

Success and authorized replay return HTTP 200 with resourceId, decimal revision and status 200. Keep the same body and key after response loss. The operations endpoint returns a JSON error code such as `{"error":"invalid_request"}`. Malformed JSON and invalid command bodies use 400 invalid_request. Other codes are 401 authentication_required, 403 forbidden, 404 not_found, 409 stale_revision, invalid_revision, invalid_transition or idempotency_conflict, 413 body_too_large, 415 unsupported_media_type, 429 rate_limited with Retry-After in seconds and 503 unavailable. Staff and owner mutations commit before returning. Next.js schedules eligible outbox delivery after the response, so success does not certify provider delivery. No cookie, device proof, receipt digest or event grant in the result.

### GET /api/admin/catalog

Requires the singleton administrator session. Returns The Hood's stored catalog or an empty setup catalog when no catalog has been saved.

- 422: the saved catalog is invalid. 503: database or other infrastructure error.

### PUT /api/admin/catalog

Requires the singleton administrator session, same origin, and a valid catalog JSON body. The database compares the submitted revision with the stored revision and increments it on success.

- 200: saved catalog including the returned revision.
- 400: invalid catalog.
- 401: no valid administrator session.
- 403: missing or mismatched Origin.
- 409: revision conflict; reload is an explicit administrator action.
- 503: database or infrastructure failure.

### GET /api/admin/catalog/review

Requires the singleton administrator session. Returns the saved catalog revision and its nullable price-reviewed revision/timestamp; an uninitialized catalog returns revision 0 with both review fields null.

### POST /api/admin/catalog/review

Requires the singleton administrator session, same origin, and JSON `{ "expectedRevision": 7 }`. The server validates the saved catalog and records the authenticated administrator's confirmation against that exact revision. Review timestamps and audit events are generated server-side; client review flags or timestamps are not accepted. A stale revision returns 409, a malformed request returns 400, and an invalid catalog returns 422. Any later successful full catalog save increments its revision and clears both review fields atomically.

### GET /api/admin/dine-in/orders

With the master flag enabled, rows also include booleans `session` and `locked`. Session tickets use their own positive revision, distinct from update time. Paid or closed tickets expose no mutation controls. Use only POST /api/admin/operations for session tickets. The legacy example and shortcut below apply to non-session rows.

Requires the singleton administrator session. Reads only the normalized `dine_in_orders` history; the legacy `/api/admin/orders` endpoint and legacy order store are separate.

Optional query parameters:

- `status`: one of `pending`, `confirmed`, `preparing`, `completed`, `rejected`, `cancelled`, or the groups `in_progress` (pending, confirmed, preparing) and `finished` (completed, rejected, cancelled). Omitted means all statuses. Invalid or repeated parameters return 400.
- `scope`: `all` (default) or `today`. `today` keeps only the orders created on the current calendar day in the restaurant's timezone (`Africa/Tunis`). Invalid values return 400.
- `q`: free text, at most 100 characters, matched against the customer name, the table label, and the order reference prefix. The search is case-insensitive and treats `%` and `_` literally. An empty value matches everything. A value over 100 characters returns 400.
- `from` and `to`: inclusive calendar days as `YYYY-MM-DD`, in the restaurant's timezone. `from` must not be after `to`. Invalid or repeated values return 400.
- `limit`: integer from 1 to 100; defaults to 25. Invalid or out-of-range values return 400.
- `cursor`: opaque, unpadded Base64URL cursor returned by the previous page. It is bound to the whole filter (status, scope, search term, and date range); using it with a different filter returns 400.

Orders are sorted newest first by `created_at DESC, id DESC`. The cursor preserves the exact database `created_at` BIGINT as decimal text, so equal timestamps are ordered by ID without a JavaScript date precision round trip. The query fetches one extra row to determine whether another page exists; it does not use OFFSET or return a total count.

200 response:

```json
{
  "orders": [
    {
      "orderId": "00000000-0000-4000-8000-000000000001",
      "createdAt": "1790000000000",
      "status": "pending",
      "customerName": "Guest",
      "customerNotes": null,
      "tableLabel": "Patio 1",
      "totalMillimes": 4250,
      "revision": 1790000000100,
      "items": [
        { "productName": "Avocado toast", "quantity": 2, "lineTotalMillimes": 4250, "options": ["Extra cheese"] }
      ]
    }
  ],
  "pagination": { "limit": 25, "nextCursor": null }
}
```

`createdAt` is the exact stored epoch-millisecond BIGINT encoded as a decimal string. `totalMillimes` is a safe integer amount at scale 1,000; the API does not convert it to floating point or include a currency code. `revision` is the order's current transition revision and is the value to send as `revision` in the `confirm_and_prepare` body. `items` carries the saved product names, quantities, line totals, and option names only. A null `nextCursor` means the page is the last page. Responses are non-cacheable. Errors use the shared `{ "error": "..." }` response: 400 for invalid query input, 401 without a valid administrator session, and generic 503 for unexpected database or infrastructure failures.

### GET /api/admin/dine-in/orders/summary

With the master flag enabled, the summary adds `billRequests`, an array of current table labels ordered by request time across open assigned visits. These notifications are independent of ticket filters. Dashboard totals are operational amounts, never proof of revenue.

Requires the singleton administrator session. Returns the counters the admin orders board reads before the list itself.

200 response:

```json
{
  "pendingCount": 2,
  "preparingCount": 1,
  "todayDoneOrderCount": 7,
  "todayInKitchenTotalMillimes": 42500,
  "todayTotalMillimes": 81000,
  "latestPendingOrder": { "orderId": "00000000-0000-4000-8000-000000000001", "createdAt": "1790000000000" }
}
```

All counts are integers at scale 1,000. `latestPendingOrder` is the newest order still in `pending`, or `null` when nothing is pending. "Today" is computed in the restaurant's timezone. 401 without a valid administrator session; generic 503 for unexpected database failures.

### GET /api/admin/dine-in/orders/[id]

Requires the singleton administrator session. The `id` path parameter must be a lowercase UUID. A malformed ID returns 400; a valid ID with no normalized order returns 404. Unexpected database failures or invalid persisted order snapshots return a generic 503. Responses use `Cache-Control: no-store`.

200 response:

```json
{
  "orderId": "00000000-0000-4000-8000-000000000001",
  "createdAt": "1790000000000",
  "status": "confirmed",
  "customerName": "Guest",
  "customerNotes": "No onions",
  "tableLabel": "Patio 1",
  "subtotalMillimes": 2001700,
  "totalMillimes": 2001700,
  "items": [
    {
      "lineNumber": 1,
      "productName": "Historical sandwich",
      "quantity": 2,
      "unitPriceMillimes": 1000100,
      "lineTotalMillimes": 2000200,
      "options": [
        { "id": "extra-cheese", "name": "Extra cheese", "priceAdjustmentMillimes": 100 }
      ]
    }
  ]
}
```

The item names, prices, and option selections come from the immutable order snapshots, not the current catalog. `createdAt` is the exact stored BIGINT epoch-millisecond value as decimal text. Amounts are JSON integers at scale 1,000, validated against the database's supported safe-integer range; no floating-point conversion or currency code is used. The response omits database item IDs, product lookup data, tracking tokens and hashes, idempotency hashes, and tracking-recovery fields.

### PATCH /api/admin/dine-in/orders/[id]

Legacy non-session orders only. Both forms exclude session-backed orders under lock.

Requires the singleton administrator session and a same-origin JSON request. The `id` must be a lowercase UUID. The body must contain exactly one field, for example `{ "status": "confirmed" }`. Allowed targets are `confirmed`, `rejected`, `preparing`, `completed`, and `cancelled`.

A second body form is accepted: `{ "action": "confirm_and_prepare", "revision": 1790000000100 }`. It performs the `pending` → `confirmed` → `preparing` transition in one revision bump and answers 200 with `{ "orderId": "<uuid>", "status": "preparing", "revision": 1790000000100 }`. `revision` must be the order's current revision, as returned by the list endpoint. An unsafe, negative, or stale revision is rejected with 400 or 409.

Allowed transitions are `pending` → `confirmed`, `rejected`, or `cancelled`; `confirmed` → `preparing` or `cancelled`; and `preparing` → `completed`. `completed`, `rejected`, and `cancelled` are terminal. An order that is already being prepared cannot be cancelled: the kitchen has started on it, so the only way out is to complete it. Same-status updates and all other transitions return 409. The server reads the current status under a row lock; client-supplied current status is not accepted.

200 response for the status form: `{ "orderId": "<uuid>", "status": "confirmed" }`. Invalid IDs, malformed JSON, a non-JSON content type, unknown targets, or extra fields return 400; unauthenticated requests return 401; a valid but missing order returns 404; a disallowed transition returns 409; unexpected database errors return the generic 503 response. Responses are `Cache-Control: no-store`.

### GET /api/admin/orders

Requires the singleton administrator session. Returns a read-only projection of preserved historical legacy records. Legacy fulfillment/address fields remain stored in their original payloads but are not returned or managed by the active interface. There is no legacy order mutation endpoint.

Response: `{ "orders": [ { "id": "…", "createdAt": 0, "name": "Guest", "notes": "", "lines": [ { "name": "…", "options": [], "quantity": 1 } ] } ] }`. The legacy records carry no price, no table label, and no currency; the admin shows them, when any exist, as a separate read-only section below the searchable past orders.

### POST /api/admin/images

Requires the singleton administrator session and same origin. The body is the JPEG, PNG, or WebP image bytes. Uploads are limited to 700,000 bytes and 300 stored image records. Send a unique `Idempotency-Key` header (16–200 ASCII characters from `!` through `~`, excluding spaces). Identical retries reuse the ID while the provisional image is live or the image is attached. An overlapping attempt or a key reused for different bytes returns 409. A terminal attempt returns 409 with `code: "image_upload_terminal"` and requires a fresh key. After a lost response or an in-progress conflict, retry with the same key and bytes. Success returns 201 with `{ "imageId": "<32 lowercase hexadecimal characters>" }`.

### GET /api/admin/images/cleanup

Runs one bounded cleanup batch. GET requires `Authorization: Bearer <CRON_SECRET>` and is used by Vercel's daily schedule. Vercel Preview rejects this GET. Administrator sessions use `POST /api/admin/images/cleanup` with the same origin as the application. Both methods return counts only (`selected`, `deleted`, `failed`, `retained`). Removal is eventual, and cached browser copies may remain for the existing immutable cache lifetime.

### Admin restaurant tables

- `GET /api/admin/tables` lists tables with `qrStatus` (`active`, `inactive`, or `deleted`) and `isActive` (true only for `active`); requires the administrator session. Response: `{ "tables": [ { "id": "…", "label": "Patio 1", "isActive": true, "qrStatus": "active", "qrVersion": 1, "createdAt": 0, "updatedAt": 0 } ] }`.
- `POST /api/admin/tables` creates a table from `{ "label": "Patio 1" }`; requires administrator authentication and same origin. Response (201): `{ "table": { "id": "…", "label": "Patio 1", "isActive": true, "qrStatus": "active", "qrVersion": 1, "createdAt": 0, "updatedAt": 0 }, "url": "https://…/t/<token>" }`. The QR URL is returned once, at creation.
- `PATCH /api/admin/tables/[id]` changes the label and/or active state; requires administrator authentication and same origin. For example, `{ "isActive": false }` returns `{ "updated": true, "qrStatus": "inactive", "isActive": false }`. A label-only patch returns the current QR status and active flag.
- `POST /api/admin/tables/[id]/rotate` accepts `{ "rotationId": "UUID", "expectedVersion": 1 }`; requires administrator authentication and same origin. The old token stops resolving immediately. Retrying the same request returns the same URL while that rotation remains current. A stale or competing rotation receives 409. Response: `{ "url": "https://…/t/<token>", "qrVersion": 2, "recovered": false }`. `recovered` is `true` when the same rotation request is replayed.
- `GET /api/admin/tables/[id]/recover` requires administrator authentication and returns the QR URL for the current active table after a rotation. It does not rotate the token and returns not found when no current recovery value is available. Response: `{ "url": "https://…/t/<token>", "qrVersion": 2, "recovered": true }`.

Public QR URLs use `/t/<opaque-token>`. PostgreSQL stores only the SHA-256 token hash. Invalid, unknown, and inactive tokens are not distinguished to public visitors.
Rotation recovery uses the server-only `TABLE_QR_RECOVERY_KEY` to encrypt the latest rotation token in PostgreSQL. Keep the canonical 32-byte Base64 key stable across all instances. Losing it makes stored recovery data unusable. Replacing it requires retaining the old key and re-encrypting current recovery values before removal; deployments never generate keys automatically. Generate a key with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`. The old `/admin/qr` URL redirects to `/admin/tables`; only `/t/[token]` establishes registered table context, and `/menu` query parameters do not.

## Diagnostics

### GET /api/health/live

Public application liveness returns HTTP 200 and `{"success":true}` with `Cache-Control: no-store`. It runs on each request without database or storage access. A successful response says nothing about database readiness.

### GET /api/health/db

Disabled unless the server has a dedicated `DB_READINESS_SECRET` (64 lowercase hexadecimal characters). Supply `Authorization: Bearer <secret>` over HTTPS. Missing, invalid or unconfigured credentials receive HTTP 404 before database access. A successful read-only `SELECT 1` returns HTTP 200 and `{"success":true}`. Query errors or the five-second deadline return HTTP 503. Both failure statuses use `{"success":false}`. All responses use `Cache-Control: no-store`. Use the public liveness route for simple uptime checks.

## Shared request rules

- JSON mutation bodies are size-bounded and parsed by lib/api-security.ts.
- Same-origin validation is applied where the handler mutates state.
- Invalid input is returned as a 4xx { "error": "..." } response. A JSON mutation sent with a non-JSON content type returns 415.
- Unexpected infrastructure errors return a generic 503 response; details stay in server logs.
- Do not use these examples to create orders in a production database.
