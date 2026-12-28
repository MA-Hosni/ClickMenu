import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import lock from "../../package-lock.json" with { type: "json" }
import installed from "tsx/package.json" with { type: "json" }

test("tsx loader matches the lock and includes the temporary cache fix", () => {
  const version = lock.packages["node_modules/tsx"].version
  assert.equal(installed.version, version)
  const [major, minor, patch] = version.split(".").map(Number)
  assert.ok(
    major > 4 || (major === 4 && (minor > 23 || (minor === 23 && patch >= 16)))
  )
  const result = execFileSync(
    process.execPath,
    [
      "--require",
      "tsx/cjs",
      "-p",
      "require('./lib/cart.ts').cartKey('toast', [])",
    ],
    { encoding: "utf8" }
  )
  assert.match(result, /toast/)
})

test("CI builds use only a credential-free direct loopback database placeholder", () => {
  const workflow = readFileSync(
    new URL("../../.github/workflows/ci.yml", import.meta.url),
    "utf8"
  )
  assert.match(workflow, /^ +DATABASE_DRIVER: postgres\s*$/m)
  assert.match(
    workflow,
    /^ +DATABASE_URL: postgres:\/\/127\.0\.0\.1:5432\/clickmenu\s*$/m
  )
  assert.doesNotMatch(
    workflow,
    /DATABASE_URL_POOLED|postgres(?:ql)?:\/\/[^\s/]*@/
  )
})

test("private scanner reports and local backups stay outside Git", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "clickmenu-ignore-"))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  copyFileSync(
    new URL("../../.gitignore", import.meta.url),
    join(cwd, ".gitignore")
  )
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" })
  git("init", "--quiet")
  const paths = [
    ".env.local",
    "audit-captures/cart.png",
    "gl-sast-report.json",
    "reports/gl-secret-detection-report.json",
    "gl-dependency-scanning-report.json",
    "gl-advanced-sast-report.json",
    "private.dump",
    "backup.sql",
    "data.sql.gz",
  ]
  assert.deepEqual(
    git(
      "check-ignore",
      ...paths,
      ".env.example",
      "drizzle/version/migration.sql"
    )
      .trim()
      .split(/\r?\n/),
    paths
  )
})
