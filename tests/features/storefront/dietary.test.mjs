import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import "../../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
const { hasPlantBasedFlag, toggleDietaryFlag } = requireTs("../../../lib/dietary.ts");
const { copy } = requireTs("../../../features/storefront/i18n/copy.ts");
const { adminCopy } = requireTs("../../../features/admin/i18n/admin-copy.ts");
const flags = ["vegetarian", "vegan", "gluten_free", "spicy"];

function item(dietaryFlags, tags = []) {
  return { id: "item", dietaryFlags, tags };
}

describe("explicit dietary flags", () => {
  it("toggles one flag independently and preserves canonical order", () => {
    assert.deepEqual(toggleDietaryFlag(["vegan", "spicy"], "vegetarian", true), ["vegetarian", "vegan", "spicy"]);
    assert.deepEqual(toggleDietaryFlag(["vegetarian", "vegan", "spicy"], "vegan", false), ["vegetarian", "spicy"]);
  });

  it("matches vegetarian or vegan flags and ignores other flags and free-text tags", () => {
    const taggedOnly = item([], ["vegetarian", "végétarien", "نباتي"]);
    const veganOnly = item(["vegan"]);
    const vegetarian = item(["vegetarian"]);
    const vegetarianAndVegan = item(["vegetarian", "vegan"]);
    const glutenFreeOnly = item(["gluten_free"]);
    const spicyOnly = item(["spicy"]);
    const noFlags = item([]);
    assert.deepEqual(
      [taggedOnly, veganOnly, vegetarian, vegetarianAndVegan, glutenFreeOnly, spicyOnly, noFlags]
        .filter(hasPlantBasedFlag),
      [veganOnly, vegetarian, vegetarianAndVegan],
    );
  });

  it("provides translated dietary labels in all supported customer and admin languages", () => {
    for (const language of ["en", "fr", "ar"]) {
      for (const key of ["dietaryVegetarian", "dietaryVegan", "dietaryGlutenFree", "dietarySpicy", "dietaryInformation"]) {
        assert.ok(copy[language][key].trim(), `${language}.${key}`);
        assert.notEqual(copy[language][key], key, `${language}.${key} is translated`);
      }
      for (const key of ["dietaryVegetarian", "dietaryVegan", "dietaryGlutenFree", "dietarySpicy", "dietaryFlags", "close"]) {
        assert.ok(adminCopy[language][key].trim(), `${language}.${key}`);
        assert.notEqual(adminCopy[language][key], key, `${language}.${key} is translated`);
      }
      assert.equal(copy[language].close.trim(), language === "fr" ? "Fermer" : language === "ar" ? "إغلاق" : "Close");
    }
    assert.deepEqual(flags, ["vegetarian", "vegan", "gluten_free", "spicy"]);
  });
});
