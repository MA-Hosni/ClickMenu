import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { formatElapsed } = createRequire(import.meta.url)("../../../features/admin/i18n/elapsed.ts");

test("elapsed service time floors minutes, clamps skew and keeps total hours", () => {
  for (const language of ["en", "fr"]) {
    for (const [minutes, expected] of [
      [-1, "0 min"], [0, "0 min"], [59, "59 min"], [60, "1h"], [64, "1h4min"],
      [123, "2h3min"], [191, "3h11min"], [1501, "25h1min"],
    ]) assert.equal(formatElapsed(minutes * 60_000 + 59_999, language), expected);
  }
});

test("Arabic elapsed labels use localized units", () => {
  assert.equal(formatElapsed(59 * 60_000, "ar"), "59 د");
  assert.equal(formatElapsed(60 * 60_000, "ar"), "1س");
  assert.equal(formatElapsed(64 * 60_000, "ar"), "1 س 4 د");
});
