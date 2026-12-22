import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import "../../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
import { createTestCatalog } from "../../support/catalog-fixture.mjs";
const {
  CatalogValidationError,
  upgradeStoredCatalog,
  validateCatalog,
} = requireTs("../../../features/catalog/catalog-validation.ts");
const { reconcileCatalogSave } = requireTs("../../../features/admin/reconcileCatalogSave.ts");
const { createCatalogOperations } = requireTs("../../../features/catalog/catalog-operations.ts");
const { createEmptyCatalog } = requireTs("../../../features/catalog/menu-data.ts");
const { createPublicCatalogHandler } = requireTs("../../../features/catalog/public-catalog.ts");

describe("admin catalog", () => {
  for (const missing of [["tags"], ["options"], ["tags", "options"]]) {
    it(`reads a stored dish missing ${missing.join(" and ")} without writing the row`, async () => {
      const catalog = createTestCatalog();
      catalog.items[0].tags = ["seasonal", "special"];
      const expected = structuredClone(catalog);
      for (const field of missing) {
        delete catalog.items[0][field];
        expected.items[0][field] = [];
      }
      const row = Object.freeze({
        payload: JSON.stringify(catalog), revision: 7, priceReviewedRevision: 7, priceReviewedAt: 1234,
      });
      const store = createCatalogOperations({ async read() { return row; } });
      assert.deepEqual(await store.read(), { ...expected, revision: 7 });
      assert.deepEqual(await store.readReviewState(), { revision: 7, reviewedRevision: 7, reviewedAt: 1234 });
    });
  }

  for (const field of ["tags", "options"]) {
    it(`rejects malformed stored ${field} and requires ${field} on new saves`, async () => {
      const catalog = createTestCatalog();
      const store = createCatalogOperations({
        async read() { return { payload: JSON.stringify(catalog), revision: 1 }; },
      });
      for (const malformed of [null, "text", {}, [42]]) {
        catalog.items[0][field] = malformed;
        await assert.rejects(store.read(), { status: 422 });
      }
      delete catalog.items[0][field];
      await assert.rejects(store.save(catalog), CatalogValidationError);
    });
  }

  it("validates a singleton catalog and strips legacy tenant-slug data", () => {
    const catalog = createTestCatalog();
    const withLegacySlug = { ...catalog, settings: { ...catalog.settings, slug: "another-restaurant" } };
    const validated = validateCatalog(withLegacySlug);
    assert.equal(validated.settings.name, catalog.settings.name);
    assert.equal(Object.hasOwn(validated.settings, "slug"), false);
  });

  it("requires the explicit image union and preserves uploaded references", () => {
    const catalog = createTestCatalog();
    delete catalog.items[0].image;
    assert.throws(() => validateCatalog(catalog), /Image must be null or an explicit image reference/u);
    const explicit = createTestCatalog();
    explicit.items[0].image = { kind: "uploaded", imageId: "a".repeat(32) };
    assert.deepEqual(validateCatalog(explicit).items[0].image, explicit.items[0].image);
  });

  it("validates uploaded/external image variants and never infers ownership from legacy URLs", () => {
    const catalog = createTestCatalog();
    catalog.items[0].image = { kind: "uploaded", imageId: "a".repeat(32) };
    catalog.items[1].image = { kind: "uploaded", imageId: "a".repeat(32) };
    assert.equal(validateCatalog(catalog).items[1].image.imageId, "a".repeat(32));
    catalog.items[0].image = { kind: "external", url: "https://images.example/photo.jpg" };
    assert.equal(validateCatalog(catalog).items[0].image.kind, "external");
    for (const invalid of [
      { kind: "uploaded", imageId: "bad" },
      { kind: "external", url: "http://images.example/photo.jpg" },
      { kind: "uploaded", imageId: "a".repeat(32), objectKey: "menu-images/secret" },
    ]) {
      const draft = createTestCatalog();
      draft.items[0].image = invalid;
      assert.throws(() => validateCatalog(draft), CatalogValidationError);
    }
    const legacy = createTestCatalog();
    legacy.items[0].image = "https://images.example/photo.jpg";
    assert.throws(() => upgradeStoredCatalog(legacy), /Legacy image URL found/u);
  });

  it("rejects application-owned image routes submitted as external HTTPS URLs", () => {
    const previous = process.env.SITE_URL;
    process.env.SITE_URL = "https://clickmenu.example";
    try {
      const catalog = createTestCatalog();
      catalog.items[0].image = { kind: "external", url: "https://clickmenu.example/api/images/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" };
      assert.throws(() => validateCatalog(catalog), /Use the uploaded photo reference/u);
      catalog.items[0].image = { kind: "external", url: "https://clickmenu.example/%61pi/images/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" };
      assert.throws(() => validateCatalog(catalog), /Use the uploaded photo reference/u);
    } finally {
      if (previous === undefined) delete process.env.SITE_URL;
      else process.env.SITE_URL = previous;
    }
  });

  it("rejects invalid catalog fields", () => {
    const catalog = createTestCatalog();
    assert.throws(
      () => validateCatalog({ ...catalog, settings: { ...catalog.settings, name: "" } }),
      CatalogValidationError,
    );
  });

  it("accepts only distinct dietary flags and keeps tags independent", () => {
    const catalog = createTestCatalog();
    catalog.items[0].dietaryFlags = ["spicy", "vegetarian", "gluten_free", "vegan"];
    catalog.items[0].tags = ["vegetarian", "végétarien", "نباتي", "popular"];
    const validated = validateCatalog(catalog);
    assert.deepEqual(validated.items[0].dietaryFlags, ["vegetarian", "vegan", "gluten_free", "spicy"]);
    assert.deepEqual(validated.items[0].tags, catalog.items[0].tags);
    assert.throws(() => validateCatalog({ ...catalog, items: [{ ...catalog.items[0], dietaryFlags: ["pescatarian"] }] }), /valid dietary flags/u);
    assert.throws(() => validateCatalog({ ...catalog, items: [{ ...catalog.items[0], dietaryFlags: ["vegan", "vegan"] }] }), /valid dietary flags/u);
  });

  it("structurally defaults missing stored dietary flags without inferring from tags", () => {
    const catalog = createTestCatalog();
    delete catalog.items[0].dietaryFlags;
    catalog.items[0].tags = ["vegetarian", "vegan"];
    const upgraded = upgradeStoredCatalog(catalog);
    assert.deepEqual(upgraded.items[0].dietaryFlags, []);
    assert.deepEqual(validateCatalog(upgraded).items[0].dietaryFlags, []);
  });

  it("rejects localized strings containing lone high or low surrogates", () => {
    for (const malformed of ["\uD800", "\uDC00"]) {
      const catalog = createTestCatalog();
      catalog.items[0].name.en = malformed;
      assert.throws(
        () => validateCatalog(catalog),
        (error) => {
          assert.ok(error instanceof CatalogValidationError);
          assert.match(error.message, /Item name \(English\).*0–100 characters\./u);
          return true;
        },
      );
    }
  });

  it("accepts valid surrogate pairs and accented French and Arabic text at the character limit", () => {
    const catalog = createTestCatalog();
    catalog.items[0].name = {
      en: "😀".repeat(50),
      fr: "é".repeat(100),
      ar: "ع".repeat(100),
    };

    const validated = validateCatalog(catalog);

    assert.equal(validated.items[0].name.en.length, 100);
    assert.equal(validated.items[0].name.fr.length, 100);
    assert.equal(validated.items[0].name.ar.length, 100);
  });

  it("rejects lone surrogates in every accepted catalog string field", () => {
    const malformed = "\uD800";
    const mutations = [
      (catalog) => { catalog.settings.name = malformed; },
      (catalog) => { catalog.settings.tagline = malformed; },
      (catalog) => { catalog.settings.description = malformed; },
      (catalog) => { catalog.settings.address = malformed; },
      (catalog) => { catalog.settings.hours = malformed; },
      (catalog) => { catalog.settings.publicUrl = malformed; },
      (catalog) => { catalog.settings.slug = malformed; },
      (catalog) => { catalog.categories[0].id = malformed; },
      (catalog) => { catalog.categories[0].name.en = malformed; },
      (catalog) => { catalog.categories[0].name.fr = malformed; },
      (catalog) => { catalog.categories[0].name.ar = malformed; },
      (catalog) => { catalog.items[0].id = malformed; },
      (catalog) => { catalog.items[0].category = malformed; },
      (catalog) => { catalog.items[0].name.en = malformed; },
      (catalog) => { catalog.items[0].name.fr = malformed; },
      (catalog) => { catalog.items[0].name.ar = malformed; },
      (catalog) => { catalog.items[0].description.en = malformed; },
      (catalog) => { catalog.items[0].description.fr = malformed; },
      (catalog) => { catalog.items[0].description.ar = malformed; },
      (catalog) => { catalog.items[0].image = malformed; },
      (catalog) => { catalog.items[0].tags = [malformed]; },
      (catalog) => { catalog.items[0].options[0].id = malformed; },
      (catalog) => { catalog.items[0].options[0].label.en = malformed; },
      (catalog) => { catalog.items[0].options[0].label.fr = malformed; },
      (catalog) => { catalog.items[0].options[0].label.ar = malformed; },
    ];

    for (const mutate of mutations) {
      const catalog = createTestCatalog();
      mutate(catalog);
      assert.throws(() => validateCatalog(catalog), CatalogValidationError);
    }
  });

  it("rejects a fully adversarial catalog whose accepted strings are all lone surrogates", () => {
    const catalog = createTestCatalog();
    const malformed = "\uD800";
    for (const key of Object.keys(catalog.settings)) catalog.settings[key] = malformed;
    catalog.settings.slug = malformed;
    for (const category of catalog.categories) {
      category.id = malformed;
      for (const language of ["en", "fr", "ar"]) category.name[language] = malformed;
    }
    for (const item of catalog.items) {
      item.id = malformed;
      item.category = malformed;
      for (const language of ["en", "fr", "ar"]) {
        item.name[language] = malformed;
        item.description[language] = malformed;
      }
      item.image = malformed;
      item.tags = [malformed];
      item.dietaryFlags = [malformed];
      for (const option of item.options) {
        option.id = malformed;
        for (const language of ["en", "fr", "ar"]) option.label[language] = malformed;
      }
    }

    assert.throws(() => validateCatalog(catalog), CatalogValidationError);
  });

  it("rejects ill-formed strings in each discovered catalog field", async (t) => {
    const baseline = createTestCatalog();
    baseline.settings.slug = "legacy-restaurant";
    baseline.settings.publicUrl = "https://restaurant.example/menu";
    baseline.categories[0].name.en = "Main courses";
    baseline.items[0].description = {
      en: "Freshly prepared dish",
      fr: "Plat préparé frais",
      ar: "طبق طازج التحضير",
    };
    baseline.items[0].image = { kind: "external", url: "https://images.example/dish.jpg" };
    baseline.items[0].tags = ["vegetarian", "popular"];
    baseline.items[0].dietaryFlags = ["vegetarian", "spicy"];

    const expected = structuredClone(baseline);
    delete expected.settings.slug;
    assert.deepEqual(validateCatalog(baseline), expected);

    const paths = [];
    const visitStrings = (value, path = []) => {
      if (typeof value === "string") {
        paths.push(path);
      } else if (Array.isArray(value)) {
        value.forEach((entry, index) => visitStrings(entry, [...path, index]));
      } else if (value && typeof value === "object") {
        for (const [key, entry] of Object.entries(value))
          visitStrings(entry, [...path, key]);
      }
    };
    const formatPath = (path) => path.reduce((result, part) =>
      typeof part === "number" ? `${result}[${part}]` : result ? `${result}.${part}` : part, "");
    const readPath = (value, path) => path.reduce((entry, part) => entry[part], value);
    const writePath = (value, path, replacement) => {
      const parent = path.slice(0, -1).reduce((entry, part) => entry[part], value);
      parent[path.at(-1)] = replacement;
    };
    visitStrings(baseline);

    // This test must fail if a catalog string field is validated without the well-formedness guard.
    for (const path of paths) {
      const name = formatPath(path);
      await t.test(name, () => {
        const catalog = structuredClone(baseline);
        const original = readPath(catalog, path);
        const malformed = `${original.slice(0, 1)}\uD800${original.slice(1)}`;
        writePath(catalog, path, malformed);

        assert.throws(
          () => validateCatalog(catalog),
          (error) => {
            assert.ok(error instanceof CatalogValidationError);
            assert.match(error.message, /must contain (?:0|1)–\d+ characters\.|must contain well-formed text\./u);
            return true;
          },
        );
      });
    }
  });

  it("uses the server snapshot when the draft did not change during save", () => {
    const submitted = createTestCatalog();
    const saved = { ...structuredClone(submitted), revision: 1 };

    assert.deepEqual(reconcileCatalogSave(structuredClone(submitted), submitted, saved), saved);
  });

  it("preserves edits made during save while adopting the returned revision", () => {
    const submitted = createTestCatalog();
    const current = structuredClone(submitted);
    current.settings.tagline = "Edited while save was pending";
    const saved = { ...structuredClone(submitted), revision: 4 };
    const reconciled = reconcileCatalogSave(current, submitted, saved);

    assert.equal(reconciled.settings.tagline, "Edited while save was pending");
    assert.equal(reconciled.revision, 4);
    assert.notDeepEqual(reconciled, saved);
  });

  it("adopts only the submitted photo while preserving newer dish edits and photo replacements", () => {
    const submitted = createTestCatalog();
    const dishId = submitted.items[0].id;
    const saved = structuredClone(submitted);
    saved.revision += 1;
    saved.items[0].image = { kind: "uploaded", imageId: "a".repeat(32) };
    const current = structuredClone(submitted);
    current.items[0].name.en = "Edited during save";
    const photos = new Map([[dishId, {}]]);
    const accepted = reconcileCatalogSave(current, submitted, saved, photos);
    assert.deepEqual(accepted.items[0].image, saved.items[0].image);
    assert.equal(accepted.items[0].name.en, "Edited during save");
    const replaced = reconcileCatalogSave(current, submitted, saved, photos, new Set());
    assert.deepEqual(replaced.items[0].image, current.items[0].image);
    assert.equal(replaced.revision, saved.revision);
  });

  it("creates and retrieves one catalog through the singleton persistence adapter", async () => {
    let row = null;
    const store = createCatalogOperations({
      async read() { return row; },
      async create(payload, revision) {
        if (row) return false;
        row = { payload, revision };
        return true;
      },
      async update(expectedRevision, payload, revision) {
        if (!row || row.revision !== expectedRevision) return false;
        row = { payload, revision };
        return true;
      },
    });
    const initial = createEmptyCatalog();
    const submitted = { ...initial, revision: 0, categories: [{
      id: "main",
      name: { en: "Main", fr: "Principal", ar: "رئيسي" },
    }], items: [{
      id: "dish",
      category: "main",
      name: { en: "Dish", fr: "Plat", ar: "طبق" },
      description: { en: "", fr: "", ar: "" },
      price: 1000,
      image: null,
      tags: [],
      dietaryFlags: [],
      available: true,
      options: [],
    }] };
    const saved = await store.save(submitted);
    assert.equal(saved.revision, 1);
    assert.equal(saved.items[0].image, null);
    assert.equal(JSON.parse(row.payload).items[0].image, null);
    assert.deepEqual(await store.read(), saved);
  });

  it("returns null image data without substituting a placeholder URL", async () => {
    const catalog = createTestCatalog();
    const get = createPublicCatalogHandler(async () => catalog);
    const response = await get(new Request("https://clickmenu.test/api/catalog"));
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.items[0].image, null);
    assert.doesNotMatch(JSON.stringify(body), /\/images\/(?:toast|test|burger|food)/iu);
  });

  it("uses null for newly created dishes and a UI-only neutral placeholder", () => {
    const newDishSource = readFileSync(new URL("../../../components/admin/menu/AdminMenuPage.tsx", import.meta.url), "utf8");
    const adminListSource = readFileSync(new URL("../../../components/admin/menu/MenuItemList.tsx", import.meta.url), "utf8");
    const adminEditorSource = readFileSync(new URL("../../../components/admin/menu/MenuItemEditor.tsx", import.meta.url), "utf8");
    const placeholderSource = readFileSync(new URL("../../../components/customer/shared/DishPhoto.tsx", import.meta.url), "utf8");
    const photoFieldSource = readFileSync(new URL("../../../components/admin/menu/PhotoField.tsx", import.meta.url), "utf8");
    assert.match(newDishSource, /image: null/u);
    assert.match(adminListSource, /<DishPhoto[\s\S]*?src=\{item\.image\}/u);
    assert.match(adminEditorSource, /<AdminDishPhoto[\s\S]*?src=\{item\.image\}/u);
    assert.match(placeholderSource, /if \(!src \|\| failed\)/u);
    assert.doesNotMatch(placeholderSource, /src\s*=\s*["'][^"']+\.jpg/u);
    assert.match(photoFieldSource, /onChange\(null\)/u);
    const render = spawnSync(process.execPath, ["-e", `
      const fs = require("node:fs");
      const ts = require("typescript");
      const transpileTypeScript = (module, filename) => {
        const source = fs.readFileSync(filename, "utf8");
        const { outputText } = ts.transpileModule(source, {
          compilerOptions: { esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
          fileName: filename,
        });
        module._compile(outputText, filename);
      };
      require.extensions[".tsx"] = transpileTypeScript;
      require.extensions[".ts"] = transpileTypeScript;
      const React = require("react");
      const { renderToStaticMarkup } = require("react-dom/server");
      const DishPhoto = require("./components/customer/shared/DishPhoto.tsx").default;
      process.stdout.write(renderToStaticMarkup(React.createElement(DishPhoto, { src: null, alt: "Image-less dish" })));
    `], { cwd: process.cwd(), encoding: "utf8" });
    assert.equal(render.status, 0, render.stderr);
    const markup = render.stdout;
    assert.match(markup, /<div class="[^"]+" role="img"/u);
    assert.match(markup, /aria-label="Image-less dish"/u);
    assert.doesNotMatch(markup, /<img\b|\/images\//u);
  });

  it("preserves existing uploaded image references when replacing or removing a dish image", async () => {
    const uploadedObjects = new Map([
      ["11111111111111111111111111111111", Buffer.from("old")],
      ["22222222222222222222222222222222", Buffer.from("new")],
    ]);
    let row = null;
    const store = createCatalogOperations({
      async read() { return row; },
      async create(payload, revision) { row = { payload, revision }; return true; },
      async update(expectedRevision, payload, revision) {
        if (!row || row.revision !== expectedRevision) return false;
        row = { payload, revision };
        return true;
      },
    });
    const draft = createTestCatalog();
    draft.revision = 0;
    draft.items[0].image = { kind: "uploaded", imageId: [...uploadedObjects.keys()][0] };
    const withOldImage = await store.save(draft);
    const replaced = await store.save({
      ...withOldImage,
      items: withOldImage.items.map((item, index) => index === 0
        ? { ...item, image: { kind: "uploaded", imageId: [...uploadedObjects.keys()][1] } }
        : item),
    });
    assert.deepEqual(replaced.items[0].image, { kind: "uploaded", imageId: [...uploadedObjects.keys()][1] });
    const removed = await store.save({
      ...replaced,
      items: replaced.items.map((item, index) => index === 0 ? { ...item, image: null } : item),
    });
    assert.equal(removed.items[0].image, null);
    assert.equal(uploadedObjects.size, 2);
    assert.deepEqual([...uploadedObjects.values()], [Buffer.from("old"), Buffer.from("new")]);
  });

  it("rejects a stale catalog revision with the conflict response", async () => {
    const store = createCatalogOperations({
      async read() { return null; },
      async create() { return false; },
      async update() { return false; },
    });
    const catalog = createTestCatalog();
    catalog.revision = 1;
    await assert.rejects(store.save(catalog), { status: 409 });
  });

  it("serves a blank currency-free catalog before setup and never substitutes demo data", async () => {
    let reads = 0;
    const catalog = createPublicCatalogHandler(async () => {
      reads += 1;
      return null;
    });
    const responses = await Promise.all([
      catalog(new Request("https://clickmenu.test/api/catalog")),
      catalog(new Request("https://clickmenu.test/api/catalog?shop=another-name")),
    ]);
    assert.deepEqual(responses.map((response) => response.status), [200, 200]);
    assert.equal(reads, 2);
    for (const response of responses) {
      const body = await response.json();
      assert.equal(body.settings.name, "ClickMenu");
      assert.equal(Object.hasOwn(body.settings, "currency"), false);
      assert.deepEqual(body.categories, []);
      assert.deepEqual(body.items, []);
    }
  });
});
