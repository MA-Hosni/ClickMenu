import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const environmentExample = new URL("../../.env.example", import.meta.url);

// A new operator-facing environment variable must be added to both this list and .env.example.
const expectedVariables = [
  "REALTIME_ENABLED", "ABLY_API_KEY", "ABLY_CHANNEL_NAMESPACE",
  "DB_READINESS_SECRET", "DATABASE_DRIVER", "DATABASE_URL", "DATABASE_URL_POOLED",
  "S3_BUCKET", "VERCEL_URL",
  "AWS_ENDPOINT_URL_S3", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_REGION", "CRON_SECRET",
  "TRUSTED_CLIENT_IP_HEADER", "TABLE_QR_RECOVERY_KEY", "ORDER_TRACKING_RECOVERY_KEY",
  "MEMBER_OTP_KEY", "SITE_URL", "TRUSTED_INGRESS_MODE",
  "GMAIL_USER", "GMAIL_APP_PASSWORD", "EMAIL_FROM_NAME", "CLUB_SMTP_CAPTURE_PORT",
  "CLUB_NOTIFICATIONS", "CLUB_MARKETING",
  "TRUSTED_ADDITIONAL_ORIGINS",
  "SECURITY_HEADERS_CSP_MODE",
  "SENTRY_ENABLED", "SENTRY_DSN", "VERCEL_ENV", "VERCEL_GIT_COMMIT_SHA",
  "SENTRY_UPLOAD_SOURCEMAPS", "SENTRY_ORG", "SENTRY_PROJECT", "SENTRY_AUTH_TOKEN",
];

function activeAssignments(source) {
  return source.match(/^[A-Za-z_][A-Za-z0-9_]*=.*$/gmu);
}

test("active assignments include digits in names and exclude commented options", () => {
  const extra = ["CLICKMENU_V2_ENABLED=true", "AWS_ENDPOINT_URL_S3=https://example.invalid"];
  const source = extra.flatMap((line) => ["# " + line, line]).join("\n");
  assert.deepEqual(activeAssignments(source), extra);
});

test(".env.example documents every operator-facing application variable", async () => {
  const source = await readFile(environmentExample, "utf8");
  const assignments = activeAssignments(source);
  assert.deepEqual(assignments.map(line => line.split("=")[0]), [
    "DATABASE_URL", "DATABASE_URL_POOLED", "SITE_URL", "TRUSTED_INGRESS_MODE", "TRUSTED_CLIENT_IP_HEADER",
  ]);
  for (const line of assignments.slice(0, 2)) assert.match(line, /sslmode=verify-full$/u);
  const documented = new Set([
    ...[...source.matchAll(/^(?:# )?([A-Za-z_][A-Za-z0-9_]*)=/gmu)].map((match) => match[1]),
    ...[...source.matchAll(/^# Managed: ([A-Za-z_][A-Za-z0-9_]*)$/gmu)].map((match) => match[1]),
  ]);
  assert.deepEqual(documented, new Set(expectedVariables));
});
