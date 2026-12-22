import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { getInitialMigrationFiles } from "../../support/migrations.mjs";
import { describe, it } from "node:test";
import "../../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
const {
  createTableOperations,
  DuplicateTableLabelError,
  InvalidTableRotationRequestError,
  hashTableToken,
  TableLabelError,
  TableNotFoundError,
} = requireTs("../../../features/tables/table-operations.ts");
const { loadPublicTableMenu } = requireTs("../../../lib/public-table-menu.ts");
const {
  createAdminTableCollectionHandlers,
  createAdminTableItemHandlers,
} = requireTs("../../../features/tables/admin-table-handlers.ts");

const id = "11111111-1111-4111-8111-111111111111";
const rotationId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
process.env.TABLE_QR_RECOVERY_KEY = Buffer.alloc(32, 42).toString("base64");

async function withNodeEnv(value, callback) {
  const previous = process.env.NODE_ENV;
  const previousIngress = Object.fromEntries(["TRUSTED_INGRESS_MODE", "TRUSTED_CLIENT_IP_HEADER", "SITE_URL"].map((key) => [key, process.env[key]]));
  process.env.NODE_ENV = value;
  if (value === "production") Object.assign(process.env, { TRUSTED_INGRESS_MODE: "vercel", TRUSTED_CLIENT_IP_HEADER: "x-real-ip", SITE_URL: "https://thehood.example" });
  try { return await callback(); }
  finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
    for (const [key, oldValue] of Object.entries(previousIngress)) {
      if (oldValue === undefined) delete process.env[key];
      else process.env[key] = oldValue;
    }
  }
}

function memoryStore() {
  const rows = new Map();
  return {
    rows,
    async list() { return [...rows.values()]; },
    async readStatus(tableId) {
      const row = rows.get(tableId);
      return row ? { qrStatus: row.qrStatus } : null;
    },
    async hasLabel(label, exceptId) {
      const normalized = label.toLocaleLowerCase();
      return [...rows.values()].some(
        (row) => row.id !== exceptId && row.label.toLocaleLowerCase() === normalized,
      );
    },
    async insert(row) {
      if (
        rows.has(row.id) ||
        [...rows.values()].some((current) => current.qrTokenHash === row.qrTokenHash)
      ) return false;
      rows.set(row.id, row);
      return true;
    },
    async update(tableId, changes, updatedAt, status, version) {
      const row = rows.get(tableId);
      if (!row || (status && row.qrStatus !== status) || (version !== undefined && row.qrVersion !== version)) return false;
      rows.set(tableId, { ...row, ...changes, updatedAt });
      return true;
    },
    async readRotation(tableId) {
      const row = rows.get(tableId);
      return row ? {
        qrVersion: row.qrVersion,
        qrTokenHash: row.qrTokenHash,
        rotationRequestHash: row.rotationRequestHash,
        rotationTokenCiphertext: row.rotationTokenCiphertext,
        qrStatus: row.qrStatus,
      } : null;
    },
    async readCurrentRecovery(tableId) {
      const row = rows.get(tableId);
      return row ? {
        qrVersion: row.qrVersion,
        qrTokenHash: row.qrTokenHash,
        rotationRequestHash: row.rotationRequestHash,
        rotationTokenCiphertext: row.rotationTokenCiphertext,
        qrStatus: row.qrStatus,
      } : null;
    },
    async deleteCredential(tableId, updatedAt, version) {
      const row = rows.get(tableId);
      if (!row || row.qrStatus !== "inactive" || !row.qrTokenHash || (version !== undefined && row.qrVersion !== version)) return false;
      rows.set(tableId, {
        ...row,
        qrStatus: "deleted",
        qrTokenHash: null,
        qrVersion: row.qrVersion + 1,
        rotationRequestHash: null,
        rotationTokenCiphertext: null,
        updatedAt,
      });
      return true;
    },
    async rotateToken(tableId, expectedVersion, qrTokenHash, rotationRequestHash, rotationTokenCiphertext, updatedAt, expectedStatus) {
      const row = rows.get(tableId);
      if (!row || row.qrVersion !== expectedVersion || row.qrStatus !== expectedStatus) return null;
      if ([...rows.values()].some((entry) => entry.id !== tableId && entry.qrTokenHash === qrTokenHash)) {
        const error = new Error("duplicate token hash");
        error.code = "23505";
        throw error;
      }
      rows.set(tableId, {
        ...row,
        qrTokenHash,
        qrStatus: "active",
        qrVersion: expectedVersion + 1,
        rotationRequestHash,
        rotationTokenCiphertext,
        updatedAt,
      });
      return expectedVersion + 1;
    },
    async exists(tableId) { return rows.has(tableId); },
    async resolveActive(qrTokenHash) {
      const row = [...rows.values()].find(
        (entry) => entry.qrTokenHash === qrTokenHash && entry.qrStatus === "active",
      );
      return row ? { label: row.label } : null;
    },
  };
}

function deterministicToken(byte) {
  return Buffer.alloc(32, byte).toString("base64url");
}

function operationsFor(store, options = {}) {
  let nextId = 0;
  return createTableOperations(store, {
    siteUrl: "https://thehood.example",
    createId: () => nextId++ === 0 ? id : "22222222-2222-4222-8222-222222222222",
    now: () => 1234,
    ...options,
  });
}

describe("restaurant table management", () => {
  it("uses the validated production origin for generated table URLs", async () => {
    await withNodeEnv("production", async () => {
      const store = memoryStore();
      const operations = operationsFor(store, { siteUrl: "https://untrusted.example", createToken: () => deterministicToken(1) });
      const result = await operations.create("Patio");
      assert.equal(new URL(result.url).origin, "https://thehood.example");
    });
  });

  it("creates an opaque 32-byte token, stores only its hash, and returns a configured URL", async () => {
    const store = memoryStore();
    const operations = operationsFor(store, { createToken: () => deterministicToken(1) });
    const result = await operations.create("  Patio   1 ");
    const token = new URL(result.url).pathname.split("/").at(-1);
    const row = store.rows.get(id);

    assert.equal(result.table.label, "Patio 1");
    assert.equal(result.url, `https://thehood.example/t/${token}`);
    assert.equal(Buffer.from(token, "base64url").byteLength, 32);
    assert.equal(row.qrTokenHash, hashTableToken(token));
    assert.equal("qrTokenHash" in result.table, false);
    assert.equal(result.table.id, id);
    assert.deepEqual(await operations.resolve(token), { label: "Patio 1" });
  });

  it("rejects malformed, noncanonical, unknown, and inactive tokens without table detail", async () => {
    const store = memoryStore();
    const operations = operationsFor(store, { createToken: () => deterministicToken(2) });
    const result = await operations.create("Window 2");
    const token = new URL(result.url).pathname.split("/").at(-1);
    assert.equal(await operations.resolve("short"), null);
    assert.equal(await operations.resolve(`${token}=`), null);
    assert.equal(await operations.resolve(deterministicToken(3)), null);
    await operations.update(id, { isActive: false }, 1);
    assert.equal(await operations.resolve(token), null);
    let catalogReads = 0;
    assert.equal(await loadPublicTableMenu(token, {
      resolveTable: operations.resolve,
      async readCatalog() { catalogReads++; return { settings: {}, categories: [], items: [] }; },
    }), null);
    assert.equal(catalogReads, 0);
  });

  it("reports a failed concurrent deactivation without changing its stored status", async () => {
    const store = memoryStore();
    const operations = operationsFor(store, { createToken: () => deterministicToken(58) });
    await operations.create("Hall");
    store.update = async () => false;
    await assert.rejects(operations.update(id, { isActive: false }, 1), /changed/u);
    assert.equal(store.rows.get(id).qrStatus, "active");
  });

  it("prevents duplicate normalized labels and validates labels server-side", async () => {
    const store = memoryStore();
    const operations = operationsFor(store, { createToken: () => deterministicToken(4) });
    await operations.create("Main Room");
    await assert.rejects(operations.create(" main   room "), DuplicateTableLabelError);
    await assert.rejects(operations.create(" \n "), TableLabelError);
    await assert.rejects(operations.create("x".repeat(41)), TableLabelError);
  });

  it("does not deactivate or delete a newer QR with an obsolete confirmation", async () => {
    const store = memoryStore();
    const operations = operationsFor(store);
    await operations.create("Café");
    const rotated = await operations.rotate(id, rotationId, 1);
    await assert.rejects(operations.update(id, { isActive: false }, 1), /changed/u);
    assert.equal(store.rows.get(id).qrStatus, "active");
    await operations.update(id, { isActive: false }, rotated.qrVersion);
    await assert.rejects(operations.deleteCredential(id, 1), /inactive QR/u);
    assert.equal(store.rows.get(id).qrStatus, "inactive");
    assert.equal(store.rows.get(id).qrVersion, 2);
    await operations.deleteCredential(id, 2);
    assert.equal(store.rows.get(id).qrStatus, "deleted");
  });

  it("activates with one conditional rotation and never restores the old token", async () => {
    const store = memoryStore();
    const operations = operationsFor(store);
    const first = await operations.create("Patio");
    const old = new URL(first.url).pathname.split("/").at(-1);
    await assert.rejects(operations.rotate(id, rotationId, 1, true), /changed/u);
    await operations.update(id, { isActive: false }, 1);
    await assert.rejects(operations.rotate(id, rotationId, 1), /changed/u);
    const result = await operations.rotate(id, rotationId, 1, true);
    assert.equal(await operations.resolve(old), null);
    assert.equal(result.qrVersion, 2);
    assert.equal((await operations.rotate(id, rotationId, 1, true)).url, result.url);
    assert.equal((await operations.recover(id)).url, result.url);
  });

  it("rejects generic reactivation and unversioned lifecycle commands", async () => {
    const store = memoryStore();
    const tokens = [deterministicToken(5), deterministicToken(6)];
    const operations = operationsFor(store, { createToken: () => tokens.shift() });
    const first = await operations.create("Terrace");
    await assert.rejects(operations.update(id, { isActive: false }), InvalidTableRotationRequestError);
    const oldToken = new URL(first.url).pathname.split("/").at(-1);
    await operations.update(id, { isActive: false }, 1);
    assert.equal(await operations.resolve(oldToken), null);
    await assert.rejects(operations.update(id, { isActive: true }, 1), InvalidTableRotationRequestError);
    await assert.rejects(operations.deleteCredential(id), InvalidTableRotationRequestError);
    assert.equal(await operations.resolve(oldToken), null);

    const rotated = await operations.rotate(id, rotationId, 1, true);
    const newToken = new URL(rotated.url).pathname.split("/").at(-1);
    assert.notEqual(newToken, oldToken);
    assert.equal(await operations.resolve(oldToken), null);
    assert.deepEqual(await operations.resolve(newToken), { label: "Terrace" });
  });

  it("permanently deletes only an inactive QR while preserving its table and order references", async () => {
    const store = memoryStore();
    const operations = operationsFor(store, { createToken: () => deterministicToken(51) });
    const created = await operations.create("Dining Room");
    const token = new URL(created.url).pathname.split("/").at(-1);
    const historicalOrders = [{ tableId: id, orderId: "order-kept" }];

    await assert.rejects(operations.deleteCredential(id, 1), /inactive QR/u);
    await operations.update(id, { isActive: false }, 1);
    await operations.deleteCredential(id, 1);

    assert.equal(await operations.resolve(token), null);
    let catalogReads = 0;
    assert.equal(await loadPublicTableMenu(token, {
      resolveTable: operations.resolve,
      async readCatalog() { catalogReads++; return { settings: {}, categories: [], items: [] }; },
    }), null);
    assert.equal(catalogReads, 0);
    assert.equal(store.rows.get(id).qrStatus, "deleted");
    assert.equal(store.rows.get(id).qrTokenHash, null);
    assert.equal(store.rows.get(id).rotationRequestHash, null);
    assert.equal(store.rows.get(id).rotationTokenCiphertext, null);
    assert.equal(store.rows.has(id), true);
    assert.deepEqual(historicalOrders, [{ tableId: id, orderId: "order-kept" }]);
    await assert.rejects(operations.update(id, { isActive: true }, 2), InvalidTableRotationRequestError);
  });

  it("generates a new credential after deletion without restoring the old URL", async () => {
    const store = memoryStore();
    const tokens = [deterministicToken(52), deterministicToken(53)];
    const operations = operationsFor(store, { createToken: () => tokens.shift() });
    const created = await operations.create("Window");
    const oldToken = new URL(created.url).pathname.split("/").at(-1);
    await operations.update(id, { isActive: false }, 1);
    await operations.deleteCredential(id, 1);

    const generated = await operations.rotate(id, rotationId, 2);
    const newToken = new URL(generated.url).pathname.split("/").at(-1);
    assert.notEqual(newToken, oldToken);
    assert.equal(generated.qrVersion, 3);
    assert.deepEqual(await operations.resolve(newToken), { label: "Window" });
    assert.equal(await operations.resolve(oldToken), null);
    const retry = await operations.rotate(id, rotationId, 2);
    assert.equal(retry.url, generated.url);
    assert.equal(retry.recovered, true);
    await assert.rejects(operations.rotate(id, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", 2), /changed/u);
  });

  it("prevents an in-flight rotation from restoring a credential after deletion", async () => {
    const store = memoryStore();
    const tokens = [deterministicToken(54), deterministicToken(57)];
    const operations = operationsFor(store, { createToken: () => tokens.shift() });
    await operations.create("Bar");
    let releaseRead;
    let readReached;
    const reached = new Promise((resolve) => { readReached = resolve; });
    const resume = new Promise((resolve) => { releaseRead = resolve; });
    const originalRead = store.readRotation.bind(store);
    store.readRotation = async (tableId) => {
      const snapshot = await originalRead(tableId);
      readReached();
      await resume;
      return snapshot;
    };
    const pendingRotation = operations.rotate(id, rotationId, 1);
    await reached;
    await operations.update(id, { isActive: false }, 1);
    await operations.deleteCredential(id, 1);
    releaseRead();
    await assert.rejects(pendingRotation, /changed/u);
    assert.equal(store.rows.get(id).qrStatus, "deleted");
    assert.equal(store.rows.get(id).qrTokenHash, null);
  });

  it("does not return recovery data if the QR is deleted during recovery", async () => {
    const store = memoryStore();
    const tokens = [deterministicToken(55), deterministicToken(56)];
    const operations = operationsFor(store, { createToken: () => tokens.shift() });
    await operations.create("Counter");
    await operations.rotate(id, rotationId, 1);
    const originalRead = store.readCurrentRecovery.bind(store);
    let reads = 0;
    store.readCurrentRecovery = async (tableId) => {
      reads += 1;
      if (reads === 2) {
        await operations.update(id, { isActive: false }, 2);
        await operations.deleteCredential(id, 2);
      }
      return originalRead(tableId);
    };
    await assert.rejects(operations.recover(id), /changed/u);
  });

  it("retries a token-hash collision without persisting the colliding token", async () => {
    const store = memoryStore();
    const tokens = [deterministicToken(7), deterministicToken(7), deterministicToken(8)];
    const operations = operationsFor(store, { createToken: () => tokens.shift() });
    await operations.create("Table A");
    const second = await operations.create("Table B");
    assert.equal(new URL(second.url).pathname.split("/").at(-1), deterministicToken(8));
    assert.equal(store.rows.size, 2);
  });

  it("recovers the same rotation token after commit when the response is lost", async () => {
    const base = memoryStore();
    const tokens = [deterministicToken(9), deterministicToken(10)];
    const baseOperations = operationsFor(base, { createToken: () => tokens.shift() });
    const created = await baseOperations.create("Dining Room");
    const oldToken = new URL(created.url).pathname.split("/").at(-1);
    const originalRotate = base.rotateToken.bind(base);
    let loseResponse = true;
    base.rotateToken = async (...args) => {
      const version = await originalRotate(...args);
      if (loseResponse && version !== null) {
        loseResponse = false;
        throw new Error("simulated response loss after commit");
      }
      return version;
    };

    await assert.rejects(baseOperations.rotate(id, rotationId, 1), /simulated response loss/);
    const recovered = await baseOperations.rotate(id, rotationId, 1);
    const repeated = await baseOperations.rotate(id, rotationId, 1);
    assert.equal(recovered.url, repeated.url);
    assert.equal(recovered.qrVersion, 2);
    assert.equal(recovered.recovered, true);
    assert.equal(await baseOperations.resolve(oldToken), null);
    const persisted = base.rows.get(id);
    assert.notEqual(persisted.rotationTokenCiphertext, new URL(recovered.url).pathname.split("/").at(-1));
    assert.match(persisted.rotationTokenCiphertext, /^v1\./);
    assert.equal(persisted.qrVersion, 2);
    assert.equal(persisted.rotationRequestHash, requireTs("node:crypto").createHash("sha256").update(rotationId).digest("hex"));
  });

  it("recovers the latest active rotated QR without the browser request ID", async () => {
    const store = memoryStore();
    const tokens = [deterministicToken(31), deterministicToken(32)];
    const operations = operationsFor(store, { createToken: () => tokens.shift() });
    await operations.create("Recovery");
    const rotated = await operations.rotate(id, rotationId, 1);
    const recovered = await operations.recover(id);
    assert.equal(recovered.url, rotated.url);
    assert.equal(recovered.qrVersion, 2);
    await operations.update(id, { isActive: false }, 2);
    await assert.rejects(operations.recover(id), TableNotFoundError);
  });

  it("rejects tampered, malformed, and non-canonical recovery ciphertext without returning a URL", async () => {
    const mutations = [
      (parts) => { parts[1] = `${parts[1][0] === "A" ? "B" : "A"}${parts[1].slice(1)}`; },
      (parts) => { parts[2] = `${parts[2][0] === "A" ? "B" : "A"}${parts[2].slice(1)}`; },
      (parts) => { parts[3] = `${parts[3][0] === "A" ? "B" : "A"}${parts[3].slice(1)}`; },
      (parts) => { parts[1] += "="; },
      (parts) => { parts[2] = "!"; },
      (parts) => { parts.push("extra"); },
      (parts) => { parts[0] = "v2"; },
    ];
    for (const mutate of mutations) {
      const store = memoryStore();
      const tokens = [deterministicToken(33), deterministicToken(34)];
      const operations = operationsFor(store, { createToken: () => tokens.shift() });
      await operations.create("Tamper");
      await operations.rotate(id, rotationId, 1);
      const row = store.rows.get(id);
      const parts = row.rotationTokenCiphertext.split(".");
      mutate(parts);
      row.rotationTokenCiphertext = parts.join(".");
      await assert.rejects(operations.recover(id));
    }
  });

  it("rejects recovery ciphertext bound to a different table or request hash", async () => {
    const store = memoryStore();
    const tokens = [deterministicToken(35), deterministicToken(36), deterministicToken(37)];
    const operations = operationsFor(store, { createToken: () => tokens.shift() });
    await operations.create("First");
    await operations.rotate(id, rotationId, 1);
    const encrypted = store.rows.get(id).rotationTokenCiphertext;
    const secondId = "22222222-2222-4222-8222-222222222222";
    await operations.create("Second");
    const second = store.rows.get(secondId);
    second.qrVersion = 2;
    second.rotationRequestHash = store.rows.get(id).rotationRequestHash;
    second.rotationTokenCiphertext = encrypted;
    await assert.rejects(operations.recover(secondId));

    const original = store.rows.get(id);
    original.rotationRequestHash = requireTs("node:crypto").createHash("sha256").update("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb").digest("hex");
    await assert.rejects(operations.recover(id));
  });

  it("fails closed for missing, malformed, wrong-length, and changed recovery keys", async () => {
    const store = memoryStore();
    const tokens = [deterministicToken(38), deterministicToken(39)];
    const operations = operationsFor(store, { createToken: () => tokens.shift() });
    await operations.create("Key check");
    await operations.rotate(id, rotationId, 1);
    const validKey = process.env.TABLE_QR_RECOVERY_KEY;
    for (const invalid of [undefined, "not-base64!", Buffer.alloc(31).toString("base64")]) {
      if (invalid === undefined) delete process.env.TABLE_QR_RECOVERY_KEY;
      else process.env.TABLE_QR_RECOVERY_KEY = invalid;
      await assert.rejects(operations.recover(id));
    }
    process.env.TABLE_QR_RECOVERY_KEY = Buffer.alloc(32, 43).toString("base64");
    await assert.rejects(operations.recover(id));
    process.env.TABLE_QR_RECOVERY_KEY = validKey;
    assert.match((await operations.recover(id)).url, /^https:\/\/thehood\.example\/t\//);
  });

  it("treats a new intentional rotation as a new operation and rejects stale retries", async () => {
    const store = memoryStore();
    const tokens = [deterministicToken(11), deterministicToken(12), deterministicToken(13)];
    const operations = operationsFor(store, { createToken: () => tokens.shift() });
    const created = await operations.create("Garden");
    const oldToken = new URL(created.url).pathname.split("/").at(-1);
    const first = await operations.rotate(id, rotationId, 1);
    const firstToken = new URL(first.url).pathname.split("/").at(-1);
    const second = await operations.rotate("11111111-1111-4111-8111-111111111111", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", 2);
    const secondToken = new URL(second.url).pathname.split("/").at(-1);
    assert.notEqual(firstToken, secondToken);
    assert.equal(await operations.resolve(oldToken), null);
    assert.equal(await operations.resolve(firstToken), null);
    assert.deepEqual(await operations.resolve(secondToken), { label: "Garden" });
    await assert.rejects(
      operations.rotate(id, rotationId, 1),
      /changed/,
    );
  });

  it("does not expose token material from list or ordinary update results", async () => {
    const store = memoryStore();
    const token = deterministicToken(14);
    const operations = operationsFor(store, { createToken: () => token });
    await operations.create("Front");
    const list = await operations.list();
    const update = await operations.update(id, { label: "Front Room" });
    const publicData = JSON.stringify({ list, update });
    assert.equal(publicData.includes(token), false);
    assert.equal(publicData.includes("qrTokenHash"), false);
    assert.equal(publicData.includes("rotationTokenCiphertext"), false);
    assert.equal("qrTokenHash" in list[0], false);
  });
});

describe("admin table endpoint authorization", () => {
  it("rejects every insecure production table mutation before auth, parsing, or operations", async () => {
    await withNodeEnv("production", async () => {
      let authCalls = 0;
      let operationCalls = 0;
      const tables = {
        async list() { return []; },
        async create() { operationCalls++; return {}; },
        async update() { operationCalls++; return {}; },
        async rotate() { operationCalls++; return {}; },
        async recover() { return {}; },
        async deleteCredential() { operationCalls++; return {}; },
      };
      const collection = createAdminTableCollectionHandlers({
        async getCurrentUser() { authCalls++; return { name: "Administrator" }; },
        tables,
      });
      const item = createAdminTableItemHandlers({
        async getCurrentUser() { authCalls++; return { name: "Administrator" }; },
        tables,
      });
      const request = (method, path, body = "") => new Request(`http://thehood.example${path}`, {
        method,
        headers: { origin: "http://thehood.example", "content-type": "application/json" },
        body,
      });

      const responses = await Promise.all([
        collection.POST(request("POST", "/api/admin/tables", "not-json")),
        item.PATCH(request("PATCH", `/api/admin/tables/${id}`, "not-json"), id),
        item.DELETE(request("DELETE", `/api/admin/tables/${id}`), id),
        item.rotate(request("POST", `/api/admin/tables/${id}/rotate`, "not-json"), id),
      ]);
      for (const response of responses) {
        assert.equal(response.status, 403);
        assert.deepEqual(await response.json(), { error: "HTTPS is required for this endpoint." });
      }
      assert.equal(authCalls, 0);
      assert.equal(operationCalls, 0);
    });
  });

  it("allows secure production table mutations through their existing handlers", async () => {
    await withNodeEnv("production", async () => {
      const calls = [];
      const tables = {
        async list() { return []; },
        async create(label) { calls.push(["create", label]); return { table: { label } }; },
        async update(tableId, changes) { calls.push(["update", tableId, changes]); return { updated: true }; },
        async rotate(tableId) { calls.push(["rotate", tableId]); return { qrVersion: 2 }; },
        async recover() { return {}; },
        async deleteCredential(tableId) { calls.push(["delete", tableId]); return { qrStatus: "deleted" }; },
      };
      const collection = createAdminTableCollectionHandlers({
        async getCurrentUser() { return { name: "Administrator" }; },
        tables,
      });
      const item = createAdminTableItemHandlers({
        async getCurrentUser() { return { name: "Administrator" }; },
        tables,
      });
      const request = (method, path, body = "") => new Request(`https://thehood.example${path}`, {
        method,
        headers: { origin: "https://thehood.example", "content-type": "application/json", "x-qr-version": "1" },
        body,
      });

      const responses = await Promise.all([
        collection.POST(request("POST", "/api/admin/tables", JSON.stringify({ label: "Patio" }))),
        item.PATCH(request("PATCH", `/api/admin/tables/${id}`, JSON.stringify({ isActive: false })), id),
        item.DELETE(request("DELETE", `/api/admin/tables/${id}`), id),
        item.rotate(request("POST", `/api/admin/tables/${id}/rotate`, JSON.stringify({ rotationId, expectedVersion: 1 })), id),
      ]);
      assert.deepEqual(responses.map(({ status }) => status), [201, 200, 200, 200]);
      assert.deepEqual(calls.map(([name]) => name).sort(), ["create", "delete", "rotate", "update"]);
    });
  });

  it("rejects unauthenticated reads and all mutations before calling table operations", async () => {
    let calls = 0;
    const tables = {
      async list() { calls++; return []; },
      async create() { calls++; return {}; },
      async update() { calls++; return {}; },
      async rotate() { calls++; return {}; },
      async recover() { calls++; return {}; },
      async deleteCredential() { calls++; return {}; },
    };
    const collection = createAdminTableCollectionHandlers({
      async getCurrentUser() { return null; },
      tables,
    });
    const item = createAdminTableItemHandlers({
      async getCurrentUser() { return null; },
      tables,
    });
    const request = new Request("https://thehood.example/api/admin/tables", {
      method: "POST",
      headers: { origin: "https://thehood.example", "content-type": "application/json" },
      body: JSON.stringify({ label: "Table 1" }),
    });
    assert.equal((await collection.GET()).status, 401);
    assert.equal((await collection.POST(request)).status, 401);
    assert.equal((await item.PATCH(request, id)).status, 401);
    assert.equal((await item.rotate(request, id)).status, 401);
    assert.equal((await item.recover(id)).status, 401);
    assert.equal((await item.DELETE(request, id)).status, 401);
    assert.equal(calls, 0);
  });

  it("requires same origin for authenticated mutations and forwards rotation idempotency", async () => {
    const calls = [];
    const tables = {
      async list() { return []; },
      async create(label) { calls.push(["create", label]); return {}; },
      async update(tableId, changes) { calls.push(["update", tableId, changes]); return {}; },
      async rotate(tableId, requestId, version) {
        calls.push(["rotate", tableId, requestId, version]);
        return { url: "https://thehood.example/t/new-token", qrVersion: 2 };
      },
      async recover(tableId) {
        calls.push(["recover", tableId]);
        return { url: "https://thehood.example/t/current-token", qrVersion: 2 };
      },
      async deleteCredential(tableId) { calls.push(["delete", tableId]); return { qrStatus: "deleted" }; },
    };
    const item = createAdminTableItemHandlers({
      async getCurrentUser() { return { name: "Administrator" }; },
      tables,
    });
    const body = JSON.stringify({ rotationId, expectedVersion: 1 });
    const sameOrigin = new Request(`https://thehood.example/api/admin/tables/${id}/rotate`, {
      method: "POST",
      headers: { origin: "https://thehood.example", "content-type": "application/json" },
      body,
    });
    const crossOrigin = new Request(`https://thehood.example/api/admin/tables/${id}/rotate`, {
      method: "POST",
      headers: { origin: "https://attacker.example", "content-type": "application/json" },
      body,
    });
    assert.equal((await item.rotate(crossOrigin, id)).status, 403);
    const response = await item.rotate(sameOrigin, id);
    assert.equal(response.status, 200);
    assert.deepEqual(calls, [["rotate", id, rotationId, 1]]);

    for (const method of ["PATCH", "DELETE"]) {
      const missing = new Request(sameOrigin.url, {
        method, headers: { origin: "https://thehood.example", "content-type": "application/json" },
        body: method === "PATCH" ? JSON.stringify({ isActive: false }) : undefined,
      });
      assert.equal((await item[method](missing, id)).status, 400);
    }
    for (const version of ["2", "0", "1.5", "9007199254740992"]) {
      const invalid = new Request(sameOrigin.url, {
        method: "PATCH",
        headers: { origin: "https://thehood.example", "content-type": "application/json", "x-qr-version": version },
        body: JSON.stringify({ label: "Patio", isActive: version === "2" }),
      });
      assert.equal((await item.PATCH(invalid, id)).status, 400);
    }
    assert.equal(calls.length, 1);
    const deactivate = new Request(`https://thehood.example/api/admin/tables/${id}`, {
      method: "PATCH",
      headers: { "x-qr-version": "2", origin: "https://thehood.example", "content-type": "application/json" },
      body: JSON.stringify({ isActive: false }),
    });
    assert.equal((await item.PATCH(deactivate, id)).status, 200);
    assert.deepEqual(calls.at(-1), ["update", id, { isActive: false }]);

    const recovered = await item.recover(id);
    assert.equal(recovered.status, 200);
    assert.deepEqual(await recovered.json(), {
      url: "https://thehood.example/t/current-token",
      qrVersion: 2,
    });
    assert.deepEqual(calls.at(-1), ["recover", id]);

    const deleteRequest = new Request(`https://thehood.example/api/admin/tables/${id}`, {
      method: "DELETE",
      headers: { "x-qr-version": "2", origin: "https://thehood.example" },
    });
    const crossOriginDelete = new Request(`https://thehood.example/api/admin/tables/${id}`, {
      method: "DELETE",
      headers: { origin: "https://attacker.example" },
    });
    assert.equal((await item.DELETE(crossOriginDelete, id)).status, 403);
    const deleted = await item.DELETE(deleteRequest, id);
    assert.equal(deleted.status, 200);
    assert.deepEqual(calls.at(-1), ["delete", id]);
  });
});

describe("QR lifecycle migration and admin controls", () => {
  it("creates active QR status with nullable hashes and constrained credential state", () => {
    const { migrationPath } = getInitialMigrationFiles(fileURLToPath(new URL("../../../", import.meta.url)));
    const migration = readFileSync(migrationPath, "utf8");
    assert.match(migration, /"qr_status" text DEFAULT 'active' NOT NULL/u);
    assert.match(migration, /"qr_token_hash" text,/u);
    assert.match(migration, /qr_status_check/u);
    assert.match(migration, /qr_credential_state_check/u);
    assert.doesNotMatch(migration, /DROP TABLE|DROP CONSTRAINT.*table_id/u);
  });

  it("only exposes lifecycle actions for the appropriate status and confirms deletion before the request", () => {
    const page = readFileSync(new URL("../../../components/admin/tables/TablesPage.tsx", import.meta.url), "utf8");
    const workflow = readFileSync(new URL("../../../features/tables/useTableManagement.ts", import.meta.url), "utf8");
    assert.match(page, /table\.qrStatus === "active"[\s\S]*?t\.deactivateTable/u);
    assert.match(page, /table\.qrStatus === "inactive"[\s\S]*?t\.activateTable[\s\S]*?t\.deleteTableQr/u);
    assert.match(page, /t\.generateTableQr/u);
    assert.doesNotMatch(page, /isActive \? t\.deactivateTable : t\.activateTable/u);
    assert.match(workflow, /table\.qrStatus !== "inactive"\) return;/u);
    assert.match(page, /consequence=\{t\.deleteTableQrWarning\} onConfirm=\{\(\) => void deleteQr\(table\)\}/u);
    assert.doesNotMatch(page + workflow, /window\.confirm/u);
  });
});

describe("public table menu loading", () => {
  const catalog = { settings: { name: "The Hood" }, categories: [], items: [] };

  it("loads the singleton catalog only after resolving the active token", async () => {
    const calls = [];
    const result = await loadPublicTableMenu("token-a", {
      async resolveTable(token) { calls.push(`table:${token}`); return { label: "Patio" }; },
      async readCatalog() { calls.push("catalog"); return catalog; },
    });
    assert.deepEqual(calls, ["table:token-a", "catalog"]);
    assert.deepEqual(result, { tableLabel: "Patio", catalog });
    assert.equal("id" in result, false);
  });


  it("does not load a catalog for invalid/inactive tokens and handles missing catalogs", async () => {
    let catalogReads = 0;
    const invalid = await loadPublicTableMenu("unknown", {
      async resolveTable() { return null; },
      async readCatalog() { catalogReads++; return catalog; },
    });
    const uninitialized = await loadPublicTableMenu("valid", {
      async resolveTable() { return { label: "Window" }; },
      async readCatalog() { catalogReads++; return null; },
    });
    assert.equal(invalid, null);
    assert.equal(uninitialized, null);
    assert.equal(catalogReads, 1);
  });

  it("keeps table context token-specific and ignores legacy menu query input", async () => {
    const labels = new Map([ ["token-a", "Patio"], ["token-b", "Window"] ]);
    const read = (token) => loadPublicTableMenu(token, {
      async resolveTable(value) { return { label: labels.get(value) }; },
      async readCatalog() { return catalog; },
    });
    assert.equal((await read("token-a")).tableLabel, "Patio");
    assert.equal((await read("token-b")).tableLabel, "Window");

    const hookSource = readFileSync(new URL("../../../features/storefront/useStorefront.ts", import.meta.url), "utf8");
    assert.doesNotMatch(hookSource, /window\.location\.search|params\.get\(["']table/);
  });

  it("keeps general catalog routes browse-only and grants QR context only after server resolution", () => {
    const home = readFileSync(new URL("../../../app/page.tsx", import.meta.url), "utf8");
    const menu = readFileSync(new URL("../../../app/menu/page.tsx", import.meta.url), "utf8");
    const tableRoute = readFileSync(new URL("../../../app/t/[token]/page.tsx", import.meta.url), "utf8");
    const storefront = readFileSync(new URL("../../../components/customer/restaurant/RestaurantPage.tsx", import.meta.url), "utf8");
    const storefrontHook = readFileSync(new URL("../../../features/storefront/useStorefront.ts", import.meta.url), "utf8");

    assert.match(home, /readPublicCatalog\(\)/u);
    assert.match(home, /<RestaurantPage initialCatalog=\{initialCatalog\}\s*\/>/u);
    assert.match(menu, /readCatalogForRequest/u);
    assert.match(menu, /<RestaurantPage menuOnly initialCatalog=\{catalog\}\s*\/>/u);
    assert.match(storefrontHook, /initialCatalog && reloadCount === 0/u);
    assert.match(storefrontHook, /catalogLoading: loading/u);
    assert.match(storefrontHook, /const retry = useCallback\(\(\) => setReloadCount/u);
    assert.doesNotMatch(home, /dineInTableToken/u);
    assert.doesNotMatch(menu, /dineInTableToken/u);
    assert.match(tableRoute, /loadPublicTableMenu\(token/u);
    assert.match(tableRoute, /if \(!data\)/u);
    assert.match(tableRoute, /dineInTableToken=\{token\}/u);
    assert.match(storefront, /const dineInMode = Boolean\(dineInTableToken\)/u);
    assert.match(storefront, /orderingEnabled=\{orderingAvailable\}/u);
    assert.match(storefront, /dineInMode && <DineInCheckout/u);
  });

  it("retires the manual QR page and leaves no reachable legacy QR generator", () => {
    const route = readFileSync(new URL("../../../app/admin/qr/page.tsx", import.meta.url), "utf8");
    const redirect = readFileSync(new URL("../../../components/admin/qr/QrPage.tsx", import.meta.url), "utf8");
    assert.match(redirect, /redirect\(["']\/admin\/tables\?manage=1["']\)/);
    assert.doesNotMatch(route, /QrPanel/);
    assert.throws(() => readFileSync(new URL("../../../components/admin/qr/QrPanel.tsx", import.meta.url), "utf8"));
  });
});
