import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import "../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
const { clientIp, resolveClientIdentity } = requireTs("../../lib/client-ip.ts");
const { ApiError } = requireTs("../../lib/api-security.ts");
const { enforceLimit } = requireTs("../../lib/rate-limit.ts");

function request(headers = {}, url = "https://clickmenu.example/api") {
  return new Request(url, { headers });
}

const production = (trustedHeader) => ({ environment: "production", trustedHeader });

describe("trusted client identity", () => {
  it("accepts a single IPv4 address only from the explicitly configured header", () => {
    const identity = resolveClientIdentity(request({
      "x-clickmenu-client-ip": "192.0.2.10",
      "x-forwarded-for": "198.51.100.50",
      "x-real-ip": "203.0.113.5",
    }), production("x-clickmenu-client-ip"));

    assert.equal(identity, "192.0.2.10");
  });

  it("supports and canonicalizes IPv6 addresses", () => {
    assert.equal(resolveClientIdentity(request({ "x-client-ip": "2001:0db8:0:0:0:0:0:1" }), production("x-client-ip")), "2001:db8::1");
    assert.equal(resolveClientIdentity(request({ "x-client-ip": "::ffff:192.0.2.10" }), production("x-client-ip")), "192.0.2.10");
  });

  it("rejects missing, malformed, and comma-separated configured identities", () => {
    const options = production("x-client-ip");
    assert.equal(resolveClientIdentity(request(), options), null);
    assert.equal(resolveClientIdentity(request({ "x-client-ip": "not-an-ip" }), options), null);
    assert.equal(resolveClientIdentity(request({ "x-client-ip": "192.0.2.1, 198.51.100.2" }), options), null);
    assert.equal(resolveClientIdentity(request({ "x-client-ip": "192.0.2.1 198.51.100.2" }), options), null);
  });

  it("does not infer trust from spoofed forwarding headers or an untrusted proxy", () => {
    const spoofed = request({
      "x-forwarded-for": "192.0.2.10",
      "x-real-ip": "192.0.2.11",
    });
    assert.equal(resolveClientIdentity(spoofed, production(undefined)), null);
    assert.equal(resolveClientIdentity(spoofed, production("x-clickmenu-client-ip")), null);
    assert.equal(resolveClientIdentity(spoofed, production("x-forwarded-for")), "192.0.2.10");
    assert.equal(resolveClientIdentity(request({
      "x-forwarded-for": "192.0.2.10, 198.51.100.3",
    }), production("x-forwarded-for")), null);
  });

  it("ignores spoofed headers in direct loopback development and rejects non-loopback requests without configuration", () => {
    const options = { environment: "development", trustedHeader: undefined };
    const loopback = request({ "x-forwarded-for": "192.0.2.10", "x-real-ip": "198.51.100.1" }, "http://[::1]:3000/api");
    assert.equal(resolveClientIdentity(loopback, options), "development:loopback");
    assert.equal(resolveClientIdentity(request({}, "http://192.168.1.20:3000/api"), options), null);
  });

  it("isolates rate-limit buckets between independently resolved clients", async () => {
    const counts = new Map();
    const store = {
      hit(key) {
        const next = (counts.get(key) ?? 0) + 1;
        counts.set(key, next);
        return next;
      },
    };
    const options = production("x-client-ip");
    const first = resolveClientIdentity(request({
      "x-client-ip": "192.0.2.10",
      "x-forwarded-for": "203.0.113.10",
    }), options);
    const spoofedFirst = resolveClientIdentity(request({
      "x-client-ip": "192.0.2.10",
      "x-forwarded-for": "198.51.100.99",
      "x-real-ip": "198.51.100.98",
    }), options);
    const second = resolveClientIdentity(request({
      "x-client-ip": "192.0.2.11",
      "x-forwarded-for": "203.0.113.10",
    }), options);
    assert.ok(first);
    assert.ok(second);
    assert.equal(spoofedFirst, first);

    for (let attempt = 0; attempt < 10; attempt++)
      await enforceLimit(store, "adminLoginPerIp", first, 1_000);
    await assert.rejects(enforceLimit(store, "adminLoginPerIp", first, 1_000), (error) => error instanceof ApiError && error.status === 429);
    await enforceLimit(store, "adminLoginPerIp", second, 1_000);
  });

  it("fails closed when a production rate-limit identity is unavailable", () => {
    const previousEnvironment = process.env.NODE_ENV;
    const previousHeader = process.env.TRUSTED_CLIENT_IP_HEADER;
    const previousMode = process.env.TRUSTED_INGRESS_MODE;
    const previousSiteUrl = process.env.SITE_URL;
    process.env.NODE_ENV = "production";
    process.env.TRUSTED_INGRESS_MODE = "vercel";
    process.env.TRUSTED_CLIENT_IP_HEADER = "x-real-ip";
    process.env.SITE_URL = "https://clickmenu.example";
    try {
      assert.throws(() => clientIp(request({ "x-forwarded-for": "192.0.2.10" })), (error) =>
        error instanceof ApiError && error.status === 503,
      );
    } finally {
      if (previousEnvironment === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousEnvironment;
      if (previousHeader === undefined) delete process.env.TRUSTED_CLIENT_IP_HEADER;
      else process.env.TRUSTED_CLIENT_IP_HEADER = previousHeader;
      if (previousMode === undefined) delete process.env.TRUSTED_INGRESS_MODE;
      else process.env.TRUSTED_INGRESS_MODE = previousMode;
      if (previousSiteUrl === undefined) delete process.env.SITE_URL;
      else process.env.SITE_URL = previousSiteUrl;
    }
  });
});
