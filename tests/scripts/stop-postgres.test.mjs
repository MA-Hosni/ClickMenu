import assert from "node:assert/strict"
import { test } from "node:test"
import { stopPostgres } from "../support/stop-postgres.mjs"

test("asynchronous Docker auto-removal finishes without competing removal", async () => {
  const calls = []
  await stopPostgres(([command]) => {
    calls.push(command)
    return { status: 0, stdout: calls.length === 2 ? "fixture" : "" }
  }, "fixture")
  assert.deepEqual(calls, ["stop", "ps", "ps"])
})

test("a concurrent removal still requires verified absence", async () => {
  let removing = false
  await stopPostgres(([command]) => {
    if (command === "rm") removing = true
    if (command === "ps") return { status: 0, stdout: removing ? "" : "fixture" }
    return { status: 1, stderr: "removal already in progress" }
  }, "fixture")
  assert.ok(removing)
  await assert.rejects(stopPostgres(() => ({ status: 1 }), "fixture"), /Could not verify/)
})
