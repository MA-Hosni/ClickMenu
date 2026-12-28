import "../support/register-types.mjs"
import test from "node:test"
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { get } from "node:https"
import { once } from "node:events"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { localIngress } from "./restaurant-load.mjs"

for (const late of [false, true])
  test("setup HTTP 503 remains blocking, late=" + late, async (t) => {
    const dir = await mkdtemp(join(tmpdir(), "cm-ingress-"))
    t.after(() => rm(dir, { recursive: true, force: true }))
    const app = createServer()
    app.listen(0, "127.0.0.1")
    t.after(() => app.close())
    await once(app, "listening")
    const ingress = await localIngress(dir, app.address().port)
    t.after(() => ingress.close())
    const received = once(app, "request")
    const request = get(ingress.origin + "/api/test?private=omitted", {
      ca: await readFile(join(dir, "cert.pem")),
      agent: false,
    })
    const response = once(request, "response")
    const [, res] = await received
    const finish = async () => {
      res.writeHead(503).end()
      const [reply] = await response
      reply.resume()
      await once(reply, "end")
    }
    if (!late) await finish()
    const result = assert.rejects(
      async () => ingress.begin(),
      /GET \/api\/test 503/
    )
    if (late) await finish()
    await result
  })
