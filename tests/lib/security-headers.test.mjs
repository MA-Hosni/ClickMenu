import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import "../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
const config = requireTs("../../next.config.ts").default;
const { jsonResponse } = requireTs("../../lib/api-security.ts");
const { imageResponse } = requireTs("../../features/catalog/images/images.ts");
const expectedProductionDirectives = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-src 'none'",
  "media-src 'none'",
  "worker-src 'none'",
  "manifest-src 'none'",
  "upgrade-insecure-requests",
];

async function headersFor(environment, mode) {
  const previous = {
    NODE_ENV: process.env.NODE_ENV,
    SECURITY_HEADERS_CSP_MODE: process.env.SECURITY_HEADERS_CSP_MODE,
  };
  if (environment === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = environment;
  if (mode === undefined) delete process.env.SECURITY_HEADERS_CSP_MODE;
  else process.env.SECURITY_HEADERS_CSP_MODE = mode;
  try {
    return await config.headers();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

function groupFor(groups, source) {
  const group = groups.find((entry) => entry.source === source);
  assert.ok(group, `missing header rule for ${source}`);
  return new Map(group.headers.map(({ key, value }) => [key.toLowerCase(), value]));
}

describe("global security header configuration", () => {
  it("uses the complete production Report-Only policy by default", async () => {
    const groups = await headersFor("production", undefined);
    const global = groupFor(groups, "/:path*");
    const policy = global.get("content-security-policy-report-only");
    assert.ok(policy);
    assert.equal(global.has("content-security-policy"), false);
    assert.deepEqual(policy.split("; "), expectedProductionDirectives);
    assert.equal(policy.includes("*"), false);
    assert.equal(global.get("x-content-type-options"), "nosniff");
    assert.equal(global.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.equal(global.get("x-frame-options"), "DENY");
    assert.equal(global.get("cross-origin-opener-policy"), "same-origin");
    assert.equal(global.get("cross-origin-resource-policy"), "same-origin");
    assert.equal(global.has("strict-transport-security"), false);
    assert.equal(global.has("cross-origin-embedder-policy"), false);
    assert.equal(groups[0].source, "/:path*");
  });

  it("enforces the identical directive string only when explicitly requested", async () => {
    const reportOnly = groupFor(await headersFor("production", "report-only"), "/:path*");
    const enforced = groupFor(await headersFor("production", "enforce"), "/:path*");
    assert.equal(enforced.get("content-security-policy"), reportOnly.get("content-security-policy-report-only"));
    assert.equal(enforced.has("content-security-policy-report-only"), false);
  });

  it("keeps unknown and empty modes in Report-Only without broadening policy", async () => {
    for (const mode of ["", "unexpected", "ENFORCE"]) {
      const headers = groupFor(await headersFor("production", mode), "/:path*");
      const policy = headers.get("content-security-policy-report-only");
      assert.ok(policy);
      assert.equal(headers.has("content-security-policy"), false);
      assert.deepEqual(policy.split("; "), expectedProductionDirectives);
    }
  });

  it("adds unsafe-eval only in development and never emits HSTS", async () => {
    const development = groupFor(await headersFor("development", "enforce"), "/:path*");
    const devPolicy = development.get("content-security-policy");
    assert.ok(devPolicy?.includes("'unsafe-eval'"));
    assert.equal(devPolicy?.includes("upgrade-insecure-requests"), false);
    assert.equal(development.has("strict-transport-security"), false);

    const production = groupFor(await headersFor("production", "enforce"), "/:path*");
    assert.equal(production.get("content-security-policy")?.includes("'unsafe-eval'"), false);
    assert.equal(production.get("permissions-policy"), "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), browsing-topics=(), clipboard-read=(), clipboard-write=(self), web-share=(self)");
  });

  it("allows blob image previews only in the admin document policy", async () => {
    const groups = await headersFor("production", "enforce");
    const global = groupFor(groups, "/:path*").get("content-security-policy");
    const admin = groupFor(groups, "/admin/:path*").get("content-security-policy");
    assert.equal(admin, global.replace("img-src 'self' https:", "img-src 'self' https: blob:"));
  });

  it("keeps stricter image CSP and tracking referrer rules after the global rule", async () => {
    const groups = await config.headers();
    assert.equal(groupFor(groups, "/api/images/:id").get("content-security-policy"), "default-src 'none'; sandbox");
    assert.equal(groupFor(groups, "/track/:orderId").get("referrer-policy"), "no-referrer");
    assert.equal(groupFor(groups, "/api/dine-in/orders/:id/tracking").get("referrer-policy"), "no-referrer");

    const image = imageResponse(new Uint8Array([1]), "image/png");
    assert.equal(image.headers.get("content-security-policy"), "default-src 'none'; sandbox");
    assert.equal(image.headers.get("x-content-type-options"), "nosniff");
  });

  it("keeps JSON helper cache, MIME, and caller headers intact", () => {
    const response = jsonResponse({ ok: true }, 200, { "Retry-After": "9" });
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("retry-after"), "9");
  });
});
