import assert from "node:assert/strict"
import { once } from "node:events"
import { createServer } from "node:net"
import test from "node:test"
import {
  command,
  disposablePostgres,
  finishRecordings,
  responseFor,
  visitDatabase,
} from "./lifecycle.mjs"

test("recording export closes contexts and retains the source on failure", async () => {
  let closed = false
  let removed = false
  const browser = {contexts:()=>[{close:async()=>{closed=true}}]}
  const video = {
    async saveAs() { assert.ok(closed); throw new Error("export failed") },
    async delete() { removed=true },
  }
  await assert.rejects(finishRecordings(browser,[[video,"staff"]],"."),/export failed/)
  assert.equal(removed,false)
  await assert.rejects(finishRecordings(browser,[[video,"staff"],[video,"staff"]],"."),/unique recording names/)
})

test(
  "CLI rejects startup failure, nonzero exit and timeout without forwarding diagnostics",
  { timeout: 10000 },
  async () => {
    await assert.rejects(command("clickmenu-missing-cli", [], 1000), {
      message: "Command failed",
    })
    await assert.rejects(
      command(
        process.execPath,
        ["-e", "console.error('sensitive');process.exit(2)"],
        5000
      ),
      { message: "Command failed" }
    )
    await assert.rejects(
      command(process.execPath, ["-e", "setInterval(()=>{},1000)"], 150),
      { message: "Command deadline" }
    )
  }
)

for (const stage of ["create", "start", "port"]) {
  test(
    "failed Docker " +
      stage +
      " still looks up only this run and removes partial resources",
    async () => {
      const control = new AbortController()
      const calls = []
      const id = "a".repeat(64)
      const postgres = disposablePostgres(
        "unique",
        control.signal,
        async (file, args, timeout, signal) => {
          calls.push(args)
          assert.equal(file, "docker")
          assert.ok(timeout > 0 && timeout <= 300000)
          if (args[0] === stage) {
            control.abort()
            signal.throwIfAborted()
          }
          if (args[0] === "ps") {
            assert.equal(signal, undefined)
            assert.ok(args.includes("label=clickmenu.visit=unique"))
            return stage === "create" ? "" : id
          }
        }
      )
      await assert.rejects(postgres.provision("fixture"), {
        name: "AbortError",
      })
      await postgres.remove()
      assert.ok(calls[0].includes("clickmenu.visit=unique"))
      assert.deepEqual(
        calls.filter((a) => a[0] === "rm"),
        stage === "create" ? [] : [["rm", "-f", id]]
      )
    }
  )
}

test("ambiguous Docker selection is refused and removal errors propagate", async () => {
  let selection = "multiple"
  let removals = 0
  const postgres = disposablePostgres(
    "unique",
    new AbortController().signal,
    async (_, args) => {
      if (args[0] === "ps") return selection
      if (args[0] === "rm") {
        removals++
        throw Error("removal failed")
      }
    }
  )
  await postgres.provision("fixture")
  await assert.rejects(postgres.remove(), /selection/)
  assert.equal(removals, 0)
  selection = "a".repeat(64)
  await assert.rejects(postgres.remove(), /removal failed/)
  assert.equal(removals, 1)
})

test(
  "abort terminates a waiting CLI without waiting for its normal deadline",
  { timeout: 5000 },
  async () => {
    const control = new AbortController()
    const task = command(
      process.execPath,
      ["-e", "setInterval(()=>{},1000)"],
      60000,
      control.signal
    )
    control.abort()
    await assert.rejects(task, /Interrupted/)
  }
)

// Only a local protocol stub. Accept startup then withhold every query response.
for (const mode of ["interrupt", "deadline", "leased shutdown"]) {
  test(
    "pg established socket closes on " + mode,
    { timeout: 12000 },
    async (t) => {
      const arrived = Promise.withResolvers()
      const closed = Promise.withResolvers()
      const server = createServer((socket) => {
        socket.on("error", () => {})
        socket.on("close", closed.resolve)
        socket.once("data", () => {
          // AuthenticationOk followed by ReadyForQuery (idle).
          socket.write(Buffer.from("5200000008000000005a0000000549", "hex"))
          socket.once("data", arrived.resolve)
        })
      })
      server.listen(0, "127.0.0.1")
      await once(server, "listening")
      const control = new AbortController()
      const db = visitDatabase(
        "postgresql://fixture@127.0.0.1:" +
          server.address().port +
          "/fixture",
        control.signal,
        200
      )
      t.after(() => {
        control.abort()
        server.close()
      })
      const client = await db.pool.connect()
      const rejected = assert.rejects(
        client.query("SELECT 1"),
        mode === "deadline" ? /Query read timeout/ : /terminated/
      )
      await arrived.promise
      if (mode === "interrupt") control.abort()
      if (mode === "leased shutdown")
        await assert.rejects(db.close(50), /shutdown deadline/)
      await rejected
      client.release(true)
      if (mode !== "leased shutdown") await db.close()
      await closed.promise
    }
  )
}

for (const mode of ["sync", "async", "timeout"]) {
  test(
    "coordinated response handles " + mode + " failure without resubmission",
    async () => {
      const wait = Promise.withResolvers()
      let listening = false,
        actions = 0
      const page = {
        waitForResponse(predicate, { timeout }) {
          listening = true
          assert.ok(timeout > 0)
          assert.equal(
            predicate({
              url: () => "/login",
              request: () => ({ method: () => "GET" }),
            }),
            false
          )
          return wait.promise
        },
      }
      const result = responseFor(page, "/login", () => {
        assert.ok(listening)
        actions++
        if (mode === "sync") throw Error("action")
        if (mode === "async") return Promise.reject(Error("action"))
        wait.reject(Error("timeout"))
      })
      await assert.rejects(result, mode === "timeout" ? /timeout/ : /action/)
      wait.reject(Error("page closed"))
      await new Promise((resolve) => setImmediate(resolve))
      assert.equal(actions, 1)
    }
  )
}

test("fixture connections reject remote targets and query overrides before acquiring a pool", () => {
  for (const url of ["postgresql://host.invalid:5432/menu", "postgresql://127.0.0.1:1234/menu?host=host.invalid"])
    assert.throws(() => visitDatabase(url, new AbortController().signal), /disposable loopback/)
})
