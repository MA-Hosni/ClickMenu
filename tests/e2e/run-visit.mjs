import assert from "node:assert/strict"
import { spawn, execFileSync } from "node:child_process"
import { randomBytes, randomUUID } from "node:crypto"
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { createServer } from "node:net"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium, expect } from "@playwright/test"
import { drizzle } from "drizzle-orm/node-postgres"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import { verifyDevelopmentDatabase } from "../../scripts/development-database-guard.mjs"
import { Pool } from "pg"
import "../support/register-types.mjs"
import { createTestCatalog } from "../support/catalog-fixture.mjs"
import { visit } from "./visit.mjs"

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
const work = await mkdtemp(path.join(root, ".checkout-browser-runtime-"))
let server, browser, pool, started, interrupted
function docker(...args) {
  return execFileSync("docker", args, {
    windowsHide: true,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim()
}

async function seed() {
  const dbPassword = key()
  const credentials = path.join(work, "postgres.env")
  await writeFile(credentials, "POSTGRES_PASSWORD=" + dbPassword + "\n", {
    mode: 0o600,
  })
  docker(
    "run",
    "-d",
    "--rm",
    "--name",
    container,
    "--publish",
    "127.0.0.1::5432",
    "--env-file",
    credentials,
    "postgres:17"
  )
  started = true
  await rm(credentials)
  const port = /^127\.0\.0\.1:(\d+)$/.exec(
    docker("port", container, "5432/tcp")
  )?.[1]
  assert.ok(port)
  const url =
    "postgresql://postgres:" +
    encodeURIComponent(dbPassword) +
    "@127.0.0.1:" +
    port +
    "/postgres"
  pool = new Pool({ connectionString: url, connectionTimeoutMillis: 3000 })
  await expect
    .poll(
      async () => {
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
  await migrate(drizzle({ client: pool }), {
    migrationsFolder: path.join(root, "drizzle"),
    migrationsSchema: "public",
    migrationsTable: "__drizzle_migrations",
  })
  const catalog = createTestCatalog()
  catalog.revision = 1
  Object.assign(catalog.settings, {
    name: "Café Olive",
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
  const listener = createServer()
  await new Promise((resolve, reject) =>
    listener.once("error", reject).listen(0, "127.0.0.1", resolve)
  )
  const { port } = listener.address()
  await new Promise((resolve) => listener.close(resolve))
  const baseURL = "http://127.0.0.1:" + port
  const env = {
    NODE_ENV: "development",
    NEXT_TELEMETRY_DISABLED: "1",
    DATABASE_DRIVER: "postgres",
    DATABASE_URL: url,
    CLICKMENU_V2_ENABLED: "true",
    DINE_IN_ORDER_INTAKE_ENABLED: "true",
    ORDER_TRACKING_RECOVERY_KEY: key(),
    TABLE_QR_RECOVERY_KEY: key(),
    SITE_URL: baseURL,
    REALTIME_ENABLED: "false",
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
  server = spawn(
    process.execPath,
    [
      path.join(root, "node_modules/next/dist/bin/next"),
      "dev",
      "--webpack",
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
        if (failed || server.exitCode !== null || interrupted)
          throw Error("Server stopped")
        try {
          return (
            await fetch(baseURL + "/api/health/live", {
              signal: AbortSignal.timeout(5000),
            })
          ).ok
        } catch {
          return false
        }
      },
      { timeout: 90000 }
    )
    .toBe(true)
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
    if (interrupted) throw Error()
    const response = await fetch(baseURL + route, {
      redirect: "manual",
      signal: AbortSignal.timeout(60000),
    })
    await response.body?.cancel()
  }
  return baseURL
}

function interrupt() {
  interrupted = true
  void browser?.close()
}
process.on("SIGINT", interrupt)
process.on("SIGTERM", interrupt)
let stage = "PostgreSQL 17 and migration setup"
try {
  const url = await seed()
  stage = "application readiness"
  const baseURL = await start(url)
  browser = await chromium.launch({ channel: "chrome" })
  if (interrupted) throw Error()
  const parent = path.join(root, "audit-captures")
  await mkdir(parent, { recursive: true })
  const output = await mkdtemp(path.join(parent, "g5-visit-"))
  console.log("Audit screenshots:", output)
  await visit({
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
  console.log("PASS continuous visit")
} catch (error) {
  console.error(
    "Visit failed during",
    stage,
    error.code ?? error.name,
    error.stack?.match(/(?:run-)?visit\.mjs:\d+/)?.[0] ?? ""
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
  if (server?.pid && server.exitCode === null) {
    try {
      if (process.platform === "win32")
        execFileSync("taskkill.exe", ["/PID", String(server.pid), "/T", "/F"], {
          stdio: "ignore",
        })
      else process.kill(-server.pid, "SIGTERM")
    } catch {
      server.kill()
    }
  }
  await cleanup("database connections", () => pool?.end())
  if (started)
    await cleanup("PostgreSQL container", () => docker("rm", "-f", container))
  await cleanup("isolated app", () =>
    rm(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 })
  )
  if (interrupted) process.exitCode = 1
}
