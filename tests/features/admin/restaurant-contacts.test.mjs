import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import "../../support/register-types.mjs";

const { contactHref, validateCatalog, CatalogValidationError } =
  createRequire(import.meta.url)("../../../features/catalog/catalog-validation.ts");
const settings = { name: "Cafe", description: "", hours: "", tagline: "", address: "", publicUrl: "" };
const save = fields => validateCatalog({ settings: { ...settings, ...fields }, categories: [], items: [], revision: 0 }).settings;

test("optional contacts preserve existing catalogs and can be cleared", () => {
  assert.deepEqual(save({}), settings);
  const fields = { instagram: "https://instagram.com/cafe", facebook: "https://www.facebook.com/cafe",
    phone: "20 123 456", tiktok: "https://www.tiktok.com/@cafe" };
  assert.deepEqual(save(fields), { ...settings, ...fields });
  assert.deepEqual(save({ ...fields, phone: "   " }), save({ ...fields, phone: undefined }));
  assert.equal(contactHref("phone", fields.phone), "tel:+21620123456");
  assert.equal(contactHref("phone", "+33 6 12 34 56 78"), "tel:+33612345678");
});
test("invalid contact destinations are refused at publication and render", () => {
  for (const [key, value] of [
    ["phone", "00000000"], ["phone", "+216 123"], ["phone", "+0 12345678"], ["phone", "1234(5678"],
    ["facebook", "https://facebook.com/l.php?u=https://example.org"],
    ["facebook", "https://facebook.com/profile.php?id=1&id=2"],
    ["instagram", "https://instagram.com/p/post"], ["instagram", "https://@instagram.com/example"],
    ["tiktok", "https://tiktok.com/@user/video/123"], ["tiktok", "https://tiktok.com/share"],
    ["phone", "123"], ["phone", "tel:20123456"], ["phone", "20123456;ext=1"],
    ["facebook", "https://facebook.com.example.org/cafe"], ["instagram", "https://user@instagram.com/cafe"],
    ["instagram", "https://facebook.com/cafe"], ["tiktok", "javascript:alert(1)"],
    ["tiktok", "http://tiktok.com/@cafe"], ["facebook", "https://facebook.com:9000/cafe"],
  ]) {
    assert.equal(contactHref(key, value), null);
    assert.throws(() => save({ [key]: value }), CatalogValidationError);
  }
});

test("common profile variants and formatted phones emit direct destinations", () => {
  assert.equal(contactHref("phone", "+216 (71) 123-456"), "tel:+21671123456");
  assert.equal(contactHref("phone", "+1 (202) 555-0147"), "tel:+12025550147");
  assert.equal(contactHref("facebook", "https://m.facebook.com/profile.php?id=123&ref=test"), "https://m.facebook.com/profile.php?id=123");
  assert.equal(contactHref("facebook", "https://www.facebook.com/people/Cafe-Olive/123/"), "https://www.facebook.com/people/Cafe-Olive/123");
  assert.equal(contactHref("instagram", "https://www.instagram.com/cafe.olive_1/?igsh=test"), "https://www.instagram.com/cafe.olive_1");
  assert.equal(contactHref("tiktok", "https://tiktok.com/@cafe.olive?lang=fr"), "https://tiktok.com/@cafe.olive");
});
