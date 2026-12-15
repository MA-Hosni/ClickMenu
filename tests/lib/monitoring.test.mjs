import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { test } from "node:test"
import "../support/register-types.mjs"

const requireTs = createRequire(import.meta.url)
const { safeEvent, routeTemplate } = requireTs("../../lib/monitoring/privacy.ts")
const { report, runtime } = requireTs("../../lib/monitoring/report.ts")
const release = "b".repeat(40)
const dsn = "https://" + "a".repeat(32) + "@o0.ingest.us.sentry.io/1"

test("only explicitly enabled production builds expose public settings and one additional CSP origin", async () => {
  const original = process.env
  const path = requireTs.resolve("../../next.config.ts")
  try {
    for (const [overrides, active] of [
      [{ SENTRY_ENABLED: undefined }, false], [{ VERCEL_ENV: "preview" }, false],
      [{ NODE_ENV: "development" }, false], [{ GITHUB_ACTIONS: "true" }, false],
      [{ VERCEL_GIT_COMMIT_SHA: "bad" }, false], [{ SENTRY_DSN: "" }, false],
      [{ SENTRY_DSN: dsn.replace(".io", ".io.invalid") }, false], [{}, true],
    ]) {
      process.env = { NODE_ENV: "production", VERCEL_ENV: "production", VERCEL_GIT_COMMIT_SHA: release,
        CLICKMENU_V2_ENABLED: "true", REALTIME_ENABLED: "true",
        SENTRY_ENABLED: "true", SENTRY_DSN: dsn, SENTRY_AUTH_TOKEN: "CANARY", ...overrides }
      delete requireTs.cache[path]
      const config = requireTs(path).default
      assert.deepEqual(config.env, { CLICKMENU_ERROR_DSN: active ? dsn : "", CLICKMENU_ERROR_RELEASE: active ? release : "" })
      const groups = await config.headers()
      for (const group of groups.slice(0, 2)) {
        const connect = group.headers[0].value.split("; ").find(s => s.startsWith("connect-src"))
        assert.equal(connect, "connect-src 'self'" + (group.source.startsWith("/admin") ? " wss://main.realtime.ably.net" : "") +
          (active ? " https://o0.ingest.us.sentry.io" : ""))
      }
    }
  } finally {
    process.env = original
    delete requireTs.cache[path]
  }
})

test("dynamic segments are never returned as route names", () => {
  for (const route of ["/t/[token]", "/track/[orderId]", "/api/images/[id]", "/api/admin/tables/[id]",
    "/api/admin/tables/[id]/recover", "/api/admin/tables/[id]/rotate", "/api/dine-in/orders/[id]/tracking",
    "/api/admin/dine-in/orders/[id]"]) {
    assert.equal(routeTemplate(route.replace(/\[.+?\]/, "CANARY") + "?key=CANARY#CANARY"), route)
  }
  assert.equal(routeTemplate("/CANARY/other"), "other")
})

test("only compiled locations survive, without application text or source context", () => {
  const file = "/_next/static/chunks/05o7eczylwdbx.js"
  const input = {
    tags: { area: "checkout", route: "/t/CANARY", secret: "CANARY" },
    debug_meta: { images: [{ code_file: file, debug_id: "11111111-2222-3333-4444-555555555555" }] },
    message: "CANARY", transaction: "CANARY", user: { id: "CANARY" },
    breadcrumbs: [{ message: "CANARY" }], contexts: { nested: { db: "CANARY" } },
    request: { data: "CANARY", cookies: "CANARY", headers: { Authorization: "CANARY" } },
    exception: { values: [{ type: "CANARY", value: "CANARY", stacktrace: { frames: [
      { filename: "https://CANARY" + file, lineno: 2, colno: 4, function: "CANARY", context_line: "CANARY", vars: { amount: 123456 } },
      { filename: "postgres://CANARY", lineno: 1, colno: 9 },
    ] } }] },
  }
  const clean = safeEvent(input, release)
  assert.doesNotMatch(JSON.stringify(clean), /CANARY|123456|11111111/)
  assert.deepEqual(clean.exception.values[0].stacktrace.frames, [{ filename: "app://" + file, lineno: 2, colno: 4, in_app: true }])
  assert.equal(safeEvent({ ...input, tags: { area: "CANARY" } }, release), null)
})

test("operation mapping ignores expected rejections and preserves responses even when reporting throws", () => {
  const { operationError } = requireTs("../../app/api/admin/operation-error.ts")
  const { ApiError } = requireTs("../../lib/api-error.ts")
  const captured = []
  runtime.clickMenuReport = (error, area) => { captured.push(area); throw new Error("offline") }
  try {
    for (const status of [400, 401, 403, 404, 409, 429]) assert.equal(operationError(new ApiError("rejected", status)).status, status)
    assert.equal(operationError(Object.assign(new Error("unexpected"), { status: 400 }), "settlement").status, 503)
    assert.deepEqual(captured, ["settlement"])
  } finally {
    delete runtime.clickMenuReport
  }
})

test("real SDK serializes only allowlisted errors, deduplicates, and tolerates failed transport", async t => {
  const sentry = requireTs("@sentry/nextjs")
  const { start } = requireTs("../../lib/monitoring/sdk.ts")
  const requests = []
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    requests.push(options)
    if (requests.length > 1) throw new Error("offline")
    return new Response(null, { status: 200 })
  })
  try {
    start("", release)
    assert.equal(runtime.clickMenuReport, undefined)
    const tasks = []
    start(dsn, release, task => tasks.push(task))
    const client = sentry.getClient()
    start(dsn, release)
    assert.equal(client, sentry.getClient())
    sentry.addBreadcrumb({ message: "CANARY" })
    sentry.setContext("settlement", { reason: "CANARY", amount: 987654 })
    sentry.setExtra("request", { headers: { Authorization: "CANARY", Cookie: "CANARY" }, note: "CANARY" })
    sentry.setUser({ id: "CANARY" })
    const failure = new TypeError("SELECT CANARY FROM orders WHERE id = CANARY")
    report(failure, "checkout", "/t/CANARY?tracking=CANARY")
    report(failure, "server")
    report(new TypeError("CANARY"), "checkout", "/t/another")
    report(Object.assign(new Error(), { digest: "NEXT_REDIRECT;replace;/CANARY" }), "server")
    await Promise.all(tasks.map(task => task()))
    assert.equal(tasks.length, 2)
    assert.equal(requests.length, 1)
    const [{ body, credentials, referrerPolicy }] = requests
    assert.equal(credentials, "omit")
    assert.equal(referrerPolicy, "no-referrer")
    assert.doesNotMatch(body, /CANARY|987654|SELECT|Cookie|Authorization|breadcrumbs|contexts/)
    const [header, item, event] = body.split("\n").map(line => JSON.parse(line))
    assert.deepEqual(Object.keys(header).sort(), ["event_id", "sent_at"])
    assert.deepEqual(item, { type: "event" })
    assert.deepEqual(event.tags, { area: "checkout", route: "/t/[token]" })
    assert.equal(event.release, release)
    report(new Error("CANARY"), "database")
    await sentry.flush(1500)
    assert.equal(requests.length, 2)
  } finally {
    delete runtime.clickMenuReport
    await sentry.close(1500)
  }
})

test("Next entry points initialize only with build constants and handle early browser errors", async t => {
  const sdk = requireTs("../../lib/monitoring/sdk.ts")
  const original = process.env
  const browser = new EventTarget()
  const path = requireTs.resolve("../../instrumentation-client.ts")
  const calls = []
  const start = t.mock.method(sdk, "start", () => { runtime.clickMenuReport = (...args) => calls.push(args) })
  try {
    const { register, onRequestError } = requireTs("../../instrumentation.ts")
    process.env = { NEXT_RUNTIME: "nodejs" }
    await register()
    assert.equal(start.mock.callCount(), 0)
    process.env.CLICKMENU_ERROR_DSN = dsn
    process.env.CLICKMENU_ERROR_RELEASE = release
    await register()
    onRequestError(new Error("CANARY"), {}, { routePath: "/api/admin/settlement" })
    assert.equal(calls[0][1], "server")
    delete runtime.clickMenuReport
    globalThis.window = browser
    globalThis.location = { pathname: "/menu" }
    requireTs(path)
    browser.dispatchEvent(Object.assign(new Event("error"), { error: new Error("CANARY") }))
    browser.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: new TypeError("Failed to fetch") }))
    await runtime.monitoringReady
    assert.equal(start.mock.callCount(), 2)
    assert.deepEqual(calls.map(([, area]) => area), ["server", "browser"])
  } finally {
    process.env = original
    delete globalThis.window
    delete globalThis.location
    delete runtime.clickMenuReport
    delete runtime.monitoringReady
    delete requireTs.cache[path]
  }
})
