import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import "../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
const { ApiError, assertSameOrigin, requireSecureTransport } = requireTs("../../lib/api-security.ts");

function request(origin, overrides = {}) {
  return new Request("http://localhost:3202/api/admin/tables", {
    method: "POST",
    headers: {
      origin,
      host: "127.0.0.1:3202",
      "x-forwarded-host": "127.0.0.1:3202",
      "x-forwarded-proto": "http",
      "x-forwarded-port": "3202",
      ...overrides,
    },
  });
}

function rejects(requestValue) {
  assert.throws(() => assertSameOrigin(requestValue), (error) =>
    error instanceof ApiError && error.status === 403,
  );
}

describe("same-origin guard", () => {
  it("accepts Next.js development requests whose loopback hostname was normalized", () => {
    const previousEnvironment = process.env.NODE_ENV;
    process.env.NODE_ENV = "development";
    try {
      assert.doesNotThrow(() => assertSameOrigin(request("http://127.0.0.1:3202")));
    } finally {
      if (previousEnvironment === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousEnvironment;
    }
  });

  it("keeps ordinary matching origins valid", () => {
    assert.doesNotThrow(() => assertSameOrigin(new Request("https://clickmenu.example/api", {
      headers: { origin: "https://clickmenu.example" },
    })));
  });

  it("rejects cross-origin requests and mismatched proxy context in development", () => {
    const previousEnvironment = process.env.NODE_ENV;
    process.env.NODE_ENV = "development";
    try {
      rejects(request("https://attacker.example"));
      rejects(request("http://127.0.0.1:3202", { "x-forwarded-host": "attacker.example" }));
      rejects(request("http://127.0.0.1:3202", { "x-forwarded-proto": "https" }));
      rejects(request("http://127.0.0.1:3202", { "x-forwarded-port": "443" }));
      rejects(request("http://192.168.1.10:3202"));
    } finally {
      if (previousEnvironment === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousEnvironment;
    }
  });

  it("does not apply the loopback normalization exception in production", () => {
    const previousEnvironment = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      rejects(request("http://127.0.0.1:3202"));
    } finally {
      if (previousEnvironment === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousEnvironment;
    }
  });
});

describe("secure transport guard", () => {
  it("preserves HTTP loopback development requests", () => {
    const previousEnvironment = process.env.NODE_ENV;
    process.env.NODE_ENV = "development";
    try {
      assert.doesNotThrow(() => requireSecureTransport(new Request("http://localhost:3202/api/auth/login")));
    } finally {
      if (previousEnvironment === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousEnvironment;
    }
  });
});
