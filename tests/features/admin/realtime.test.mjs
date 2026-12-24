import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { createHmac, randomBytes } from "node:crypto"
import { beforeEach, it } from "node:test"
import "../../support/register-types.mjs"

const load = createRequire(import.meta.url)
const { staffGrant, realtimeConfig, publish, deliveryFailure } = load("../../../features/realtime/ably.ts")
const { reconcile } = load("../../../features/realtime/reconcile.ts")
const config = load("../../../next.config.ts").default
const secret = randomBytes(32).toString("base64")
const event = { type: "sessions.changed", aggregateId: "sessions", version: "4", id: "event" }

beforeEach(() => {
  Object.assign(process.env, {
    ABLY_API_KEY: "app.key:" + secret,
    ABLY_CHANNEL_NAMESPACE: "test",
    REALTIME_ENABLED: "true",
    VERCEL_ENV: "preview",
  })
})

it("issues signed expiring subscribe-only staff grants with a restaurant-scoped channel", () => {
  const { channel, token } = staffGrant(601000, "device-a", 1000)
  const [header, payload, signature] = token.split(".")
  const claims = JSON.parse(Buffer.from(payload, "base64url"))
  assert.equal(
    signature,
    createHmac("sha256", secret)
      .update(header + "." + payload)
      .digest("base64url")
  )
  assert.equal(claims.exp, 301)
  const identity = device => JSON.parse(Buffer.from(staffGrant(601000, device, 2000).token.split(".")[1], "base64url"))["x-ably-clientId"]
  assert.match(claims["x-ably-clientId"], /^[A-Za-z0-9_-]{43}$/)
  assert.equal(identity("device-a"), claims["x-ably-clientId"])
  assert.notEqual(identity("device-b"), claims["x-ably-clientId"])
  assert.deepEqual(JSON.parse(claims["x-ably-capability"]), { [channel]: ["subscribe"] })
  assert.ok(!JSON.stringify([claims, token, channel]).includes(secret))
  assert.equal(JSON.parse(Buffer.from(staffGrant(12000, "device-a", 1000).token.split(".")[1], "base64url")).exp, 12)
  assert.throws(() => staffGrant(1000, "device-a", 1000), { status: 401 })
  assert.equal(channel, "clickmenu:restaurant:test:staff")
})

it("routes one restaurant across local and hosted runtimes and isolates independent namespaces", () => {
  const original = process.env.NODE_ENV
  try {
    for (const [mode, hosted] of [["development"], ["production"], ["production","production"], ["production","preview"]]) {
      process.env.NODE_ENV = mode
      if (hosted) process.env.VERCEL_ENV = hosted
      else delete process.env.VERCEL_ENV
      assert.equal(staffGrant(601000, "device-a", 1000).channel, "clickmenu:restaurant:test:staff")
    }
    process.env.ABLY_CHANNEL_NAMESPACE = "independent"
    assert.equal(realtimeConfig().channel, "clickmenu:restaurant:independent:staff")
  } finally {
    if (original === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = original
  }
})

it("fails closed on invalid credentials, namespace or missing provider opt-in", () => {
  const enabled = process.env.REALTIME_ENABLED
  delete process.env.REALTIME_ENABLED
  assert.throws(() => staffGrant(Date.now() + 60000, "device-a"), { status: 503 })
  process.env.REALTIME_ENABLED = enabled
  for (const [key, value] of [
    ["ABLY_API_KEY", ""],
    ["ABLY_API_KEY", "fake"],
    ["ABLY_CHANNEL_NAMESPACE", "*"],
    ["REALTIME_ENABLED", ""],
    ["REALTIME_ENABLED", "1"],
    ["REALTIME_ENABLED", "false"],
  ]) {
    const original = process.env[key]
    process.env[key] = value
    assert.throws(() => staffGrant(Date.now() + 60000, "device-a"), { status: 503 })
    process.env[key] = original
  }
})

it("restricts the WebSocket exception to enabled admin documents", async () => {
  const policy = async (source) =>
    (await config.headers())
      .find((rule) => rule.source === source)
      .headers.find((h) => h.key.startsWith("Content-Security-Policy")).value
  assert.doesNotMatch(await policy("/:path*"), /ably/)
  assert.match(await policy("/admin/:path*"), /connect-src 'self' wss:\/\/main\.realtime\.ably\.net;/)
  process.env.REALTIME_ENABLED = "false"
  assert.doesNotMatch(await policy("/admin/:path*"), /ably/)
})

it("reports only numeric Ably failure details even when a response contains credentials", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({error:{code:40160,message:secret}}, {status:403}))
  await assert.rejects(publish(realtimeConfig(), event), error => {
    assert.deepEqual(deliveryFailure(error), {kind:"http",status:403,code:40160})
    return true
  })
  assert.deepEqual(deliveryFailure(new DOMException(secret, "TimeoutError")), {kind:"timeout"})
  assert.deepEqual(deliveryFailure(new Error(secret)), {kind:"transport"})
})

it("treats quota, outage and timeout as failures without propagating provider payloads", async (t) => {
  for (const status of [429, 503]) {
    const mock = t.mock.method(globalThis, "fetch", async (url, options) => {
      assert.ok(url.startsWith("https://main.realtime.ably.net/channels/"))
      assert.equal(new URL(url).searchParams.get("clientType"), "server")
      assert.equal(options.redirect, "error")
      assert.deepEqual(JSON.parse(options.body).data, event)
      return new Response(secret, { status })
    })
    await assert.rejects(publish(realtimeConfig(), event), { message: "Invalidation unavailable" })
    mock.mock.restore()
  }
  t.mock.method(globalThis, "fetch", async (_, { signal }) => {
    await new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)))
  })
  const controller = new AbortController()
  t.mock.method(AbortSignal, "timeout", (ms) => {
    assert.equal(ms, 5000)
    queueMicrotask(() => controller.abort())
    return controller.signal
  })
  await assert.rejects(publish(realtimeConfig(), event), { name: "AbortError" })
})

it("reconciles on reconnect and deduplicates invalidations, stale versions and unrelated audiences", async () => {
  let reads = 0
  const view = reconcile(
    async () => {
      reads++
      return 0
    },
    () => {}
  )
  try {
    await view.refresh()
    view.connection(true)
    await Promise.resolve()
    view.invalidate(event)
    await Promise.resolve()
    view.invalidate(event)
    view.invalidate({ ...event, id: "stale", version: "2" })
    view.invalidate({ ...event, id: "other", aggregateId: "guest", version: "5" })
    assert.equal(reads, 3)
    view.connection(false)
    await Promise.resolve()
    view.connection(true)
    await Promise.resolve()
    assert.equal(reads, 5)
    view.pause(true)
    await view.refresh()
    assert.equal(reads, 5)
    view.pause(false)
    assert.equal(reads, 6)
  } finally {
    view.stop()
  }
})

it("bounds active polling, honors Retry-After, and pauses in the background", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 100 })
  let reads = 0
  const view = reconcile(
    async () => (++reads === 1 ? 15000 : 0),
    () => {}
  )
  try {
    await view.refresh()
    t.mock.timers.tick(14999)
    assert.equal(reads, 1)
    t.mock.timers.tick(1)
    await Promise.resolve()
    assert.equal(reads, 2)
    t.mock.timers.tick(5000)
    await Promise.resolve()
    assert.equal(reads, 3)
    view.connection(true)
    await Promise.resolve()
    t.mock.timers.tick(9999)
    assert.equal(reads, 4)
    t.mock.timers.tick(1)
    await Promise.resolve()
    assert.equal(reads, 5)
    view.pause(true)
    t.mock.timers.tick(120000)
    assert.equal(reads, 5)
  } finally {
    view.stop()
  }
})

it("shares the staff connection, reauthorizes renewal and degrades after revocation", async (t) => {
  const { connectStaff } = load("../../../features/realtime/staff-client.ts")
  const subscriptions = []
  const channel = {
    state: "attached",
    on() {},
    async subscribe(name) {
      subscriptions.push(name)
    },
  }
  const connection = {
    state: "connected",
    on(cb) {
      this.sync = cb
    },
  }
  const transitions = []
  let auth,
    closed = 0,
    requests = 0
  const create = (options) => {
    auth = options.authCallback
    assert.deepEqual(options.transports, ["web_socket"])
    assert.equal(options.endpoint, "main.realtime.ably.net")
    assert.equal("key" in options, false)
    return {
      connection,
      channels: {
        get(name) {
          assert.equal(name, "staff-test")
          return channel
        },
      },
      close() {
        closed++
      },
    }
  }
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "/api/realtime/auth")
    assert.deepEqual(JSON.parse(options.body), { audience: "staff" })
    if (++requests > 2) return new Response(null, { status: 401 })
    return Response.json({ token: "short-" + requests, channel: "staff-test" })
  })
  const close = connectStaff(
    {
      connection(live) {
        transitions.push(live)
      },
    },
    async () => create
  )
  const renew = () => new Promise((resolve) => auth({}, (error, token) => resolve({ error, token })))
  try {
    await new Promise((resolve) => setImmediate(resolve))
    assert.deepEqual(await renew(), { error: null, token: "short-1" })
    assert.deepEqual(await renew(), { error: null, token: "short-2" })
    connection.state = "disconnected"
    connection.sync()
    connection.state = "connected"
    connection.sync()
    assert.equal((await renew()).token, null)
    assert.deepEqual(subscriptions, ["sessions.changed", "operations.changed"])
    assert.deepEqual(transitions, [true, false, true, false])
    assert.equal(closed, 1)
  } finally {
    close()
  }
})

it("isolates operational versions and ignores duplicate or delayed invalidations", async () => {
  let reads = 0
  const view = reconcile(async () => { reads++; return 0 }, () => {})
  const visit = "5e0def58-4f71-4634-bed1-16bc3137d42d"
  const change = { ...event, type: "operations.changed", aggregateId: visit }
  try {
    view.invalidate(change)
    await Promise.resolve()
    view.invalidate(change)
    view.invalidate({...change, version:"2", id:"old"})
    assert.equal(reads,1)
    view.invalidate({...change, aggregateId:"catalog", version:"1", id:"menu"})
    await Promise.resolve()
    view.invalidate({...change, aggregateId:"ordering", version:"1", id:"switch"})
    await Promise.resolve()
    view.invalidate({...event, id:"auth"})
    assert.equal(reads,4)
  } finally { view.stop() }
})

it("keeps invalidation bursts behind failure backoff and longer Retry-After deadlines", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 100 })
  t.mock.method(Math, "random", () => 0)
  let reads = 0
  const view = reconcile(async () => {
    reads++
    if (reads === 1) throw Error("offline")
    return reads === 2 ? 20000 : 0
  }, () => {})
  try {
    await view.refresh()
    view.invalidate(event)
    t.mock.timers.tick(4999)
    assert.equal(reads, 1)
    t.mock.timers.tick(1)
    await Promise.resolve()
    view.connection(true)
    t.mock.timers.tick(19999)
    assert.equal(reads, 2)
    t.mock.timers.tick(1)
    assert.equal(reads, 3)
  } finally { view.stop() }
})
