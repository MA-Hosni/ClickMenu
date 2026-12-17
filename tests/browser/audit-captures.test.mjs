import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { capturePath, createCaptureDirectory } from "./audit-captures.mjs";

test("routine and check-only runs create no audit files", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "clickmenu-check-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const env of [{}, { CLICKMENU_G2: "check" }, { CLICKMENU_G3: "check" }, { CLICKMENU_G4: "check" }])
    assert.equal(await createCaptureDirectory(root, env), undefined);
  assert.deepEqual(await readdir(root), []);
});

test("each explicit audit keeps separate images outside temporary Playwright output and docs", async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), "clickmenu-capture-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const original = process.env.CLICKMENU_CAPTURE_DIR;
  t.after(() => {
    if (original === undefined) delete process.env.CLICKMENU_CAPTURE_DIR;
    else process.env.CLICKMENU_CAPTURE_DIR = original;
  });
  for (const [key, modes] of Object.entries({
    CLICKMENU_G1_AUDIT: ["1"],
    CLICKMENU_G2: ["before", "after", "matrix"],
    CLICKMENU_G3: ["journey", "display", "matrix"],
    CLICKMENU_G4: ["after"],
    CLICKMENU_G5: ["heading"],
  })) {
    for (const mode of modes) {
      const env = { [key]: mode };
      const first = await createCaptureDirectory(root, env);
      assert.equal(path.dirname(first), path.join(root, "audit-captures"));
      process.env.CLICKMENU_CAPTURE_DIR = first;
      assert.throws(() => capturePath("../escape"));
      const image = capturePath("chromium2");
      assert.equal(image, path.join(first, "chromium2.jpg"));
      await writeFile(image, "first run");
      const second = await createCaptureDirectory(root, env);
      assert.notEqual(first, second);
      assert.deepEqual(await readdir(second), []);
      assert.equal(await readFile(image, "utf8"), "first run");
    }
  }
});
