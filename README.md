# ClickMenu

Start with the [V3 release dossier](docs/v3/RELEASE_READINESS.md) for installation, release conditions and evidence. GitLab remains suspended. Use GitHub origin only until the owner restores authorization.

See [RC-01](docs/v3/RC-01.md) for current maintenance decisions. Leave dual-remote scripts idle during suspension.

ClickMenu is a restaurant menu and QR based dine-in ordering application. Public visitors can browse the menu; ordering is available only through a valid active table QR link and remains disabled server-side unless explicitly enabled.

## Features

- Customer menu in English, French, and Arabic, with Arabic right-to-left layout.
- Table QR management and token-protected dine-in checkout.
- Password-only administrator access for menu, categories, restaurant settings, tables, and orders.
- Order tracking, idempotent submission, and a searchable read-only order archive alongside separate financial History for closed visits.
- Catalog revision checks and administrator price review before new dine-in orders can be accepted.

## Stack

The package manifest specifies Next.js 16.4.6, React/React DOM 19.3.1, TypeScript 5, Tailwind CSS 4, shadcn CLI 4.23.1 with its configured Base UI implementation (`@base-ui/react` 1.9), Drizzle ORM/Kit 1.0.0-rc.6, and PostgreSQL through Neon by default or an explicit `pg` driver. Styling uses Tailwind CSS v4 and CSS variables in `app/globals.css`. Tests use Node's built-in test runner; optional browser tests use Playwright. Use Node.js 26 and npm. See [the tested npm versions and version checks](CONTRIBUTING.md#prerequisites-and-setup).

[Owner testing](docs/v2/m06-g5/OWNER_CHECKS.md) · [Release checklist](docs/v2/ENGINEERING.md#m07-release-checklist)

## Local setup

From a fresh checkout with Node.js 26 and npm, run

```sh
npm ci
# Configure .env with the Vercel application values from .env.example
npm run dev
```

On Windows, stop the development server before updating. After a dependency change or a missing local `next` command, run `npm ci` from the project root and check `node_modules\.bin\next.cmd --version`. Keep optional packages installed. Leave esbuild's postinstall blocked. ESLint 9 remains deprecated pending compatible plugin releases. See the [installation evidence](docs/v3/RC-01.md).

Let installation finish before starting Turbopack. If file activity persists, check for another build or watcher first. Only with all servers stopped, rename the generated `.next` directory to a fresh location outside the checkout for a cold restart. Keep source copies outside the project. Unit tests use `tests/**/*.test.mjs`. The root `test-results` directory is generated output.

Open http://localhost:3000. Keep the public SITE_URL and ingress settings. Neon uses the pooled URL at runtime and the direct URL for migrations. **Shared credentials mean local edits and orders affect the same restaurant data and images.** See the [variable inventory](docs/ENVIRONMENT.md) for optional services and the PostgreSQL alternative.

### First installation only

For a verified empty target follow the [commercial baseline procedure](docs/DEPLOYMENT_AND_RUNBOOK.md#application-schema-prerequisite). Run `npm run db:migrate` and then `npm run admin:password` in a trusted terminal. Startup never migrates. Never apply the baseline over historical data. New orders default to paused. The first dashboard toggle initializes settings. Existing open restaurants stay open. Check the saved mode before upgrading. Price approval is unchanged.

`npm run dev` uses your configured resources. Computers using the same Neon database share the menu, owner switch and live writes. Use the same commit on each device. Before opening, stop any development server or Preview connected to the live database that should not take real orders. `npm run localtest` builds the checked-out application with disposable PostgreSQL and example data, starts ordering enabled and ignores personal environment files. Restart it after pulling updates.

## Commands

| Task | Command |
| --- | --- |
| [Disposable owner desktop](docs/v2/pre-m07-d/README.md) | `npm run localtest` |
| Android prerequisite check | `npm run localtest:android` |
| Development server | `npm run dev` |
| Production build / server | `npm run build` / `npm run start` |
| Lint / type check | `npm run lint` / `npx tsc --noEmit` |
| Unit tests | `npm test` |
| PostgreSQL integration tests | `npm run test:integration:tracking-recovery`, `npm run test:integration:catalog-review`, `npm run test:integration:transactions`, `npm run test:integration:dine-in-orders`, `npm run test:integration:image-lifecycle`, `npm run test:integration:schema` |
| Generate / apply migration | `npm run db:generate` / `npm run db:migrate` |
| Drizzle Studio | `npm run db:studio` |
| Set/reset admin password | `npm run admin:password` / `npm run admin:password -- --reset` |

Integration tests use disposable PostgreSQL 17 containers and require Docker. `npm test` includes membership unit tests and does not connect to an application database. Run `npm run test:integration:schema` for the populated V2 upgrade and concurrent member authentication tests. They generate isolated keys and capture delivery in memory. No SMTP account is needed. See the [membership contract](docs/v3/DATABASE.md#m01-a-implementation).

Run `npm run test:browser:checkout` with local Chrome separately from lint so ESLint does not scan generated fixtures. See [testing strategy](docs/TESTING_STRATEGY.md).

## Routes

Customer routes are `/`, `/menu`, `/t/[token]`, and `/track/[orderId]`. Only `/t/[token]` establishes table context. Staff sign in at `/admin/login`. Protected destinations include `/admin/tables`, `/admin/orders`, `/admin/menu`, `/admin/categories`, `/admin/restaurant` and `/admin/history`. For authenticated staff, `/admin` redirects to Tables and `/admin/qr` opens table management at `/admin/tables?manage=1`. See [API reference](docs/API_REFERENCE.md) and [project structure](docs/PROJECT_STRUCTURE.md) for details.

## Deployment

Build with `npm run build` and serve the result with `npm run start` in a supported Node.js 26 environment (`.nvmrc` and the package engine specify 26 / `>=26 <27`). Configure PostgreSQL, server-only recovery keys, and private S3-compatible object storage for image workflows. Apply reviewed migrations and provision the administrator through the CLI. The hosted deployment uses Vercel. Apply and verify Neon migrations separately from the application build. See [deployment and operations](docs/DEPLOYMENT_AND_RUNBOOK.md).

### Club communications

The Club workspace includes private campaign drafts, audience estimates, email previews and protected queued delivery. Production notifications and marketing require separate [owner activation](docs/DEPLOYMENT_AND_RUNBOOK.md#m07-communications). See [M07 architecture](docs/v3/ARCHITECTURE.md#m07-delivery-and-campaigns) and [local verification](docs/v3/TEST_MATRIX.md#m07-local-verification).
