import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import "../../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
const { createCustomerDineInTrackingGetHandler } = requireTs("../../../features/orders/order-tracking-api.ts");
const {
  fetchCustomerOrderTrackingStatus,
  createCustomerTrackingRequestGate,
  forgetTrackingCapability,
  isTerminalCustomerOrderStatus,
  loadTrackingCapability,
  parseCustomerOrderTrackingStatus,
  resolveTrackingCapability,
  saveTrackingCapability,
  shouldPollCustomerOrderStatus,
  trackingLink,
  trackingTokenFromHash,
} = requireTs("../../../features/storefront/order-tracking.ts");

const id = "00000000-0000-4000-8000-000000000001";
const token = "A".repeat(43);
const status = { orderReference: "00000001", status: "pending", updatedAt: 123 };

function request(auth) {
  return new Request(`https://clickmenu.example/api/dine-in/orders/${id}/tracking`, {
    headers: auth ? { authorization: auth } : {},
  });
}

function handler(getStatus) {
  return createCustomerDineInTrackingGetHandler({
    getStatus,
    getRateLimitStore: () => ({ hit: () => 1 }),
    getClientIp: () => "127.0.0.1",
  });
}

function countingStore() {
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
  };
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

describe("customer order tracking", () => {
  it("requires a bearer capability and returns the same generic response for missing, wrong, and unknown access", async () => {
    const get = handler(async (orderId, providedToken) =>
      orderId === id && providedToken === token ? status : null,
    );
    const responses = await Promise.all([
      get(request(), { params: Promise.resolve({ id }) }),
      get(request("Bearer " + "B".repeat(43)), { params: Promise.resolve({ id }) }),
      get(request(`Bearer ${token}`), { params: Promise.resolve({ id: "00000000-0000-4000-8000-000000000099" }) }),
      get(request(`Bearer ${token}`), { params: Promise.resolve({ id: "1" }) }),
    ]);
    for (const response of responses) {
      assert.equal(response.status, 404);
      assert.equal(response.headers.get("referrer-policy"), "no-referrer");
      assert.deepEqual(await response.json(), { error: "Order tracking is unavailable." });
    }
  });

  it("returns only customer tracking fields for the correct capability", async () => {
    const get = handler(async () => ({ ...status }));
    const response = await get(request(`Bearer ${token}`), { params: Promise.resolve({ id }) });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.deepEqual(await response.json(), status);
  });

  it("reads the capability from a refresh-safe URL fragment and rejects added sensitive fields", () => {
    assert.equal(trackingTokenFromHash(`#${token}`), token);
    assert.equal(trackingTokenFromHash("#bad"), null);
    assert.equal(resolveTrackingCapability(`#${token}`, null, id), token);
    assert.equal(trackingLink("https://clickmenu.example", `/track/${id}`, token), `https://clickmenu.example/track/${id}#${token}`);
    assert.deepEqual(parseCustomerOrderTrackingStatus(status), status);
    assert.equal(parseCustomerOrderTrackingStatus({ ...status, customerNotes: "secret" }), null);
    assert.equal(isTerminalCustomerOrderStatus("completed"), true);
    assert.equal(isTerminalCustomerOrderStatus("rejected"), true);
    assert.equal(isTerminalCustomerOrderStatus("cancelled"), true);
    assert.equal(isTerminalCustomerOrderStatus("preparing"), false);
  });

  it("persists the minimal per-order capability for restart recovery, prefers the fragment, and supports forgetting", () => {
    const values = new Map();
    const storage = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    };
    assert.equal(saveTrackingCapability(storage, id, token), true);
    const persisted = JSON.parse(values.get(`tabletap:order-tracking:v1:${id}`));
    assert.deepEqual(Object.keys(persisted).sort(), ["orderId", "token"]);
    assert.equal(loadTrackingCapability(storage, id), token);
    assert.equal(isTerminalCustomerOrderStatus("completed"), true);
    assert.equal(loadTrackingCapability(storage, id), token, "terminal status does not remove saved access");
    // A new storage adapter models a browser restart with the same profile data.
    const restartedProfile = { ...storage };
    assert.equal(resolveTrackingCapability("", restartedProfile, id), token);
    assert.equal(resolveTrackingCapability(`#${"B".repeat(43)}`, storage, id), "B".repeat(43));
    assert.equal(resolveTrackingCapability("#bad", storage, id), null);
    assert.equal(loadTrackingCapability(storage, "00000000-0000-4000-8000-000000000002"), null);
    assert.equal(saveTrackingCapability(storage, "00000000-0000-4000-8000-000000000002", token), true);
    assert.equal(loadTrackingCapability(storage, "00000000-0000-4000-8000-000000000002"), token);
    values.set(`tabletap:order-tracking:v1:${id}`, JSON.stringify({ orderId: "00000000-0000-4000-8000-000000000002", token }));
    assert.equal(loadTrackingCapability(storage, id), null);
    values.set(`tabletap:order-tracking:v1:${id}`, JSON.stringify(persisted));
    assert.equal(forgetTrackingCapability(storage, id), true);
    assert.equal(loadTrackingCapability(storage, id), null);
    assert.equal(resolveTrackingCapability("", null, id), null);
    const unavailable = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } };
    assert.equal(saveTrackingCapability(unavailable, id, token), false);
    assert.equal(loadTrackingCapability(unavailable, id), null);
    assert.equal(forgetTrackingCapability(unavailable, id), false);
  });

  it("keeps server-side rate limiting enabled", async () => {
    let hits = 0;
    const get = createCustomerDineInTrackingGetHandler({
      getStatus: async () => status,
      getRateLimitStore: () => ({ hit: () => { hits += 1; return 481; } }),
      getClientIp: () => "127.0.0.1",
    });
    const response = await get(request(`Bearer ${token}`), { params: Promise.resolve({ id }) });
    assert.equal(response.status, 429);
    assert.equal(hits, 1);
    assert.match(response.headers.get("retry-after"), /^[1-9][0-9]*$/u);
    assert.deepEqual(await response.json(), { error: "Please wait before checking this order again." });
  });

  it("charges malformed and unknown tokens to the same generic invalid-IP bucket", async () => {
    const limits = countingStore();
    const get = createCustomerDineInTrackingGetHandler({
      async getStatus() { return null; },
      getRateLimitStore: () => limits,
      getClientIp: () => "198.51.100.8",
    });
    const params = { params: Promise.resolve({ id }) };
    const malformed = await get(request("Bearer malformed"), params);
    const unknown = await get(request(`Bearer ${token}`), params);
    assert.equal(malformed.status, 404);
    assert.deepEqual(await malformed.json(), { error: "Order tracking is unavailable." });
    assert.equal(unknown.status, 404);
    assert.deepEqual(await unknown.json(), { error: "Order tracking is unavailable." });
    const invalid = [...limits.rows.entries()].find(([key]) => key.startsWith("orderTrackingInvalidPerIp:"));
    assert.equal(invalid?.[1].count, 2);
    assert.equal([...limits.rows.keys()].filter((key) => key.startsWith("orderTrackingPerIp:")).length, 1);
  });

  it("blocks the 121st malformed or unknown token attempt with the same response contract", async () => {
    const limits = countingStore();
    const get = createCustomerDineInTrackingGetHandler({
      async getStatus() { return null; },
      getRateLimitStore: () => limits,
      getClientIp: () => "198.51.100.81",
    });
    const params = { params: Promise.resolve({ id }) };
    for (let attempt = 0; attempt < 120; attempt += 1) {
      const tokenValue = attempt % 2 === 0 ? "malformed" : token;
      assert.equal((await get(request(`Bearer ${tokenValue}`), params)).status, 404);
    }
    const malformed = await get(request("Bearer malformed"), params);
    const unknown = await get(request(`Bearer ${token}`), params);
    assert.equal(malformed.status, 429);
    assert.equal(unknown.status, 429);
    assert.deepEqual(await malformed.json(), await unknown.json());
    assert.match(malformed.headers.get("retry-after"), /^[1-9][0-9]*$/u);
  });

  it("limits successful polling by token fingerprint without storing the raw token", async () => {
    const limits = countingStore();
    let lookups = 0;
    let ipIndex = 0;
    const get = createCustomerDineInTrackingGetHandler({
      async getStatus() { lookups += 1; return status; },
      getRateLimitStore: () => limits,
      getClientIp: () => `198.51.100.${(++ipIndex % 2) + 9}`,
    });
    for (let attempt = 0; attempt < 60; attempt += 1)
      assert.equal((await get(request(`Bearer ${token}`), { params: Promise.resolve({ id }) })).status, 200);
    const limited = await get(request(`Bearer ${token}`), { params: Promise.resolve({ id }) });
    assert.equal(limited.status, 429);
    assert.match(limited.headers.get("retry-after"), /^[1-9][0-9]*$/u);
    assert.deepEqual(await limited.json(), { error: "Please wait before checking this order again." });
    const tokenKey = [...limits.rows.keys()].find((key) => key.startsWith("orderTrackingPerToken:"));
    assert.ok(tokenKey);
    assert.equal(tokenKey.includes(token), false);
    assert.equal([...limits.rows.keys()].filter((key) => key.startsWith("orderTrackingInvalidPerIp:")).length, 0);
    assert.equal([...limits.rows.keys()].filter((key) => key.startsWith("orderTrackingPerIp:")).length, 2);
    assert.equal(lookups, 61);
  });

  it("applies the 480-request aggregate IP backstop before token lookup", async () => {
    const limits = countingStore();
    let lookups = 0;
    const get = createCustomerDineInTrackingGetHandler({
      async getStatus() { lookups += 1; return status; },
      getRateLimitStore: () => limits,
      getClientIp: () => "198.51.100.10",
    });
    for (let attempt = 0; attempt < 480; attempt += 1) {
      const tokenBytes = Buffer.alloc(32);
      tokenBytes.writeUInt32BE(attempt, 28);
      const distinctToken = tokenBytes.toString("base64url");
      const response = await get(request(`Bearer ${distinctToken}`), { params: Promise.resolve({ id }) });
      assert.equal(response.status, 200);
    }
    const nextTokenBytes = Buffer.alloc(32);
    nextTokenBytes.writeUInt32BE(480, 28);
    const blocked = await get(request(`Bearer ${nextTokenBytes.toString("base64url")}`), { params: Promise.resolve({ id }) });
    assert.equal(blocked.status, 429);
    assert.equal(lookups, 480);
  });

  it("reloads status from the server without sending the token in the URL or cookies", async () => {
    const responses = [status, { ...status, status: "confirmed", updatedAt: 456 }];
    const requests = [];
    const fetcher = async (url, options) => {
      requests.push({ url, options });
      return Response.json(responses.shift());
    };
    const first = await fetchCustomerOrderTrackingStatus(id, token, fetcher);
    const afterReload = await fetchCustomerOrderTrackingStatus(id, token, fetcher);
    assert.equal(first.status.status, "pending");
    assert.equal(afterReload.status.status, "confirmed");
    for (const sent of requests) {
      assert.equal(sent.url, `/api/dine-in/orders/${id}/tracking`);
      assert.equal(sent.options.headers.Authorization, `Bearer ${token}`);
      assert.equal(sent.options.cache, "no-store");
      assert.equal(sent.options.credentials, "omit");
    }
  });

  it("refreshes successfully and reports a failed refresh as unavailable", async () => {
    const success = await fetchCustomerOrderTrackingStatus(id, token, async () =>
      Response.json(status),
    );
    assert.deepEqual(success, { kind: "success", status });

    const failure = await fetchCustomerOrderTrackingStatus(id, token, async () =>
      new Response(null, { status: 503 }),
    );
    assert.deepEqual(failure, { kind: "temporary", delay: 0 });
  });

  it("does not allow a slow old identity response to replace a newer response", async () => {
    const gate = createCustomerTrackingRequestGate();
    gate.activate(JSON.stringify([id, token]));
    const oldTicket = gate.begin(JSON.stringify([id, token]));
    assert.ok(oldTicket);
    const oldResponse = deferred();
    let displayed = null;
    const oldRequest = oldResponse.promise.then((result) => {
      if (!gate.canCommit(oldTicket)) return;
      displayed = result;
      gate.finish(oldTicket);
    });

    const nextId = "00000000-0000-4000-8000-000000000002";
    const nextToken = "B".repeat(43);
    gate.activate(JSON.stringify([nextId, nextToken]));
    const newTicket = gate.begin(JSON.stringify([nextId, nextToken]));
    assert.ok(newTicket);
    const newerStatus = { ...status, status: "confirmed" };
    const newResponse = Promise.resolve(newerStatus).then((result) => {
      if (!gate.canCommit(newTicket)) return;
      displayed = result;
      gate.finish(newTicket);
    });
    await newResponse;
    oldResponse.resolve(status);
    await oldRequest;
    assert.deepEqual(displayed, newerStatus);
  });

  it("does not start an overlapping refresh for the same identity", () => {
    const gate = createCustomerTrackingRequestGate();
    gate.activate(JSON.stringify([id, token]));
    const ticket = gate.begin(JSON.stringify([id, token]));
    assert.ok(ticket);
    assert.equal(gate.begin(JSON.stringify([id, token])), null);
    assert.equal(gate.finish(ticket), true);
    assert.ok(gate.begin(JSON.stringify([id, token])));
  });

  it("invalidates a pending request when either the order or token changes", () => {
    for (const nextIdentity of [
      JSON.stringify(["00000000-0000-4000-8000-000000000002", token]),
      JSON.stringify([id, "B".repeat(43)]),
    ]) {
      const gate = createCustomerTrackingRequestGate();
      gate.activate(JSON.stringify([id, token]));
      const ticket = gate.begin(JSON.stringify([id, token]));
      assert.ok(ticket);
      gate.activate(nextIdentity);
      assert.equal(gate.canCommit(ticket), false);
    }
  });

  it("does not commit a pending response after component cleanup", async () => {
    const gate = createCustomerTrackingRequestGate();
    gate.activate(JSON.stringify([id, token]));
    const ticket = gate.begin(JSON.stringify([id, token]));
    assert.ok(ticket);
    const response = deferred();
    let displayed = null;
    const request = response.promise.then((result) => {
      if (!gate.canCommit(ticket)) return;
      displayed = result;
      gate.finish(ticket);
    });
    gate.deactivate();
    response.resolve(status);
    await request;
    assert.equal(displayed, null);
  });

  it("polls only while an order status is nonterminal", () => {
    assert.equal(shouldPollCustomerOrderStatus(null), false);
    for (const terminal of ["completed", "rejected", "cancelled"]) {
      assert.equal(shouldPollCustomerOrderStatus({ ...status, status: terminal }), false);
    }
    assert.equal(shouldPollCustomerOrderStatus(status), true);
  });
});

describe("customer refresh policy", () => {
  const { customerPollDelay, retryDelay, failureDelay } = requireTs("../../../features/storefront/customer-polling.ts");
  it("spreads arrivals without stretching subsequent 15-second reads", () => {
    assert.equal(customerPollDelay(true, () => 0), 12000);
    assert.equal(customerPollDelay(true, () => 0.99999), 14999);
    assert.equal(customerPollDelay(false, () => 0), 15000);
    assert.equal(failureDelay(1, () => 0), 5000);
    assert.equal(failureDelay(2, () => 0), 10000);
    assert.equal(failureDelay(100, () => 0.99999), 60999);
  });
  it("never subtracts jitter from a server deadline", () => {
    const after = value => new Response(null, { status: 429, headers: { "Retry-After": value } });
    assert.equal(retryDelay(after("60"), 0, () => 0), 60000);
    assert.equal(retryDelay(after("60"), 0, () => 0.99999), 62999);
    assert.equal(retryDelay(after(new Date(60000).toUTCString()), 5000, () => 0), 55000);
    assert.equal(retryDelay(after("invalid"), 0, () => 0), 15000);
  });
  it("distinguishes revoked access from unreadable, failed and timed out reads", async () => {
    for (const code of [401, 403, 404, 410])
      assert.deepEqual(await fetchCustomerOrderTrackingStatus(id, token, async () => new Response(null, { status: code })), { kind: "unavailable" });
    for (const read of [
      async () => Response.json({ status: "completed" }),
      async () => new Response("invalid"),
      async () => new Response(null, { status: 500 }),
      async () => { throw new DOMException("Timeout", "TimeoutError"); },
    ]) assert.deepEqual(await fetchCustomerOrderTrackingStatus(id, token, read), { kind: "temporary", delay: 0 });
  });
});
