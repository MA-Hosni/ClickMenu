import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../../scripts/verify-development-database.mjs", import.meta.url));
const local = "postgresql://localhost/dev";
const blocked = "postgresql://private-user:private-secret@private.invalid/dev";

function check(files, expected, overrides = {}) {
  const cwd = mkdtempSync(join(tmpdir(), "clickmenu-dev-env-"));
  try {
    for (const [file, value] of Object.entries(files))
      writeFileSync(join(cwd, file), "DATABASE_URL=" + value + "\n");
    // Like npm run dev, use a fresh process with no cached loader state or owner credentials.
    const result = spawnSync(process.execPath, [script], {
      cwd, encoding: "utf8", timeout: 10000,
      env: { SystemRoot: process.env.SystemRoot ?? "", DATABASE_DRIVER: "postgres", ...overrides },
    });
    assert.ifError(result.error);
    assert.ok(!/private|postgresql:/iu.test(result.stdout + result.stderr), "unexpected connection details");
    assert.equal(result.status, expected, Object.keys(files).join(", "));
    assert.match(expected ? result.stderr : result.stdout, expected ? /startup stopped/u : /target verified/u);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

test("development preflight ignores both production files and respects Next precedence", () => {
  const files = { ".env.production": local, ".env.production.local": local };
  check(files, 1);
  files[".env"] = blocked;
  check(files, 1);
  files[".env.development"] = local;
  check(files, 0);
  files[".env.local"] = blocked;
  check(files, 1);
  files[".env.development.local"] = local;
  check(files, 0, { NODE_ENV: "development" });
  check(files, 1, { DATABASE_URL: blocked });
  check({ ".env.development.local": blocked }, 0, { DATABASE_URL: local });
});

test("development expansion matches the Next CLI and incompatible modes fail closed", () => {
  const files = { ".env": "postgresql://localhost/$NODE_ENV" };
  check(files, 0, { CLICKMENU_DEV_DATABASE_ALLOWED_NAME: "development" });
  for (const NODE_ENV of ["test", "production", "staging"])
    check({ ".env": local }, 1, { NODE_ENV });
});

test("next dev sets NEXT_RUNTIME to nodejs before expanding database targets", () => {
  const files = { ".env.development": "postgresql://localhost/${NEXT_RUNTIME:-dev}" };
  for (const runtime of [{}, { NEXT_RUNTIME: "nodejs" }, { NEXT_RUNTIME: "edge" }]) {
    check(files, 1, { ...runtime, CLICKMENU_DEV_DATABASE_ALLOWED_NAME: "dev" });
    check(files, 0, { ...runtime, CLICKMENU_DEV_DATABASE_ALLOWED_NAME: "nodejs" });
    check({ ".env.development": local }, 0, { ...runtime, CLICKMENU_DEV_DATABASE_ALLOWED_NAME: "dev" });
  }
});
