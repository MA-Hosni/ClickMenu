import assert from "node:assert/strict"
import { createHmac, randomUUID } from "node:crypto"
import { createServer } from "node:http"
import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { expect } from "@playwright/test"

// Only the provider boundary is simulated. Use the real device SDK, grant route,
// REST publisher and outbox. Never pass an inherited provider key to the child.
export async function isolatedRealtime(work, pool) {
  const secret = randomUUID()
  const key = "fixture.device:" + secret
  const channel = "clickmenu:restaurant:visit-test:staff"
  const sockets = new Set()
  let last, rejected = false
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
        assert.deepEqual(Object.keys(data).sort(), ["aggregateId","id","type","version"])
        const row = await pool.query(`SELECT 1 FROM realtime_outbox WHERE id=$1 AND audience=$2
          AND event_type=$3 AND version=$4 AND lease_until IS NOT NULL AND delivered_at IS NULL`,
          [data.id, channel, name, data.version])
        assert.equal(row.rowCount, 1)
        last = data
      }
      for (const socket of sockets)
        socket.send(JSON.stringify({action:15, channel, messages, id:randomUUID(), timestamp:Date.now()}))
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
  } catch (error) { close(); throw error }
  return {
    close,
    env: { REALTIME_ENABLED:"true", ABLY_API_KEY:key, ABLY_CHANNEL_NAMESPACE:"visit-test" },
    async monitor(page) {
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
        connected()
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
    async nextTicket(page) {
      await expect(page.getByText("Session connected")).toBeVisible()
      assert.equal(sockets.size,1)
      // Freeze only scheduled polling. A matching frame must cause a list read.
      await page.clock.install()
      await page.clock.pauseAt(new Date(Date.now()+1000))
      last = undefined
      const refreshed = Promise.withResolvers()
      const observe = r => {
        if (last && r.url().includes("/api/admin/dine-in/orders?") && r.ok()) refreshed.resolve()
      }
      page.on("response", observe)
      return async visit => {
        try {
          await Promise.race([refreshed.promise, new Promise((_, reject) =>
            setTimeout(() => reject(Error("No event-driven read")), 10000).unref())])
        } finally {
          page.off("response", observe)
        }
        assert.ok(!rejected && last.aggregateId === visit && last.type === "operations.changed")
        await expect.poll(async () => (await pool.query(
          "SELECT 1 FROM realtime_outbox WHERE id=$1 AND delivered_at IS NOT NULL", [last.id])).rowCount).toBe(1)
        await page.clock.resume()
        console.log("PASS authorized socket frame, event-driven list read and committed delivery acknowledgment")
      }
    },
  }
}
