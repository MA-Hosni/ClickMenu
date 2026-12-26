<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# ClickMenu contributor instructions

## Project and stack

ClickMenu is a restaurant menu and QR based dine-in ordering application. It has a public multilingual menu, registered table checkout and tracking, and a protected restaurant administration dashboard. The package manifest and lockfile are authoritative for dependency versions: Next.js 16.4.6, React 19.3.1, TypeScript 5, Tailwind CSS 4, shadcn CLI configured for Base UI (`@base-ui/react`), Drizzle ORM with PostgreSQL, and Node's built-in test runner. Neon is the default PostgreSQL runtime; `pg` is available when `DATABASE_DRIVER=postgres` is explicitly selected.

## Project boundaries

- `app/`: App Router pages/layouts, route metadata, API handlers. `app/auth.ts` adapts request headers for administrator session lookup.
- `components/customer/` and `components/admin/`: application-specific presentation, grouped by feature.
- `components/ui/`: reusable UI primitives. Reuse existing shadcn components and the configured Base UI implementation; do not add Radix implementations beside Base UI without a justified migration. Keep business-specific presentation out of generic primitives.
- `features/`: domain operations, persistence adapters, feature state, and translations. Features may depend on suitable `lib/` and `db/` modules, never on `app/` or `components/`.
- `features/admin/auth/`, `catalog/`, `tables/`, `orders/`, and `storefront/`: own their respective authentication, catalog, table, visit order, and customer workflows.
- `lib/`: shared non-UI utilities and infrastructure adapters. `db/`: schema, database clients, pools, and transaction helpers. `drizzle/`: committed migrations and metadata. `tests/`: tests grouped by domain. `scripts/`: operational and maintenance commands.

## UI and React conventions

- Preserve the existing visual design, responsive behavior, semantic theme variables, and `app/globals.css` conventions when refactoring.
- Styling uses Tailwind CSS v4 through the PostCSS plugin and `@import "tailwindcss"` in `app/globals.css`; custom tokens are mapped with `@theme inline` and CSS variables. Follow those tokens and patterns rather than adding a second styling system.
- Prefer Server Components. Add `"use client"` only for browser APIs, interactive state, event handlers, or effects. Keep client boundaries narrow; avoid duplicating state or adding effects when derived/rendered state suffices.
- Fetch server data at route or feature boundaries using the existing server-only stores and handlers. Do not import React UI into `lib/` or database modules into client components.
- Follow installed Next.js documentation for unfamiliar APIs, Cache Components, and route conventions. Pages and layouts are special files; API handlers live under `app/api/` and should delegate reusable domain work to features.
- Preserve hydration correctness: server and initial client output must agree; defer browser-only state to established client hooks/effects.

## Data, API, and security

- `db/schema.ts` is the schema source; committed SQL and metadata live in `drizzle/`. Drizzle Kit reads `DATABASE_URL`. The app uses `DATABASE_URL_POOLED` for default Neon mode; explicit `DATABASE_DRIVER=postgres` uses `DATABASE_URL` and rejects `DATABASE_URL_POOLED`.
- Database clients and stores are server-only. Reuse the existing client/pool and transaction helpers. Review generated SQL and use an isolated database for migration verification; do not apply unreviewed migrations to production. `npm run dev` supports shared remote Neon credentials. Local writes affect the configured resources. Keep destructive tests isolated.
- Validate and canonicalize request data with existing feature validators. Use safe API error mapping and same-origin checks for mutations. Protected admin APIs must verify the singleton administrator session; never trust client identity or expose secrets.
- Only `/t/[token]` establishes registered-table context. Validate table tokens against active stored token hashes. `/menu` query parameters do not establish table identity.
- The server derives order prices, totals, and availability from the saved catalog. New orders require the restaurant mode to be open. Preserve idempotency, tracking-token protections, and server/client order transition agreement. All fresh orders require a visit. Keep unbound archive rows read-only. For staff ticket actions, follow the owner amendment allowing staff cancellation of unpaid orders with a mandatory reason. Customers can cancel only pending tickets.
- Admin menu, category, and restaurant settings share one catalog draft in `AdminProvider`; preserve saved snapshots, dirty state, validation, revision conflicts, and edits made while saves are in flight. QR generation uses saved settings.
- Preserve the 14 December 2026 M04 amendments in docs/v2/CONTRACTS.md. Keep visible authenticated Orders monitoring active without input. Only the locked single-dish availability command may carry forward a valid price review. Full catalog saves always invalidate it.
- Keep financial History (closed visits) separate from the read-only dine-in ticket archive shared with Orders. The commercial baseline omits both pre-launch serialized tables. Never apply it over a historical database. Use the guarded repository migration command on a verified empty public schema or a matching commercial ledger. Preserve LF migration bytes and append reviewed increments after launch.
- Menu image bytes use private S3-compatible storage; PostgreSQL stores metadata. Keep storage credentials server-only.

## Localization

Customer dictionaries belong in `features/storefront/i18n/`; administrator dictionaries belong in `features/admin/i18n/`. Preserve English, French, and Arabic. Keep Arabic RTL and English/French LTR behavior, and use the existing localized price formatting conventions. Add French and Arabic translations for every new customer-facing string; check shared customer components in all supported languages.

## Tests and validation

- Unit tests use `node:test` and live under `tests/` by domain. Add a regression test for bug fixes using the existing test style.
- `npm test` runs unit tests. The `npm run test:integration:tracking-recovery`, `npm run test:integration:catalog-review`, `npm run test:integration:transactions`, and `npm run test:integration:dine-in-orders` commands use disposable PostgreSQL 17 Docker containers; do not point them at an application database. Run the isolated Playwright checkout suite with `npm run test:browser:checkout` and local Chrome; never report browser or visual testing unless actually performed.
- Available checks: `npm run lint`, `npm test`, `npx tsc --noEmit`, `npm run build`, and `git diff --check`. Run relevant checks after implementation and report anything not run or not verifiable.

## Instructions for AI agents

Only the repository owner may merge pull requests. Never enable automatic merging.

Follow the [dual remote workflow](docs/DUAL_REMOTE_WORKFLOW.md). Fetch both before implementation. GitHub origin is authoritative for owner merges and Vercel. Publish identical authorized commits to origin and secondary gitlab, verify GitLab CI and security reports in Stage 2, and report partial failures explicitly. Never merge independently on GitLab or force divergent histories.

**Two-stage delivery (owner instruction).** Finish local validation, publish authorized commits to both hosts, verify review heads and inspect remote status once. Report pending or unseen checks and end the turn immediately. Never wait for or poll remote pipelines, Vercel or reviewers. Resume remote verification only on explicit owner continuation. After publishing corrections stop again. See the dual remote workflow for full gates.

1. Read the relevant existing code and its callers before changing behavior.
2. Inspect `git status` and preserve every pre-existing user change; never reset, discard, overwrite, or stash it.
3. Keep changes within the requested scope. Avoid unnecessary architecture changes and unrelated edits.
4. Reuse existing components and business logic; do not duplicate them.
5. Preserve UI, responsive behavior, localization, and RTL/LTR behavior.
6. Never weaken authentication, authorization, session handling, or table-token validation.
7. Never bypass database safety checks or target production for routine tests.
8. Add regression tests for bug fixes and run relevant validation.
9. Do not claim browser or visual testing was performed unless it was.
10. Report what could not be verified.


## ClickMenu V2 | Required for every agent

Before any V2 work, read [the live handoff](docs/v2/HANDOFF.md), [all owner decisions](docs/v2/REQUIREMENTS.md), [the engineering plan](docs/v2/ENGINEERING.md) and [active contracts](docs/v2/CONTRACTS.md). These files carry context across Codex and other agents. Verify the checkpoint against git, open PRs, CI and [the remediation register](docs/REMEDIATION_REGISTER.md). Resume only the earliest approved incomplete step. Update the handoff in every V2 PR and before handing work to another agent. Record evidence, blockers and the exact next action. Do not invent requirements, silently change decisions or advance past an unresolved owner decision. The fresh database design is not authorization to erase a hosted database. No automatic merges.
