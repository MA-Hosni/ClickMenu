import { test } from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { EventEmitter } from "node:events"
import * as runner from "../e2e/directory-run.mjs"
import * as barriers from "../e2e/directory-corrective.mjs"

const modes = ["--corrective=filter", "--review-directory", "--directory-memory", "--directory-faults"]
test("directory dispatch rejects malformed or conflicting corrective modes before provisioning", () => {
  for (const args of [["--corrective="], ["--corrective= "], ["--corrective=no"], ["--corrective"],
    ["--corrective:filter"], ["--corrective", "filter"], ["--corrective=filter "],
    [modes[0], "--pressure"], [modes[0], "--baseline"], [modes[0], modes[0]], [modes[0], modes[1]], modes.slice(2)])
    assert.throws(() => runner.directoryMode(["--directory", ...args]), /Invalid directory/)
  assert.equal(runner.directoryMode(["--directory"]), "benchmark")
  assert.equal(runner.directoryMode(["--directory", modes[0]]), "filter")
})

test("empty corrective CLI exits before resource checks or benchmark dispatch", () => {
  const result = spawnSync(process.execPath, [
    "--import", "./tests/support/next-server-only.mjs", "tests/e2e/run-visit.mjs",
    "--directory", "--corrective=",
  ], { encoding: "utf8", timeout: 15000, windowsHide: true })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Invalid directory mode/)
  assert.doesNotMatch(result.stdout, /PASS|scale|authorized/)
})

for (const option of [...modes, ""]) test("directory errors and cleanup " + (option || "ordinary"), async () => {
  const mode = runner.directoryMode(["--directory", ...(option ? [option] : [])])
  const context = new EventEmitter()
  let closed = 0
  context.close = async () => { closed++ }
  await assert.rejects(runner.checkedDirectory(context, mode, async selected => {
    assert.equal(selected, mode)
    queueMicrotask(() => context.emit("weberror", new Error("injected")))
  }), /Unexpected directory page error/)
  await runner.checkedDirectory(context, mode, async () => {})
  context.close = async () => { closed++ }
  await assert.rejects(runner.checkedDirectory(context, mode, async () => { throw Error("primary") }), /primary/)
  context.close = async () => { closed++; context.emit("weberror", new Error("late")) }
  await assert.rejects(runner.checkedDirectory(context, mode, async () => {}), /Unexpected directory page error/)
  assert.equal(closed, 4)
  assert.equal(context.listenerCount("weberror"), 0)
})

test("a cleanup error leaves the original scenario failure visible", async t => {
  const context = new EventEmitter()
  context.close = async () => { throw Error("cleanup") }
  const report = t.mock.method(console, "error", () => {})
  await assert.rejects(runner.checkedDirectory(context, "filter", async () => { throw Error("primary") }), /primary/)
  assert.match(report.mock.calls[0].arguments[0], /cleanup also failed/)
})

test("history barrier handles early, delayed, absent, failed and closed scenarios", async () => {
  const page = new EventEmitter()
  page.isClosed = () => false
  const gate = Promise.withResolvers()
  const wait = promise => barriers.bounded(page, promise, "recovery history", 100)
  await wait(Promise.resolve())
  const delayed = wait(gate.promise)
  setImmediate(gate.resolve)
  await delayed
  const absent = Promise.withResolvers()
  page.emit("request", "unrelated")
  await assert.rejects(wait(absent.promise), /Timed out.*recovery history/)
  await assert.rejects(wait(Promise.reject(Error("application"))), /application/)
  const closing = wait(absent.promise)
  page.emit("close")
  await assert.rejects(closing, /closed.*recovery history/)
  assert.equal(page.listenerCount("close"), 0)
})
