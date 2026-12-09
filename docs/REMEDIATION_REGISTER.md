# Verified Remediation Register

## Baseline metadata

| Field | Value |
|---|---|
| Repository | `MA-Hosni/ClickMenu` |
| Branch | `main` |
| Commit | `4ac453a50678c8413313cab949fae6035fd3ff4a` (`4ac453a`) |
| Review date | 2026-12-09 |
| Node.js | `v26.13.1` |
| npm | `12.2.3` |
| Working tree before baseline | Clean after restoring the previously identified `package-lock.json` minimatch resolution change; `git status --short` empty and `git diff --exit-code` passed. |
| Working tree after baseline, before this document | Clean; `npm ci` and other baseline commands did not modify tracked files. |

This register is a current-commit verification of the independent review at `4ac453a`, a second senior review, and current implementation evidence. Current code and executed checks take precedence over review assertions. No application code, tests, configuration, dependencies, migrations, workflows, or existing documentation were changed for this baseline.

## Baseline command results

| Command | Result | Relevant counts | Notes |
|---|---|---:|---|
| `git status --short` (before restore) | Pass | 1 path | `package-lock.json` was modified; restored only after the user's explicit instruction. |
| `git branch --show-current` | Pass | — | `main`. |
| `git rev-parse HEAD` | Pass | — | `4ac453a50678c8413313cab949fae6035fd3ff4a`. |
| `git log -1 --oneline` | Pass | — | `4ac453a Merge pull request #2 from MA-Hosni/playwright/testing`. |
| `node --version` / `npm --version` | Pass | — | Node `v26.13.1`; npm `12.2.3`. These satisfy the repository's documented Node 26 runtime. No required npm version is specified. |
| `git restore package-lock.json` | Pass | — | Restored the user's authorized change. |
| `git status --short` and `git diff --exit-code` after restore | Pass | 0 paths | Working tree clean before baseline. |
| `npm ci` | Pass | 616 packages added; 623 audited; 1 low advisory reported by install | First attempt was interrupted after remaining silent; the retry completed. npm warned that `eslint@9.39.5` is deprecated and an `esbuild` install script was blocked by the configured script policy. Immediately afterward `git status --short` and `git diff --stat` were empty. No lockfile changes. |
| `npx tsc --noEmit` | Pass | 0 errors | Exit 0. |
| `npx eslint .` | Pass | 0 errors | Exit 0. |
| `npm test` | Pass | 360 tests passed; 50 suites; 0 failed, 0 skipped | Node test runner completed successfully. |
| `npm run build` | Pass on retry | 0 build errors | First sandboxed run failed when Windows denied Turbopack creation of a junction under `.next`; the elevated retry compiled, type-checked, generated 28 static pages, and completed. |
| `npm audit --omit=dev` | Pass | 0 advisories | Registry access was denied in the sandbox on the first attempt; the authorized registry retry returned zero vulnerabilities. |
| `npm audit` | Finding reported (exit 1) | 1 advisory: low 1, moderate 0, high 0, critical 0 | `minimatch@11.0.9`, under `@ts-morph/common` and `@typescript-eslint/typescript-estree` in the dev dependency tree. The advisory covers minimatch 11.0.6 through 11.0.9. No `npm audit fix` was run. |
| `docker --version` | Pass | — | Docker CLI `29.10.1` is installed. Docker Engine access is denied by the environment. |
| `npm run test:integration:tracking-recovery` | Not verified | — | Harness exited before tests: permission denied connecting to `dockerDesktopLinuxEngine` named pipe. |
| `npm run test:integration:catalog-review` | Not verified | — | Same Docker Engine named-pipe permission denial. |
| `npm run test:integration:transactions` | Not verified | — | Same Docker Engine named-pipe permission denial. |
| `npm run test:integration:dine-in-orders` | Not verified | — | Harness exited before Docker: `Cannot find module 'server-only'` when directly requiring `features/orders/tracking-token-recovery.ts`. `npm test` supplies a test-only preload shim; this integration runner does not. |
| Checkout browser/Playwright workflow | Not run by policy | — | `docs/TESTING_STRATEGY.md` states there is no runnable browser command and the checkout runner deliberately refuses workspace copying on every platform. The repository explicitly says not to bypass the guard. Playwright specs/packages exist, but are not runnable as this checkout workflow stands. |
| CI workflow inspection | Pass | 1 workflow | `.github/workflows` runs Node 26, `npm ci`, and `npm test` only. It does not run lint, type checking, build, PostgreSQL integration tests, or the blocked checkout Playwright workflow. |
| `npm ls drizzle-orm drizzle-kit --depth=0` | Pass | 2 packages | Installed `drizzle-orm@1.0.0-rc.6` and `drizzle-kit@1.0.0-rc.6`. Both manifest ranges use `^1.0.0-rc.6`, not exact pins. |
| npm-version documentation inspection | Pass | — | README and CONTRIBUTING mention npm without a version; `package.json` has no `packageManager`; `.npmrc` is absent. |
| Final `git status --short`, `git diff --stat`, `git diff --exit-code` before authoring this file | Pass | 0 tracked paths | Confirms baseline checks left tracked files unchanged. |

### CI equivalence

The workflow's `npm ci` and `npm test` correspond to two baseline commands. It does not include any of `npx tsc --noEmit`, `npx eslint .`, `npm run build`, `npm audit --omit=dev`, or full `npm audit`. The checked-in workflow does not run Docker integration or browser tests.

## Finding register

Statuses: **confirmed** means current code or executed output supports the finding; **rejected** means the claim is inaccurate or materially overstated; **fixed** means the implementation and regression evidence verify remediation; **pending_revalidation** means available evidence is insufficient; **accepted_risk** means the concern is recorded with a rationale and no current defect is established.

| ID | Area | Severity | Status | Evidence from current commit | Proposed priority | Remediation dependency |
|---|---|---:|---|---|---|---|
| SEC-1 | Security | High | fixed | Mutation handlers for admin catalog, tables, images, and order status checked same origin and/or session but did not call `requireSecureTransport`; see `app/api/admin/catalog/route.ts`, `features/tables/admin-table-handlers.ts`, `features/catalog/images/admin-image-upload.ts`, and `features/orders/order-status.ts`. Fixed in commit f5e81d3 (PR #4); `requireSecureTransport` is called first in every administrator mutation handler and in login/signout; regression tests in `tests/features/admin/secure-mutations.test.mjs`, `tests/features/tables/table-management.test.mjs`, `tests/features/admin/images.test.mjs`, `tests/features/orders/order-status.test.mjs` and `tests/lib/api-security.test.mjs` prove 403 rejection with no side effects and unchanged secure/loopback paths. | P0 | Establish trusted public-origin/TLS proxy behavior; coordinate all admin mutation routes. |
| SEC-2 | Security | High | fixed | `app/api/auth/login/route.ts` checked same origin and used `requestIsSecure` only to set the cookie flag; it did not reject insecure production transport. Fixed in commit f5e81d3 (PR #4); `requireSecureTransport` is called first in every administrator mutation handler and in login/signout; regression tests in `tests/features/admin/secure-mutations.test.mjs`, `tests/features/tables/table-management.test.mjs`, `tests/features/admin/images.test.mjs`, `tests/features/orders/order-status.test.mjs` and `tests/lib/api-security.test.mjs` prove 403 rejection with no side effects and unchanged secure/loopback paths. | P0 | Trusted ingress must overwrite the forwarded protocol header. |
| SEC-3 | Security | High | confirmed | `lib/rate-limit.ts` defines order and tracking limits per IP; login also has an IP limit. `lib/client-ip.ts` resolves the configured client IP. Users sharing restaurant Wi-Fi therefore share these buckets. | P0 | Decide whether endpoint-specific/account/table-aware limits can safely supplement IP limits. |
| SEC-4 | Security | High | confirmed | `lib/client-ip.ts:clientIp` throws 503 when trusted identity cannot be resolved; production has no fallback if `TRUSTED_CLIENT_IP_HEADER` or its value is missing/invalid. | P0 | Configure and verify trusted ingress header behavior before production. |
| SEC-5 | Security | Medium | confirmed | `next.config.ts` has no global `headers()` policy. `lib/api-security.ts:jsonResponse` adds `X-Content-Type-Options` only to JSON responses; no global CSP/frame protection or HSTS is configured there. | P0 | Choose deployment-wide policy and account for inline assets and proxy TLS. |
| SEC-6 | Security | Medium | confirmed | `scripts/verify-development-database.mjs` hard-codes a particular Neon host pair and database name as the authorized target. This embeds an author-specific database identity in the guard. Values intentionally omitted here. | P0 | Replace with an appropriately managed non-author-specific development target policy. |
| SEC-7 | Security | Low | confirmed | `app/api/health/db/route.ts:GET` is a public handler that runs `SELECT 1`; it has no session check or throttling. No concrete amplification or data disclosure was established in this review. | P2 | Decide whether public liveness is needed; separate safe liveness from database readiness if so. |
| SEC-8 | Security | Low | confirmed | `features/catalog/catalog-validation.ts:imageUrl` accepts arbitrary HTTPS image URLs; `components/customer/shared/DishPhoto.tsx` renders them with an `<img>` and no explicit `referrerPolicy`, and no global policy is configured. Cross-origin image requests can receive the browser's referrer origin. | P1 | Confirm intended image source policy and browser referrer requirements. |
| SEC-9 | Security | Low | confirmed | `lib/api-security.ts:assertSameOrigin` compares the `Origin` to `new URL(request.url).origin`, with a special case only for Next development loopback normalization. A proxy that exposes an internal origin while the browser sends the public origin will fail the check. | P1 | Define a trusted public-origin source at the reverse proxy boundary. |
| SEC-10 | Security | Medium | confirmed | `lib/api-security.ts:requestIsSecure` accepts any request whose first `x-forwarded-proto` value is `"https"`. Secure-transport enforcement (SEC-1, SEC-2), the Secure cookie flag and the customer order guard therefore depend on the ingress proxy overwriting that header and on the origin not being directly reachable. Pre-existing behaviour; not introduced by PR #4. | P0 (resolve together with SEC-4 and SEC-9) | Define the trusted-ingress contract once (same work as SEC-4 trusted client IP and SEC-9 public origin) and document it in the runbook. |
| BUG-1 | Correctness | High | fixed | `features/catalog/admin-catalog-handlers.ts` uses `ADMIN_CATALOG_MAX_BODY_BYTES = 2_600_000`, based on a measured well-formed maximum of 2,252,410 bytes; a 15% margin gives 2,590,271.5 bytes, rounded up to the nearest 50,000 to 2,600,000. The body is read after `requireSecureTransport`, authentication, and `assertSameOrigin`. Runtime tests in `tests/features/admin/catalog-body-limit.test.mjs` prove the maximum catalog and the 40-item 264,663-byte case are accepted and one byte over returns 413. Implemented through PR #5. | P0 | Preserve the maximum-payload and 413 regression coverage. |
| BUG-11 | Correctness / input validation | Medium | fixed | Shared catalog string validation rejects values for which `String.prototype.isWellFormed()` is false. Per-field adversarial tests corrupt one field at a time across 38 discovered string paths, including legacy `settings.slug` and the item category reference, alongside all accepted names, descriptions, labels, tags, images and IDs. Tests also cover lone high/low surrogates, valid emoji, Arabic/French text at limits, and a fully adversarial surrogate payload. Implementation merged through PR #5; exhaustive per-field coverage merged in follow-up PR #6. | P0 (bundled with BUG-1) | Preserve shared string guard coverage and the adversarial regression tests. |
| BUG-2 | Correctness | High | confirmed | `features/orders/order-intake.ts` disables server intake unless the environment value is exactly `true`; `RestaurantPage` derives `orderingAvailable` from client readiness and pending state only. The table route still renders add-to-cart and checkout controls while intake is off. | P0 | Expose a safe server-derived intake availability state to the table UI. |
| BUG-3 | Correctness / operations | Medium | confirmed | `features/catalog/images/image-store.ts` increments `image_upload_capacity.image_count`; `features/catalog/images/image-storage.ts` only deletes unreferenced objects during failed upload cleanup. There is no metadata deletion/reclamation path or unused-upload audit UI/API. | P1 | Design safe reference-aware delete/reclaim semantics and counter consistency. |
| BUG-4 | Product behavior | Medium | confirmed | `components/customer/menu/MenuSection.tsx` filters literal tags `vegetarian` and `vegan`; catalog tags are free-text strings and have no translation/normalization schema. | P2 | Define canonical dietary metadata and localization semantics. |
| BUG-5 | Correctness | Medium | confirmed | Server maps invalid context to `code: "invalid_table_context"` in `features/orders/order-api.ts`; `features/storefront/dine-in-order.ts:postDineInSubmission` recognizes `table_unavailable` instead. | P1 | Make client and server error-code contracts agree; add a regression case. |
| BUG-6 | Correctness | Medium | confirmed | `lib/money.ts:parseMajorUnits` rejects empty input; `MenuItemEditor:editPrice` returns without updating when parsing returns `null`, and the input is controlled by the saved numeric value. Clearing a price therefore restores it. | P1 | Keep editable text state separate from committed numeric catalog values. |
| BUG-7 | Correctness | Medium | confirmed | `parseMajorUnits` returns `null` for more than three fractional digits; `MenuItemEditor:editPrice` ignores that value, leaving the controlled input at the previous price when a fourth decimal is typed. | P1 | Same price-input editing model as BUG-6. |
| BUG-8 | Correctness | Medium | confirmed | `features/catalog/catalog-validation.ts:upgradeStoredCatalog` only backfills `categories`. `item()` still requires `tags` and `options` arrays, so older saved items missing those fields fail validation rather than upgrading. | P1 | Define and test a versioned legacy catalog upgrade path. |
| BUG-9 | Localization / accessibility | Medium | confirmed | Generic close buttons use literal English labels in `components/ui/dialog.tsx` and `components/ui/sheet.tsx`; `TND` is appended directly in multiple customer/admin components such as `DineInCheckout.tsx` and `MenuItemList.tsx`. | P2 | Centralize translated accessible labels and currency display policy. |
| BUG-10 | Localization | Medium | confirmed | `app/layout.tsx:RootLayout` hard-codes `<html lang="en">`; `features/storefront/useStorefront.ts` changes `document.documentElement.lang` only after client hydration. | P2 | Set the initial document language from route/request locale or avoid misleading SSR language. |
| UX-1 | Admin UX | Low | rejected | The combined claim of usable edit controls appearing before authentication resolves is not supported: `AdminProvider` initially renders a guest/loading state and `MenuItemList` disables editing when `user` is null. Narrower improvement candidate: `app/admin/layout.tsx` does not perform server-side authentication gating, so an unauthenticated or unresolved admin shell may render before final auth state is known. Validate the actual first render and network timing in a runnable browser suite; this is not established as a security vulnerability. | P2 | Browser first-render validation; separately decide whether server-side admin route gating is desired. |
| UX-2 | Image management | Medium | confirmed | `components/admin/menu/PhotoField.tsx` can detach an image from a dish, but there is no administrator delete/audit workflow for stored image metadata or unused uploads; the storage deletion helper is limited to failed uploads. | P2 | Depends on BUG-3 reference-aware reclamation design. |
| UX-3 | Catalog ordering | Low | rejected | `components/admin/categories/CategoriesPanel.tsx` has working category move-up/move-down controls. `MenuItemList.tsx` has no dish reorder control, so only the dish-order portion is supported by evidence. | P2 | Narrow any future request to dish ordering. |
| UX-4 | Order workflow | Medium | confirmed | Pending tickets offer `confirm_and_prepare`; `features/orders/order-status.ts` advances directly to `preparing`, whose only allowed transition is `completed`. No transition returns a mistakenly prepared order to pending/confirmed. | P2 | Define safe correction/undo semantics with kitchen workflow. |
| UX-5 | Tracking | Medium | confirmed | `DineInCheckout.tsx` exposes the tracking capability in a copied/shared URL fragment and stores it in browser storage. `docs/API_REFERENCE.md` states cross-device recovery is unsupported without the private link; losing both fragment and stored token removes the customer's capability. | P2 | Any recovery path must preserve the current capability security model. |
| UX-6 | Customer UX | Low | confirmed | The empty-cart branch in `components/customer/ordering/DineInCheckout.tsx` uses invitation copy independently of intake status; server intake returns 503 when disabled and no client availability flag is supplied. | P2 | Depends on BUG-2 availability state. |
| UX-7 | Theme behavior | Low | accepted_risk | `components/theme-provider.tsx:ThemeHotkey` installs a global `D` key listener through the root `app/layout.tsx`. Current evidence establishes the shortcut but not that it conflicts with a product requirement; record for product review. | P3 | Product decision only. |
| ARCH-1 | Architecture | Low | accepted_risk | `features/storefront/dine-in-order.ts` and `useDineInCheckout.ts` implement persisted idempotent retries, cross-tab locking, uncertain outcomes, terminal conflicts, and interrupted cleanup. The size is notable, but the current suite has extensive state/failure-path coverage and no concrete defect establishes disproportionate complexity. | P3 | Revisit only with maintenance/profile evidence; preserve recovery invariants. |
| ARCH-2 | Architecture / dependencies | Medium | confirmed | `lib/connectors.ts`, connector contract/context/error modules, and `components/connector-error.tsx` have no application importers. `lib/connector-errors.mts` imports `zod/v4`, but `zod` is not declared in `package.json`; the group is unreachable from the app. | P2 | Confirm intended integration before removing or declaring dependencies. |
| ARCH-3 | Architecture | Medium | confirmed | `features/orders/order-list.ts` exposes `dineInOrders.updatedAt` as `revision`; `features/orders/order-status-store.ts` advances and conditionally compares that same column as an optimistic concurrency revision. It also represents a timestamp. | P2 | Separate temporal update time from order revision in a future schema change. |
| ARCH-4 | Architecture | Medium | confirmed | Production harness route `app/browser-test/checkout/[token]/page.tsx` imports `CheckoutBrowserHarness` from `tests/browser/`. | P2 | Move shared harness code or constrain route compilation if production build policy requires it. |
| ARCH-5 | Maintainability | Low | confirmed | `features/tables/table-store.ts:readRotation` and `readCurrentRecovery` issue the same projection/query and return the same shape. | P3 | Consolidate when touching this store. |
| ARCH-6 | Architecture | Low | accepted_risk | `features/admin/AdminProvider.tsx` carries several catalog/session/UI fields in one context, but there is no profiling or measured rerender regression establishing a defect. Treat as an improvement candidate, not a required remediation. | P3 | Profile representative dashboard interactions before changing context boundaries. |
| ARCH-7 | Dependencies | Medium | confirmed | `package.json` declares both `drizzle-orm` and `drizzle-kit` as `^1.0.0-rc.6`; `npm ls` reports both installed at `1.0.0-rc.6`. These are release candidates and caret ranges, not exact manifest pins. | P2 | Review stable release availability and migration compatibility before upgrading. |
| DEAD-1 | Dead code | Low | confirmed | `components/customer/cart/CartItem.tsx` has no importer in application code; repository search found references only to the `CartItem` type elsewhere. | P3 | Remove only in a scoped cleanup after confirming no external generation/import convention. |
| DEAD-2 | Dead code | Low | confirmed | Connector module group and `components/connector-error.tsx` have no importer from application routes/components/features; see ARCH-2. | P2 | Resolve with ARCH-2 by removing the unreachable group or formally retaining it and declaring its direct dependencies. |
| DEAD-3 | Schema | Low | confirmed | `db/schema.ts` defines `legacy_orders_archive`, and the initial migration creates it, but application code reads legacy history from the separate `orders` table in `features/orders/legacy/order-store.ts`; no application read/write references the archive table. | P2 | Verify deployed data and migration history before any schema retirement. |
| DEAD-4 | Dead code | Low | confirmed | `hooks/` contains only `.gitkeep`; no hook modules are present. | P3 | None; remove placeholder only if structure cleanup is requested. |
| DEAD-5 | Dead code false positive | Low | rejected | All five named primitives have application importers: dialog in `components/customer/shared/Modal.tsx`; input, sheet, tabs, and textarea are used across customer/admin features. | P3 | None. |
| DOC-1 | Documentation | Low | confirmed | `docs/DEPLOYMENT_AND_RUNBOOK.md` says `package.json` declares Node `>=26 <27`, but the manifest has no `engines` field. | P2 | Correct the runbook or add a manifest requirement in a separate approved change. |
| DOC-2 | Documentation | Low | confirmed | `CONTRIBUTING.md` says Node 26 is pinned in `.nvmrc`; `.nvmrc` is absent. README documents Node 26 without claiming a pin. | P2 | Align contributor setup instructions with checked-in files. |
| DOC-3 | Documentation | Low | confirmed | `CONTRIBUTING.md` instructs `cp .env.example .env.local`; `.env.example` is absent. The runbook and README explain that no generic template is checked in. | P2 | Reconcile setup instructions with the documented database guard. |
| DOC-4 | Documentation / CI | Medium | confirmed | `CONTRIBUTING.md` says PR CI runs lint, tests, TypeScript, and build. `.github/workflows` runs only `npm ci` and `npm test`. | P2 | Keep CI claims synchronized with workflow changes. |
| DOC-5 | Documentation | Low | confirmed | Runbook and database schema docs say Cache Components are enabled; `next.config.ts` does not set `cacheComponents`. | P2 | Verify intended Next.js mode and update docs/config in a separately reviewed change. |
| DOC-6 | Documentation | Low | confirmed | `docs/PROJECT_STRUCTURE.md` lists `app/admin/admin.css`; that path does not exist in the current tree. | P2 | Update the structure map. |
| DOC-7 | Documentation | Low | confirmed | `docs/PROJECT_STRUCTURE.md` flattens API handlers into `api/{...}/route.ts`; actual handlers include deeper nested paths such as `app/api/admin/tables/[id]/rotate/route.ts`. | P2 | Show representative nested route paths. |
| DOC-8 | Documentation claim | Low | rejected | README's “read-only archive” describes the active legacy-history feature, which reads the separate `orders` table through `features/orders/legacy/order-store.ts` and the admin history API. It does not establish use of the schema table named `legacy_orders_archive`; that table remains the separate DEAD-3 finding. | P2 | No correction to the feature description required; clarify table distinction if useful. |
| DOC-9 | Documentation / API | Medium | confirmed | `docs/API_REFERENCE.md` examples omit `qrStatus` returned by `publicTable`; the documented table PATCH response is `{updated:true}`, while `features/tables/table-operations.ts:update` returns `updated`, `qrStatus`, and `isActive`. | P2 | Update examples against handler outputs. |
| DOC-10 | Documentation / security | High | confirmed | Runbook says administrator login requires HTTPS in production. `app/api/auth/login/route.ts` derives a Secure-cookie flag from `requestIsSecure` but does not call `requireSecureTransport`. | P1 | Coordinate with SEC-2 and trusted proxy setup. |
| TEST-1 | CI | Medium | confirmed | `.github/workflows` has no lint command; current job installs and runs unit tests only. | P2 | Add lint to CI in a separate workflow change. |
| TEST-2 | CI | Medium | confirmed | `.github/workflows` does not run `npx tsc --noEmit` or `npm run typecheck`. | P2 | Add TypeScript checking to CI in a separate workflow change. |
| TEST-3 | CI | Medium | confirmed | `.github/workflows` does not run `npm run build`. The baseline build passed locally with elevated permission. | P2 | Add a build step with safe non-routable build environment configuration. |
| TEST-4 | CI / integration | Medium | confirmed | The workflow does not invoke any of the four documented PostgreSQL integration scripts. Local execution was blocked by Docker Engine permission for three and a `server-only` module resolution failure for the fourth. | P2 | Fix isolated harness prerequisites and provide Docker-capable CI. |
| TEST-5 | Browser tests | Medium | confirmed | `docs/TESTING_STRATEGY.md` explicitly says checkout Playwright has no runnable command and its copy policy refuses workspace copying on every platform; it instructs agents not to bypass this. No browser run was attempted. | P2 | Requires a safe, reviewed isolation mechanism before browser execution. |
| TEST-6 | Test coverage | Medium | confirmed | Route-handler auth tests exist for tables and several normalized order handlers, but search of `tests/` shows no comparable route auth coverage for catalog/review, login/signout, tracking, and other protected handlers. Coverage is incomplete. | P2 | Add handler-level authorization coverage as routes are touched. |
| TEST-7 | Integration test harness | Medium | confirmed | `npm run test:integration:dine-in-orders` exits before reaching Docker because direct execution cannot resolve `server-only`, imported through `features/orders/tracking-token-recovery.ts`. `npm test` supplies a test preload/shim; this integration runner does not. This does not prove the dine-in integration tests fail; it proves the checked-in command is not runnable in the verified environment before Docker provisioning. Preserve the production-only boundary; do not weaken or remove `server-only` protection globally. | P2 | Provide an explicit test-scoped preload/module-resolution mechanism consistent with the unit-test harness, then execute against disposable PostgreSQL. |
| OPS-1 | Operations | High | confirmed | The only checked-in workflow is a test workflow; there is no deployment workflow or deployment artifact definition. README and runbook explicitly assume no hosting provider or automatic deployment. | P1 | Select hosting/deployment target and define artifact/migration boundary. |
| OPS-2 | Operations | Medium | confirmed | Repository docs describe manual diagnostics but no automated health monitoring, rollback verification procedure, or environment protection process. External hosting settings cannot be inferred from this repository. | P1 | Deployment owner must document and verify provider-side controls. |
| OPS-3 | Release readiness | High | confirmed | `features/orders/order-intake.ts` enables intake only when `DINE_IN_ORDER_INTAKE_ENABLED === "true"`; runbook says absent/false is the default and intentionally keeps intake disabled pending release review. | P1 | Deliberate launch decision plus checkout/staff/operations readiness. |
| DEP-1 | Dependencies / security | Low | confirmed | Full `npm audit` reports one low advisory for installed `minimatch@11.0.9` in two transitive dev paths (`@ts-morph/common` and `@typescript-eslint/typescript-estree`); `npm audit --omit=dev` reports zero. The lockfile-only bump to `11.0.12` was restored as instructed and should be reviewed separately. | P2 | Separate reviewed dependency update; verify with full audit and regression checks. |
| DOC-11 | Documentation / tooling | Low | confirmed | README and CONTRIBUTING require only “npm” without a version; `package.json` has no `packageManager` field and `.npmrc` is absent. No required npm version is documented in the specified sources. | P2 | Document a supported npm version only if the project intends to require one. |

## Pending execution validations

These validation records track unavailable execution outcomes, not additional confirmed product defects. They are counted separately from the finding register.

| ID | Validation | Status | Evidence / condition to revalidate |
|---|---|---|---|
| VAL-1 | Tracking-recovery integration suite outcome | pending_revalidation | Docker Engine access was denied by the environment before tests ran. Execute with authorized Docker Engine access and the documented disposable PostgreSQL 17 setup. |
| VAL-2 | Catalog-review integration suite outcome | pending_revalidation | Docker Engine access was denied by the environment before tests ran. Execute with authorized Docker Engine access and the documented disposable PostgreSQL 17 setup. |
| VAL-3 | Transactions integration suite outcome | pending_revalidation | Docker Engine access was denied by the environment before tests ran. Execute with authorized Docker Engine access and the documented disposable PostgreSQL 17 setup. |
| VAL-4 | Dine-in-orders integration suite outcome after TEST-7 is fixed | pending_revalidation | TEST-7 prevented the checked-in command from reaching Docker. After providing the test-scoped shim, execute with authorized Docker Engine access and the documented disposable PostgreSQL 17 setup. |
| VAL-5 | Checkout Playwright/browser suite outcome after a safe runnable isolation design exists | pending_revalidation | The repository deliberately blocks workspace copying; revalidate only after a safe, reviewed isolation design makes the suite runnable. |

### Status counts

Main finding register: **62 findings** — fixed 4, confirmed 51, rejected 4, accepted_risk 3, pending_revalidation 0. The narrower UX-1 shell-rendering observation is an accepted-risk/improvement-candidate subpoint under the rejected combined claim; it is not a separate finding ID and is not double-counted.

Execution validations: **5 pending_revalidation** — VAL-1 through VAL-5. These are validation records, not additional product defects.

**Outstanding P0 findings:** SEC-3, SEC-4, SEC-5, SEC-6, SEC-10, BUG-2. The listed outstanding findings are confirmed.

## Operational observations

- npm reported that an `esbuild` install script was blocked by the configured script policy. The source and intended scope of that policy were not identified in this baseline.
- Type checking, lint, unit tests, and the production build still passed.
- This observation is not currently classified as a defect. CI/CD work must verify that clean CI and deployment environments use an intentional, documented npm lifecycle-script policy and that required native binaries are available.

## Rejected or superseded claims

These claims remain in the register for traceability and must not be silently removed:

- **UX-1:** The combined assertion of usable edit controls before authentication resolves is not evidenced. The initial guest menu is read-only and editing controls are conditional on a loaded user. Preserve the narrower accepted-risk observation: `app/admin/layout.tsx` does not gate the route server-side, so an unresolved admin shell may render; verify first render and network timing in a runnable browser suite. This is not established as a security vulnerability.
- **UX-3:** Category ordering is already manageable through category move controls. Only dish ordering lacks controls, so the combined claim was rejected as stated.
- **DEAD-5:** All five named UI primitives are imported and used; this is a false-positive dead-code report.
- **DOC-8:** The README's read-only legacy archive feature is implemented using `orders`. The unused `legacy_orders_archive` schema table is tracked separately as DEAD-3; it does not make the user-visible legacy-history description false.

## Recommended execution order

### P0 — security and correctness

Address SEC-3, SEC-4, SEC-5, SEC-6, SEC-10, and BUG-2. Resolve SEC-10 together with SEC-4 trusted-client-IP and SEC-9 public-origin work by defining and documenting the trusted-ingress contract. SEC-5 and SEC-6 are Medium severity but scheduled P0 because of their security-policy and development-target dependencies. Coordinate BUG-2 with the server-derived availability contract.

### P1 — release readiness

Resolve SEC-8, SEC-9, and BUG-5, plus remaining confirmed correctness and data lifecycle risks (BUG-3, BUG-6, BUG-7, BUG-8), transport documentation (DOC-10), deployment and operations readiness (OPS-1, OPS-2), and the deliberate intake launch gate (OPS-3). Dependencies: SEC-8/SEC-9 depend on image/referrer and public-origin policy decisions; image reclamation depends on safe reference tracking; any schema change requires migration review and disposable PostgreSQL validation.

### P2 — CI/CD, documentation, and product quality

Address the public database health endpoint (SEC-7); resolve ARCH-2 and DEAD-2 together by deciding whether to remove the unreachable connector framework or formally retain it and declare its direct dependencies; repair the integration runner under TEST-7 and decide which checks belong in CI (TEST-1 through TEST-4); add route authentication regression coverage (TEST-6); document or implement browser isolation before enabling Playwright (TEST-5); reconcile docs (DOC-1 through DOC-7, DOC-9, DOC-11); and address localization, accessibility, dietary filtering, tracking recovery, and order-management usability (BUG-4, BUG-9, BUG-10, UX-2, UX-4, UX-5, UX-6). Confirm exact API response contracts before changing examples.

### P3 — optional architectural simplification

Keep accepted risks ARCH-1, ARCH-6, and UX-7 recorded until evidence or a product decision justifies change. Consider ARCH-5 and DEAD-1/DEAD-4 cleanup during scoped maintenance. ARCH-7 requires a deliberate stable-release and compatibility review; DEAD-3 requires deployed-data verification before any schema retirement.

## Revalidation rules

1. A finding becomes fixed only after implementation, regression tests, all relevant full checks, and human diff review.
2. Findings and IDs must never be silently deleted; preserve each ID through remediation and record superseding evidence/status.
3. Accepted risks require a written rationale; revisit them when the rationale or operating conditions change.
4. A review assertion alone is not evidence. Revalidate against current code, tests, runtime behavior, and deployment settings where applicable.
5. Do not report browser or PostgreSQL integration coverage as passing unless those suites complete successfully in an authorized, properly provisioned environment.
