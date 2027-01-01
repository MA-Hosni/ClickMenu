import assert from "node:assert/strict"
import { createHmac, randomUUID } from "node:crypto"
import { createServer } from "node:http"
import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { expect } from "@playwright/test"

// Only the provider boundary is simulated. Use the real device SDK, grant route,
// REST publisher and outbox. Never pass an inherited provider key to the child.
export async function isolatedRealtime(work, pool, experiment) {
  const secret = randomUUID()
  const key = "fixture.device:" + secret
  const channel = "clickmenu:restaurant:visit-test:staff"
  const sockets = new Set()
  let hold, reconnect, rejected = false
  function guard(fn) {
    return value => {
      try { fn(value) } catch (err) {
        console.error("Protocol fixture rejected",err.name,err.stack?.match(/realtime\.mjs:\d+/)?.[0])
        rejected = true
      }
    }
  }
  const grants = new WeakMap()
  function verify(jwt) {
    const [header, body, signature] = (jwt ?? "").split(".")
    assert.ok(signature && signature === createHmac("sha256", secret).update(header+"."+body).digest("base64url"))
    const claims = JSON.parse(Buffer.from(body,"base64url"))
    assert.equal(claims.exp - claims.iat,300)
    assert.deepEqual(JSON.parse(claims["x-ably-capability"]),{[channel]:["subscribe"]})
    assert.ok(claims.exp * 1000 > Date.now())
    assert.ok(claims["x-ably-clientId"])
    return claims
  }
  const server = createServer(async (req, res) => {
    try {
      assert.ok(req.method === "POST" && req.url === "/channels/" + encodeURIComponent(channel) + "/messages?clientType=server")
      assert.ok(req.headers.authorization === "Basic " + Buffer.from(key).toString("base64"))
      let body = ""
      for await (const part of req) body += part
      const messages = [JSON.parse(body)].flat()
      for (const {name, data} of messages) {
        if (data.type === "operations.changed") experiment?.mark("publish")
        assert.deepEqual(Object.keys(data).sort(), ["aggregateId","id","type","version"])
        const row = await pool.query(`SELECT 1 FROM realtime_outbox WHERE id=$1 AND audience=$2
          AND event_type=$3 AND version=$4 AND aggregate_id=$5 AND lease_until IS NOT NULL AND delivered_at IS NULL`,
          [data.id, channel, name, data.version, data.aggregateId])
        assert.equal(row.rowCount, 1)
        assert.equal(name, data.type)
        const deliver = () => {
          if (data.type === "operations.changed") experiment?.mark("deliver", sockets.size)
          for (const socket of sockets)
            socket.send(JSON.stringify({action:15, channel, messages:[{name,data}], id:randomUUID(), timestamp:Date.now()}))
        }
        if (experiment?.fail) return res.writeHead(503).end()
        if (experiment?.lag) await new Promise(resolve=>setTimeout(resolve,experiment.lag))
        if (hold && data.aggregateId === hold.visit && data.type === "operations.changed") {
          assert.ok(!hold.event)
          hold.event = {data,deliver}
        } else deliver()
      }
      res.writeHead(201).end("{}")
    } catch {
      console.error("Publisher fixture rejected")
      rejected = true
      res.writeHead(400).end()
    }
  })
  // Redirect only the isolated copy. Fail closed if the publisher changes.
  const file = path.join(work, "features/realtime/ably.ts")
  const source = await readFile(file, "utf8")
  const host = "https://main.realtime.ably.net"
  assert.equal(source.split(host).length, 2)
  await new Promise((resolve,reject) => server.once("error",reject).listen(0,"127.0.0.1",resolve))
  const close = () => { server.close(); server.closeAllConnections() }
  try {
    await writeFile(file, source.replace(host, "http://127.0.0.1:" + server.address().port))
    // Observe the real controller in the disposable copy only. Trace accepted
    // SDK events, read starts and scheduling decisions without replacing its logic.
    const controller = path.join(work, "features/realtime/reconcile.ts")
    let code = await readFile(controller, "utf8")
    for (const [line, mark] of [
      ["busy = true", '"read"'],
      ["versions.set(aggregateId, BigInt(next))", experiment ? 'type === "operations.changed" ? "event:order" : "session"' : '"event:" + id'],
      ["timer = setTimeout(refresh, delay)", '"scheduled:" + delay'],
    ]) {
      assert.equal(code.split(line).length, 2)
      code = code.replace(line, line + '\n    window.dispatchEvent(new CustomEvent("staff-trace", {detail:"staff:" + (' + mark + ')}))')
    }
    if (experiment?.suppress) {
      const line = "schedule(failures ? retryAt - Date.now() : again ? 0 : delay)"
      assert.equal(code.split(line).length,2)
      code = code.replace(line,"if (!connected || failures || again) " + line)
    }
    await writeFile(controller, code)
  } catch (error) { close(); throw error }
  return {
    close,
    env: { REALTIME_ENABLED:"true", ABLY_API_KEY:key, ABLY_CHANNEL_NAMESPACE:"visit-test" },
    async monitor(page) {
      await page.addInitScript(() => {
        window.staffTrace = []
        const fetch = window.fetch
        window.fetch = function (input, init) {
          const path = new URL(input instanceof Request ? input.url : input,location.href).pathname
          if (path === "/api/me" || path === "/api/admin/dine-in/orders")
            window.staffTrace.push("staff:" + path)
          return fetch.call(this,input,init)
        }
        window.addEventListener("staff-trace", e => window.staffTrace.push(e.detail))
      })
      await page.routeWebSocket(/^wss:\/\/main\.realtime\.ably\.net\//, guard(socket => {
        const jwt = new URL(socket.url()).searchParams.get("access_token")
        const claims = verify(jwt)
        const connected = () => socket.send(JSON.stringify({action:4,connectionId,connectionDetails:{
          clientId:claims["x-ably-clientId"],connectionKey:connectionId,maxIdleInterval:360000,
        }}))
        const connectionId = randomUUID()
        socket.onClose(() => sockets.delete(socket))
        socket.onMessage(guard(raw => {
          const frame = JSON.parse(raw.toString())
          if (frame.action === 10) {
            assert.equal(frame.channel,channel)
            grants.set(socket,claims)
            sockets.add(socket)
            socket.send(JSON.stringify({action:11,channel,flags:1 << 18})) // MESSAGE_SUBSCRIBE
          } else if (frame.action === 17) {
            const renewed = verify(frame.auth.accessToken)
            assert.ok(renewed["x-ably-clientId"] === claims["x-ably-clientId"])
            grants.set(socket,renewed)
            connected()
          } else if (frame.action === 7) {
            sockets.delete(socket)
            socket.send(JSON.stringify({action:8}))
          }
        }))
        if (reconnect) reconnect.push(connected)
        else connected()
      }))
    },
    async expiry(page, peer) {
      await Promise.all([page, peer].map(p => expect(p.getByText("Session connected")).toBeVisible()))
      await expect.poll(() => sockets.size).toBe(2)
      const devices = [...sockets]
      const current = devices.map(socket => grants.get(socket))
      assert.equal(new Set(current.map(token => token["x-ably-clientId"])).size,2)
      const deadline = Math.max(...current.map(token => token.exp * 1000))
      console.log("Waiting for both real 300-second grant lifetimes")
      await expect.poll(() => Date.now(), {timeout:310000,intervals:[1000]}).toBeGreaterThanOrEqual(deadline)
      for (const socket of devices) {
        assert.ok(sockets.has(socket))
        socket.send(JSON.stringify({action:17})) // provider AUTH request
      }
      await expect.poll(() => devices.every((socket,i) =>
        grants.get(socket).iat >= current[i].exp)).toBe(true)
      assert.ok(!rejected && sockets.size === 2)
      console.log("PASS expired grants renewed on both devices with stable distinct identities")
    },
    async nextTicket(page, visit) {
      await expect(page.getByText("Session connected")).toBeVisible()
      assert.equal(sockets.size,1)
      const [socket] = sockets
      const trace = () => page.evaluate(() => window.staffTrace)
      const idle = async delay => expect.poll(async () => (await trace()).at(-1))
        .toBe("staff:scheduled:" + delay).catch(async error => {
          console.log("Expected schedule",delay,(await trace()).slice(-6).map(item => item.split("event:")[0]))
          throw error
        })
      // An idle, connected controller has consumed any trailing zero-delay work.
      await idle(10000)
      await page.clock.install()
      await page.clock.pauseAt(new Date(Date.now()+1000))
      await page.clock.runFor(1)
      await idle(10000)
      const list = "/api/admin/dine-in/orders"
      const isList = r => new URL(r.url()).pathname === list
      // Deliberately hold a real pre-publication reconciliation's list response.
      // Its completion after publication would have passed the old assertion.
      let snapshotReady = false
      const release = Promise.withResolvers()
      await page.route("**" + list + "?*", async route => {
        const result = await route.fetch()
        snapshotReady = result.ok()
        await release.promise
        await route.fulfill({response:result})
      }, {times:1})
      const before = (await trace()).length
      await page.evaluate(() => window.dispatchEvent(new Event("online")))
      const cycle = ["staff:read","staff:/api/me","staff:" + list]
      try {
        await expect.poll(() => snapshotReady).toBe(true)
        assert.deepEqual((await trace()).slice(before),cycle)
      } catch (error) {
        release.resolve()
        throw error
      }
      hold = {visit}
      return async () => {
        try {
          await expect.poll(() => !!hold.event).toBe(true)
          const {data} = hold.event
          await expect.poll(async () => (await pool.query(
            `SELECT 1 FROM realtime_outbox o JOIN table_visits v ON v.id=o.aggregate_id
             WHERE o.id=$1 AND o.audience=$2 AND o.aggregate_id=$3 AND o.version=v.revision
               AND o.version=$4 AND o.delivered_at IS NOT NULL`, [data.id,channel,visit,data.version])).rowCount).toBe(1)
        } finally {
          release.resolve()
        }
        await idle(10000)
        assert.deepEqual((await trace()).slice(before),[...cycle,"staff:scheduled:10000"])
        const confirm = page.getByRole("button",{name:"Confirm order",exact:true})
        assert.equal(await confirm.count(),0)
        console.log("PASS withheld frame: committed publication acknowledged, earlier list finished without a new read or ticket")
        const {data,deliver} = hold.event
        hold = undefined
        const start = (await trace()).length
        const request = page.waitForRequest(isList)
        deliver()
        const response = await (await request).response()
        assert.ok(response?.ok())
        await idle(10000)
        assert.deepEqual((await trace()).slice(start),["staff:event:" + data.id,...cycle,"staff:scheduled:10000"])
        await expect(confirm).toBeVisible()
        const ticket = page.getByRole("listitem").filter({has:confirm})
        await expect(ticket).toContainText("Mint tea")
        await expect(ticket).toContainText("4.200")
        assert.ok(!rejected && sockets.has(socket))
        console.log("PASS exact outbox event accepted by SDK, new reconciliation, session and list request starts, then new ticket")
        // Drive the actual disconnected scheduler independently of the positive check.
        reconnect = []
        socket.close({code:1001,reason:"fixture disconnect"})
        await expect(page.getByText("Session polling")).toBeVisible()
        // A connection transition during a read queues an immediate trailing cycle.
        const drain = async () => expect.poll(async () => {
          const last = (await trace()).at(-1)
          if (last === "staff:scheduled:0") await page.clock.runFor(1)
          return last
        }).toBe("staff:scheduled:5000")
        await drain()
        const fallback = (await trace()).length
        await page.clock.runFor(5000)
        await expect.poll(async () => (await trace()).slice(fallback)).toEqual([...cycle,"staff:scheduled:5000"])
        console.log("PASS disconnected five-second polling without a frame")
        const deferred = reconnect
        reconnect = undefined
        for (const connect of deferred) connect()
        await page.clock.resume()
        await expect(page.getByText("Session connected")).toBeVisible()
        await expect.poll(() => sockets.size).toBe(1)
        assert.ok(!sockets.has(socket) && !rejected)
        console.log("PASS automatic reconnection with one attached replacement socket")
      }
    },
  }
}
