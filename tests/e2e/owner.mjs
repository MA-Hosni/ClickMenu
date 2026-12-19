import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { randomBytes, randomUUID } from "node:crypto"
import { cp, readFile, mkdtemp, rm, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { createServer } from "node:net"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium, expect } from "@playwright/test"
import { drizzle } from "drizzle-orm/node-postgres"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import { verifyDevelopmentDatabase } from "../../scripts/development-database-guard.mjs"
import { command, disposablePostgres, visitDatabase } from "./lifecycle.mjs"
import "../support/register-types.mjs"
import { createServer as httpServer } from "node:http"
import { createInterface } from "node:readline"
import { appendFileSync, mkdirSync } from "node:fs"
if (!process.stdout.isTTY || !process.stdin.isTTY)
  throw Error("Run in a private interactive terminal")
const usb = process.argv[2] === "--usb"
const production = usb || process.argv[2] === "--production"
if (process.argv.length > (production ? 3 : 2)) throw Error("Use owner.mjs [--production|--usb]")
let ingress

const root = fileURLToPath(new URL("../../", import.meta.url))
const require = createRequire(import.meta.url)
const { hashTableToken } = require("../../features/tables/table-operations.ts")
const {
  hashAdminPassword,
} = require("../../features/admin/auth/password-auth.ts")
const key = () => randomBytes(32).toString("base64")

const password = randomBytes(14).toString("base64url") + "Aa8!"
const container = (production ? "clickmenu-owner-build-" : "clickmenu-owner-") + randomUUID()
const work = await mkdtemp(path.join(root, ".checkout-browser-runtime-"))
const control = new AbortController()
const { signal } = control
const postgres = disposablePostgres(container, signal)
let server, browser, database, pool
const logs = path.join(root, "audit-captures")
mkdirSync(logs, { recursive: true })
const status = path.join(logs, container + ".log")
function report(message) {
  console.log(message)
  appendFileSync(status, message + "\n")
}
report("Starting " + container)

// Only the storage boundary is simulated. The real upload and image APIs own validation and metadata.
const access = randomBytes(16).toString("hex")
const objects = new Map()
const storage = httpServer(async (req, res) => {
  const name = req.url.split("?")[0]
  if (
    !req.headers.authorization?.includes("Credential=" + access + "/") ||
    !/^\/uploads\/menu-images\/[a-f0-9]{32}$/.test(name)
  ) {
    res.writeHead(403).end()
    return
  }
  try {
    if (req.method === "PUT") {
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 6000000) throw Error()
        chunks.push(chunk)
      }
      objects.set(name, Buffer.concat(chunks))
      res.writeHead(200).end()
    } else if (req.method === "GET" && objects.has(name)) {
      const data = objects.get(name)
      res.writeHead(200, { "Content-Length": data.length }).end(data)
    } else if (req.method === "DELETE") {
      objects.delete(name)
      res.writeHead(204).end()
    } else res.writeHead(404).end()
  } catch {
    res.writeHead(400).end()
  }
})
async function bind(listener, port) {
  return new Promise((resolve, reject) => {
    listener.once("error", reject)
    listener.listen(port, "127.0.0.1", () => {
      listener.removeListener("error", reject)
      resolve(listener.address().port)
    })
  })
}
async function freePort() {
  for (const candidate of [3000, 3001, 3002, 0]) {
    const probe = createServer()
    try {
      const port = await bind(probe, candidate)
      await new Promise((resolve) => probe.close(resolve))
      return port
    } catch (e) {
      if (!["EADDRINUSE", "EACCES"].includes(e.code)) throw e
    }
  }
  throw Error()
}

const tables = Array.from({ length: 9 }, (_, i) => ({
  id: randomUUID(),
  label: String(i + 1),
  token: randomBytes(32).toString("base64url"),
}))
const catalog = require("../browser/discovery-catalog.ts").discoveryCatalog(
  "home-owner"
)
catalog.categories.pop()
Object.assign(catalog.settings, {
  facebook: "https://www.facebook.com/ClickMenuDemo00000",
  instagram: "https://www.instagram.com/clickmenu_demo_00000/",
  tiktok: "https://www.tiktok.com/@clickmenu_demo_00000",
  phone: "+1 202 555 0147",
  address: "12 rue des Oliviers، تونس · +216 00 000 000",
  hours: "08:00 – 12:00 · 14:00 – 22:00",
  description:
    "Fresh breakfasts and coffee in Tunis. · Petit déjeuner et café à Tunis. · فطور وقهوة في قلب تونس.",
})
const photos = {
  eggs: "shakshuka",
  toast: "toast",
  coffee: "iced-latte",
  cake: "cheesecake",
  salad: "salad",
  pastry: "pastry",
  tea: "mint-tea",
  dessert: "orange-cake",
}
for (const item of catalog.items) item.image = null
catalog.items.find((i) => i.id === "tea").price = 4200
catalog.items[0].price = 6800
catalog.items[0].options.push({
  id: "olives",
  label: { en: "Olives", fr: "Olives", ar: "زيتون" },
  price: 600,
})
const secret = () => randomBytes(32).toString("base64url")
async function prepare(base) {
  async function call(
    endpoint,
    body,
    cookie = "",
    method = body ? "POST" : "GET"
  ) {
    signal.throwIfAborted()
    const photo = Buffer.isBuffer(body)
    const res = await fetch(base + endpoint, {
      method,
      redirect: "error",
      headers: {
        origin: base,
        cookie,
        "content-type": photo ? "image/jpeg" : "application/json",
        "idempotency-key": secret(),
      },
      body: photo ? body : JSON.stringify(body),
      signal: AbortSignal.any([signal, AbortSignal.timeout(75000)]),
    })
    if (!res.ok) {
      report("HTTP " + res.status + " during " + stage)
      throw Error()
    }
    return {
      cookie: res.headers.getSetCookie().at(-1)?.split(";")[0] ?? cookie,
      data: await res.json(),
    }
  }
  stage = "Admin login"
  const staff = (await call("/api/auth/login", { password })).cookie
  assert.ok(staff)
  const admin = (path, body, method) =>
    call("/api/admin/" + path, body, staff, method).then((r) => r.data)
  stage = "Menu"
  const menu = await admin("catalog")
  assert.ok(menu.items.length === 9)
  for (const item of menu.items) {
    if (!photos[item.id]) continue
    stage = "Local photo " + item.id
    try {
      const bytes = await readFile(
        path.join(work, "public/images", photos[item.id] + ".jpg")
      )
      const { imageId } = await admin("images", bytes)
      item.image = { kind: "uploaded", imageId }
    } catch {
      report("Skipped " + stage)
    }
  }
  stage = "Catalog review"
  const saved = await admin("catalog", menu, "PUT")
  await admin("catalog/review", { expectedRevision: saved.revision })
  // Provisional photos become public only once the catalog has attached them.
  for (const item of saved.items) {
    if (!item.image) continue
    stage = "Published photo " + item.id
    const check = await fetch(base + "/api/images/" + item.image.imageId, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
    })
    const bytes = await readFile(
      path.join(work, "public/images", photos[item.id] + ".jpg")
    )
    assert.ok(check.ok && Buffer.from(await check.arrayBuffer()).equals(bytes))
  }
  report(
    "Photos " +
      saved.items.filter((i) => i.image).length +
      " verified. Catalog reviewed."
  )
  for (const t of tables.slice(0, 2)) {
    stage = "Available table " + t.label
    const { data } = await call("/api/dine-in/context", { tableToken: t.token })
    assert.ok(data.orderingEnabled && data.state === "available" && data.claim)
  }
  report("Login, ordering and vacant tables 1 and 2 verified")
  for (const t of tables.slice(2)) {
    const n = Number(t.label)
    try {
      stage = "Table " + n + " context"
      const tableToken = t.token
      const scan = await call("/api/dine-in/context", { tableToken })
      const items = [
        { productId: "eggs", optionIds: ["olives"], quantity: 2 },
        { productId: "tea", optionIds: [], quantity: 1 },
      ]
      stage = "Table " + n + " placement"
      const {
        data: { orderId: ticket },
      } = await call(
        "/api/dine-in/orders",
        { tableToken, claim: scan.data.claim, items },
        scan.cookie
      )
      const states = ["confirmed", "preparing", "completed"]
      for (let i = 0; i < (n === 3 ? 0 : n === 4 ? 1 : 3); i++) {
        stage = "Table " + n + " " + states[i]
        await admin("operations", {
          ticket,
          status: states[i],
          expectedRevision: String(i + 1),
        })
      }
      if (n === 5) {
        stage = "Bill request"
        const owner = await call(
          "/api/dine-in/context",
          { tableToken },
          scan.cookie
        )
        await call(
          "/api/dine-in/session",
          { tableToken, claim: owner.data.claim, action: "request" },
          scan.cookie
        )
      }
      if (n >= 7) {
        stage = "History " + n
        const view = await admin("settlement?tableId=" + t.id)
        const {
          visitId,
          generation,
          expectedRevision,
          billRevision,
          outstanding: amount,
        } = view
        assert.equal(amount, 19000)
        await admin("settlement", {
          tableId: t.id,
          visitId,
          generation,
          expectedRevision,
          billRevision,
          amount,
          confirmed: true,
          ...(n === 8
            ? { outcome: "unpaid", reason: "Synthetic unpaid departure" }
            : { outcome: "paid", method: n === 9 ? "card" : "cash" }),
        })
        if (n === 9)
          await pool.query(
            `INSERT INTO payment_reversals(id,created_at,amount_millimes,device_id,command_id,payment_id,reason)
          SELECT gen_random_uuid(),created_at+1,amount_millimes,device_id,gen_random_uuid(),id,'Local demonstration' FROM payments WHERE visit_id=$1`,
            [visitId]
          )
        const receipt = await admin("settlement?visitId=" + visitId)
        assert.ok(
          receipt.collected === (n === 7 ? 19000 : 0) &&
            receipt.outstanding === (n === 8 ? 19000 : 0)
        )
      }
      report("Table " + n + " ready")
    } catch {
      signal.throwIfAborted()
      report("Optional fixture incomplete at " + stage)
    }
  }
}

async function openWindows(base) {
  stage = "Browser"
  try {
    if (!browser?.isConnected()) browser = await chromium.launch({
      channel: "chrome",
      args: ingress?.args,
      headless: false,
      handleSIGINT: false,
      handleSIGTERM: false,
    })
    for (const [route, selector] of [
      ["/", "h1"],
      ["/t/" + tables[0].token, "#menu article"],
      ["/admin/login", "input[type=password]"],
    ]) {
      const destination = route.startsWith("/t/") ? "customer menu" : route
      try {
        const ctx = await browser.newContext({
          locale: "en-US",
          viewport: null,
          serviceWorkers: "block",
        })
        await ctx.route("**/*", (r) =>
          new URL(r.request().url()).origin === base ? r.continue() : r.abort()
        )
        const page = await ctx.newPage()
        await page.goto(base + route, {
          waitUntil: "domcontentloaded",
          timeout: 60000,
        })
        await page.locator(selector).first().waitFor({ timeout: 30000 })
        if (route.startsWith("/t/")) {
          await expect(page.locator('footer a[href="tel:+12025550147"]')).toHaveCount(1)
          await expect(page.locator("#menu article .money").filter({ hasText: "Free" }).first()).toBeAttached()
          await page
            .locator("#menu article button:enabled")
            .first()
            .waitFor({ timeout: 15000 })
          await page
            .locator("#menu article img")
            .first()
            .evaluate((img) => img.decode(), undefined, { timeout: 10000 })
        }
        report("Opened " + destination)
      } catch (error) {
        report(
          "Check window " +
            destination +
            " " +
            (error.stack?.match(/owner\.mjs:\d+/)?.[0] ?? "")
        )
      }
    }
  } catch {
    report(production ? "Chrome launch failed. Check Chrome and type open to retry." : "Open any missing windows manually")
  }
}

async function owner(base) {
  await openWindows(base)
  signal.throwIfAborted()
  process.title = "ClickMenu Owner - " + base
  report("READY " + base + " " + container)
  console.log(
    "\nPrivate disposable session. Do not share or save these details."
  )
  console.log("Staff password:", password)
  for (const t of tables)
    console.log("Table " + t.label, base + "/t/" + t.token)
  console.log(
    "\n1-2 free | 3 pending | 4 confirmed | 5 bill | 6 ready | History 7-9"
  )
  console.log("Type stop then Enter here for cleanup. Leave this window open.")
  if (production) console.log("Use these pinned Chrome windows. Type open to launch fresh windows or url to repeat the HTTPS origin.")
  const input = createInterface({
    input: process.stdin,
    output: process.stdout,
  })
  let opening
  await new Promise((resolve) => {
    input.on("line", (line) => {
      const action = line.trim().toLowerCase()
      if (action === "stop") resolve()
      if (production && action === "url") console.log(base)
      if (production && action === "open" && !opening)
        opening = openWindows(base).finally(() => { opening = undefined })
    })
    input.once("close", resolve)
    input.on("SIGINT", resolve)
    signal.addEventListener("abort", resolve, { once: true })
  })
  input.close()
  await opening
}

async function seed() {
  const dbPassword = key()
  const credentials = path.join(work, "postgres.env")
  await writeFile(credentials, "POSTGRES_PASSWORD=" + dbPassword + "\n", {
    mode: 0o600,
  })
  const binding = await postgres.provision(credentials)
  await rm(credentials)
  const port = /^127\.0\.0\.1:(\d+)$/.exec(binding)?.[1]
  assert.ok(port)
  const url =
    "postgresql://postgres:" +
    encodeURIComponent(dbPassword) +
    "@127.0.0.1:" +
    port +
    "/postgres"
  stage = "PostgreSQL readiness"
  database = visitDatabase(url, signal)
  pool = database.pool
  await expect
    .poll(
      async () => {
        signal.throwIfAborted()
        try {
          return (await pool.query("SHOW server_version")).rows[0]
            .server_version
        } catch {
          return ""
        }
      },
      { timeout: 60000 }
    )
    .toMatch(/^17\./)
  stage = "migrations"
  await migrate(drizzle({ client: pool }), {
    migrationsFolder: path.join(root, "drizzle"),
    migrationsSchema: "public",
    migrationsTable: "__drizzle_migrations",
  })
  stage = "fixture setup"
  const {
    validateCatalog,
  } = require("../../features/catalog/catalog-validation.ts")
  validateCatalog(catalog)
  const now = Date.now()
  await pool.query(
    `INSERT INTO restaurant_settings (id,mode,timezone,thresholds,assistance_policy,limits) VALUES (1,'open','Africa/Tunis','{}','{}','{}') ON CONFLICT (id) DO UPDATE SET mode='open'`
  )
  await pool.query(
    "UPDATE restaurant_catalogs SET payload=$1, revision=1, updated_at=$2, price_reviewed_revision=1, price_reviewed_at=$2 WHERE id=1",
    [catalog, now]
  )
  for (const t of tables)
    await pool.query(
      "INSERT INTO restaurant_tables (id,label,qr_token_hash,qr_status,created_at,updated_at) VALUES ($1,$2,$3,'active',$4,$4)",
      [t.id, t.label, hashTableToken(t.token), now]
    )
  await pool.query(
    `WITH inserted AS (
    INSERT INTO admin_credentials (id,password_hash,credential_version,password_changed_at)
    VALUES (1,$1,1,$2) RETURNING id)
    INSERT INTO admin_audit_events (id,action,actor,created_at) SELECT $3,'initialized','cli',$2 FROM inserted`,
    [await hashAdminPassword(password), now, randomUUID()]
  )
  return url
}

async function start(url) {
  // Copy only application sources. Never load the developer's environment or build cache.
  for (const name of [
    "app",
    "components",
    "features",
    "lib",
    "db",
    "public",
    "package.json",
    "tsconfig.json",
    "proxy.ts",
    "postcss.config.mjs",
    "instrumentation.ts",
    "instrumentation-client.ts",
  ])
    await cp(path.join(root, name), path.join(work, name), { recursive: true })
  await writeFile(
    path.join(work, "next.config.mjs"),
    'import config from "../next.config.ts"; export default { ...config, devIndicators: false };'
  )
  const storagePort = await bind(storage, 0)
  if (production) {
    stage = "local HTTPS certificate and listener"
    const { localIngress } = await import("./owner-https.mjs")
    ingress = await localIngress(work, bind, signal, usb)
  }
  let port = production ? undefined : await freePort()
  const baseURL = ingress?.url ?? "http://127.0.0.1:" + port
  report("Loopback " + baseURL + " image storage " + storagePort)
  const env = {
    NODE_ENV: production ? "production" : "development",
    ...(production ? {
      TRUSTED_INGRESS_MODE: "proxy-overwrite",
      TRUSTED_CLIENT_IP_HEADER: "x-real-ip",
      SECURITY_HEADERS_CSP_MODE: "enforce",
    } : {}),
    NEXT_TELEMETRY_DISABLED: "1",
    DATABASE_DRIVER: "postgres",
    DATABASE_URL: url,
    CLICKMENU_V2_ENABLED: "true",
    DINE_IN_ORDER_INTAKE_ENABLED: "true",
    ORDER_TRACKING_RECOVERY_KEY: key(),
    TABLE_QR_RECOVERY_KEY: key(),
    SITE_URL: baseURL,
    REALTIME_ENABLED: "false",
    AWS_ENDPOINT_URL_S3: "http://127.0.0.1:" + storagePort,
    AWS_ACCESS_KEY_ID: access,
    AWS_SECRET_ACCESS_KEY: key(),
    AWS_EC2_METADATA_DISABLED: "true",
    AWS_REGION: "eu-central-1",
  }
  for (const k of [
    "PATH",
    "Path",
    "SystemRoot",
    "WINDIR",
    "TEMP",
    "TMP",
    "USERPROFILE",
    "LOCALAPPDATA",
    "APPDATA",
    "ProgramFiles",
    "PATHEXT",
    "ComSpec",
  ])
    if (process.env[k]) env[k] = process.env[k]
  assert.ok(verifyDevelopmentDatabase(env).ok)
  signal.throwIfAborted()
  const next = path.join(root, "node_modules/next/dist/bin/next")
  if (production) {
    stage = "isolated production build"
    report("Building a fresh local copy. Keep this terminal open.")
    server = spawn(process.execPath, [next, "build", "--webpack"], {
      cwd: work, env, windowsHide: true, detached: process.platform !== "win32", stdio: "ignore",
    })
    await new Promise((resolve, reject) => {
      const timeout = AbortSignal.any([signal, AbortSignal.timeout(600000)])
      const stop = () => reject(Error("Build interrupted"))
      timeout.addEventListener("abort", stop, { once: true })
      server.once("error", reject)
      server.once("exit", code => {
        timeout.removeEventListener("abort", stop)
        if (code === 0) resolve()
        else reject(Error("Build failed"))
      })
    })
    signal.throwIfAborted()
    stage = "private source-map check"
    const { readdir } = await import("node:fs/promises")
    const assets = await readdir(path.join(work, ".next/static"), { recursive: true })
    assert.ok(!assets.some(asset => asset.endsWith(".map")))
    stage = "next start"
    const probe = createServer()
    port = await bind(probe, 0)
    await new Promise(resolve => probe.close(resolve))
  }
  server = spawn(
    process.execPath,
    [
      next,
      ...(production ? ["start"] : ["dev", "--webpack"]),
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    {
      cwd: work,
      env,
      windowsHide: true,
      detached: process.platform !== "win32",
      stdio: production ? ["ignore", "pipe", "ignore"] : "ignore",
    }
  )
  let failed = false
  if (production) {
    // Wait for our own child to bind before proxying even a health request.
    let startup = ""
    server.stdout.on("data", chunk => {
      startup = (startup + chunk).slice(-1024)
      if (/Ready in/i.test(startup)) ingress.forward(port)
    })
    server.once("exit", () => {
      ingress.forward(undefined)
      if (!stopping) interrupt()
    })
  }
  server.once("error", () => {
    failed = true
  })
  await expect
    .poll(
      async () => {
        if (failed || server.exitCode !== null || signal.aborted)
          throw Error("Server stopped")
        try {
          return (
            await fetch(baseURL + "/api/health/live", {
              signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
            })
          ).ok
        } catch {
          return false
        }
      },
      { timeout: 90000 }
    )
    .toBe(true)
  if (production) return baseURL
  // Compile the local routes before interactive navigation. GET on mutation-only routes returns 405.
  for (const route of [
    "/admin/login",
    "/admin/tables",
    "/admin/orders",
    "/admin/history",
    "/api/me",
    "/api/auth/login",
    "/api/admin/settlement",
    "/api/admin/catalog",
    "/api/dine-in/session",
    "/api/dine-in/orders",
    "/api/dine-in/context",
    "/",
  ]) {
    signal.throwIfAborted()
    const response = await fetch(baseURL + route, {
      redirect: "manual",
      signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
    })
    await response.body?.cancel()
  }
  return baseURL
}

function interrupt() {
  control.abort()
  void browser?.close().catch(() => {
    process.exitCode = 1
  })
}
process.on("SIGINT", interrupt)
process.on("SIGTERM", interrupt)
let stage = "Docker provisioning"
let stopping = false
try {
  const url = await seed()
  stage = "application readiness"
  const baseURL = await start(url)
  signal.throwIfAborted()
  await prepare(baseURL)
  await owner(baseURL)
} catch (error) {
  report(
    "Stopped during " +
      stage +
      " " +
      (error.stack?.match(/owner\.mjs:\d+/)?.[0] ?? "")
  )
  console.error(
    "Failed during",
    stage,
    signal.aborted
      ? "Interrupted"
      : error.name === "TimeoutError"
        ? "Timeout"
        : "Failed",
    error.stack?.match(/(?:run-)?visit\.mjs:\d+/)?.[0] ?? ""
  )
  process.exitCode = 1
} finally {
  stopping = true
  ingress?.close()
  const cleanup = async (label, fn) => {
    try {
      await fn()
    } catch {
      process.exitCode = 1
      console.error("Cleanup failed:", label)
    }
  }
  await cleanup("browser", () => browser?.close())
  await cleanup("application server", async () => {
    if (!server?.pid || server.exitCode !== null || server.signalCode !== null)
      return
    try {
      if (process.platform === "win32")
        await command(
          "taskkill.exe",
          ["/PID", String(server.pid), "/T", "/F"],
          15000
        )
      else process.kill(-server.pid, "SIGTERM")
    } catch (error) {
      server.kill("SIGKILL")
      throw error
    }
  })
  storage.closeAllConnections()
  storage.close()
  await cleanup("database connections", () => database?.close())
  await cleanup("PostgreSQL container", postgres.remove)
  await cleanup("isolated app", () =>
    rm(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 })
  )
  if (signal.aborted) process.exitCode = 1
  report(
    process.exitCode ? "Stopped. Check cleanup." : "Stopped and cleaned up."
  )
}
