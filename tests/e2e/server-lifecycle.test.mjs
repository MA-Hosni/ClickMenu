import test from "node:test"
import assert from "node:assert/strict"
import { EventEmitter, once, getEventListeners } from "node:events"
import { spawn } from "node:child_process"
import { stopChild, replacement } from "./server-lifecycle.mjs"

function fixture() {
  const child = Object.assign(new EventEmitter(), {
    pid: 123,
    exitCode: null,
    signalCode: null,
  })
  const exit = (code = 0, signal = null) => {
    Object.assign(child, { exitCode: code, signalCode: signal })
    child.emit("exit", code, signal)
  }
  const control = new AbortController()
  let launches = 0
  const replace = replacement(
    () => child,
    control.signal,
    () => {
      launches++
    },
    () => exit()
  )
  return { child, exit, control, replace, launches: () => launches }
}

test("replace a running disposable server once and repeat cleanup", async (t) => {
  const child = spawn(process.execPath, ["-e", "setInterval(()=>{},1000)"], {
    detached: process.platform !== "win32",
    windowsHide: true,
    stdio: "ignore",
  })
  t.after(() => stopChild(child))
  await once(child, "spawn")
  let launches = 0
  const restart = replacement(
    () => child,
    new AbortController().signal,
    () => {
      launches++
    }
  )
  const pending = restart()
  await assert.rejects(restart(), /in progress/)
  await pending
  await stopChild(child)
  await stopChild(child)
  assert.equal(launches, 1)
  assert.equal(child.listenerCount("exit"), 0)
})
for (const [code, signal] of [
  [0, null],
  [1, null],
  [null, "SIGTERM"],
]) {
  test("already stopped " + (code ?? signal) + " cannot restart", async () => {
    const f = fixture()
    f.exit(code, signal)
    await assert.rejects(f.replace(), /before shutdown/)
    assert.equal(f.launches(), 0)
    assert.equal(f.child.listenerCount("exit"), 0)
  })
}
test("synchronous exit during stop is observed", async () => {
  const f = fixture()
  await f.replace()
  assert.equal(f.launches(), 1)
  assert.equal(f.child.listenerCount("exit"), 0)
})
test("abnormal termination during shutdown fails the restart", async () => {
  const f = fixture()
  await assert.rejects(
    stopChild(f.child, f.control.signal, () => f.exit(null, "SIGSEGV")),
    /unexpected/
  )
})
test("stuck shutdown escalates and removes listeners", async () => {
  const f = fixture()
  let forced = false
  await assert.rejects(
    stopChild(
      f.child,
      f.control.signal,
      () => {},
      10,
      () => {
        forced = true
        f.exit()
      }
    ),
    /deadline/
  )
  assert.ok(forced)
  assert.equal(f.child.listenerCount("exit"), 0)
  assert.equal(getEventListeners(f.control.signal, "abort").length, 0)
})
test("failed replacement propagates", async () => {
  const f = fixture()
  await assert.rejects(
    replacement(
      () => f.child,
      f.control.signal,
      () => {
        throw Error("launch failed")
      },
      () => f.exit()
    )(),
    /launch failed/
  )
})
test("abort cannot launch a replacement", async () => {
  const f = fixture()
  await assert.rejects(
    stopChild(
      f.child,
      f.control.signal,
      () => f.control.abort(),
      100,
      () => f.exit()
    ),
    /abort/i
  )
  assert.equal(f.child.listenerCount("exit"), 0)
  assert.equal(getEventListeners(f.control.signal, "abort").length, 0)
})
