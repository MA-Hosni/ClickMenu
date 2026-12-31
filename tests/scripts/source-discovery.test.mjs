import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { ESLint } from "eslint"
import ts from "typescript"
import manifest from "../../package.json" with { type: "json" }
import config from "../../tsconfig.json" with { type: "json" }

test("local checks include source and ignore archived test results", async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "clickmenu-discovery-"))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  for (const dir of ["tests/support", "test-results/copy/tests", "app"])
    mkdirSync(join(cwd, dir), { recursive: true })
  writeFileSync(join(cwd, "tests/support/next-server-only.mjs"), "")
  writeFileSync(
    join(cwd, "tests/current.test.mjs"),
    "console.log('current suite')"
  )
  writeFileSync(
    join(cwd, "test-results/copy/tests/old.test.mjs"),
    "console.log('old suite')"
  )
  const env = { ...process.env }
  delete env.NODE_TEST_CONTEXT
  const output = execFileSync(manifest.scripts.test, {
    cwd,
    env,
    shell: true,
    encoding: "utf8",
  })
  assert.match(output, /current suite/)
  assert.doesNotMatch(output, /old suite/)

  const lint = new ESLint()
  const paths = ["app/page.tsx", "test-results/copy/page.tsx"]
  for (const path of paths) writeFileSync(join(cwd, path), "")
  const { fileNames } = ts.parseJsonConfigFileContent(config, ts.sys, cwd)
  for (const path of paths) {
    const generated = path.startsWith("test-results/")
    assert.equal(await lint.isPathIgnored(path), generated)
    assert.equal(
      fileNames.includes(join(cwd, path).replaceAll("\\", "/")),
      !generated
    )
  }
})
