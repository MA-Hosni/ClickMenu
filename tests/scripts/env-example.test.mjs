import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const environmentExample = new URL("../../.env.example", import.meta.url);

// A new operator-facing environment variable must be added to both this list and .env.example.
const expectedVariables = [
  "CLICKMENU_V2_ENABLED", "REALTIME_ENABLED", "ABLY_API_KEY", "ABLY_CHANNEL_NAMESPACE",
  "DB_READINESS_SECRET", "DATABASE_DRIVER", "DATABASE_URL", "DATABASE_URL_POOLED",
  "CLICKMENU_DEV_DATABASE_ALLOWED_HOSTS", "CLICKMENU_DEV_DATABASE_ALLOWED_NAME",
  "AWS_ENDPOINT_URL_S3", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_REGION", "CRON_SECRET",
  "TRUSTED_CLIENT_IP_HEADER", "TABLE_QR_RECOVERY_KEY", "ORDER_TRACKING_RECOVERY_KEY",
  "DINE_IN_ORDER_INTAKE_ENABLED", "SITE_URL", "TRUSTED_INGRESS_MODE",
  "TRUSTED_ADDITIONAL_ORIGINS",
  "SECURITY_HEADERS_CSP_MODE",
  "SENTRY_ENABLED", "SENTRY_DSN", "VERCEL_ENV", "VERCEL_GIT_COMMIT_SHA",
  "SENTRY_UPLOAD_SOURCEMAPS", "SENTRY_ORG", "SENTRY_PROJECT", "SENTRY_AUTH_TOKEN",
];

test(".env.example documents every operator-facing application variable", async () => {
  const source = await readFile(environmentExample, "utf8");
  const assignments = source.match(/^[A-Z_]+=.*$/gmu);
  assert.deepEqual(assignments, [
    "DATABASE_DRIVER=postgres",
    "DATABASE_URL=postgresql://USER:PASSWORD@127.0.0.1:5432/clickmenu",
  ]);
  const documented = new Set([
    ...[...source.matchAll(/^(?:# )?([A-Za-z_][A-Za-z0-9_]*)=/gmu)].map((match) => match[1]),
    ...[...source.matchAll(/^# Managed: ([A-Za-z_][A-Za-z0-9_]*)$/gmu)].map((match) => match[1]),
  ]);
  assert.deepEqual(expectedVariables.filter((name) => !documented.has(name)), []);
});
