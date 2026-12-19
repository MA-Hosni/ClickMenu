import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import "../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
const { clearLimit, enforceLimit, LIMITS, RATE_LIMIT_MAX_WINDOW_MS } = requireTs("../../lib/rate-limit.ts");
const { ApiError } = requireTs("../../lib/api-security.ts");
const { RateLimitExceededError } = requireTs("../../lib/rate-limit.ts");

function memoryStore() {
  const rows = new Map();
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
    withLimitLock(_key, callback) { return callback(); },
  };
}

describe("fixed-window rate limits", () => {
  it("keeps context reads available across two full shared Wi-Fi windows", async () => {
    const store = memoryStore();
    const ip = "192.0.2.10";
    for (const start of [0, 600_000]) {
      for (let tick = 0; tick < 40; tick++) {
        const now = start + tick * 15_000;
        // Twenty active browsers, five more join midway, one extra refresh each minute.
        const phones = tick < 20 ? 20 : 25;
        for (let phone = 0; phone < phones; phone++) {
          await enforceLimit(store, "contextPerIp", ip, now);
          if (tick % 4 === 0) await enforceLimit(store, "contextPerIp", ip, now);
        }
        if (tick === 30) assert.equal((await enforceLimit(store, "orderPerIp", ip, now)).count, 1);
      }
    }
  });

  it("bounds aggregate and invalid reads independently of checkout and tracking", async () => {
    const store = memoryStore();
    const ip = "192.0.2.10";
    for (const [name, limit, delay] of [["contextInvalidPerIp", 120, 600], ["contextPerIp", 480, 60], ["orderTrackingPerIp", 480, 60]]) {
      for (let i = 0; i < limit; i++) await enforceLimit(store, name, ip, 0);
      await assert.rejects(enforceLimit(store, name, ip, 0), { status: 429, retryAfterSeconds: delay });
    }
    for (const name of ["orderTrackingPerIp", "orderPerIp", "contextPerIp"])
      assert.equal((await enforceLimit(store, name, ip, 60_000)).count, 1);
  });

  it("allows requests 1 through N and rejects N+1 with an upward-rounded reset", async () => {
    const store = memoryStore();
    const now = 898_999;
    for (let attempt = 1; attempt <= LIMITS.adminLoginPerIp.limit; attempt += 1) {
      const result = await enforceLimit(store, "adminLoginPerIp", "login:ip:192.0.2.10", now);
      assert.equal(result.allowed, true);
      assert.equal(result.count, attempt);
      assert.equal(result.remaining, LIMITS.adminLoginPerIp.limit - attempt);
      assert.equal(result.resetAt, 900_000);
    }
    await assert.rejects(
      enforceLimit(store, "adminLoginPerIp", "login:ip:192.0.2.10", now),
      (error) => error instanceof ApiError && error.status === 429 && error.retryAfterSeconds === 2 &&
        error instanceof RateLimitExceededError && error.result.allowed === false && error.result.limit === 10 &&
        error.result.remaining === 0 && error.result.resetAt === 900_000,
    );
  });

  it("starts a fresh bucket exactly at the fixed-window reset and keeps Retry-After at least one", async () => {
    const store = memoryStore();
    for (let attempt = 0; attempt < 10; attempt += 1)
      await enforceLimit(store, "adminLoginPerIp", "same-ip", 899_999);
    await assert.rejects(
      enforceLimit(store, "adminLoginPerIp", "same-ip", 899_999),
      (error) => error instanceof ApiError && error.retryAfterSeconds === 1,
    );
    const reset = await enforceLimit(store, "adminLoginPerIp", "same-ip", 900_000);
    assert.equal(reset.count, 1);
    assert.equal(reset.retryAfterSeconds, 900);
  });

  it("domain-separates buckets with the same subject", async () => {
    const store = memoryStore();
    await enforceLimit(store, "adminLoginPerIp", "203.0.113.9", 0);
    await enforceLimit(store, "orderPerIp", "203.0.113.9", 0);
    assert.equal(store.rows.size, 2);
    assert.notDeepEqual([...store.rows.keys()][0], [...store.rows.keys()][1]);
  });

  it("serializes concurrent increments at the exact allowed boundary", async () => {
    const store = memoryStore();
    const outcomes = await Promise.all(Array.from({ length: 40 }, async () => {
      try {
        await enforceLimit(store, "adminLoginPerIp", "concurrent-ip", 0);
        return "allowed";
      } catch (error) {
        assert.equal(error.status, 429);
        return "rejected";
      }
    }));
    assert.equal(outcomes.filter((value) => value === "allowed").length, 10);
    assert.equal(outcomes.filter((value) => value === "rejected").length, 30);
  });

  it("clears only the explicitly selected bucket", async () => {
    const store = memoryStore();
    await enforceLimit(store, "adminLoginPerAccount", "login:account:the-hood-admin", 0);
    await enforceLimit(store, "adminLoginPerIp", "login:ip:192.0.2.10", 0);
    await clearLimit(store, "adminLoginPerAccount", "login:account:the-hood-admin");
    assert.equal(store.rows.size, 1);
    assert.equal((await enforceLimit(store, "adminLoginPerAccount", "login:account:the-hood-admin", 0)).count, 1);
  });

  it("retains the 24-hour stale-row cleanup horizon", () => {
    assert.equal(RATE_LIMIT_MAX_WINDOW_MS, 24 * 60 * 60_000);
  });
});
