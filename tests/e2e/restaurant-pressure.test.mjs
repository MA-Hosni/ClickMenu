import assert from "node:assert/strict"
import { once } from "node:events"
import { createServer } from "node:http"
import { test } from "node:test"
import { pressureWave } from "./restaurant-pressure.mjs"

for (const phase of ["tracking headers", "context body", "scheduled wait"]) {
  test("pressure abort during " + phase, { timeout: 5000 }, async t => {
    const control = new AbortController()
    let requests = 0
    const server = createServer((req, res) => {
      requests++
      req.resume()
      if (phase === "context body") res.write("partial")
    })
    t.after(() => {
      control.abort()
      server.close()
      server.closeAllConnections()
    })
    server.listen(0, "127.0.0.1")
    await once(server, "listening")
    const scheduled = phase === "scheduled wait"
    const received = once(server, "request")
    const consuming = Promise.withResolvers()
    const original = globalThis.fetch
    if (phase === "context body") {
      t.mock.method(globalThis, "fetch", async (...args) => {
        const response = await original(...args)
        const read = response.arrayBuffer.bind(response)
        response.arrayBuffer = () => {
          const body = read()
          consuming.resolve()
          return body
        }
        return response
      })
    }
    const wave = pressureWave({
      baseURL: "http://127.0.0.1:" + server.address().port,
      clients: [{ id: "fixture", token: "fixture" }],
      table: "fixture",
      signal: control.signal,
      startTime: Date.now(),
      n: 1,
      track: phase === "tracking headers",
      ip: "192.0.2.1",
      offset: scheduled ? 60000 : 0,
    })
    let closed
    if (!scheduled) {
      const [req, res] = await received
      assert.equal(req.method, phase === "tracking headers" ? "GET" : "POST")
      closed = once(res, "close")
    }
    if (phase === "context body") await consuming.promise
    control.abort()
    await assert.rejects(wave, { name: "AbortError" })
    await closed
    assert.equal(requests, scheduled ? 0 : 1)
  })
}
