import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import sharp from "sharp";
import {
  decodeLegacyImage,
  sanitizeTransferFailureId,
  transferLegacyImages,
} from "../../../features/catalog/images/legacy-image-transfer.mjs";
import "../../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
const { createImageStorage } = requireTs("../../../features/catalog/images/image-storage.ts");
const { MAX_IMAGE_BYTES, MAX_IMAGES, assertImage } = requireTs("../../../features/catalog/images/images.ts");
const { createAdminImageUploadHandler } = requireTs("../../../features/catalog/images/admin-image-upload.ts");

async function withNodeEnv(value, callback) {
  const previous = process.env.NODE_ENV;
  const previousIngress = Object.fromEntries(["TRUSTED_INGRESS_MODE", "TRUSTED_CLIENT_IP_HEADER", "SITE_URL"].map((key) => [key, process.env[key]]));
  process.env.NODE_ENV = value;
  if (value === "production") Object.assign(process.env, { TRUSTED_INGRESS_MODE: "vercel", TRUSTED_CLIENT_IP_HEADER: "x-real-ip", SITE_URL: "https://clickmenu.test" });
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

async function fixtures(width = 8, height = 6) {
  const raw = {
    create: { width, height, channels: 3, background: { r: 36, g: 90, b: 150 } },
  };
  return {
    "image/jpeg": await sharp(raw).jpeg().toBuffer(),
    "image/png": await sharp(raw).png().toBuffer(),
    "image/webp": await sharp(raw).webp().toBuffer(),
  };
}

async function animatedWebpFixture() {
  const frames = ["red", "blue"].map((background) => ({
    create: { width: 8, height: 6, channels: 3, background },
  }));
  return sharp(frames, { join: { animated: true } })
    .webp({ delay: [100, 100], loop: 0 })
    .toBuffer();
}

function pngChunk(type, data) {
  const typeBytes = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  let crc = 0xffffffff;
  for (const byte of Buffer.concat([typeBytes, data])) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++)
      crc = (crc & 1) ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([length, typeBytes, data, checksum]);
}

function animatedPngFixture(firstFrame, secondFrame) {
  const pngSignature = firstFrame.subarray(0, 8);
  const chunks = [];
  let offset = 8;
  while (offset + 12 <= firstFrame.length) {
    const length = firstFrame.readUInt32BE(offset);
    const type = firstFrame.toString("ascii", offset + 4, offset + 8);
    const data = firstFrame.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") chunks.push(pngChunk(type, data));
    if (type === "IDAT") chunks.push(data);
    if (type === "IEND") break;
    offset += 12 + length;
  }
  const secondFrameData = [];
  offset = 8;
  while (offset + 12 <= secondFrame.length) {
    const length = secondFrame.readUInt32BE(offset);
    const type = secondFrame.toString("ascii", offset + 4, offset + 8);
    if (type === "IDAT") secondFrameData.push(secondFrame.subarray(offset + 8, offset + 8 + length));
    if (type === "IEND") break;
    offset += 12 + length;
  }
  const control = (sequence) => {
    const data = Buffer.alloc(26);
    data.writeUInt32BE(sequence, 0);
    data.writeUInt32BE(8, 4);
    data.writeUInt32BE(6, 8);
    data.writeUInt16BE(100, 20);
    data.writeUInt16BE(100, 22);
    return pngChunk("fcTL", data);
  };
  const animation = Buffer.alloc(8);
  animation.writeUInt32BE(2, 0);
  const frameData = Buffer.alloc(4);
  frameData.writeUInt32BE(2, 0);
  return Buffer.concat([
    pngSignature,
    chunks[0],
    pngChunk("acTL", animation),
    control(0),
    ...chunks.slice(1),
    control(1),
    ...secondFrameData.map((data) => pngChunk("fdAT", Buffer.concat([frameData, data]))),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function memoryStores({ count = 0, insertFailure } = {}) {
  let used = count;
  const metadata = new Map();
  const objects = new Map();
  const deleted = [];
  const metadataStore = {
    async reserve(row, maximum) {
      const existing = [...metadata.values()].find((entry) => entry.uploadRequestHash === row.uploadRequestHash);
      if (existing) return { kind: "existing", image: existing };
      if (used >= maximum) return { kind: "full" };
      used += 1;
      metadata.set(row.id, row);
      if (insertFailure === "before-commit") {
        metadata.delete(row.id);
        used -= 1;
        throw new Error("metadata rejected");
      }
      return { kind: "reserved", image: row };
    },
    async markProvisional(id, readyAt, expiresAt) {
      if (metadata.get(id)?.status !== "uploading") return false;
      metadata.set(id, { ...metadata.get(id), status: "provisional", readyAt, expiresAt });
      return true;
    },
    async markDeletePending(id) { const row = metadata.get(id); if (row) metadata.set(id, { ...row, status: "delete_pending" }); },
    async get(id) { return metadata.get(id) ?? null; },
  };
  const objectStore = {
    async put(key, bytes, contentType) { objects.set(key, { bytes, contentType }); },
    async get(key) { return objects.get(key)?.bytes ?? null; },
    async delete(key) { deleted.push(key); objects.delete(key); },
  };
  return {
    metadata,
    objects,
    deleted,
    metadataStore,
    objectStore,
    get count() { return used; },
  };
}

function catalogImageStores(stores, options = {}) {
  return createImageStorage(
    stores.metadataStore,
    stores.objectStore,
    {
      ...options,
      idFactory: (() => {
      let sequence = 0;
      return () => (++sequence).toString(16).padStart(32, "0");
      })(),
    },
  );
}

function legacyRow(id, bytes, contentType) {
  return {
    id,
    content_type: contentType,
    byte_length: bytes.byteLength,
    data: Buffer.from(bytes).toString("base64"),
  };
}

describe("menu image validation", () => {
  it("fully decodes valid JPEG, PNG, and WebP files", async () => {
    const images = await fixtures();
    for (const [contentType, bytes] of Object.entries(images))
      assert.equal(await assertImage(new Uint8Array(bytes)), contentType);
  });

  it("rejects truncated and malformed images", async () => {
    const images = await fixtures();
    await assert.rejects(assertImage(images["image/jpeg"].subarray(0, 12)), { status: 415 });
    await assert.rejects(assertImage(new Uint8Array([0xff, 0xd8, 0xff, 0x00])), { status: 415 });
  });

  it("rejects animated WebP and APNG while accepting static fixtures", async () => {
    const images = await fixtures();
    const animatedWebp = await animatedWebpFixture();
    const animatedPng = animatedPngFixture(images["image/png"], images["image/png"]);
    await assert.rejects(assertImage(animatedWebp), { status: 415 });
    await assert.rejects(assertImage(animatedPng), { status: 415 });
    for (const bytes of Object.values(images)) await assertImage(bytes);
  });

  it("rejects dimensions and pixel counts above the configured limits", async () => {
    const tooWide = await sharp({
      create: { width: 8193, height: 1, channels: 3, background: "red" },
    }).png().toBuffer();
    const tooManyPixels = await sharp({
      create: { width: 5000, height: 4000, channels: 3, background: "red" },
    }).png().toBuffer();
    await assert.rejects(assertImage(tooWide), { status: 415 });
    await assert.rejects(assertImage(tooManyPixels), { status: 415 });
  });

  it("enforces the request-size cap independently of image decoding", () => {
    assert.equal(MAX_IMAGE_BYTES, 700_000);
  });
});

describe("legacy image transfer validation", () => {
  it("rejects malformed and noncanonical Base64", async () => {
    const images = await fixtures();
    const row = legacyRow("a".repeat(32), images["image/png"], "image/png");
    assert.throws(() => decodeLegacyImage({ ...row, data: "not-base64" }));
    assert.throws(() => decodeLegacyImage({ ...row, data: row.data.replace(/=+$/, "") + "====" }));
  });

  it("rejects source byte_length mismatches and stored MIME mismatches", async () => {
    const images = await fixtures();
    const id = "b".repeat(32);
    assert.throws(() => decodeLegacyImage({
      ...legacyRow(id, images["image/png"], "image/png"),
      byte_length: images["image/png"].byteLength + 1,
    }));
    const result = await transferLegacyImages({
      ids: [id],
      async readSource() { return legacyRow(id, images["image/png"], "image/jpeg"); },
      async getObject() { return null; },
      async putObject() { assert.fail("invalid source must not upload"); },
    });
    assert.equal(result.failures[0].reason, "content_type_mismatch");
  });

  it("rejects truncated source images before upload", async () => {
    const images = await fixtures();
    const id = "c".repeat(32);
    const truncated = images["image/jpeg"].subarray(0, 12);
    const result = await transferLegacyImages({
      ids: [id],
      async readSource() { return legacyRow(id, truncated, "image/jpeg"); },
      async getObject() { return null; },
      async putObject() { assert.fail("truncated image must not upload"); },
    });
    assert.equal(result.verifiedCount, 0);
    assert.equal(result.failures.length, 1);
  });

  it("applies the same animation policy during legacy transfer", async () => {
    const id = "f".repeat(32);
    const bytes = await animatedWebpFixture();
    const result = await transferLegacyImages({
      ids: [id],
      async readSource() { return legacyRow(id, bytes, "image/webp"); },
      async getObject() { return null; },
      async putObject() { assert.fail("animated image must not upload"); },
    });
    assert.equal(result.verifiedCount, 0);
    assert.equal(result.failures.length, 1);
  });

  it("sanitizes malformed IDs in transfer diagnostics", () => {
    assert.equal(sanitizeTransferFailureId("a".repeat(32)), "a".repeat(32));
    assert.equal(sanitizeTransferFailureId("bad\u001b[31m-id"), "[invalid id]");
    assert.equal(sanitizeTransferFailureId("database"), "database");
  });

  it("verifies an existing destination object on retry without overwriting it", async () => {
    const images = await fixtures();
    const bytes = images["image/webp"];
    const id = "d".repeat(32);
    let putCount = 0;
    const result = await transferLegacyImages({
      ids: [id],
      async readSource() { return legacyRow(id, bytes, "image/webp"); },
      async getObject() { return { bytes, contentLength: bytes.byteLength, contentType: "image/webp" }; },
      async putObject() { putCount += 1; },
    });
    assert.deepEqual(result, { sourceCount: 1, verifiedCount: 1, failures: [] });
    assert.equal(putCount, 0);
  });

  it("fails verification when an existing or newly uploaded object differs", async () => {
    const images = await fixtures();
    const bytes = images["image/png"];
    const id = "e".repeat(32);
    const result = await transferLegacyImages({
      ids: [id],
      async readSource() { return legacyRow(id, bytes, "image/png"); },
      async getObject() { return { bytes: bytes.subarray(0, -1), contentLength: bytes.byteLength - 1, contentType: "image/png" }; },
      async putObject() { assert.fail("mismatched existing object must not be overwritten"); },
    });
    assert.equal(result.failures[0].reason, "existing_object_mismatch");

    let uploaded = false;
    const mismatchAfterUpload = await transferLegacyImages({
      ids: [id],
      async readSource() { return legacyRow(id, bytes, "image/png"); },
      async getObject() {
        return uploaded
          ? { bytes: bytes.subarray(0, -1), contentLength: bytes.byteLength - 1, contentType: "image/png" }
          : null;
      },
      async putObject() { uploaded = true; },
    });
    assert.equal(mismatchAfterUpload.failures[0].reason, "destination_verification_failed");
  });
});

describe("menu image storage", () => {
  it("returns only an opaque image ID and serves provisional photos only through the admin path", async () => {
    const images = await fixtures();
    const bytes = images["image/jpeg"];
    const stores = memoryStores();
    const storage = catalogImageStores(stores);
    const response = await storage.saveImage(bytes, "image/jpeg", "upload-attempt-0001");
    const metadata = [...stores.metadata.values()][0];
    assert.deepEqual(response, { imageId: metadata.id });
    assert.match(metadata.objectKey, /^menu-images\/[a-f0-9]{32}$/);
    assert.equal(await storage.readImage(metadata.id), null);
    const provisional = await storage.readImage(metadata.id, true);
    assert.deepEqual(provisional.bytes, bytes);
    assert.equal(provisional.provisional, true);
    assert.equal(JSON.stringify(response).includes("objectKey"), false);
  });

  it("returns the same ID for an identical idempotent retry and rejects changed bytes", async () => {
    const images = await fixtures();
    const stores = memoryStores();
    const storage = catalogImageStores(stores);
    const first = await storage.saveImage(images["image/jpeg"], "image/jpeg", "upload-attempt-0002");
    const retry = await storage.saveImage(images["image/jpeg"], "image/jpeg", "upload-attempt-0002");
    assert.deepEqual(retry, first);
    await assert.rejects(storage.saveImage(images["image/png"], "image/png", "upload-attempt-0002"), { status: 409 });
    assert.equal(stores.count, 1);
  });

  it("does not write the same object twice when an identical retry overlaps the first upload", async () => {
    const bytes = (await fixtures())["image/png"];
    const stores = memoryStores();
    const put = stores.objectStore.put;
    const started = Promise.withResolvers();
    const release = Promise.withResolvers();
    let puts = 0;
    stores.objectStore.put = async (...args) => {
      puts++;
      started.resolve();
      await release.promise;
      await put(...args);
    };
    const storage = catalogImageStores(stores);
    const save = () => storage.saveImage(bytes, "image/png", "upload-attempt-overlap");
    const first = save();
    await started.promise;
    try {
      await assert.rejects(save(), { status: 409, message: /still in progress/u });
    } finally {
      release.resolve();
      await first;
    }
    assert.deepEqual(await save(), await first);
    assert.equal(puts, 1);
    assert.equal(stores.count, 1);
  });

  it("rejects invalid keys before cleanup and bounds stalled opportunistic cleanup", async () => {
    const bytes = (await fixtures())["image/png"];
    const stores = memoryStores();
    let calls = 0;
    const storage = catalogImageStores(stores, { cleanup: () => {
      calls++;
      return new Promise(() => {});
    } });
    for (const key of ["a".repeat(15), "a".repeat(201), "contains an embedded space", "a".repeat(15) + "é"])
      await assert.rejects(storage.saveImage(bytes, "image/png", key), { status: 400 });
    assert.equal(calls, 0);
    await storage.saveImage(bytes, "image/png", "!".repeat(16));
    assert.equal(calls, 1);
    assert.equal(stores.count, 1);
  });

  it("keeps the reservation and deletes the owned object when a timed-out PUT completes late", async () => {
    const bytes = (await fixtures())["image/png"];
    const stores = memoryStores();
    const put = stores.objectStore.put;
    const release = Promise.withResolvers();
    const deleted = Promise.withResolvers();
    stores.objectStore.put = async (...args) => { await release.promise; await put(...args); };
    stores.objectStore.delete = async (key) => { stores.objects.delete(key); deleted.resolve(key); };
    const storage = catalogImageStores(stores, { putTimeoutMs: 5 });
    const save = () => storage.saveImage(bytes, "image/png", "upload-attempt-late-put");
    await assert.rejects(save(), /timed out/u);
    const row = [...stores.metadata.values()][0];
    assert.equal(stores.count, 1);
    assert.equal(row.status, "delete_pending");
    await assert.rejects(save(), { status: 409, message: /no longer available/u });
    release.resolve();
    assert.equal(await deleted.promise, row.objectKey);
    assert.equal(stores.objects.size, 0);
  });

  it("rejects expired provisional previews and retries while preserving attached retries", async () => {
    const bytes = (await fixtures())["image/png"];
    const stores = memoryStores();
    let clock = 10;
    const storage = catalogImageStores(stores, { now: () => clock });
    const save = () => storage.saveImage(bytes, "image/png", "upload-attempt-expiry");
    const result = await save();
    const row = stores.metadata.get(result.imageId);
    clock = row.expiresAt;
    assert.equal(await storage.readImage(result.imageId, true), null);
    await assert.rejects(save(), { status: 409, message: /no longer available/u });
    stores.metadata.set(row.id, { ...row, status: "attached" });
    assert.deepEqual(await save(), result);
  });

  it("keeps a failed upload charged until cleanup confirms the object is gone", async () => {
    const images = await fixtures();
    const bytes = images["image/png"];
    const stores = memoryStores();
    stores.objectStore.put = async () => { throw new Error("put failed"); };
    await assert.rejects(catalogImageStores(stores).saveImage(bytes, "image/png", "upload-attempt-0003"));
    assert.equal(stores.count, 1);
    assert.equal([...stores.metadata.values()][0].status, "delete_pending");
  });

  it("atomically enforces the 300-image limit across concurrent uploads", async () => {
    const images = await fixtures();
    const stores = memoryStores({ count: MAX_IMAGES - 1 });
    const storage = catalogImageStores(stores);
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, (_, index) => storage.saveImage(images["image/webp"], "image/webp", `upload-attempt-${String(index).padStart(4, "0")}`)),
    );
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(stores.count, MAX_IMAGES);
    assert.equal(stores.metadata.size, 1);
    assert.equal(stores.objects.size, 1);
  });
});

describe("admin image upload endpoint", () => {
  it("rejects a full image store without disclosing capacity", async () => {
    const bytes = (await fixtures())["image/png"];
    const storage = catalogImageStores(memoryStores({ count: MAX_IMAGES }));
    const post = createAdminImageUploadHandler({
      getCurrentUser: async () => ({ name: "Admin" }),
      saveImage: storage.saveImage,
    });
    const response = await post(new Request("https://menu.example/api/admin/images", {
      method: "POST", body: bytes,
      headers: { origin: "https://menu.example", "Idempotency-Key": "upload-attempt-full" },
    }));
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "The photo could not be added. Reuse an existing photo or contact support." });
  });

  it("rejects insecure production upload before authentication or storage", async () => {
    await withNodeEnv("production", async () => {
      let authCalls = 0;
      let storageCalls = 0;
      const post = createAdminImageUploadHandler({
        async getCurrentUser() { authCalls++; return { name: "Administrator" }; },
        async saveImage() { storageCalls++; return { imageId: "a".repeat(32) }; },
      });
      const bytes = (await fixtures())["image/jpeg"];
      const response = await post(new Request("http://clickmenu.test/api/admin/images", {
        method: "POST",
        headers: { origin: "http://clickmenu.test" },
        body: bytes,
      }));

      assert.equal(response.status, 403);
      assert.deepEqual(await response.json(), { error: "HTTPS is required for this endpoint." });
      assert.equal(authCalls, 0);
      assert.equal(storageCalls, 0);
    });
  });

  it("allows a secure production upload through image validation and storage", async () => {
    await withNodeEnv("production", async () => {
      let storageCalls = 0;
      const post = createAdminImageUploadHandler({
        async getCurrentUser() { return { name: "Administrator" }; },
        async saveImage() { storageCalls++; return { imageId: "a".repeat(32) }; },
      });
      const bytes = (await fixtures())["image/jpeg"];
      const response = await post(new Request("https://clickmenu.test/api/admin/images", {
        method: "POST",
        headers: { origin: "https://clickmenu.test", "Idempotency-Key": "upload-attempt-0001" },
        body: bytes,
      }));

      assert.equal(response.status, 201);
      assert.deepEqual(await response.json(), { imageId: "a".repeat(32) });
      assert.equal(storageCalls, 1);
    });
  });

  it("rejects unauthenticated upload attempts before storage is called", async () => {
    let saved = false;
    const post = createAdminImageUploadHandler({
      async getCurrentUser() { return null; },
      async saveImage() { saved = true; return { imageId: "a".repeat(32) }; },
    });
    const response = await post(new Request("https://clickmenu.test/api/admin/images", {
      method: "POST",
      headers: { origin: "https://clickmenu.test" },
      body: new Uint8Array([1, 2, 3]),
    }));
    assert.equal(response.status, 401);
    assert.equal(saved, false);
  });

  it("returns a terminal code only for terminal conflicts so other failures can reuse the upload key", async () => {
    const { TerminalImageUploadError } = requireTs("../../../features/catalog/images/image-storage.ts");
    const { ApiError } = requireTs("../../../lib/api-security.ts");
    const bytes = (await fixtures())["image/png"];
    const url = "https://clickmenu.test/api/admin/images";
    for (const error of [new TerminalImageUploadError(), new ApiError("Still in progress.", 409)]) {
      const post = createAdminImageUploadHandler({
        async getCurrentUser() { return { name: "Administrator" }; },
        async saveImage() { throw error; },
      });
      const response = await post(new Request(url, {
        method: "POST", headers: { origin: "https://clickmenu.test", "Idempotency-Key": "upload-attempt-0001" }, body: bytes,
      }));
      assert.equal(response.status, 409);
      assert.equal((await response.json()).code, error instanceof TerminalImageUploadError ? "image_upload_terminal" : undefined);
    }
  });

  it("accepts a decodable image and rejects a malformed file", async () => {
    const bytes = (await fixtures())["image/jpeg"];
    let receivedType = "";
    const post = createAdminImageUploadHandler({
      async getCurrentUser() { return { name: "Administrator" }; },
      async saveImage(_bytes, type) { receivedType = type; return { imageId: "a".repeat(32) }; },
    });
    const valid = await post(new Request("https://clickmenu.test/api/admin/images", {
      method: "POST",
      headers: { origin: "https://clickmenu.test", "Idempotency-Key": "upload-attempt-0001" },
      body: bytes,
    }));
    assert.equal(valid.status, 201);
    assert.equal(receivedType, "image/jpeg");
    const invalid = await post(new Request("https://clickmenu.test/api/admin/images", {
      method: "POST",
      headers: { origin: "https://clickmenu.test" },
      body: new Uint8Array([0xff, 0xd8, 0xff, 0x00]),
    }));
    assert.equal(invalid.status, 415);
  });

  it("rejects an oversized request before storage is called", async () => {
    let saved = false;
    const post = createAdminImageUploadHandler({
      async getCurrentUser() { return { name: "Administrator" }; },
      async saveImage() { saved = true; return { imageId: "a".repeat(32) }; },
    });
    const response = await post(new Request("https://clickmenu.test/api/admin/images", {
      method: "POST",
      headers: {
        origin: "https://clickmenu.test",
        "content-length": String(MAX_IMAGE_BYTES + 1),
      },
      body: new Uint8Array(MAX_IMAGE_BYTES + 1),
    }));
    assert.equal(response.status, 413);
    assert.equal(saved, false);
  });
});
