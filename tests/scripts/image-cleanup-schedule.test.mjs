import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("image cleanup has one static daily UTC GET schedule", () => {
  const config = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8"));
  assert.equal(Object.hasOwn(config, "crons"), false);
  assert.deepEqual(config.schedules, {
    "image-cleanup": { path: "/api/admin/images/cleanup", schedule: "0 0 * * *", timezone: "UTC", requestMethod: "GET" },
  });
});
