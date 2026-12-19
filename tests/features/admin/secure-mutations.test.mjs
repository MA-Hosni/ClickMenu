import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import "../../support/register-types.mjs";
import { createTestCatalog } from "../../support/catalog-fixture.mjs";

const requireTs = createRequire(import.meta.url);
const { createAdminLoginHandler, createAdminSignoutHandler } = requireTs(
  "../../../features/admin/auth/http-handlers.ts",
);
const {
  createAdminCatalogPutHandler,
  createAdminCatalogReviewPostHandler,
} = requireTs("../../../features/catalog/admin-catalog-handlers.ts");

const ORIGIN = "https://thehood.example";
const SECURE_TRANSPORT_ERROR = {
  error: "HTTPS is required for this endpoint.",
};

async function withNodeEnv(value, callback) {
  const previous = process.env.NODE_ENV;
  const previousIngress = Object.fromEntries(["TRUSTED_INGRESS_MODE", "TRUSTED_CLIENT_IP_HEADER", "SITE_URL"].map((key) => [key, process.env[key]]));
  process.env.NODE_ENV = value;
  if (value === "production") Object.assign(process.env, { TRUSTED_INGRESS_MODE: "vercel", TRUSTED_CLIENT_IP_HEADER: "x-real-ip", SITE_URL: ORIGIN });
  try {
    return await callback();
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
    for (const [key, oldValue] of Object.entries(previousIngress)) {
      if (oldValue === undefined) delete process.env[key];
      else process.env[key] = oldValue;
    }
  }
}

function jsonRequest(url, method, body, origin = new URL(url).origin) {
  return new Request(url, {
    method,
    headers: { origin, "content-type": "application/json" },
    body,
  });
}

describe("secure administrator transport handlers", () => {
  it("rejects cross-origin HTTPS login and signout before touching credentials, limits or sessions", async () => {
    await withNodeEnv("production", async () => {
      const calls = [];
      const login = createAdminLoginHandler({
        getRateLimitStore() { calls.push("limits"); throw new Error(); },
        login() { calls.push("authenticate"); throw new Error(); },
      });
      const signout = createAdminSignoutHandler({
        endSession() { calls.push("end-session"); },
        clearedSessionCookie() { calls.push("clear-cookie"); return ""; },
      });
      for (const handler of [login, signout]) {
        const response = await handler(jsonRequest(ORIGIN, "POST", "invalid", "https://elsewhere.example"));
        assert.equal(response.status, 403);
        assert.equal(response.headers.get("set-cookie"), null);
      }
      assert.deepEqual(calls, []);
    });
  });

  it("rejects insecure production login before rate limits, parsing, or authentication", async () => {
    await withNodeEnv("production", async () => {
      const calls = [];
      const post = createAdminLoginHandler({
        getRateLimitStore() { calls.push("rate-limit-store"); return { hit() { calls.push("rate-limit"); return 1; }, clear() { calls.push("clear-account-limit"); }, read() { return 0; }, withLimitLock(_key, callback) { return callback(); } }; },
        getClientIp() { calls.push("client-ip"); return "192.0.2.10"; },
        async login() { calls.push("login"); return { user: { name: "Admin" }, token: "token" }; },
        sessionCookie() { calls.push("session-cookie"); return ""; },
      });
      const response = await post(jsonRequest(
        "http://thehood.example/api/auth/login",
        "POST",
        "not-json",
      ));

      assert.equal(response.status, 403);
      assert.deepEqual(await response.json(), SECURE_TRANSPORT_ERROR);
      assert.deepEqual(calls, []);
    });
  });

  it("keeps secure production login on its existing rate-limit, auth, and cookie path", async () => {
    await withNodeEnv("production", async () => {
      const calls = [];
      const post = createAdminLoginHandler({
        getRateLimitStore() { calls.push("rate-limit-store"); return { async hit() { calls.push("rate-limit"); return 1; }, async clear() { calls.push("clear-account-limit"); }, async read() { return 0; }, async withLimitLock(_key, callback) { return callback(); } }; },
        getClientIp() { calls.push("client-ip"); return "192.0.2.10"; },
        async login(body) { calls.push(["login", body]); return { user: { name: "Admin" }, token: "opaque" }; },
        sessionCookie(token, secure) { calls.push(["session-cookie", token, secure]); return "session=opaque; Secure"; },
      });
      const response = await post(jsonRequest(
        `${ORIGIN}/api/auth/login`,
        "POST",
        JSON.stringify({ password: "test-password" }),
      ));

      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { user: { name: "Admin" } });
      assert.equal(response.headers.get("set-cookie"), "session=opaque; Secure");
      assert.deepEqual(calls, [
        "rate-limit-store", "client-ip", "rate-limit",
        ["login", { password: "test-password" }], "clear-account-limit", ["session-cookie", "opaque", true],
      ]);
    });
  });

  it("sets the login cookie Secure from the trusted forwarded HTTPS scheme", async () => {
    await withNodeEnv("production", async () => {
      let cookieSecure;
      const post = createAdminLoginHandler({
        getRateLimitStore: () => ({ async hit() { return 1; }, async clear() {}, async read() { return 0; }, async withLimitLock(_key, callback) { return callback(); } }),
        getClientIp: () => "192.0.2.10",
        async login() { return { user: { name: "Admin" }, token: "opaque" }; },
        sessionCookie(_token, secure) { cookieSecure = secure; return `session=opaque${secure ? "; Secure" : ""}`; },
      });
      const request = jsonRequest("http://internal/api/auth/login", "POST", JSON.stringify({ password: "test-password" }), ORIGIN);
      request.headers.set("x-forwarded-proto", "https");

      const response = await post(request);

      assert.equal(response.status, 200);
      assert.equal(cookieSecure, true);
      assert.match(response.headers.get("set-cookie"), /; Secure/u);
    });
  });

  it("rejects insecure production signout before changing a session", async () => {
    await withNodeEnv("production", async () => {
      const calls = [];
      const post = createAdminSignoutHandler({
        async endSession() { calls.push("end-session"); },
        clearedSessionCookie() { calls.push("clear-cookie"); return ""; },
      });
      const response = await post(jsonRequest(
        "http://thehood.example/api/auth/signout",
        "POST",
        "ignored",
      ));

      assert.equal(response.status, 403);
      assert.deepEqual(await response.json(), SECURE_TRANSPORT_ERROR);
      assert.deepEqual(calls, []);
    });
  });

  it("preserves secure production signout behavior and cookie semantics", async () => {
    await withNodeEnv("production", async () => {
      const calls = [];
      const post = createAdminSignoutHandler({
        async endSession(cookie) { calls.push(["end-session", cookie]); },
        clearedSessionCookie(secure) { calls.push(["clear-cookie", secure]); return "session=; Secure"; },
      });
      const request = jsonRequest(`${ORIGIN}/api/auth/signout`, "POST", "{}", ORIGIN);
      request.headers.set("cookie", "tabletap_session=hashed");
      const response = await post(request);

      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { signedOut: true });
      assert.equal(response.headers.get("set-cookie"), "session=; Secure");
      assert.deepEqual(calls, [["end-session", "tabletap_session=hashed"], ["clear-cookie", true]]);
    });
  });

  it("sets the signout cookie Secure from the trusted forwarded HTTPS scheme", async () => {
    await withNodeEnv("production", async () => {
      let cookieSecure;
      const post = createAdminSignoutHandler({
        async endSession() {},
        clearedSessionCookie(secure) { cookieSecure = secure; return `session=${secure ? "; Secure" : ""}`; },
      });
      const request = jsonRequest("http://internal/api/auth/signout", "POST", "{}", ORIGIN);
      request.headers.set("x-forwarded-proto", "https");

      const response = await post(request);

      assert.equal(response.status, 200);
      assert.equal(cookieSecure, true);
      assert.match(response.headers.get("set-cookie"), /; Secure/u);
    });
  });

  it("rejects insecure catalog save and review before auth, parsing, or writes", async () => {
    await withNodeEnv("production", async () => {
      const calls = [];
      const put = createAdminCatalogPutHandler({
        async readCatalog() { return createTestCatalog(); },
        async getCurrentUser() { calls.push("catalog-auth"); return { name: "Admin" }; },
        async saveCatalog() { calls.push("catalog-save"); return createTestCatalog(); },
      });
      const post = createAdminCatalogReviewPostHandler({
        async getCurrentUser() { calls.push("review-auth"); return { name: "Admin" }; },
        async reviewCatalogPrices() { calls.push("catalog-review"); return { revision: 1, reviewedRevision: 1, reviewedAt: 1 }; },
      });

      for (const response of [
        await put(jsonRequest("http://thehood.example/api/admin/catalog", "PUT", "not-json")),
        await post(jsonRequest("http://thehood.example/api/admin/catalog/review", "POST", "not-json")),
      ]) {
        assert.equal(response.status, 403);
        assert.deepEqual(await response.json(), SECURE_TRANSPORT_ERROR);
      }
      assert.deepEqual(calls, []);
    });
  });

  it("allows secure production catalog save and review to reach existing handlers", async () => {
    await withNodeEnv("production", async () => {
      const calls = [];
      const catalog = createTestCatalog();
      const put = createAdminCatalogPutHandler({
        async readCatalog() { return createTestCatalog(); },
        async getCurrentUser() { calls.push("catalog-auth"); return { name: "Admin" }; },
        async saveCatalog(value) { calls.push(["catalog-save", value]); return value; },
      });
      const post = createAdminCatalogReviewPostHandler({
        async getCurrentUser() { calls.push("review-auth"); return { name: "Admin" }; },
        async reviewCatalogPrices(revision, actor) { calls.push(["catalog-review", revision, actor]); return { revision: 4, reviewedRevision: 4, reviewedAt: 123 }; },
      });
      const saved = await put(jsonRequest(`${ORIGIN}/api/admin/catalog`, "PUT", JSON.stringify(catalog)));
      const reviewed = await post(jsonRequest(`${ORIGIN}/api/admin/catalog/review`, "POST", JSON.stringify({ expectedRevision: 4 })));

      assert.equal(saved.status, 200);
      assert.deepEqual(await saved.json(), catalog);
      assert.equal(reviewed.status, 200);
      assert.deepEqual(await reviewed.json(), { revision: 4, reviewedRevision: 4, reviewedAt: 123 });
      assert.deepEqual(calls.map((call) => Array.isArray(call) ? call[0] : call), [
        "catalog-auth", "catalog-save", "review-auth", "catalog-review",
      ]);
      assert.deepEqual(calls.at(-1), ["catalog-review", 4, "Admin"]);
    });
  });

  it("preserves HTTP loopback development login", async () => {
    await withNodeEnv("development", async () => {
      const post = createAdminLoginHandler({
        getRateLimitStore: () => ({ async hit() { return 1; }, async clear() {}, async read() { return 0; }, async withLimitLock(_key, callback) { return callback(); } }),
        getClientIp: () => "development:loopback",
        async login() { return { user: { name: "Admin" }, token: "opaque" }; },
        sessionCookie(_token, secure) { return `session=opaque${secure ? "; Secure" : ""}`; },
      });
      const response = await post(jsonRequest(
        "http://localhost:3200/api/auth/login",
        "POST",
        JSON.stringify({ password: "test-password" }),
      ));

      assert.equal(response.status, 200);
      assert.equal(response.headers.get("set-cookie"), "session=opaque");
    });
  });
});
