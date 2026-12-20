import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import "../../support/register-types.mjs";
import { createTestCatalog } from "../../support/catalog-fixture.mjs";

const requireTs = createRequire(import.meta.url);
const { createAdminCatalogPutHandler } = requireTs(
  "../../../features/catalog/admin-catalog-handlers.ts",
);
const { CatalogValidationError, validateCatalog } = requireTs(
  "../../../features/catalog/catalog-validation.ts",
);

const BODY_LIMIT_BYTES = 2_600_000;
const MAXIMUM_WELL_FORMED_BYTES = 2_256_810;
const REVIEWED_MID_RANGE_BYTES = 264_663;
const ORIGIN = "https://thehood.example";

function localized(maxCharacters, character = "一") {
  return {
    en: character.repeat(maxCharacters),
    fr: character.repeat(maxCharacters),
    ar: character.repeat(maxCharacters),
  };
}

function validUrl(maxCharacters, character = "一") {
  return `https://a/${character.repeat(maxCharacters - 10)}`;
}

function makeCatalog({
  itemCount,
  optionCount,
  character = "一",
  uploadedImages = true,
}) {
  return {
    settings: {
      name: character.repeat(100),
      tagline: character.repeat(150),
      description: character.repeat(1000),
      address: character.repeat(300),
      hours: character.repeat(300),
      publicUrl: validUrl(1200, character),
    },
    categories: Array.from({ length: 20 }, (_, index) => ({
      id: String(index).padStart(64, "0"),
      name: localized(60, character),
    })),
    items: Array.from({ length: itemCount }, (_, itemIndex) => ({
      id: String(itemIndex).padStart(64, "0"),
      category: "0".repeat(64),
      name: localized(100, character),
      description: localized(500, character),
      price: 1_000_000,
      image: uploadedImages ? { kind: "external", url: validUrl(1200, character) } : null,
      tags: Array.from({ length: 8 }, () => character.repeat(30)),
      dietaryFlags: [],
      available: true,
      options: Array.from({ length: optionCount }, (_, optionIndex) => ({
        id: String(optionIndex).padStart(64, "0"),
        label: localized(100, character),
        price: 1_000_000,
      })),
    })),
    revision: 2_000_000_000,
  };
}

function bodyAtByteLength(catalog, byteLength) {
  const body = JSON.stringify(catalog);
  const currentBytes = Buffer.byteLength(body, "utf8");
  assert.ok(currentBytes <= byteLength, `payload is already ${currentBytes} bytes`);
  return `${body}${" ".repeat(byteLength - currentBytes)}`;
}

function putRequest(body) {
  return new Request(`${ORIGIN}/api/admin/catalog`, {
    method: "PUT",
    headers: { origin: ORIGIN, "content-type": "application/json" },
    body,
  });
}

function createPutHandler(calls) {
  return createAdminCatalogPutHandler({
    async getCurrentUser() {
      calls.push("auth");
      return { name: "Admin" };
    },
    async readCatalog() { return { ...createTestCatalog(), revision: 2_000_000_000 }; },
    async saveCatalog(catalog) {
      calls.push(["save", catalog.items.length]);
      return createTestCatalog();
    },
  });
}

describe("admin catalog PUT body limit", () => {
  it("accepts the original validator-maximum payload made from three-byte BMP characters", async () => {
    const catalog = makeCatalog({ itemCount: 100, optionCount: 12 });
    const body = JSON.stringify(catalog);
    assert.equal(Buffer.byteLength(body, "utf8"), MAXIMUM_WELL_FORMED_BYTES);
    assert.equal(validateCatalog(JSON.parse(body)).items.length, 100);

    const calls = [];
    const response = await createPutHandler(calls)(putRequest(body));

    assert.equal(response.status, 200);
    assert.deepEqual(calls, ["auth", ["save", 100]]);
  });

  it("publishes all contacts with 100 fully populated dishes under the existing cap", async () => {
    const catalog = makeCatalog({ itemCount: 100, optionCount: 12 });
    for (const platform of ["facebook", "instagram", "tiktok"]) {
      const handle = platform === "tiktok" ? "@olive" : "olive";
      catalog.settings[platform] = (`https://${platform}.com/${handle}?ref=`).padEnd(1200, "一");
    }
    catalog.settings.phone = "+216 71 123 456";
    const body = JSON.stringify(catalog);
    assert.ok(Buffer.byteLength(body) < BODY_LIMIT_BYTES);
    const response = await createPutHandler([])(putRequest(body));
    assert.equal(response.status, 200);
  });

  it("rejects a catalog body exactly one byte above the limit with the existing 413 contract", async () => {
    const catalog = makeCatalog({ itemCount: 1, optionCount: 0, character: "a", uploadedImages: false });
    const body = bodyAtByteLength(catalog, BODY_LIMIT_BYTES + 1);
    assert.equal(Buffer.byteLength(body, "utf8"), BODY_LIMIT_BYTES + 1);

    const calls = [];
    const response = await createPutHandler(calls)(putRequest(body));

    assert.equal(response.status, 413);
    assert.deepEqual(await response.json(), { error: "This request is too large." });
    assert.deepEqual(calls, ["auth"]);
  });

  it("accepts the reviewed 40-item fully described payload at 264,663 bytes", async () => {
    const catalog = makeCatalog({
      itemCount: 40,
      optionCount: 9,
      character: "a",
      uploadedImages: false,
    });
    const body = bodyAtByteLength(catalog, REVIEWED_MID_RANGE_BYTES);

    const calls = [];
    const response = await createPutHandler(calls)(putRequest(body));

    assert.equal(Buffer.byteLength(body, "utf8"), REVIEWED_MID_RANGE_BYTES);
    assert.equal(response.status, 200);
    assert.deepEqual(calls, ["auth", ["save", 40]]);
  });

  it("rejects the prior maximum lone-surrogate payload at validation, not at the body limit", async () => {
    const surrogateCatalog = makeCatalog({
      itemCount: 100,
      optionCount: 12,
      character: "\uD800",
    });
    const surrogateBody = JSON.stringify(surrogateCatalog);
    assert.equal(Buffer.byteLength(surrogateBody, "utf8"), 4_325_730);
    assert.throws(
      () => validateCatalog(JSON.parse(surrogateBody)),
      (error) => {
        assert.ok(error instanceof CatalogValidationError);
        assert.match(error.message, /Category name \(English\) must contain 0–60 characters\./u);
        return true;
      },
    );

    const smallMalformedCatalog = createTestCatalog();
    smallMalformedCatalog.items[0].name.en = "\uD800".repeat(100);
    const body = JSON.stringify(smallMalformedCatalog);
    assert.ok(Buffer.byteLength(body, "utf8") < BODY_LIMIT_BYTES);
    const calls = [];
    const response = await createPutHandler(calls)(putRequest(body));

    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /Item name \(English\).*0–100 characters\./u);
    assert.deepEqual(calls, ["auth"]);
  });
});
