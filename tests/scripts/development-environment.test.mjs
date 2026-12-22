import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../../scripts/admin-password.mjs", import.meta.url));

test("development starts directly and the password CLI loads Next overrides before prompting", () => {
  const manifest = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url)));
  assert.equal(manifest.scripts.dev, "next dev");
  const cwd = mkdtempSync(join(tmpdir(), "clickmenu-cli-"));
  try {
    const run = (overrides = {}) => spawnSync(process.execPath, [script], {
      cwd, encoding: "utf8", timeout: 15000, stdio: ["ignore", "pipe", "pipe"],
      env: { SystemRoot: process.env.SystemRoot ?? "", ...overrides },
    }).stderr;
    assert.match(run(), /DATABASE_URL_POOLED is required/);
    writeFileSync(join(cwd, ".env"), "DATABASE_DRIVER=postgres\nDATABASE_URL_POOLED=postgresql://user:secret@remote.invalid/menu\n");
    writeFileSync(join(cwd, ".env.local"), "DATABASE_DRIVER=neon\n");
    const output = run();
    assert.match(output, /interactive terminal/);
    assert.doesNotMatch(output, /secret|remote.invalid/);
    assert.match(run({ DATABASE_DRIVER: "postgres" }), /not allowed/);
    writeFileSync(join(cwd, ".env.development.local"), "DATABASE_DRIVER=$DRIVER\nDRIVER=postgres\n");
    assert.match(run(), /not allowed/);
    assert.match(run({ NODE_ENV: "production" }), /interactive terminal/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
