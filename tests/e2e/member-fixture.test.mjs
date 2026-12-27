import { test } from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"

test("commercial mode rejects other journeys before fixture setup", () => {
  for (const flag of ["--pressure", "--capacity", "--club", "--member=automatic", "--accounting"]) {
    const run = spawnSync(process.execPath, [
      "--import", "./tests/support/next-server-only.mjs",
      "tests/e2e/run-visit.mjs", "--commercial", flag,
    ], { encoding: "utf8", windowsHide: true, env: { ...process.env, PATH: "" } })
    assert.equal(run.status, 1)
    assert.match(run.stderr, /--commercial requires a separate run/, flag)
  }
})

test("failed membership setup leaves no SMTP listener", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import {associationFixture} from "./tests/e2e/visit-member.mjs"
    import assert from "node:assert/strict"
    await assert.rejects(associationFixture({query:async()=>{throw Error("seed")}},"automatic",()=>""),/seed/)
    console.log("rejected")
  `,
    ],
    { encoding: "utf8", timeout: 5000, windowsHide: true }
  )
  assert.match(result.stdout, /rejected/)
  assert.equal(result.status, 0, result.error?.message)
})
