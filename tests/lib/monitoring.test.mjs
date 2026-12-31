import assert from "node:assert/strict"
import { readdirSync } from "node:fs"
import { createRequire } from "node:module"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, relative } from "node:path"
import { test } from "node:test"
import "../support/register-types.mjs"

const requireTs = createRequire(import.meta.url)
const { safeEvent, routeTemplate } = requireTs("../../lib/monitoring/privacy.ts")
const { report, runtime } = requireTs("../../lib/monitoring/report.ts")
const release = "b".repeat(40)
test("Sentry's installed bundler finds only intended source-map artifacts", async () => {
  // Exercise the consumer of the scoped glob override, without a DSN or upload.
  const plugin = dirname(requireTs.resolve("@sentry/bundler-plugins/package.json"))
  const { globFiles } = requireTs(join(plugin, "build/cjs/core/glob.js"))
  const cwd = await mkdtemp(join(tmpdir(), "clickmenu-maps-"))
  try {
    await mkdir(join(cwd, "chunks", "nested"), {recursive:true})
    await mkdir(join(cwd, "directory.map"))
    for (const name of ["entry.js", "chunks/nested/entry.js.map", "ignored.map", "other.txt"])
      await writeFile(join(cwd, name), "fixture")
    const files = await globFiles(["**/*.js", "**/*.map"], { cwd, ignore: ["**/ignored.map"] })
    assert.deepEqual(files.map(file => relative(cwd, file)).sort(), [join("chunks","nested","entry.js.map"), "entry.js"])
    assert.deepEqual(await globFiles("**/*.missing", {cwd}), [])
  } finally {
    await rm(cwd, {recursive:true,force:true})
  }
})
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
        REALTIME_ENABLED: "true",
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

test("every application page and handler has an exact template before matching dynamic IDs", () => {
  const files = readdirSync(new URL("../../app/", import.meta.url), { recursive: true })
  for (const file of files) {
    const path = file.replaceAll("\\", "/")
    if (!/(^|\/)(page\.tsx|route\.ts)$/.test(path)) continue
    const route = "/" + path.split("/").slice(0, -1).join("/")
    assert.equal(routeTemplate(route + "?token=CANARY#CANARY"), route)
  }
  assert.equal(routeTemplate("/api/admin/orders?private=CANARY"), "other")
  assert.equal(routeTemplate("/"), "/")
  assert.equal(routeTemplate("/api/admin/tables/overview"), "/api/admin/tables/overview")
  assert.equal(routeTemplate("/api/admin/dine-in/orders/summary"), "/api/admin/dine-in/orders/summary")
  assert.equal(routeTemplate("/api/admin/tables/CANARY/unknown"), "other")
})

test("absent, empty and fully rejected stacks omit both trace and debug metadata", () => {
  for (const stacktrace of [undefined, { frames: [] }, { frames: [
    { filename: "<anonymous>", lineno: 1, colno: 1 },
    { filename: "/_next/static/chunks/05o7eczylwdbx.js?key=CANARY", lineno: 1, colno: 1 },
    { filename: "/.next/server/chunks/features_orders_CANARY_1zg2c5w9lmhnq._.js", lineno: 1, colno: 1 },
  ] }]) {
    const clean = safeEvent({ tags: { area: "browser" }, exception: { values: [{ stacktrace }] } }, release)
    assert.equal(Object.hasOwn(clean.exception.values[0], "stacktrace"), false)
    assert.equal(Object.hasOwn(clean, "debug_meta"), false)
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

test("only retained application chunks can carry registered debug IDs", t => {
  const debugId = "11111111-2222-3333-4444-555555555555"
  const file = "/.next/server/chunks/features_orders_settlement_ts_0b919aobv-kzh._.js"
  const saved = globalThis._debugIds
  globalThis._debugIds = { build: debugId }
  t.after(() => {
    if (saved === undefined) delete globalThis._debugIds
    else globalThis._debugIds = saved
  })
  const clean = filenames => safeEvent({
    tags: { area: "server" },
    debug_meta: { images: [{ code_file: "/CANARY" + file, debug_id: debugId }] },
    exception: { values: [{ stacktrace: { frames: filenames.map(filename => ({ filename, lineno: 2, colno: 4 })) } }] },
  }, release)
  assert.equal(clean([]).debug_meta, undefined)
  const browser = "/_next/static/chunks/turbopack-077hmtqrhcoji.js"
  assert.equal(clean([browser]).debug_meta, undefined)
  const files = [browser, file, "/.next/server/chunks/ssr/components_ui_button_tsx_0ej40b463heb2._.js",
    "/.next/server/chunks/1oeh_server_app_api_admin_tables_[id]_rotate_route_actions_00a246b4c81zx.js"]
  const event = clean([...files, "/.next/server/chunks/CANARY_0b919aobv-kzh._.js", browser + "#CANARY",
    "https://example.invalid/?token=CANARY" + browser, file.replace("settlement", "CANARY")])
  assert.deepEqual(event.exception.values[0].stacktrace.frames.map(f => f.filename), files.map(f => "app://" + f))
  assert.deepEqual(event.debug_meta.images, [{ type: "sourcemap", code_file: "app://" + file, debug_id: debugId }])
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
    if (requests.length > 3) throw new Error("offline")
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
    assert.equal(Object.hasOwn(event.exception.values[0], "stacktrace"), false)
    const consoleError = new Error("CANARY")
    consoleError.stack = "Error: CANARY\n    at <anonymous>:1:1"
    report(consoleError, "browser", "/?qr=CANARY#CANARY")
    const server = new Error("CANARY")
    const chunk = "/.next/server/chunks/features_orders_settlement_ts_0b919aobv-kzh._.js"
    server.stack = "Error: CANARY\n    at settle (/var/task/CANARY" + chunk + ":2:4)"
    report(server, "server", "/api/admin/settlement")
    await sentry.flush(1500)
    assert.equal(requests.length, 3)
    const events = requests.slice(1).map(request => {
      assert.doesNotMatch(request.body, /CANARY|987654|SELECT|Cookie|Authorization|breadcrumbs|contexts/)
      return JSON.parse(request.body.split("\n")[2])
    })
    const browser = events.find(e => e.tags.area === "browser")
    assert.equal(browser.tags.route, "/")
    assert.equal(Object.hasOwn(browser.exception.values[0], "stacktrace"), false)
    const backend = events.find(e => e.tags.area === "server")
    assert.deepEqual(backend.exception.values[0].stacktrace.frames, [
      { filename: "app://" + chunk, lineno: 2, colno: 4, in_app: true },
    ])
    report(new Error("CANARY"), "database")
    await sentry.flush(1500)
    assert.equal(requests.length, 4)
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
