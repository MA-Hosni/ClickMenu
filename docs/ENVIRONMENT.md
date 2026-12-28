# Environment reference

For [M09-B rehearsals](v3/OPERATIONAL_READINESS.md), use a clean archive without environment files. Do not reuse application connection strings, hosted secrets or the normal development command. The runner selects loopback PostgreSQL, local keys and temporary synthetic member sessions. Keep hosted association and sending off. The deployment plan, maintenance schedule and account eligibility need independent owner verification.

Use Node 26. Set the Vercel application values in a private root `.env` and run `npm run dev`. Shared credentials give local writes access to the same records, credentials and objects. Generated QR links still use SITE_URL. Local development checks the browser request origin and uses a shared loopback throttle when platform ingress is configured. Production builds served by `npm run start` enforce production HTTPS, exact origins and trusted ingress even on a laptop.

## Membership association

Leave `CLICKMENU_ASSOCIATION_ENABLED` unset by default. Only the exact server value `1` and an installed active M04 policy with all three tier ranks enable the release path. Stamp configuration is optional. Removing the flag stops new links while preserving protected reconciliation and settlement. See [M04 migration, activation and rollback](DEPLOYMENT_AND_RUNBOOK.md#m04-settlement-and-loyalty). The independent CLICKMENU_TEST_ASSOCIATION fixture requires non-production loopback PostgreSQL and must never be deployed.

## Loading and database targets

Next reads the shell first, then .env.MODE.local, .env.local (except test), .env.MODE and .env. It expands dollar references. Escape literal dollars as `\$` or percent-encode URL credentials. MODE is development for dev and production for build/start. Repository db commands, the password CLI and the standalone migration check use @next/env in scripts/load-env.mjs with development by default, test for NODE_ENV=test and production for NODE_ENV=production. With just .env there is no switching. Use the npm commands because bare Drizzle Kit preloads its own dotenv before evaluating drizzle.config.ts. The migration compatibility check still runs for direct Kit migrations.

Use the same Neon branch and database for both URLs. The direct host omits the pooler suffix. See [.env.example](../.env.example). For optional PostgreSQL set DATABASE_DRIVER=postgres, supply DATABASE_URL and remove DATABASE_URL_POOLED. There is no driver fallback. Only [reviewed initialization](DEPLOYMENT_AND_RUNBOOK.md#application-schema-prerequisite) uses migrations. Startup never migrates.

pg 8.23.1 uses pg-connection-string 2.14.1, which warns that prefer, require and verify-ca currently alias verify-full and will change semantics. db/driver-config.ts makes that verification explicit on those URL options, including before Drizzle Kit 1.0.0-rc.6 hands the URL to pg. This keeps CA and hostname verification without a warning filter. Drizzle ORM 1.0.0-rc.6 uses the configured clients. Neon serverless 1.2.2 uses HTTPS for queries and secure WebSockets for transactions with its own connection parser. Use sslmode=verify-full on both Neon URLs. Do not opt into weaker TLS modes.

## Club authentication

Use [the isolated Windows setup](DEPLOYMENT_AND_RUNBOOK.md#club-local-capture) for development and [the controlled smoke procedure](DEPLOYMENT_AND_RUNBOOK.md#owner-gmail-smoke) for one real test. Membership does not require a new database increment beyond M01-A.

| Server variable | When required | Meaning |
|---|---|---|
| MEMBER_OTP_KEY | Challenge and verification | Independent 32 random bytes in canonical padded Base64. Keep stable across replicas. |
| GMAIL_USER | Gmail mode | Full sender mailbox, also used as the From address. |
| GMAIL_APP_PASSWORD | Gmail mode | Dedicated 16-character app password. Spaces between groups are stripped. Never use the account password. |
| EMAIL_FROM_NAME | Gmail mode | Sender display name, 1–100 characters without controls. The saved restaurant name supplies the email branding. |
| CLUB_SMTP_CAPTURE_PORT | Local capture only | Explicit port 1024–65535. Only development or test outside Vercel. Fixed loopback, no TLS or credentials. Remove entirely for Gmail. |
| CRON_SECRET | Existing protected maintenance | Scheduled bearer authentication. See [maintenance](DEPLOYMENT_AND_RUNBOOK.md#club-maintenance). |

To generate a new key privately in PowerShell, assign it directly. This command produces no terminal output.

```powershell
$env:MEMBER_OTP_KEY = node -p "require('node:crypto').randomBytes(32).toString('base64')"
```

Provision the production value once through the owner's secure secret manager. Do not print it, commit it or use a NEXT_PUBLIC prefix. Rotation invalidates outstanding codes and changes rate-limit keys. Existing membership sessions remain independent. Use separate keys, databases and mailboxes for separate environments.

Production requires the three Gmail variables and MEMBER_OTP_KEY. Leave CLUB_SMTP_CAPTURE_PORT absent. Replace the account, app password and display name together, then restart affected processes. Missing or invalid mail settings fail challenge creation with a generic 503. Missing OTP key also disables verification. Invalid capture configuration fails closed. Valid-looking but rejected SMTP credentials are detected at delivery, after the generic accepted response. Existing V2 workflows require none of these mail settings.

The server checks the same policy before creating any Club SMTP client, including maintenance and the manual smoke. Keep Vercel system variables enabled and live credentials out of Preview.

| Runtime | Permitted transport |
| --- | --- |
| Local development | Explicit loopback capture, or Gmail with full configuration and capture absent. |
| Automated tests | Loopback in development or test, or injected adapters. Test mode, Node test context and CI block live Gmail even with credentials. |
| Preview, custom target or incomplete Vercel configuration | Neither transport. Any VERCEL or VERCEL_* marker signals hosting. Production builds using Vercel ingress also require hosted metadata. |
| Production | Gmail only. Require NODE_ENV=production. On Vercel require VERCEL=1 and VERCEL_ENV=production, with VERCEL_TARGET_ENV absent or production. |

## Active application inputs

All rows work locally and on Vercel with the same spelling. A dash means unset with no fallback. B means build, R server runtime and C operator command. Build also imports database modules, so provide the runtime URL there. Conditional values are needed only for the named operation. File names below are repository relative.

| Variable | Requirement and default | Format and use | Phase and consumers |
|---|---|---|---|
| DATABASE_DRIVER | optional, neon | neon or postgres | B R C db/driver-config.ts via db/index.ts, db/transaction.ts, scripts/admin-password.mjs and drizzle.config.ts |
| DATABASE_URL | required for Kit and postgres, – | direct PostgreSQL URI | C drizzle.config.ts, scripts/check-migration-target.mjs and B R C driver files above for postgres |
| DATABASE_URL_POOLED | required for Neon runtime and password, – | pooled PostgreSQL URI | B R C driver files above |
| SITE_URL | production and QR, localhost:3000 metadata fallback only | canonical HTTPS origin | B R lib/metadata-origin.ts via app/layout.tsx, lib/trusted-ingress.ts, features/catalog/catalog-validation.ts, app/t/[token]/page.tsx, app/api/admin/tables/{route,[id]/route,[id]/rotate/route,[id]/recover/route}.ts |
| TRUSTED_INGRESS_MODE | production, – | vercel, cloudflare or proxy-overwrite | R lib/trusted-ingress.ts, lib/client-ip.ts |
| TRUSTED_CLIENT_IP_HEADER | production, – | x-real-ip, cf-connecting-ip or one overwritten HTTP header respectively | R lib/trusted-ingress.ts, lib/client-ip.ts |
| TRUSTED_ADDITIONAL_ORIGINS | optional, empty | comma-separated exact HTTPS origins | R lib/trusted-ingress.ts, features/catalog/catalog-validation.ts |
| SECURITY_HEADERS_CSP_MODE | optional, report-only | enforce to enforce CSP | B next.config.ts |
| TABLE_QR_RECOVERY_KEY | QR and ownership, – | stable padded Base64 of 32 random bytes | R features/tables/table-operations.ts, features/orders/ownership.ts |
| ORDER_TRACKING_RECOVERY_KEY | creation and retry recovery, – | distinct stable padded Base64 of 32 random bytes | R features/orders/tracking-token-recovery.ts |
| DB_READINESS_SECRET | authenticated readiness, – | 64 lowercase hex characters | R app/api/health/db/route.ts |
| AWS_ENDPOINT_URL_S3 | private images, – | S3-compatible HTTPS endpoint | R lib/s3-storage.ts |
| AWS_ACCESS_KEY_ID | private images, – | storage access ID | R lib/s3-storage.ts |
| AWS_SECRET_ACCESS_KEY | private images, – | matching secret | R lib/s3-storage.ts |
| AWS_REGION | optional, eu-central-1 | signing region | R lib/s3-storage.ts |
| S3_BUCKET | optional, uploads | private bucket name used for read, write and deletion | R lib/s3-storage.ts |
| CRON_SECRET | scheduled cleanup, – | bearer secret, generate 32 random bytes as base64url | R features/catalog/images/image-cleanup-handler.ts |
| REALTIME_ENABLED | optional, off | true enables staff updates with valid Ably configuration | B next.config.ts CSP, R features/realtime/ably.ts |
| ABLY_API_KEY | realtime, – | Ably app.key:secret | R features/realtime/ably.ts |
| ABLY_CHANNEL_NAMESPACE | realtime, – | 1–48 lowercase ASCII letters, digits or hyphens | R features/realtime/ably.ts |

## Build and platform inputs

All are optional for ordinary local development. Sentry settings are read by next.config.ts at build time. Monitoring requires a production build on Vercel Production outside GitHub Actions and valid commit metadata. A local copy of the application settings alone leaves monitoring off.

| Variable | Source, default and format | Use and consumers |
|---|---|---|
| SENTRY_ENABLED | optional, off, exact true | enable monitoring |
| SENTRY_DSN | monitoring, unset | HTTPS public ingestion DSN with 32 hex key, o-number ingest host (global, us or de) and numeric project |
| SENTRY_UPLOAD_SOURCEMAPS | optional, off, exact true | private source maps |
| SENTRY_ORG, SENTRY_PROJECT | upload only, unset | respective Sentry slugs |
| SENTRY_AUTH_TOKEN | upload only, unset | protected build secret, never in runtime or previews |
| VERCEL_ENV | Vercel, unset locally | production or preview etc. B next.config.ts, lib/metadata-origin.ts, R features/catalog/images/image-cleanup-handler.ts |
| VERCEL_URL | Vercel, unset locally | generated preview hostname without scheme, B lib/metadata-origin.ts |
| VERCEL_GIT_COMMIT_SHA | Vercel, unset locally | 40 lowercase hex release ID, B next.config.ts |
| GITHUB_ACTIONS | GitHub CI, unset elsewhere | presence disables monitoring, B next.config.ts |
| CLICKMENU_ERROR_DSN, CLICKMENU_ERROR_RELEASE | generated, empty when off | validated public DSN and commit only, B next.config.ts to instrumentation.ts and instrumentation-client.ts |
| NODE_ENV | framework, development/test/production | B R C next.config.ts, scripts/load-env.mjs, lib/api-security.ts, lib/trusted-ingress.ts, lib/client-ip.ts |
| NEXT_RUNTIME | Next, nodejs or edge | R instrumentation.ts and db/transaction.ts runtime selection |

## Local tooling only

These are not Vercel inputs. OS values are inherited when present. Runner values are generated per run unless marked optional. Never put them in the application file.

- scripts/localtest.mjs uses Docker context name DOCKER_CONTEXT, rejects a DOCKER_HOST override for isolated tests, finds Chrome through LOCALAPPDATA, ProgramFiles and ProgramFiles(x86), and finds tools via PATH. Its isolation filter passes through only OS and tool settings, including PATHEXT, SystemRoot, WINDIR, ComSpec, TEMP, TMP, TMPDIR, HOME, USERPROFILE, APPDATA, ProgramData, ProgramW6432, SystemDrive, NUMBER_OF_PROCESSORS, PROCESSOR_ARCHITECTURE, LANG, TERM, USERNAME, DOCKER_CONFIG and OPENSSL_CONF.
- tests/integration/schema-postgres.mjs uses npm_execpath and PATH for child commands and optional PG_BIN (local binary directory, otherwise Docker). tests/integration/ownership.mjs optionally uses CLICKMENU_TEST_CHROME=1. CLICKMENU_V2_ENABLED is obsolete and appears only in negative tests.
- tests/browser/run-checkout.mjs and its fixture, Playwright config and specs use CLICKMENU_CHECKOUT_BROWSER_TEST (1), CLICKMENU_CHECKOUT_BROWSER_HEALTH_TOKEN (random), CLICKMENU_CHECKOUT_BROWSER_BASE_URL (loopback HTTP), CLICKMENU_CHECKOUT_BROWSER_RESULTS_DIR and CLICKMENU_CAPTURE_DIR (absolute paths), CLICKMENU_WORKFLOWS (1). Optional audit selectors default off. CLICKMENU_G1_AUDIT accepts 1, CLICKMENU_G2 before/after/check/matrix, CLICKMENU_G3 journey/display/matrix/check, CLICKMENU_G4 after/check and CLICKMENU_G5 heading.
- tests/e2e/run-smoke.mjs and run-app-health.mjs supply CLICKMENU_E2E_BASE_URL, CLICKMENU_E2E_RESULTS_DIR, CLICKMENU_APP_HEALTH_BASE_URL, CLICKMENU_APP_HEALTH_RESULTS_DIR and CLICKMENU_APP_HEALTH_TOKEN to their Playwright configs and specs (loopback URLs, absolute paths and random token). tests/support/next-server-only.mjs extends NODE_PATH for test shims. Runners isolate PATH/Path and disable telemetry with NEXT_TELEMETRY_DISABLED=1.

## Unused inputs

No startup authorization variables remain. NEXT_PUBLIC_SENTRY_DSN is unused. The build publishes only the validated public DSN and release. Neon Realtime variables have no consumer. Ably is the optional transport and polling remains available. Staff use `clickmenu:restaurant:<namespace>:staff` across trusted runtimes with the same Ably app and database. Assign independent namespaces and scoped credentials to independent databases. Never expose commercial credentials to untrusted previews or QA. See [the cutover procedure](DEPLOYMENT_AND_RUNBOOK.md#staff-realtime-cutover).

## M07 mail switches

Keep CLUB_NOTIFICATIONS and CLUB_MARKETING unset. Only the literal values `enabled` and `approved` respectively opt the Vercel Production worker into Club notifications and marketing. Marketing also requires notifications. These flags do not turn on membership, the schedule or the M01 Gmail transport. Leave capture unset on hosted deployments. In local development or tests only, CLUB_SMTP_CAPTURE_PORT selects loopback instead of Gmail. Never combine it with deployment metadata. Use SITE_URL for the welcome link and as a fallback for the saved public URL. Only a credential-free HTTPS origin contributes to the /club link.

CRON_SECRET also authenticates the separate GET /api/maintenance/communications. Follow [the release checklist](DEPLOYMENT_AND_RUNBOOK.md#m07-communications) before adding a schedule.
