import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);
require("../../tests/support/register-types.mjs");
const { isLoopbackBrowserTestRequest } = require("../../app/browser-test/request-guard.ts");

test("test routes accept plain loopback host headers without proxy context", () => {
  for (const host of ["127.0.0.1", "127.0.0.1:41321", "localhost", "localhost:3000"])
    assert.equal(isLoopbackBrowserTestRequest(new Headers({ host })), true, host);
  for (const host of ["example.test", "127.0.0.1.evil.test", "127.0.0.1:0", "127.0.0.1:65536", "127.0.0.1, evil.test"])
    assert.equal(isLoopbackBrowserTestRequest(new Headers({ host })), false, host);
});

test("test routes accept Next.js's complete HTTP loopback forwarding set", () => {
  for (const forwardedFor of ["127.0.0.1", "::1", "::ffff:127.0.0.1"]) {
    assert.equal(isLoopbackBrowserTestRequest(new Headers({
      host: "127.0.0.1:41321",
      "x-forwarded-for": forwardedFor,
      "x-forwarded-host": "127.0.0.1:41321",
      "x-forwarded-port": "41321",
      "x-forwarded-proto": "http",
    })), true, forwardedFor);
  }
});

test("test routes reject unsafe, incomplete, or inconsistent forwarding context", () => {
  const host = "127.0.0.1:41321";
  const valid = {
    host,
    "x-forwarded-for": "127.0.0.1",
    "x-forwarded-host": host,
    "x-forwarded-port": "41321",
    "x-forwarded-proto": "http",
  };
  const rejected = [
    { ...valid, "x-forwarded-host": "example.test" },
    { ...valid, "x-forwarded-port": "80" },
    { ...valid, "x-forwarded-proto": "https" },
    { ...valid, "x-forwarded-for": "192.0.2.1" },
    { ...valid, "x-forwarded-for": "127.0.0.1, 192.0.2.1" },
    { ...valid, "x-forwarded-for": "" },
    { ...valid, "x-forwarded-prefix": "/" },
    { ...valid, forwarded: "host=127.0.0.1" },
    { ...valid, "x-original-host": host },
    { host, "x-forwarded-host": host },
  ];
  for (const headers of rejected)
    assert.equal(isLoopbackBrowserTestRequest(new Headers(headers)), false, JSON.stringify(headers));
});
