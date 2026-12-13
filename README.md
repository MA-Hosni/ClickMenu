# ClickMenu

ClickMenu is The Hood's restaurant menu and QR based dine-in ordering application. Public visitors can browse the menu; ordering is available only through a valid active table QR link and remains disabled server-side unless explicitly enabled.

## Features

- Customer menu in English, French, and Arabic, with Arabic right-to-left layout.
- Table QR management and token-protected dine-in checkout.
- Password-only administrator access for menu, categories, restaurant settings, tables, and orders.
- Order tracking, idempotent submission, and a read-only archive for retained legacy orders.
- Catalog revision checks and administrator price review before new dine-in orders can be accepted.

## Stack

The package manifest specifies Next.js 16.4.6, React/React DOM 19.3.1, TypeScript 5, Tailwind CSS 4, shadcn CLI 4.23.1 with its configured Base UI implementation (`@base-ui/react` 1.9), Drizzle ORM/Kit 1.0.0-rc.6, and PostgreSQL through Neon by default or an explicit `pg` driver. Styling uses Tailwind CSS v4 and CSS variables in `app/globals.css`. Tests use Node's built-in test runner; optional browser tests use Playwright. Use Node.js 26 and npm. See [the tested npm versions and version checks](CONTRIBUTING.md#prerequisites-and-setup).

## Local setup

1. Install Node.js 26 and npm, then run `npm ci`.
2. Copy `.env.example` to `.env.local` and configure the required values as described in [the deployment and runbook guide](docs/DEPLOYMENT_AND_RUNBOOK.md). Keep all credentials server-side. `npm run dev` allows loopback database hosts; remote development hosts must be listed exactly in `CLICKMENU_DEV_DATABASE_ALLOWED_HOSTS` and use the exact `CLICKMENU_DEV_DATABASE_ALLOWED_NAME`. Do not use production databases for development.
3. For Drizzle commands, configure `DATABASE_URL`. The app uses `DATABASE_URL_POOLED` with the default Neon driver. Local PostgreSQL mode instead uses `DATABASE_DRIVER=postgres` and `DATABASE_URL`, with `DATABASE_URL_POOLED` unset. See [database documentation](docs/DATABASE_SCHEMA.md).
4. Apply reviewed migrations with `npm run db:migrate` against the intended database.
5. Initialize the singleton administrator password in a trusted interactive terminal with `npm run admin:password`.
6. Start development with `npm run dev`.

The committed migrations are for a clean database. They do not migrate legacy account or image data. Order intake defaults to disabled; details and recovery-key requirements are in the runbook.

## Commands

| Task | Command |
| --- | --- |
| Development server | `npm run dev` |
| Production build / server | `npm run build` / `npm run start` |
| Lint / type check | `npm run lint` / `npx tsc --noEmit` |
| Unit tests | `npm test` |
| PostgreSQL integration tests | `npm run test:integration:tracking-recovery`, `npm run test:integration:catalog-review`, `npm run test:integration:transactions`, `npm run test:integration:dine-in-orders`, `npm run test:integration:image-lifecycle`, `npm run test:integration:schema` |
| Generate / apply migration | `npm run db:generate` / `npm run db:migrate` |
| Drizzle Studio | `npm run db:studio` |
| Set/reset admin password | `npm run admin:password` / `npm run admin:password -- --reset` |

Integration tests use disposable PostgreSQL 17 containers and require Docker. `npm test` does not connect to an application database. The Playwright checkout workflow is currently unavailable; see [testing strategy](docs/TESTING_STRATEGY.md).

## Routes

Customer routes are `/`, `/menu`, `/t/[token]`, and `/track/[orderId]`. Only `/t/[token]` establishes table context. Admin routes are `/admin/login`, `/admin/menu`, `/admin/categories`, `/admin/orders`, `/admin/restaurant`, and `/admin/tables`; `/admin` and `/admin/qr` redirect to the menu and tables pages respectively. See [API reference](docs/API_REFERENCE.md) and [project structure](docs/PROJECT_STRUCTURE.md) for details.

## Deployment

Build with `npm run build` and serve the result with `npm run start` in a supported Node.js 26 environment (`.nvmrc` and the package engine specify 26 / `>=26 <27`). Configure PostgreSQL, server-only recovery keys, and private S3-compatible object storage for image workflows. Apply reviewed migrations and provision the administrator through the CLI. The hosted deployment uses Vercel. Apply and verify Neon migrations separately from the application build. See [deployment and operations](docs/DEPLOYMENT_AND_RUNBOOK.md).
