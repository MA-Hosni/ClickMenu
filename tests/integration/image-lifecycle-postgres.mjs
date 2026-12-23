import "../support/disable-realtime.mjs";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import "../support/register-types.mjs";
import { createTestCatalog } from "../support/catalog-fixture.mjs";

const requireTs = createRequire(import.meta.url);
const root = fileURLToPath(new URL("../../", import.meta.url));
const suffix = randomUUID().replaceAll("-", "");
const container = `clickmenu-images-${suffix.slice(0, 12)}`;
const database = `images_${suffix}`;
const username = `images_${suffix}`;
const password = randomBytes(32).toString("base64url");
const temporaryDirectory = mkdtempSync(path.join(tmpdir(), "clickmenu-images-pg17-"));
const credentialsFile = path.join(temporaryDirectory, "postgres.env");
let containerMayExist = false;
let pool;
let closeDatabase;
let closeTransactionPool;
let previousEnvironment;
let failure;
let passed = 0;

function docker(args) {
  const result = spawnSync("docker", args, { cwd: root, encoding: "utf8", windowsHide: true, maxBuffer: 2 * 1024 * 1024 });
  if (result.error) throw result.error;
  return { status: result.status, stdout: (result.stdout ?? "").trim(), stderr: (result.stderr ?? "").trim() };
}
function assertDocker(result, label) { assert.equal(result.status, 0, `${label}: ${result.stderr}`); }
function pass(label) { passed += 1; console.log(`PASS ${label}`); }
async function migrate() {
  const directories = readdirSync(path.join(root, "drizzle"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  for (const directory of directories) {
    const source = readFileSync(path.join(root, "drizzle", directory, "migration.sql"), "utf8");
    for (const statement of source.split(/^--> statement-breakpoint\s*$/mu).map((part) => part.trim()).filter(Boolean)) await pool.query(statement);
  }

}
function metadata(index, now = Date.now()) {
  const id = index.toString(16).padStart(32, "0");
  return {
    id, catalogId: 1, objectKey: `menu-images/${id}`, contentType: "image/png", byteLength: 4,
    status: "uploading", uploadRequestHash: createHash("sha256").update(`request:${index}`).digest("hex"),
    contentSha256: createHash("sha256").update(`bytes:${index}`).digest("hex"), createdAt: now,
    readyAt: null, attachedAt: null, detachedAt: null, expiresAt: now + 86_400_000, cleanupAttempts: 0,
  };
}
function catalog(ids, revision = 0, contacts = {}) {
  const fixture = createTestCatalog();
  Object.assign(fixture.settings, contacts);
  fixture.items = ids.map((imageId, index) => ({
    ...fixture.items[index], image: imageId ? { kind: "uploaded", imageId } : null,
  }));
  return JSON.stringify({ ...fixture, revision });
}

try {
  writeFileSync(credentialsFile, `POSTGRES_DB=${database}\nPOSTGRES_USER=${username}\nPOSTGRES_PASSWORD=${password}\n`, { mode: 0o600 });
  assertDocker(docker(["info", "--format", "{{.ServerVersion}}"]), "Docker Engine check");
  assertDocker(docker(["run", "-d", "--rm", "--name", container, "--publish", "127.0.0.1::5432", "--env-file", credentialsFile, "postgres:17"]), "Starting disposable PostgreSQL 17 container");
  containerMayExist = true;
  const portResult = docker(["port", container, "5432/tcp"]);
  assertDocker(portResult, "Reading localhost-only dynamic port");
  const port = /^127\.0\.0\.1:(\d+)$/.exec(portResult.stdout)?.[1];
  assert.ok(port);
  const connectionString = `postgresql://${username}:${password}@127.0.0.1:${port}/${database}`;
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (docker(["exec", container, "pg_isready", "-h", "127.0.0.1", "-U", username, "-d", database]).status === 0) { ready = true; break; }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  assert.ok(ready, "PostgreSQL did not become ready.");
  pool = new Pool({ connectionString, max: 12 });
  assert.match((await pool.query("SHOW server_version")).rows[0].server_version, /^17\./);
  await migrate();
  assert.equal((await pool.query("SELECT count(*)::int AS count FROM image_upload_capacity")).rows[0].count, 0);
  assert.equal((await pool.query("SELECT count(*)::int AS count FROM menu_images")).rows[0].count, 0);
  pass("fresh installation has no image metadata or capacity reservation");

  previousEnvironment = Object.fromEntries(["DATABASE_DRIVER", "DATABASE_URL", "DATABASE_URL_POOLED"].map((name) => [name, process.env[name]]));
  process.env.DATABASE_DRIVER = "postgres";
  process.env.DATABASE_URL = connectionString;
  delete process.env.DATABASE_URL_POOLED;
  const databaseModule = requireTs("../../db/index.ts");
  const transactionModule = requireTs("../../db/transaction.ts");
  const { createPostgresImageMetadataStore, cleanupImages, saveCatalogWithImages } = requireTs("../../features/catalog/images/image-store.ts");
  const { createImageStorage } = requireTs("../../features/catalog/images/image-storage.ts");
  const { readPublicCatalog } = requireTs("../../features/catalog/catalog-store.ts");
  const publicImageIds = async () => (await readPublicCatalog()).items.map((item) => item.image?.imageId);
  const withTransaction = transactionModule.createPostgresTransactionRunner(pool);
  const db = databaseModule.getDb();
  closeDatabase = databaseModule.closePostgresDatabasePool;
  closeTransactionPool = transactionModule.closePostgresTransactionPool;
  const metadataStore = createPostgresImageMetadataStore({ transaction: withTransaction, database: () => db });
  const fakeObjects = new Map();
  const deletedKeys = [];
  const objectStore = {
    async put(key, bytes) { fakeObjects.set(key, new Uint8Array(bytes)); },
    async get(key) { return fakeObjects.get(key) ?? null; },
    async delete(key) { deletedKeys.push(key); fakeObjects.delete(key); },
  };
  const storage = createImageStorage(metadataStore, objectStore, { idFactory: (() => { let id = 100_000; return () => (id++).toString(16).padStart(32, "0"); })() });

  for (let count = 1; count <= 300; count += 1) {
    const reservation = await metadataStore.reserve(metadata(count), 300);
    assert.equal(reservation.kind, "reserved", `reservation ${count}`);
  }
  assert.equal((await metadataStore.reserve(metadata(301), 300)).kind, "full");
  assert.equal((await pool.query("SELECT image_count FROM image_upload_capacity WHERE catalog_id=1")).rows[0].image_count, 300);
  pass("all 300 image slots reserve and slot 301 is rejected");

  await pool.query("DELETE FROM menu_images");
  await pool.query("DELETE FROM image_upload_capacity");
  for (let count = 1; count <= 299; count += 1) assert.equal((await metadataStore.reserve(metadata(1000 + count), 300)).kind, "reserved");
  const concurrent = await Promise.all(Array.from({ length: 20 }, (_, index) => metadataStore.reserve(metadata(2000 + index), 300)));
  assert.equal(concurrent.filter((entry) => entry.kind === "reserved").length, 1);
  assert.equal((await pool.query("SELECT image_count FROM image_upload_capacity WHERE catalog_id=1")).rows[0].image_count, 300);
  pass("concurrent reservations at the 300/301 boundary never exceed 300");

  await pool.query("DELETE FROM menu_images");
  await pool.query("DELETE FROM image_upload_capacity");
  const now = Date.now();
  await pool.query("UPDATE restaurant_catalogs SET payload=$1, revision=0, updated_at=$2 WHERE id=1", [catalog([]), now]);
  const payloadBytes = new Uint8Array([1, 2, 3, 4]);
  const failedObjects = {
    async put() { throw new Error("synthetic S3 put failure"); },
    async get() { return null; },
    async delete(key) { deletedKeys.push(key); },
  };
  const failedStorage = createImageStorage(metadataStore, failedObjects, { idFactory: () => "a".repeat(32) });
  await assert.rejects(failedStorage.saveImage(payloadBytes, "image/png", "integration-upload-key-0001"));
  assert.equal((await pool.query("SELECT status FROM menu_images")).rows[0].status, "delete_pending");
  const cleanedFailed = await cleanupImages(25, { now: () => Date.now() + 86_400_001, transaction: withTransaction, database: () => db, deleteObject: async (key) => { deletedKeys.push(key); } });
  assert.equal(cleanedFailed.deleted, 1);
  assert.equal((await pool.query("SELECT image_count FROM image_upload_capacity WHERE catalog_id=1")).rows[0].image_count, 0);
  pass("failed upload retains its slot until successful cleanup, then releases it transactionally");

  await assert.rejects(saveCatalogWithImages(0, catalog(["f".repeat(32)]), 1, now + 1, { transaction: withTransaction }), (error) => error.status === 400);
  const unready = metadata(99);
  assert.equal((await metadataStore.reserve(unready, 300)).kind, "reserved");
  await assert.rejects(saveCatalogWithImages(0, catalog([unready.id]), 1, now + 1, { transaction: withTransaction }), (error) => error.status === 400);
  assert.equal((await pool.query("SELECT revision FROM restaurant_catalogs WHERE id=1")).rows[0].revision, 0);
  await pool.query("UPDATE menu_images SET expires_at=$1 WHERE id=$2", [now - 1, unready.id]);
  assert.equal((await cleanupImages(25, { transaction: withTransaction, database: () => db, deleteObject: async () => {} })).deleted, 1);
  pass("unknown and uploading image IDs reject the entire catalog save without changing its revision");

  const first = await storage.saveImage(payloadBytes, "image/png", "integration-upload-key-0002");
  const second = await storage.saveImage(new Uint8Array([4, 3, 2, 1]), "image/png", "integration-upload-key-0003");
  assert.equal((await cleanupImages(25, { transaction: withTransaction, database: () => db, deleteObject: async () => { assert.fail("fresh provisional images must not be selected"); } })).selected, 0);
  assert.deepEqual(await storage.saveImage(payloadBytes, "image/png", "integration-upload-key-0002"), first);
  assert.equal(await storage.readImage(first.imageId), null);
  assert.equal((await storage.readImage(first.imageId, true)).provisional, true);
  const contacts = {
    phone: "+1 202 555 0147", instagram: "https://instagram.com/clickmenu_demo_00000",
    facebook: "https://facebook.com/ClickMenuDemo00000", tiktok: "https://www.tiktok.com/@clickmenu_demo_00000",
  };
  let saved = await saveCatalogWithImages(0, catalog([first.imageId], 0, contacts), 1, now + 1, { transaction: withTransaction });
  assert.equal(saved, true);
  assert.deepEqual(await publicImageIds(), [first.imageId]);
  const published = await readPublicCatalog();
  for (const [key, value] of Object.entries(contacts)) assert.equal(published.settings[key], value);
  const attachedPhoto = await storage.readImage(first.imageId);
  assert.equal(attachedPhoto.provisional, false);
  assert.deepEqual(attachedPhoto.bytes, payloadBytes);
  assert.deepEqual(await publicImageIds(), [first.imageId]);
  pass("catalog save publishes uploaded image bytes and the public catalog reference");

  saved = await saveCatalogWithImages(1, catalog([first.imageId, first.imageId]), 2, now + 2, { transaction: withTransaction });
  assert.equal(saved, true);
  const cleared = await readPublicCatalog();
  for (const key of Object.keys(contacts)) assert.equal(cleared.settings[key], undefined);
  pass("optional contacts survive publication and disappear on replacement");
  assert.deepEqual(await publicImageIds(), [first.imageId, first.imageId]);
  assert.equal((await pool.query("SELECT status FROM menu_images WHERE id=$1", [first.imageId])).rows[0].status, "attached");
  saved = await saveCatalogWithImages(2, catalog([first.imageId, second.imageId]), 3, now + 3, { transaction: withTransaction });
  assert.equal(saved, true);
  assert.deepEqual(await publicImageIds(), [first.imageId, second.imageId]);
  assert.equal((await cleanupImages(25, { transaction: withTransaction, database: () => db, deleteObject: async () => { assert.fail("shared image must not be deleted"); } })).selected, 0);
  assert.equal((await pool.query("SELECT status FROM menu_images WHERE id=$1", [first.imageId])).rows[0].status, "attached");
  saved = await saveCatalogWithImages(3, catalog([second.imageId]), 4, now + 4, { transaction: withTransaction });
  assert.equal(saved, true);
  assert.deepEqual(await publicImageIds(), [second.imageId]);
  assert.equal((await pool.query("SELECT status FROM menu_images WHERE id=$1", [first.imageId])).rows[0].status, "delete_pending");
  const sharedSurvives = await cleanupImages(25, { transaction: withTransaction, database: () => db, deleteObject: async (key) => { deletedKeys.push(key); } });
  assert.equal(sharedSurvives.deleted, 1);
  assert.equal((await pool.query("SELECT count(*)::int AS count FROM menu_images WHERE id=$1", [first.imageId])).rows[0].count, 0);
  assert.equal((await pool.query("SELECT image_count FROM image_upload_capacity WHERE catalog_id=1")).rows[0].image_count, 1);
  assert.ok(deletedKeys.every((key) => /^menu-images\/[a-f0-9]{32}$/.test(key)));
  pass("shared IDs remain attached until absent from the whole catalog; replacement cleanup deletes only server-stored keys");

  const beforeConflict = await pool.query("SELECT status FROM menu_images WHERE id=$1", [second.imageId]);
  saved = await saveCatalogWithImages(1, catalog([]), 2, now + 5, { transaction: withTransaction });
  assert.equal(saved, false);
  assert.equal((await pool.query("SELECT status FROM menu_images WHERE id=$1", [second.imageId])).rows[0].status, beforeConflict.rows[0].status);
  pass("stale catalog revision conflict leaves JSON and image state untouched");

  saved = await saveCatalogWithImages(4, catalog([second.imageId]), 5, now + 6, { transaction: withTransaction });
  assert.equal(saved, true);
  assert.equal((await pool.query("SELECT image_count FROM image_upload_capacity WHERE catalog_id=1")).rows[0].image_count, 1);
  saved = await saveCatalogWithImages(5, catalog([]), 6, now + 7, {
    transaction: withTransaction,
  });
  assert.equal(saved, true);
  assert.equal((await pool.query("SELECT revision FROM restaurant_catalogs WHERE id=1")).rows[0].revision, 6);
  assert.deepEqual(await publicImageIds(), []);
  assert.equal((await pool.query("SELECT status FROM menu_images WHERE id=$1", [second.imageId])).rows[0].status, "delete_pending");
  const retriedDelete = await cleanupImages(25, { transaction: withTransaction, database: () => db, deleteObject: async (key) => { deletedKeys.push(key); } });
  assert.equal(retriedDelete.deleted, 1);
  assert.equal((await pool.query("SELECT image_count FROM image_upload_capacity WHERE catalog_id=1")).rows[0].image_count, 0);
  assert.equal((await cleanupImages(25, { transaction: withTransaction, database: () => db, deleteObject: async () => {} })).selected, 0);
  pass("identical image references do not change quota; catalog save completes with deletion still queued");

  const third = await storage.saveImage(new Uint8Array([9, 8, 7, 6]), "image/png", "integration-upload-key-0004");
  await pool.query("UPDATE menu_images SET expires_at=$1 WHERE id=$2", [now - 1, third.imageId]);
  await assert.rejects(saveCatalogWithImages(6, catalog([third.imageId]), 7, Date.now(), { transaction: withTransaction }), (error) => error.status === 400);
  assert.equal((await pool.query("SELECT revision FROM restaurant_catalogs WHERE id=1")).rows[0].revision, 6);
  pass("expired provisional images cannot be attached by a catalog save");
  const cleanup = await cleanupImages(25, { transaction: withTransaction, database: () => db, deleteObject: async () => { throw new Error("temporary delete failure"); } });
  assert.equal(cleanup.failed, 1);
  assert.equal((await pool.query("SELECT cleanup_attempts FROM menu_images WHERE id=$1", [third.imageId])).rows[0].cleanup_attempts, 1);
  pass("expired provisional cleanup retains row and increments retries after transient object deletion failure");

  const fourth = await storage.saveImage(payloadBytes, "image/png", "integration-upload-key-0005");
  await pool.query("UPDATE menu_images SET expires_at=$1 WHERE id=$2", [now - 1, fourth.imageId]);
  const started = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const dependencies = { transaction: withTransaction, database: () => db };
  const firstWorker = cleanupImages(1, {
    ...dependencies,
    deleteObject: async (key) => { started.resolve(key); await finish.promise; },
  });
  try {
    assert.equal(await started.promise, `menu-images/${fourth.imageId}`);
    assert.equal((await cleanupImages(1, {
      ...dependencies,
      deleteObject: async () => assert.fail("A second worker claimed the same image"),
    })).selected, 0);
  } finally {
    finish.resolve();
  }
  assert.equal((await firstWorker).deleted, 1);
  // A worker stopped after claiming the third image. Advance beyond its lease.
  assert.equal((await cleanupImages(1, {
    ...dependencies,
    now: () => Date.now() + 300_001,
    deleteObject: async (key) => assert.equal(key, `menu-images/${third.imageId}`),
  })).deleted, 1);
  assert.equal((await pool.query("SELECT image_count FROM image_upload_capacity WHERE catalog_id=1")).rows[0].image_count, 0);
  pass("failed rows do not starve later rows, overlapping claims are excluded, and expired claims recover exactly once");

  // Exercise the real PUT boundary. An older validator knows none of the four keys.
  const { createAdminCatalogPutHandler } = requireTs("../../features/catalog/admin-catalog-handlers.ts");
  const { readCatalog, saveCatalog } = requireTs("../../features/catalog/catalog-store.ts");
  const origin = "https://thehood.example";
  const publish = (body, read = readCatalog) => createAdminCatalogPutHandler({
    getCurrentUser: async () => ({ name: "Test" }),
    readCatalog: read,
    saveCatalog,
  })(new Request(origin + "/api/admin/catalog", {
    method: "PUT", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body),
  }));
  const legacy = await readCatalog();
  const full = structuredClone(legacy);
  Object.assign(full.settings, contacts);
  const created = await publish(full, () => assert.fail("complete contact intent needs no read"));
  assert.equal(created.status, 200);
  legacy.revision = (await created.json()).revision;
  legacy.settings.address = "Edited by earlier client";
  const edited = await publish(legacy);
  assert.equal(edited.status, 200);
  const acknowledgement = await edited.json();
  const persisted = await readPublicCatalog();
  assert.deepEqual(acknowledgement, persisted);
  assert.equal(persisted.settings.address, legacy.settings.address);
  for (const [key, value] of Object.entries(contacts)) assert.equal(persisted.settings[key], value);
  assert.equal((await publish(legacy)).status, 409);
  legacy.revision = persisted.revision;
  legacy.settings.phone = "";
  const clearedPhone = await publish(legacy);
  assert.equal(clearedPhone.status, 200);
  const latest = await readPublicCatalog();
  assert.deepEqual(await clearedPhone.json(), latest);
  assert.equal(latest.settings.phone, undefined);
  assert.equal(latest.settings.facebook, contacts.facebook);
  legacy.revision = latest.revision;
  const race = await publish(legacy, async () => {
    const snapshot = await readCatalog();
    await saveCatalog({ ...snapshot, settings: { ...snapshot.settings, phone: contacts.phone } });
    return snapshot;
  });
  assert.equal(race.status, 409);
  assert.equal((await readPublicCatalog()).settings.phone, contacts.phone);
  pass("full publication, omitted contacts, explicit clearing and conflicting writes preserve contact intent");

  console.log(`Completed ${passed} image lifecycle PostgreSQL assertions.`);
} catch (error) { failure = error; }
finally {
  if (closeTransactionPool) { try { await closeTransactionPool(); } catch (error) { failure ??= error; } }
  if (closeDatabase) { try { await closeDatabase(); } catch (error) { failure ??= error; } }
  if (previousEnvironment) for (const [name, value] of Object.entries(previousEnvironment)) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
  if (pool) { try { await pool.end(); } catch (error) { failure ??= error; } }
  if (containerMayExist) {
    const stopped = docker(["stop", container]);
    if (stopped.status !== 0 && !/No such container/iu.test(stopped.stderr)) failure ??= new Error("Could not stop disposable PostgreSQL container.");
  }
  try { rmSync(temporaryDirectory, { recursive: true, force: true }); } catch (error) { failure ??= error; }
}
if (failure) { console.error(failure.stack ?? failure.message); process.exitCode = 1; }
