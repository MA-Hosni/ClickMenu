import "../support/disable-realtime.mjs"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { randomBytes, randomUUID } from "node:crypto"
import { readdir, cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { createServer } from "node:net"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium, expect } from "@playwright/test"
import { drizzle } from "drizzle-orm/node-postgres"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import { LifecycleError, replacement, stopChild } from "./server-lifecycle.mjs"
import { disposablePostgres, visitDatabase } from "./lifecycle.mjs"
import "../support/register-types.mjs"
import { createTestCatalog } from "../support/catalog-fixture.mjs"
import { visit } from "./visit.mjs"

const directoryArgs = process.argv.slice(2)
const directory = directoryArgs.includes("--directory")
const selection = directory || directoryArgs.some(a => /^-+corrective|^--(?:review-directory|directory-)/.test(a))
  ? (await import("./directory-run.mjs")).directoryMode(directoryArgs)
  : undefined
const root = fileURLToPath(new URL("../../", import.meta.url))
const require = createRequire(import.meta.url)
const { hashTableToken } = require("../../features/tables/table-operations.ts")
const {
  hashAdminPassword,
} = require("../../features/admin/auth/password-auth.ts")
const key = () => randomBytes(32).toString("base64")
const table = randomBytes(32).toString("base64url")
const password = key()
const container = "clickmenu-visit-" + randomUUID()
const mode = process.argv.find(arg=>arg.startsWith("--member="))?.slice(9) ??
  (process.argv.includes("--accounting") ? "automatic" : undefined)
const pressure = process.argv.includes("--pressure")
const recovery = process.argv.includes("--recovery")
const perf = process.argv.includes("--perf")
const perfDev = perf && process.argv.includes("--development")
const capacity = pressure || recovery || process.argv.includes("--capacity") || (perf && !perfDev)
if (perf) assert.ok(!pressure && !recovery && !mode && !process.argv.includes("--club") && !process.argv.includes("--commercial"))
assert.ok([pressure, recovery, process.argv.includes("--capacity")].filter(Boolean).length <= 1)
const commercialMode = process.argv.includes("--commercial")
if (commercialMode) {
  assert.ok(!capacity && mode === undefined && !process.argv.includes("--club"),
    "--commercial requires a separate run")
}
if(mode) assert.ok(["automatic","cashier","lookup"].includes(mode) && !capacity)
const work = await mkdtemp(path.join(root, ".checkout-browser-runtime-"))
let profile
const control = new AbortController()
const { signal } = control
const postgres = disposablePostgres(container, signal)
let restart, server, browser, database, pool, ingress, realtime
let club, association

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
  const catalog = createTestCatalog()
  catalog.revision = 1
  Object.assign(catalog.settings, {
    name: "Café Olive",
    ...(process.argv.includes("--club") && { publicUrl: "https://olive.example/menu?table=5#menu" }),
    tagline: "",
    hours: "08:00 – 22:00",
    address: "Tunis",
    description: "",
  })
  catalog.categories[0].name.en = "Breakfast"
  const [dish, tea] = catalog.items
  dish.name.en = "Shakshuka"
  dish.options[0].label.en = "Olives"
  dish.options[1].label.en = "Herbs"
  tea.name.en = "Mint tea"
  if (commercialMode) {
    Object.assign(catalog.categories[0].name, { ar: "الفطور", fr: "Petit-déjeuner" })
    Object.assign(dish.name, { ar: "شكشوكة", fr: "Chakchouka" })
    Object.assign(tea.name, { ar: "شاي بالنعناع", fr: "Thé à la menthe" })
    Object.assign(dish.options[0].label, { ar: "زيتون", fr: "Olives" })
    Object.assign(dish.options[1].label, { ar: "أعشاب", fr: "Herbes" })
  }
  if (process.argv.includes("--dish-cap")) dish.price = 15000
  if (process.argv.includes("--caps")) {
    dish.price = 1000
    dish.options[0].price = 500
  }
  if (process.argv.includes("--large")) {
    const maximum = process.argv.includes("--maximum")
    const category = maximum ? "c".repeat(64) : randomUUID()
    catalog.categories[0].id = category
    catalog.items = Array.from({length:maximum?100:30}, (_, i) => ({
      ...dish, category, id: maximum ? String(i).padStart(9,"p") : randomUUID(), price: 1000,
      name: {...dish.name, en: "Shakshuka " + (i+1)},
      options: Array.from({length:maximum?12:4}, (_, j) => ({
        ...dish.options[0], id:maximum ? String(j).padStart(9,"o") : randomUUID(), price: 100, label: {...dish.options[0].label, en:"Extra "+(j+1)}
      }))
    }))
    require("../../features/catalog/catalog-validation.ts").validateCatalog(catalog)
  }
  if(process.argv.includes("--visual")) {
    const long="Café Olive · الزيتون ١٢٣ • spécialité maison"
    dish.name.ar=long+" · "+long
    catalog.categories[0].name.ar=long
    catalog.settings.name+= " "+long
  }
  const now = Date.now()
  await pool.query(
    `INSERT INTO restaurant_settings (id,mode,timezone,thresholds,assistance_policy,limits) VALUES (1,'open','Africa/Tunis','{}','{}','{}') ON CONFLICT (id) DO UPDATE SET mode='open'`
  )
  await pool.query(
    "UPDATE restaurant_catalogs SET payload=$1, revision=1, updated_at=$2, price_reviewed_revision=1, price_reviewed_at=$2 WHERE id=1",
    [catalog, now]
  )
  await pool.query(
    "INSERT INTO restaurant_tables (id,label,qr_token_hash,qr_status,created_at,updated_at) VALUES ($1,'5',$2,'active',$3,$3)",
    [randomUUID(), hashTableToken(table), now]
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
  if (capacity) {
    assert.ok(
      !(await readdir(root)).some(
        (name) => name.startsWith(".env") && name !== ".env.example"
      ),
      "Use a clean worktree without environment files"
    )
  } else {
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
      await cp(path.join(root, name), path.join(work, name), {
        recursive: true,
      })
    if (club) {
      await mkdir(path.join(work, "app/club-preview"))
      await cp(path.join(root, "tests/e2e/club-preview.jsx"), path.join(work, "app/club-preview/page.jsx"))
    }
    await writeFile(
      path.join(work, "next.config.mjs"),
      'import config from "../next.config.ts"; export default { ...config, devIndicators: false };'
    )
  }
  const listener = createServer()
  await new Promise((resolve, reject) =>
    listener.once("error", reject).listen(0, "127.0.0.1", resolve)
  )
  const { port } = listener.address()
  await new Promise((resolve) => listener.close(resolve))
  const baseURL = "http://127.0.0.1:" + port
  if (capacity && !pressure) {
    const { localIngress } = await import("./restaurant-load.mjs")
    ingress = await localIngress(work, port)
  }
  if (!capacity && process.argv.includes("--realtime")) {
    const { isolatedRealtime } = await import("./realtime.mjs")
    realtime = await isolatedRealtime(work, pool, profile?.experiment)
  }
  const env = {
    NODE_ENV: capacity ? "production" : "development",
    NEXT_TELEMETRY_DISABLED: "1",
    DATABASE_DRIVER: "postgres",
    DATABASE_URL: url,
    ORDER_TRACKING_RECOVERY_KEY: key(),
    TABLE_QR_RECOVERY_KEY: key(),
    ...((capacity && !pressure || perf) && {CLICKMENU_ASSOCIATION_ENABLED:"1", MEMBER_OTP_KEY:key()}),
    ...(profile?.probe && {CM_PERF_DIR:profile.dir}),
    // Exercise local mutations with the same public origin and ingress settings as Vercel.
    SITE_URL: pressure ? "https://127.0.0.1" : (ingress?.origin ?? "https://menu.example.invalid"),
    TRUSTED_INGRESS_MODE: capacity ? "proxy-overwrite" : "vercel",
    TRUSTED_CLIENT_IP_HEADER: "x-real-ip",
    REALTIME_ENABLED: "false",
    ...club?.env,
    ...association?.env,
    ...realtime?.env,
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
  assert.equal(env.DATABASE_DRIVER, "postgres")
  assert.equal(env.DATABASE_URL, url)
  assert.equal(env.DATABASE_URL_POOLED, undefined)
  if (process.argv.includes("--disable-after-link")) {
    assert.ok(mode === "cashier" && !realtime && !process.argv.includes("--acknowledged"))
    association.disable = replacement(() => server, signal, async () => {
      delete env.CLICKMENU_ASSOCIATION_ENABLED
      await launch(env, port, baseURL)
    })
  }
  if (recovery) restart = replacement(() => server, signal, () => launch(env, port, baseURL))
  return launch(env, port, baseURL)
}

async function launch(env, port, baseURL) {
  signal.throwIfAborted()
  server = spawn(
    process.execPath,
    [
      ...(profile?.probe ? ["--import", new URL("../perf/driver.mjs",import.meta.url).href] : []),
      path.join(root, "node_modules/next/dist/bin/next"),
      ...(capacity ? ["start"] : perfDev ? ["dev"] : ["dev", "--webpack"]),
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    {
      cwd: capacity ? root : work,
      env,
      windowsHide: true,
      detached: process.platform !== "win32",
      stdio: "ignore",
    }
  )
  let failed = false
  server.once("error", () => {
    failed = true
  })
  await expect
    .poll(
      async () => {
        signal.throwIfAborted()
        if (failed || server.exitCode !== null || server.signalCode !== null)
          throw new LifecycleError("Server stopped during launch: " + (server.signalCode ?? server.exitCode ?? "spawn error"))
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
  if (pressure || club || perfDev) return baseURL
  if (capacity) return ingress.origin
  // Compile the local routes before interactive navigation. GET on mutation-only routes returns 405.
  for (const route of [
    ...(association ? [
      "/club",
      "/api/club/challenges",
      "/api/club/challenges/verify",
      "/api/admin/settlement/member",
    ] : []),
    ...(process.argv.includes("--admin-issued") ? ["/admin/club", "/api/admin/club"] : []),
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
try {
  if (perf) {
    const { configure } = await import("../perf/baseline.mjs")
    profile = await configure(root)
  }
  if (directory) {
    assert.ok(capacity && !perf && process.env.DIRECTORY_OUTPUT)
    profile = { probe: true, dir: process.env.DIRECTORY_OUTPUT }
    await writeFile(path.join(profile.dir, "delay"), "0")
  }
  const url = await seed()
  if (process.argv.includes("--club")) {
    assert.ok(!capacity)
    const { clubFixture } = process.argv.includes("--campaign-recovery")
      ? await import("./campaign-recovery.mjs")
      : await import("./club.mjs")
    club = await clubFixture(key)
    if(process.argv.includes("--campaigns")){
      const {campaignStorage}=await import("./campaigns.mjs")
      const {cronKey}=await import("./campaigns.mjs")
      cronKey(club.env.CRON_SECRET,club.env.CLUB_SMTP_CAPTURE_PORT)
      const store=await campaignStorage()
      Object.assign(club.env,store.env)
      const close=club.close
      club.close=()=>{close();store.close()}
    }
  }
  if (process.argv.includes("--stamps")) {
    const { publishStamps } = await import("./accounting.mjs")
    await publishStamps(pool,5)
  }
  if (mode) {
    const { associationFixture } = await import("./visit-member.mjs")
    association = await associationFixture(pool,mode,key)
    if(process.argv.includes("--campaign-issued")){
      assert.ok(process.argv.includes("--admin-issued") && (process.argv.includes("--voucher") || process.argv.includes("--library")))
      const {cronKey}=await import("./campaigns.mjs")
      association.env.CRON_SECRET=key()
      cronKey(association.env.CRON_SECRET)
    }
    if (process.argv.includes("--rewards")) {
      const { seedRewards } = await import("./rewards.mjs")
      await seedRewards(pool)
    }
  }
  stage = "application readiness"
  const baseURL = await start(url)
  signal.throwIfAborted()
  if (pressure) {
    const { pressureRun } = await import("./restaurant-pressure.mjs")
    stage = "pressure waves"
    try {
      await pressureRun({ baseURL, pool, table, signal })
    } catch (error) {
      // Stop sibling waves too if a request fails before the next scheduled batch.
      if (!signal.aborted) control.abort(error)
      throw error
    }
  } else {
    const engine = directory && process.env.DIRECTORY_ENGINE
    browser = engine === "firefox" || engine === "webkit"
      ? await (await import("@playwright/test"))[engine].launch()
      : await chromium.launch({ channel: "chrome" })
    signal.throwIfAborted()
    if (directory) {
      assert.ok(capacity)
      const { directoryRun } = await import("./directory-run.mjs")
      await directoryRun(browser, baseURL, pool, password, selection)
    } else if (perf) {
      stage = "performance baseline"
      await profile.run({ browser, baseURL, pool, password, signal, hashTableToken, realtime })
    } else if (commercialMode) {
      stage = "commercial acceptance"
      const { commercial } = await import("./commercial.mjs")
      await commercial({ browser, baseURL, pool, table, password })
    } else if (club && process.argv.includes("--workspace")) {
      stage = "Club workspace"
      const { workspace } = await import("./club-workspace.mjs")
      await workspace(browser, baseURL, pool, password)
    } else if (club && process.argv.includes("--polish")) {
      stage = "Public Club presentation"
      const { clubLanding } = await import("./club-landing.mjs")
      await clubLanding(browser, baseURL, pool)
    } else if (club) {
      stage = "Club authentication"
      await club.verify(browser, baseURL, pool, table, password)
    } else if (capacity) {
      const { restaurantLoad } = await import("./restaurant-load.mjs")
      await restaurantLoad({
        recovery, container, restart,
        browser,
        baseURL,
        pool,
        table,
        password,
        signal,
        ingress,
      })
    } else {
      const parent = path.join(root, "audit-captures")
      await mkdir(parent, { recursive: true })
      const output = await mkdtemp(path.join(parent, "g5-visit-"))
      console.log("Audit screenshots:", output)
      await visit({
        association,
        realtime,
        browser,
        baseURL,
        pool,
        table,
        password,
        output,
        step(name) {
          stage = name
          console.log(name)
        },
      })
      const videos = (await readdir(output)).filter(file=>file.endsWith(".webm")).sort()
      if (!process.argv.includes("--record")) assert.deepEqual(videos,[])
      else if (process.argv.includes("--accounting")) assert.deepEqual(videos,["customer.webm","staff.webm"])
    }
  }
  signal.throwIfAborted()
} catch (error) {
  console.error(
    "Visit failed during",
    stage, error instanceof LifecycleError || /^(Timed out waiting for|Page closed waiting for|Unexpected directory page error)/.test(error.message) ? error.message : "",
    signal.aborted && signal.reason?.name === "AbortError"
      ? "Interrupted"
      : error.name === "TimeoutError"
        ? "Timeout"
        : "Failed",
    error.stack?.match(/(?:profiles|directory-continuity|directory-corrective|directory-faults|directory-memory|directory-review|directory-run|customer-directory|reward-review|designer|diagnostics|operations|restaurant-load|rehearsal|analytics|campaigns|realtime|club(?:-admin|-workspace|-landing|-ui|-races|-presentation|-logout|-qr)?|(?:run-)?visit|visit-member|rewards|accounting)\.mjs:\d+/)?.[0] ?? ""
  )
  process.exitCode = 1
} finally {
  const cleanup = async (label, fn) => {
    try {
      await fn()
    } catch {
      process.exitCode = 1
      console.error("Cleanup failed:", label)
    }
  }
  await cleanup("browser", () => browser?.close())
  await cleanup("ingress", () => ingress?.close())
  await cleanup("application server", () => stopChild(server))
  await cleanup("realtime fixture", () => realtime?.close())
  await cleanup("membership capture", () => association?.close())
  await cleanup("Club capture", () => club?.close())
  await cleanup("database connections", () => database?.close())
  await cleanup("PostgreSQL container", postgres.remove)
  await cleanup("isolated app", () =>
    rm(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 })
  )
  if (signal.aborted) process.exitCode = 1
  if (!process.exitCode) console.log(club ? "PASS Club E2E" : "PASS continuous visit")
}
