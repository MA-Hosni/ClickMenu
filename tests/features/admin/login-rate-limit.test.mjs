import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import "../../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
const { createAdminLoginHandler } = requireTs("../../../features/admin/auth/http-handlers.ts");
const { ApiError } = requireTs("../../../lib/api-security.ts");

function store() {
  const rows = new Map();
  const locks = new Map();
  return {
    rows,
    hit(key, windowStart) {
      const previous = rows.get(key);
      const count = previous?.windowStart === windowStart ? previous.count + 1 : 1;
      rows.set(key, { count, windowStart });
      return count;
    },
    clear(key) { rows.delete(key); },
    read(key, windowStart) {
      const row = rows.get(key);
      return row?.windowStart === windowStart ? row.count : 0;
    },
    async withLimitLock(key, callback) {
      const previous = locks.get(key) ?? Promise.resolve();
      let release;
      const current = new Promise((resolve) => { release = resolve; });
      locks.set(key, previous.then(() => current));
      await previous;
      try { return await callback(); }
      finally { release(); }
    },
  };
}

function request(body = JSON.stringify({ password: "not-the-password" })) {
  return new Request("https://clickmenu.example/api/auth/login", {
    method: "POST",
    headers: { origin: "https://clickmenu.example", "content-type": "application/json" },
    body,
  });
}

describe("administrator login rate limits", () => {
  it("allows 30 account failures across IPs, then rejects the next attempt generically", async () => {
    const limits = store();
    let ip = "192.0.2.1";
    let passwordChecks = 0;
    const post = createAdminLoginHandler({
      getRateLimitStore: () => limits,
      getClientIp: () => ip,
      async login() {
        passwordChecks += 1;
        throw new ApiError("The password is incorrect.", 401);
      },
      sessionCookie: () => "",
    });

    for (let attempt = 1; attempt <= 30; attempt += 1) {
      ip = `192.0.2.${attempt}`;
      const response = await post(request());
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), { error: "The password is incorrect." });
    }
    ip = "192.0.2.31";
    const limited = await post(request());
    assert.equal(limited.status, 429);
    assert.deepEqual(await limited.json(), { error: "Too many sign-in attempts. Please wait a few minutes." });
    assert.match(limited.headers.get("retry-after"), /^[1-9][0-9]*$/u);
    assert.equal(passwordChecks, 30);
    const accountRow = [...limits.rows.entries()].find(([key]) => key.startsWith("adminLoginPerAccount:"));
    assert.equal(accountRow?.[1].count, 30);
  });

  it("clears the account bucket after success but keeps the IP-attempt bucket", async () => {
    const limits = store();
    let succeed = false;
    const post = createAdminLoginHandler({
      getRateLimitStore: () => limits,
      getClientIp: () => "192.0.2.44",
      async login() {
        if (!succeed) throw new ApiError("The password is incorrect.", 401);
        return { user: { name: "The Hood" }, token: "session-token" };
      },
      sessionCookie: () => "session=session-token",
    });

    assert.equal((await post(request())).status, 401);
    succeed = true;
    assert.equal((await post(request(JSON.stringify({ password: "correct" })))).status, 200);
    assert.equal([...limits.rows.keys()].some((key) => key.startsWith("adminLoginPerAccount:")), false);
    const ipRow = [...limits.rows.entries()].find(([key]) => key.startsWith("adminLoginPerIp:"));
    assert.equal(ipRow?.[1].count, 2);
  });

  it("charges the IP for malformed JSON without charging a failed-password bucket", async () => {
    const limits = store();
    let passwordChecks = 0;
    const post = createAdminLoginHandler({
      getRateLimitStore: () => limits,
      getClientIp: () => "192.0.2.55",
      async login() { passwordChecks += 1; throw new ApiError("The password is incorrect.", 401); },
      sessionCookie: () => "",
    });
    const response = await post(request("{"));
    assert.equal(response.status, 400);
    assert.equal(passwordChecks, 0);
    assert.equal([...limits.rows.keys()].filter((key) => key.startsWith("adminLoginPerIp:")).length, 1);
    assert.equal([...limits.rows.keys()].some((key) => key.startsWith("adminLoginPerAccount:")), false);
  });

  it("allows ten attempts from one IP and blocks the eleventh before password verification", async () => {
    const limits = store();
    let passwordChecks = 0;
    const post = createAdminLoginHandler({
      getRateLimitStore: () => limits,
      getClientIp: () => "192.0.2.66",
      async login() { passwordChecks += 1; throw new ApiError("The password is incorrect.", 401); },
      sessionCookie: () => "",
    });
    for (let attempt = 0; attempt < 10; attempt += 1)
      assert.equal((await post(request())).status, 401);
    const response = await post(request());
    assert.equal(response.status, 429);
    assert.match(response.headers.get("retry-after"), /^[1-9][0-9]*$/u);
    assert.equal(passwordChecks, 10);
  });

  it("serializes concurrent failures for the singleton account at the exact limit", async () => {
    const limits = store();
    let ipCounter = 0;
    let passwordChecks = 0;
    const post = createAdminLoginHandler({
      getRateLimitStore: () => limits,
      getClientIp: () => `198.51.100.${++ipCounter}`,
      async login() { passwordChecks += 1; throw new ApiError("The password is incorrect.", 401); },
      sessionCookie: () => "",
    });
    const responses = await Promise.all(Array.from({ length: 40 }, () => post(request())));
    assert.equal(responses.filter((response) => response.status === 401).length, 30);
    assert.equal(responses.filter((response) => response.status === 429).length, 10);
    assert.equal(passwordChecks, 30);
  });
});
