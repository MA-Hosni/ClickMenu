import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import "../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
const {
  createTrustedIngressConfigurationReader,
  isTrustedMutationOrigin,
  parseTrustedIngressConfiguration,
  trustedClientIp,
  trustedRequestIsSecure,
} = requireTs("../../lib/trusted-ingress.ts");
const { ApiError, assertSameOrigin, requireSecureTransport } = requireTs("../../lib/api-security.ts");

const valid = (overrides = {}) => ({
  TRUSTED_INGRESS_MODE: "vercel",
  TRUSTED_CLIENT_IP_HEADER: "x-real-ip",
  SITE_URL: "https://menu.example/",
  TRUSTED_ADDITIONAL_ORIGINS: "",
  ...overrides,
});

function withEnvironment(values, callback) {
  const names = ["NODE_ENV", "TRUSTED_INGRESS_MODE", "TRUSTED_CLIENT_IP_HEADER", "SITE_URL", "TRUSTED_ADDITIONAL_ORIGINS"];
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  try {
    for (const name of names) delete process.env[name];
    Object.assign(process.env, values);
    return callback();
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
}

describe("trusted ingress configuration", () => {
  it("accepts each explicit mode and its required client-IP header", () => {
    assert.equal(parseTrustedIngressConfiguration(valid()).mode, "vercel");
    assert.equal(parseTrustedIngressConfiguration(valid({ TRUSTED_INGRESS_MODE: "cloudflare", TRUSTED_CLIENT_IP_HEADER: "cf-connecting-ip" })).mode, "cloudflare");
    assert.equal(parseTrustedIngressConfiguration(valid({ TRUSTED_INGRESS_MODE: "proxy-overwrite", TRUSTED_CLIENT_IP_HEADER: "x-forwarded-for" })).mode, "proxy-overwrite");
  });

  it("rejects missing and unknown modes and mismatched preset headers by variable name", () => {
    for (const env of [valid({ TRUSTED_INGRESS_MODE: undefined }), valid({ TRUSTED_INGRESS_MODE: "auto" })])
      assert.throws(() => parseTrustedIngressConfiguration(env), /TRUSTED_INGRESS_MODE/u);
    assert.throws(() => parseTrustedIngressConfiguration(valid({ TRUSTED_CLIENT_IP_HEADER: "x-forwarded-for" })), /TRUSTED_CLIENT_IP_HEADER/u);
    assert.throws(() => parseTrustedIngressConfiguration(valid({ TRUSTED_INGRESS_MODE: "cloudflare", TRUSTED_CLIENT_IP_HEADER: "x-real-ip" })), /TRUSTED_CLIENT_IP_HEADER/u);
    assert.throws(() => parseTrustedIngressConfiguration(valid({ TRUSTED_INGRESS_MODE: "proxy-overwrite", TRUSTED_CLIENT_IP_HEADER: undefined })), /TRUSTED_CLIENT_IP_HEADER/u);
    assert.throws(() => parseTrustedIngressConfiguration(valid({ TRUSTED_INGRESS_MODE: "proxy-overwrite", TRUSTED_CLIENT_IP_HEADER: "bad header" })), /TRUSTED_CLIENT_IP_HEADER/u);
  });

  it("requires canonical HTTPS public and additional origins, and deduplicates exact entries", () => {
    const parsed = parseTrustedIngressConfiguration(valid({ TRUSTED_ADDITIONAL_ORIGINS: "https://preview.example, https://preview.example" }));
    assert.deepEqual([...parsed.allowedOrigins], ["https://menu.example", "https://preview.example"]);
    for (const value of ["http://menu.example", "https://user:pass@menu.example", "https://menu.example/path", "https://*.example"])
      assert.throws(() => parseTrustedIngressConfiguration(valid({ SITE_URL: value })), /SITE_URL/u);
    for (const value of ["http://preview.example", "https://preview.example/path", "https://*.example", "https://preview.example,,https://other.example"])
      assert.throws(() => parseTrustedIngressConfiguration(valid({ TRUSTED_ADDITIONAL_ORIGINS: value })), /TRUSTED_ADDITIONAL_ORIGINS/u);
    for (const value of [undefined, "http://menu.example", "https://user:pass@menu.example", "https://menu.example/path?x=1#hash", "https://bad..host"])
      assert.throws(() => parseTrustedIngressConfiguration(valid({ SITE_URL: value })), /SITE_URL/u);
  });

  it("lazily caches successful production parsing without requiring development configuration", () => {
    let env = "development";
    let values = {};
    const read = createTrustedIngressConfigurationReader(() => env, () => values);
    assert.equal(read(), null);
    env = "production";
    values = valid();
    const first = read();
    values = {};
    assert.equal(read(), first);
    const isolated = createTrustedIngressConfigurationReader(() => "production", () => ({}));
    assert.throws(() => isolated(), /TRUSTED_INGRESS_MODE/u);
  });
});

describe("trusted ingress request decisions", () => {
  it("uses only the selected IP header, rejects chains and normalizes mapped IPv6", () => {
    withEnvironment({ NODE_ENV: "production", ...valid() }, () => {
      assert.equal(trustedClientIp(new Request("http://internal/api", { headers: { "x-real-ip": "::ffff:192.0.2.1", "x-forwarded-for": "198.51.100.4" } })), "192.0.2.1");
      assert.equal(trustedClientIp(new Request("http://internal/api", { headers: { "x-real-ip": "2001:db8::1" } })), "2001:db8::1");
      assert.equal(trustedClientIp(new Request("http://internal/api", { headers: { "x-real-ip": "192.0.2.1:8080" } })), null);
      assert.equal(trustedClientIp(new Request("http://internal/api", { headers: { "x-real-ip": "192.0.2.1, 198.51.100.2" } })), null);
      assert.equal(trustedClientIp(new Request("http://internal/api", { headers: { "x-real-ip": "" } })), null);
      assert.equal(trustedClientIp(new Request("http://internal/api")), null);
      assert.equal(trustedClientIp(new Request("http://internal/api", { headers: { "x-real-ip": "192.0.2.1" } })), "192.0.2.1");
    });
    withEnvironment({ NODE_ENV: "production", ...valid({ TRUSTED_INGRESS_MODE: "cloudflare", TRUSTED_CLIENT_IP_HEADER: "cf-connecting-ip" }) }, () => {
      assert.equal(trustedClientIp(new Request("https://menu.example/api", { headers: { "cf-connecting-ip": "203.0.113.2", "x-real-ip": "192.0.2.1" } })), "203.0.113.2");
    });
    withEnvironment({ NODE_ENV: "production", ...valid({ TRUSTED_INGRESS_MODE: "proxy-overwrite", TRUSTED_CLIENT_IP_HEADER: "x-forwarded-for" }) }, () => {
      assert.equal(trustedClientIp(new Request("https://menu.example/api", { headers: { "x-forwarded-for": "203.0.113.2, 192.0.2.1" } })), null);
    });
  });

  it("trusts forwarded scheme only after valid production configuration", () => {
    withEnvironment({ NODE_ENV: "production", ...valid() }, () => {
      assert.equal(trustedRequestIsSecure(new Request("https://menu.example/api")), true);
      assert.equal(trustedRequestIsSecure(new Request("http://internal/api", { headers: { "x-forwarded-proto": " HTTPS " } })), true);
      assert.equal(trustedRequestIsSecure(new Request("http://internal/api", { headers: { "x-forwarded-proto": "http" } })), false);
      assert.equal(trustedRequestIsSecure(new Request("http://internal/api", { headers: { "x-forwarded-proto": "https,http" } })), false);
      assert.equal(trustedRequestIsSecure(new Request("http://internal/api", { headers: { "x-forwarded-proto": "ftp" } })), false);
    });
    withEnvironment({ NODE_ENV: "production", TRUSTED_CLIENT_IP_HEADER: "x-real-ip", SITE_URL: "https://menu.example" }, () =>
      assert.throws(() => trustedRequestIsSecure(new Request("http://internal/api", { headers: { "x-forwarded-proto": "https" } })), /TRUSTED_INGRESS_MODE/u),
    );
    withEnvironment({ NODE_ENV: "production", ...valid({ TRUSTED_CLIENT_IP_HEADER: "x-forwarded-for" }) }, () =>
      assert.throws(() => trustedRequestIsSecure(new Request("http://internal/api", { headers: { "x-forwarded-proto": "https" } })), /TRUSTED_CLIENT_IP_HEADER/u),
    );
  });

  it("uses exact configured origins and ignores forged host headers", () => {
    withEnvironment({ NODE_ENV: "production", ...valid({ TRUSTED_ADDITIONAL_ORIGINS: "https://preview.example" }) }, () => {
      assert.equal(isTrustedMutationOrigin("https://menu.example"), true);
      assert.equal(isTrustedMutationOrigin("https://preview.example"), true);
      assert.equal(isTrustedMutationOrigin("https://evil-menu.example"), false);
      assert.equal(isTrustedMutationOrigin("https://sub.menu.example"), false);
      assert.equal(isTrustedMutationOrigin("https://menu.example/path"), false);
      assert.doesNotThrow(() => assertSameOrigin(new Request("http://internal/api", { method: "POST", headers: { origin: "https://menu.example", host: "attacker.example", "x-forwarded-host": "attacker.example" } })));
      assert.throws(() => assertSameOrigin(new Request("http://internal/api", { method: "POST", headers: { origin: "https://attacker.example", host: "menu.example", "x-forwarded-host": "menu.example" } })), (error) => error instanceof ApiError && error.status === 403);
      for (const origin of [null, "null", "https://menu.example/path", "https://menu.example?x=1", "https://menu.example#x"])
        assert.equal(isTrustedMutationOrigin(origin), false);
    });
  });

  it("accepts a browser Origin matching a configured preview origin", () => {
    withEnvironment({ NODE_ENV: "production", ...valid({ TRUSTED_ADDITIONAL_ORIGINS: "https://preview.example" }) }, () => {
      assert.doesNotThrow(() => assertSameOrigin(new Request("http://internal/api", {
        method: "POST",
        headers: { origin: "https://preview.example" },
      })));
    });
  });

  it("rejects a preview-origin lookalike that only adds an attacker-controlled prefix", () => {
    withEnvironment({ NODE_ENV: "production", ...valid({ TRUSTED_ADDITIONAL_ORIGINS: "https://preview.example.com" }) }, () => {
      assert.throws(() => assertSameOrigin(new Request("http://internal/api", {
        method: "POST",
        headers: { origin: "https://evil-preview.example.com" },
      })), (error) => error instanceof ApiError && error.status === 403);
    });
  });

  it("does not let a forged Host make an attacker Origin pass", () => {
    withEnvironment({ NODE_ENV: "production", ...valid() }, () => {
      assert.throws(() => assertSameOrigin(new Request("http://internal/api", {
        method: "POST",
        headers: { origin: "https://attacker.example", host: "menu.example" },
      })), (error) => error instanceof ApiError && error.status === 403);
    });
  });

  it("does not let a forged X-Forwarded-Host make an attacker Origin pass", () => {
    withEnvironment({ NODE_ENV: "production", ...valid() }, () => {
      assert.throws(() => assertSameOrigin(new Request("http://internal/api", {
        method: "POST",
        headers: { origin: "https://attacker.example", "x-forwarded-host": "menu.example" },
      })), (error) => error instanceof ApiError && error.status === 403);
    });
  });

  it("uses the shared secure decision in requireSecureTransport", () => {
    withEnvironment({ NODE_ENV: "production", ...valid() }, () => {
      assert.doesNotThrow(() => requireSecureTransport(new Request("http://internal/api", { headers: { "x-forwarded-proto": "https" } })));
      assert.throws(() => requireSecureTransport(new Request("http://internal/api", { headers: { "x-forwarded-proto": "http" } })), (error) => error instanceof ApiError && error.status === 403);
    });
  });
});

it("uses loopback throttling and same-origin checks with Vercel settings in dev only", () => {
  const { clientIp } = requireTs("../../lib/client-ip.ts");
  const local = new Request("http://localhost:3000/api", {
    method: "POST", headers: { origin: "http://localhost:3000" },
  });
  withEnvironment(valid({ NODE_ENV: "development" }), () => {
    assertSameOrigin(local);
    assert.equal(clientIp(local), "development:loopback");
  });
  withEnvironment(valid({ NODE_ENV: "production" }), () => {
    assert.throws(() => assertSameOrigin(local), ApiError);
    assert.throws(() => clientIp(local), ApiError);
  });
});
