import { randomBytes, randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { lstat, mkdir, readFile, readdir, readlink, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const approvedUntracked = new Set([
  "tests/e2e/admin-menu.config.ts",
  "tests/e2e/admin-menu.spec.ts",
  "tests/e2e/app-health.config.ts",
  "tests/e2e/app-health.spec.ts",
  "tests/e2e/authentication.config.ts",
  "tests/e2e/authentication.spec.ts",
  "tests/e2e/fixtures.ts",
  "tests/e2e/helpers.spec.ts",
  "tests/e2e/helpers.ts",
  "tests/e2e/playwright.config.ts",
  "tests/e2e/public-menu.config.ts",
  "tests/e2e/public-menu.spec.ts",
  "tests/e2e/qr-management.config.ts",
  "tests/e2e/qr-management.spec.ts",
  "tests/e2e/order-management.config.ts",
  "tests/e2e/order-management.spec.ts",
  "tests/e2e/restaurant-settings.config.ts",
  "tests/e2e/restaurant-settings.spec.ts",
  "tests/e2e/table-ordering.config.ts",
  "tests/e2e/table-ordering.spec.ts",
  "tests/e2e/run-app-health.mjs",
  "tests/e2e/run-smoke.mjs",
  "tests/e2e/smoke.spec.ts",
  "tests/support/admin-menu-fixture.mjs",
  "tests/support/order-management-fixture.mjs",
  "tests/support/restaurant-settings-fixture.mjs",
]);
const ignoredNames = /^(?:\.env(?:\..*)?|\.aws|\.vercel|\.git|\.next|node_modules|\.npmrc|coverage)$/iu;
const sensitiveNames = /(^|[._-])(credential|credentials|creds|secret|secrets|private[-_]?key|id_rsa|id_ed25519|service[-_]?account|cert|certs|certificate|certificates)([._-]|$)/iu;
const sensitiveExtensions = new Set([".cer", ".crt", ".der", ".jks", ".key", ".keystore", ".p12", ".pfx", ".pem", ".ppk"]);
const healthToken = randomBytes(32).toString("base64url");
const runId = randomUUID();
const publicMenuMode = process.argv.includes("--public-menu");
const orderingMode = process.argv.includes("--table-ordering");
const authenticationMode = process.argv.includes("--authentication");
const adminMenuMode = process.argv.includes("--admin-menu");
const qrManagementMode = process.argv.includes("--qr-management");
const orderManagementMode = process.argv.includes("--order-management");
const restaurantSettingsMode = process.argv.includes("--restaurant-settings");
const worktreeCheckMode = process.argv.includes("--worktree-check");
if ([publicMenuMode, orderingMode, authenticationMode, adminMenuMode, qrManagementMode, orderManagementMode, restaurantSettingsMode, worktreeCheckMode].filter(Boolean).length > 1) throw new Error("Select only one app-backed browser suite or worktree check.");
const suiteName = worktreeCheckMode ? "worktree-check" : restaurantSettingsMode ? "restaurant-settings" : orderManagementMode ? "order-management" : qrManagementMode ? "qr-management" : adminMenuMode ? "admin-menu" : authenticationMode ? "authentication" : orderingMode ? "table-ordering" : publicMenuMode ? "public-menu" : "app-health";
const postgresContainer = `clickmenu-${suiteName}-${runId.replaceAll("-", "").slice(0, 16)}`;
const postgresDatabase = `clickmenu_${runId.replaceAll("-", "").slice(0, 20)}`;
const postgresUser = `e2e_${runId.replaceAll("-", "").slice(0, 20)}`;
const postgresPassword = randomBytes(32).toString("base64url");
const authTestPassword = `E2e-${randomBytes(24).toString("base64url")}9!`;
const trackingRecoveryKey = randomBytes(32).toString("base64");
const tableQrRecoveryKey = randomBytes(32).toString("base64");
let activeTableToken;
let inactiveTableToken;
let activeTableId;
let orderManagementFixtures;
const sensitiveOutputValues = [];
sensitiveOutputValues.push(authTestPassword, postgresPassword);
const tempRoot = path.join(tmpdir(), `clickmenu-${suiteName}-${runId}`);
const appDir = path.join(tempRoot, "app");
const worktreeMetadataDir = path.join(tempRoot, "git-metadata");
const objectDir = path.join(tempRoot, "objects");
const indexPath = path.join(tempRoot, "index");
const resultsDirectory = path.join(tmpdir(), `clickmenu-${suiteName}-results-${runId}`);
const expectedTempName = new RegExp(`^clickmenu-${suiteName}-[0-9a-f-]{36}$`, "u");
const children = new Set();
let tempCreated = false;
let appWorktreeCreated = false;
let worktreeMetadataCreated = false;
let serverReady = false;
let interruptedCode;
let exitCode = 1;
let originalHead;
let originalBranch;
let originalIndexSignature;
let originalWorkingTreeSignature;
let serverOutput = "";
let postgresCreated = false;
let postgresPool;
let postgresPort;
let postgresVersion;
let approvedDependencyTarget;

function fail(message) {
  throw new Error(message);
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? root,
      env: options.env ?? makeSafeEnvironment(),
      windowsHide: true,
      stdio: [options.input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
    child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      const result = { code: code ?? (signal ? 1 : 0), stdout, stderr };
      if (options.allowFailure || result.code === 0) resolve(result);
      else reject(new Error(`${command} ${args[0]} failed (${result.code}): ${stderr.trim() || stdout.trim()}`));
    });
    if (options.input !== undefined) {
      child.stdin.end(options.input);
    }
  });
}

function addChild(child) {
  children.add(child);
  child.once("exit", () => children.delete(child));
  child.once("error", () => children.delete(child));
  return child;
}

function spawnOwned(command, args, options) {
  const child = spawn(command, args, {
    ...options,
    cwd: options.cwd,
    env: options.env,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  addChild(child);
  for (const stream of [child.stdout, child.stderr]) {
    let pending = "";
    const output = (text) => {
      let safe = text;
      for (const value of sensitiveOutputValues) if (value) safe = safe.replaceAll(value, "[redacted-test-token]");
      safe = safe.replace(/(\/t\/)[A-Za-z0-9_-]{43}(?=[/?#\s]|$)/gu, "$1[redacted-test-token]");
      serverOutput += safe;
      process[stream === child.stdout ? "stdout" : "stderr"].write(safe);
    };
    stream.setEncoding("utf8").on("data", (chunk) => {
      pending += chunk;
      const lines = pending.split(/(?<=\n)/u);
      pending = lines.pop() ?? "";
      for (const line of lines) output(line);
    }).on("end", () => { if (pending) output(pending); });
  }
  return child;
}

async function stopChild(child) {
  if (!child?.pid || child.exitCode !== null) return;
  await new Promise((resolve) => {
    const killer = spawn("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], { env: makeSafeEnvironment(), windowsHide: true, stdio: "ignore" });
    const timeout = setTimeout(() => { killer.kill(); resolve(); }, 5_000);
    killer.once("error", () => { clearTimeout(timeout); resolve(); });
    killer.once("exit", () => { clearTimeout(timeout); resolve(); });
  });
  if (child.exitCode === null) child.kill();
}

async function waitForChild(child) {
  return new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => resolve(code ?? (signal ? 1 : 0)));
  });
}

function installSignalHandlers() {
  let handling = false;
  const onSignal = (signal) => {
    if (handling) return;
    handling = true;
    interruptedCode = signal === "SIGINT" ? 130 : 143;
    void cleanup();
  };
  const onInterrupt = () => onSignal("SIGINT");
  const onTerminate = () => onSignal("SIGTERM");
  process.on("SIGINT", onInterrupt);
  process.on("SIGTERM", onTerminate);
  return () => {
    process.off("SIGINT", onInterrupt);
    process.off("SIGTERM", onTerminate);
  };
}

function makeSafeEnvironment(extra = {}) {
  const allowed = ["SystemRoot", "WINDIR", "TEMP", "TMP", "USERPROFILE", "LOCALAPPDATA", "APPDATA", "ProgramFiles", "PATHEXT", "ComSpec"];
  const environment = {};
  const systemPath = process.env.PATH ?? process.env.Path;
  if (systemPath) environment.PATH = systemPath;
  for (const name of allowed) if (process.env[name]) environment[name] = process.env[name];
  Object.assign(environment, {
    NODE_ENV: "development",
    NEXT_TELEMETRY_DISABLED: "1",
    CLICKMENU_CHECKOUT_BROWSER_TEST: "1",
    CLICKMENU_CHECKOUT_BROWSER_HEALTH_TOKEN: healthToken,
  }, extra);
  for (const name of Object.keys(environment)) {
    if (/^(?:DATABASE_|NEON_|PG)/iu.test(name)) {
      if ((!publicMenuMode && !orderingMode && !authenticationMode && !adminMenuMode && !qrManagementMode && !orderManagementMode && !restaurantSettingsMode) || !["DATABASE_DRIVER", "DATABASE_URL"].includes(name))
        fail(`Forbidden database environment variable in child environment: ${name}`);
    }
  }
  return environment;
}

function parseNulList(value) {
  return value.split("\0").filter(Boolean);
}

function hasUnsafePath(relative) {
  const parts = relative.replaceAll("\\", "/").split("/");
  return parts.some((part) => ignoredNames.test(part) || sensitiveNames.test(part) || sensitiveExtensions.has(path.extname(part).toLowerCase()));
}

async function assertPlainDirectory(directory) {
  const info = await lstat(directory);
  if (!info.isDirectory() || info.isSymbolicLink()) fail(`Unsafe directory: ${directory}`);
  const resolved = await realpath(directory);
  if (path.resolve(resolved).toLowerCase() !== path.resolve(directory).toLowerCase()) fail(`Directory resolves through a reparse point: ${directory}`);
}

async function assertNoAppEnvFiles(directory) {
  async function inspect(current) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const entryPath = path.join(current, entry.name);
      if (/^\.env(?:\..*)?$/iu.test(entry.name)) fail(`Environment file is present in the app directory: ${path.relative(directory, entryPath)}`);
      if (entry.name === "node_modules" && current === directory && approvedDependencyTarget) {
        const info = await lstat(entryPath);
        const resolved = await realpath(entryPath);
        if (info.isSymbolicLink() && resolved.toLowerCase() === approvedDependencyTarget.toLowerCase()) continue;
      }
      if (entry.isSymbolicLink()) fail(`Unexpected linked path in app directory: ${path.relative(directory, entryPath)}`);
      if (entry.isDirectory()) await inspect(entryPath);
    }
  }
  await inspect(directory);
}

async function childEnvironment(extra = {}) {
  return makeSafeEnvironment(extra);
}

let cleanupPromise;
async function cleanup() {
  return cleanupPromise ??= (async () => {
    for (const child of [...children].reverse()) await stopChild(child);
    try { await postgresPool?.end(); } catch { /* Container cleanup still owns the isolated resource. */ }
    postgresPool = undefined;
    if (postgresCreated) {
      const inspected = await run("docker", ["inspect", "--format", "{{.Id}} {{index .Config.Labels \"clickmenu.e2e.run-id\"}}", postgresContainer], { allowFailure: true });
      if (inspected.code === 0) {
        const [containerId, label] = inspected.stdout.trim().split(/\s+/u);
        if (!/^[a-f0-9]{64}$/u.test(containerId ?? "") || label !== runId)
          fail("Refusing to stop a container not created by this isolated browser run.");
        await run("docker", ["stop", containerId]);
        const residual = await run("docker", ["inspect", postgresContainer], { allowFailure: true });
        if (residual.code === 0 || !/no such (?:object|container)/iu.test(residual.stderr))
          fail("The disposable database container was not confirmed removed after cleanup.");
      } else if (!/no such (?:object|container)/iu.test(inspected.stderr)) fail("Could not verify ownership or absence of the disposable database container.");
      postgresCreated = false;
    }
    await removeTemporaryAppWorktree();
    if (tempCreated) {
      if (path.dirname(tempRoot) !== path.resolve(tmpdir()) || !expectedTempName.test(path.basename(tempRoot)))
        fail("Refusing to remove an unexpected temporary snapshot directory.");
      await assertPlainDirectory(tempRoot);
      await rm(tempRoot, { recursive: true, force: false, maxRetries: 5, retryDelay: 200 });
      tempCreated = false;
      worktreeMetadataCreated = false;
    }
  })();
}

function assertLocalPostgresUrl(value) {
  let parsed;
  try { parsed = new URL(value); } catch { fail("The app database URL is invalid."); }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") fail("Unexpected database URL protocol.");
    if (parsed.hostname !== "127.0.0.1" || Number(parsed.port) !== postgresPort || parsed.pathname !== `/${postgresDatabase}` || decodeURIComponent(parsed.username) !== postgresUser || decodeURIComponent(parsed.password) !== postgresPassword)
    fail("The configured app database URL does not match this run's verified loopback container.");
  if (/neon|pooled/iu.test(value)) fail("Neon and pooled database URLs are forbidden in the isolated app environment.");
  return value;
}

async function createVerifiedPostgres() {
  const context = (await run("docker", ["context", "show"])).stdout.trim();
  if (context !== "desktop-linux") fail("Docker context must be the verified local desktop-linux context.");
  const info = (await run("docker", ["info", "--format", "{{.ServerVersion}}|{{.OSType}}|{{.Name}}"])).stdout.trim().split("|");
  if (!/^\d+\.\d+\.\d+$/u.test(info[0] ?? "") || info[1] !== "linux" || info[2] !== "docker-desktop") fail("Docker daemon is not the expected local Linux engine.");
  const image = (await run("docker", ["image", "inspect", "postgres:17-alpine", "--format", "{{.Id}}"])).stdout.trim();
  if (!/^sha256:[a-f0-9]{64}$/u.test(image)) fail("The local PostgreSQL 17 image could not be verified.");
  const credentialsPath = path.join(tempRoot, "postgres.credentials");
  await writeFile(credentialsPath, `POSTGRES_DB=${postgresDatabase}\nPOSTGRES_USER=${postgresUser}\nPOSTGRES_PASSWORD=${postgresPassword}\n`, { flag: "wx", mode: 0o600 });
  postgresCreated = true;
  await run("docker", ["run", "--detach", "--rm", "--pull=never", "--name", postgresContainer,
    "--label", "clickmenu.e2e.run-id=" + runId,
    "--publish", "127.0.0.1::5432", "--env-file", credentialsPath, "postgres:17-alpine"]);
  const inspected = (await run("docker", ["inspect", "--format", "{{.Id}}|{{.Config.Image}}|{{.Image}}|{{.State.Running}}|{{index .Config.Labels \"clickmenu.e2e.run-id\"}}|{{json (index .HostConfig.PortBindings \"5432/tcp\")}}", postgresContainer])).stdout.trim().split("|");
  let bindings;
  try { bindings = JSON.parse(inspected[5] ?? ""); } catch { fail("The database container port binding could not be read."); }
  if (!/^[a-f0-9]{64}$/u.test(inspected[0] ?? "") || inspected[1] !== "postgres:17-alpine" || inspected[2] !== image || inspected[3] !== "true" || inspected[4] !== runId || !Array.isArray(bindings) || bindings.length !== 1 || bindings[0]?.HostIp !== "127.0.0.1")
    fail(`The new database container identity or loopback port binding failed verification (image=${inspected[1]}, id-match=${inspected[2] === image}, running=${inspected[3]}, owner-match=${inspected[4] === runId}, binding=${inspected[5]}).`);
  const published = (await run("docker", ["port", postgresContainer, "5432/tcp"])).stdout.trim();
  const match = /^127\.0\.0\.1:(\d+)$/u.exec(published);
  if (!match) fail(`The database port is not published exclusively on loopback (${published}).`);
  const runtimeBindingsText = (await run("docker", ["inspect", "--format", "{{json (index .NetworkSettings.Ports \"5432/tcp\")}}", postgresContainer])).stdout.trim();
  let runtimeBindings;
  try { runtimeBindings = JSON.parse(runtimeBindingsText); } catch { fail("The running database port mapping could not be verified."); }
  if (!Array.isArray(runtimeBindings) || runtimeBindings.length !== 1 || runtimeBindings[0]?.HostIp !== "127.0.0.1" || runtimeBindings[0]?.HostPort !== match[1])
    fail("The running database port mapping did not match the verified loopback port.");
  postgresPort = Number(match[1]);
  const { Pool } = await import("pg");
  postgresPool = new Pool({ host: "127.0.0.1", port: postgresPort, database: postgresDatabase, user: postgresUser, password: postgresPassword, ssl: false, max: 1, connectionTimeoutMillis: 3_000 });
  let identity;
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      identity = await postgresPool.query("SELECT current_database() AS database, current_user AS username, inet_server_port() AS port, version() AS version");
      break;
    } catch {
      if (Date.now() + 300 >= deadline) fail("The newly created PostgreSQL container did not become ready.");
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
  const row = identity?.rows[0];
  if (!row || row.database !== postgresDatabase || row.username !== postgresUser || row.port !== 5432 || !/^PostgreSQL 17\./u.test(row.version))
    fail("The connected database identity, internal port, or PostgreSQL version did not match this run.");
  postgresVersion = row.version.match(/^PostgreSQL \S+/u)?.[0];
  const databaseURL = assertLocalPostgresUrl(`postgresql://${encodeURIComponent(postgresUser)}:${encodeURIComponent(postgresPassword)}@127.0.0.1:${postgresPort}/${postgresDatabase}`);
  sensitiveOutputValues.push(databaseURL);
  const databaseConfiguration = { driver: "postgres", url: databaseURL, pooledUrl: undefined };
  if (databaseConfiguration.driver !== "postgres" || databaseConfiguration.pooledUrl !== undefined)
    fail("The verified database driver must be local PostgreSQL with no pooled URL.");
  const counts = await postgresPool.query("SELECT count(*)::int AS relations FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname NOT IN ('pg_catalog', 'information_schema') AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')");
  if (counts.rows[0].relations !== 0)
    fail("The newly created database was not empty before test migrations.");
  return databaseConfiguration;
}

async function migrateAndSeed(appDirectory, { ordering = false, authentication = false, adminMenu = false, qrManagement = false, orderManagement = false, restaurantSettings = false } = {}) {
  const migrationDirectories = (await readdir(path.join(appDirectory, "drizzle"), { withFileTypes: true }))
    .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  if (!migrationDirectories.length) fail("No committed migrations were found in the isolated app snapshot.");
  for (const directory of migrationDirectories) {
    const sql = await readFile(path.join(appDirectory, "drizzle", directory, "migration.sql"), "utf8");
    for (const statement of sql.split(/^--> statement-breakpoint\s*$/m).map((part) => part.trim()).filter(Boolean))
      await postgresPool.query(statement);
  }
  if (authentication || adminMenu || qrManagement || orderManagement || restaurantSettings) {
    await import(pathToFileURL(path.join(appDirectory, "tests", "support", "next-server-only.mjs")).href);
    await import(pathToFileURL(path.join(appDirectory, "tests", "support", "register-types.mjs")).href);
    const appRequire = createRequire(path.join(appDirectory, "package.json"));
    const { hashAdminPassword } = appRequire(path.join(appDirectory, "features", "admin", "auth", "password-auth.ts"));
    const passwordHash = await hashAdminPassword(authTestPassword);
    await postgresPool.query("INSERT INTO admin_credentials (id, password_hash, credential_version, password_changed_at) VALUES (1, $1, 1, $2)", [passwordHash, Date.now()]);
    await postgresPool.query("INSERT INTO admin_audit_events (id, action, actor, created_at) VALUES ($1, 'initialized', 'e2e-fixture', $2)", [randomUUID(), Date.now()]);
    const fixture = await postgresPool.query("SELECT (SELECT count(*)::int FROM admin_credentials) AS admins, (SELECT count(*)::int FROM admin_audit_events) AS audit_events, (SELECT count(*)::int FROM sessions) AS sessions, (SELECT count(*)::int FROM restaurant_catalogs) AS catalogs, (SELECT count(*)::int FROM dine_in_orders) AS orders");
    const row = fixture.rows[0];
    if (row.admins !== 1 || row.audit_events !== 1 || row.sessions !== 0 || row.catalogs !== 0 || row.orders !== 0)
      fail("Authentication database did not contain only the generated administrator fixture.");
    if (authentication) return;
  }
  if (orderManagement) {
    const helper = await import(pathToFileURL(path.join(appDirectory, "tests", "support", "order-management-fixture.mjs")).href);
    orderManagementFixtures = await helper.createOrderManagementFixtures(postgresPool, trackingRecoveryKey);
    for (const order of Object.values(orderManagementFixtures.orders)) sensitiveOutputValues.push(order.trackingToken);
    return;
  }
  if (restaurantSettings) {
    const fixture = await import(pathToFileURL(path.join(appDirectory, "tests", "support", "restaurant-settings-fixture.mjs")).href);
    const catalog = fixture.createRestaurantSettingsFixture().catalog;
    await postgresPool.query("INSERT INTO restaurant_catalogs (id, payload, revision, updated_at, price_reviewed_revision, price_reviewed_at) VALUES (1, $1, 1, $2, NULL, NULL)", [JSON.stringify(catalog), Date.now()]);
    const seeded = await postgresPool.query("SELECT id, revision, payload FROM restaurant_catalogs");
    if (seeded.rowCount !== 1 || seeded.rows[0].id !== 1 || seeded.rows[0].revision !== 1 || JSON.parse(seeded.rows[0].payload).settings.name !== "E2E Settings Cafe")
      fail("The deterministic restaurant-settings catalog did not persist as the only catalog fixture.");
    const orders = await postgresPool.query("SELECT count(*)::int AS count FROM dine_in_orders");
    if (orders.rows[0].count !== 0) fail("Unexpected dine-in order data exists before restaurant settings tests.");
    return;
  }
  const catalog = adminMenu
    ? (await import(pathToFileURL(path.join(appDirectory, "tests", "support", "admin-menu-fixture.mjs")).href)).createAdminMenuCatalog()
    : (await import(pathToFileURL(path.join(appDirectory, "tests", "support", "catalog-fixture.mjs")).href)).createTestCatalog();
  if (!adminMenu) {
    catalog.settings = { name: "ClickMenu E2E Cafe", tagline: "Public menu test tagline", description: "Temporary test-owned catalog", address: "Local test address", hours: "Daily, test hours", publicUrl: "" };
    catalog.categories.push({ id: "sold-out-category", name: { en: "Limited items", fr: "Articles limités", ar: "أصناف محدودة" } });
    catalog.items[0].description = { en: "Fluffy test pancakes", fr: "Pancakes test moelleux", ar: "فطائر اختبار هشة" };
    catalog.items[0].image = "/images/pancakes.jpg";
    catalog.items[0].options = [{ id: "oat-milk", label: { en: "Oat milk", fr: "Lait d'avoine", ar: "حليب الشوفان" }, price: 800 }, { id: "extra-shot", label: { en: "Extra shot", fr: "Dose supplémentaire", ar: "جرعة إضافية" }, price: 400 }];
    catalog.items[1].image = "/images/iced-latte.jpg";
    catalog.items.push({ id: "sold-out-dish", category: "sold-out-category", name: { en: "Sold out tart", fr: "Tarte épuisée", ar: "فطيرة نافدة" }, description: { en: "Unavailable today", fr: "Indisponible aujourd'hui", ar: "غير متوفر اليوم" }, price: 9100, image: "/images/orange-cake.jpg", tags: [], available: false, options: [] });
    catalog.revision = 1;
  }
  const reviewedRevision = ordering || adminMenu ? catalog.revision : null;
  const reviewedAt = reviewedRevision === null ? null : Date.now();
  await postgresPool.query("INSERT INTO restaurant_catalogs (id, payload, revision, updated_at, price_reviewed_revision, price_reviewed_at) VALUES (1, $1, $2, $3, $4, $5)", [JSON.stringify(catalog), catalog.revision, Date.now(), reviewedRevision, reviewedAt]);
  const seeded = await postgresPool.query("SELECT id, revision, payload FROM restaurant_catalogs");
  if (seeded.rowCount !== 1 || seeded.rows[0].id !== 1 || seeded.rows[0].revision !== catalog.revision || JSON.parse(seeded.rows[0].payload).items.length !== (adminMenu ? 2 : 3))
    fail("The deterministic test catalog did not persist as the only test fixture.");
  const emptyOrders = await postgresPool.query("SELECT count(*)::int AS count FROM dine_in_orders");
  if (emptyOrders.rows[0].count !== 0) fail("Unexpected dine-in order data exists before browser tests.");
  if (ordering) {
    activeTableId = randomUUID();
    const inactiveTableId = randomUUID();
    activeTableToken = randomBytes(32).toString("base64url");
    inactiveTableToken = randomBytes(32).toString("base64url");
    sensitiveOutputValues.push(activeTableToken, inactiveTableToken);
    const tokenHash = (token) => createHash("sha256").update(Buffer.from(token, "base64url")).digest("hex");
    const now = Date.now();
    await postgresPool.query("INSERT INTO restaurant_tables (id, label, qr_token_hash, qr_version, qr_status, created_at, updated_at) VALUES ($1, 'E2E active table', $2, 1, 'active', $4, $4), ($3, 'E2E inactive table', $5, 1, 'inactive', $4, $4)", [activeTableId, tokenHash(activeTableToken), inactiveTableId, now, tokenHash(inactiveTableToken)]);
    await postgresPool.query(`CREATE FUNCTION clickmenu_e2e_reject_order() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.customer_name = 'E2E trigger server failure' THEN RAISE EXCEPTION 'isolated e2e persistence failure'; END IF; RETURN NEW; END; $$`);
    await postgresPool.query("CREATE TRIGGER clickmenu_e2e_reject_order BEFORE INSERT ON dine_in_orders FOR EACH ROW EXECUTE FUNCTION clickmenu_e2e_reject_order()");
    const fixtures = await postgresPool.query("SELECT (SELECT count(*) FROM restaurant_tables)::int AS tables, (SELECT count(*) FROM restaurant_catalogs WHERE price_reviewed_revision = revision AND price_reviewed_at IS NOT NULL)::int AS reviewed");
    if (fixtures.rows[0].tables !== 2 || fixtures.rows[0].reviewed !== 1) fail("The isolated order fixtures were not persisted as expected.");
  }
  if (qrManagement) {
    activeTableId = randomUUID();
    activeTableToken = randomBytes(32).toString("base64url");
    sensitiveOutputValues.push(activeTableToken);
    const tokenHash = createHash("sha256").update(Buffer.from(activeTableToken, "base64url")).digest("hex");
    await postgresPool.query("INSERT INTO restaurant_tables (id, label, qr_token_hash, qr_version, qr_status, created_at, updated_at) VALUES ($1, 'E2E QR sentinel table', $2, 1, 'active', $3, $3)", [activeTableId, tokenHash, Date.now()]);
    const qrFixtures = await postgresPool.query("SELECT (SELECT count(*)::int FROM restaurant_tables) AS tables, (SELECT count(*)::int FROM dine_in_orders) AS orders");
    if (qrFixtures.rows[0].tables !== 1 || qrFixtures.rows[0].orders !== 0) fail("QR management fixtures did not contain only the active sentinel table and no orders.");
  }
}

async function assertOriginalGitState() {
  const head = (await run("git", ["rev-parse", "HEAD"])).stdout.trim();
  const branchResult = await run("git", ["symbolic-ref", "-q", "HEAD"], { allowFailure: true });
  const branch = branchResult.code === 0 ? branchResult.stdout.trim() : "(detached)";
  const [stagedEntries, indexFlags, status, diff, untrackedFiles] = await Promise.all([
    run("git", ["ls-files", "--stage", "-z"]),
    run("git", ["ls-files", "-v", "-z"]),
    run("git", ["status", "--porcelain=v1", "-z", "--untracked-files=all"]),
    run("git", ["diff", "--binary", "--no-ext-diff", "--no-textconv", "HEAD", "--"]),
    run("git", ["ls-files", "--others", "--exclude-standard", "-z"]),
  ]);
  const indexSignature = createHash("sha256")
    .update(stagedEntries.stdout)
    .update(indexFlags.stdout)
    .digest("hex");
  const workingTreeHash = createHash("sha256").update(status.stdout).update(diff.stdout);
  for (const name of parseNulList(untrackedFiles.stdout).sort()) {
    const filePath = path.join(root, name);
    const info = await lstat(filePath);
    workingTreeHash.update(name).update(String(info.mode)).update(String(info.size));
    if (info.isSymbolicLink()) workingTreeHash.update(await readlink(filePath));
    else if (info.isFile()) workingTreeHash.update(await readFile(filePath));
    else fail(`Cannot verify preservation of an unexpected untracked filesystem entry: ${name}`);
  }
  const workingTreeSignature = workingTreeHash.digest("hex");
  if (originalHead !== undefined && head !== originalHead) fail("The original Git HEAD changed during the runner.");
  if (originalBranch !== undefined && branch !== originalBranch) fail("The original Git branch changed during the runner.");
  if (originalIndexSignature !== undefined && indexSignature !== originalIndexSignature) fail("The original Git index entries changed during the runner.");
  if (originalWorkingTreeSignature !== undefined && workingTreeSignature !== originalWorkingTreeSignature) fail("The original Git working-tree changes changed during the runner.");
  originalHead ??= head;
  originalBranch ??= branch;
  originalIndexSignature ??= indexSignature;
  originalWorkingTreeSignature ??= workingTreeSignature;
}

async function removeTemporaryAppWorktree() {
  if (!appWorktreeCreated) return;
  if (path.dirname(appDir) !== tempRoot || !path.basename(tempRoot).startsWith(`clickmenu-${suiteName}-`) ||
      path.dirname(worktreeMetadataDir) !== tempRoot || !worktreeMetadataCreated)
    fail("Refusing to remove an unexpected app worktree.");
  await run("git", ["--git-dir", worktreeMetadataDir, "worktree", "remove", "--force", appDir], { cwd: root, env: makeSafeEnvironment() });
  appWorktreeCreated = false;
}

async function createWorkingTreeSnapshot(gitEnvironment) {
  const tracked = parseNulList((await run("git", ["ls-files", "-z"])).stdout);
  const untracked = parseNulList((await run("git", ["ls-files", "--others", "--exclude-standard", "-z"])).stdout);
  for (const name of [...tracked, ...untracked]) {
    if (hasUnsafePath(name)) fail(`Workspace contains a forbidden path: ${name}`);
  }
  for (const name of untracked) if (!approvedUntracked.has(name)) fail(`Unapproved untracked file: ${name}`);

  const headEntries = (await run("git", ["ls-tree", "-r", "-z", "HEAD"])).stdout.split("\0").filter(Boolean);
  for (const entry of headEntries) if (entry.startsWith("120000 ")) fail("Tracked symlinks are not allowed in the app snapshot.");

  const changed = parseNulList((await run("git", ["diff", "--name-only", "--no-renames", "-z", "HEAD", "--"])).stdout);
  const paths = [...new Set([...changed, ...untracked])];
  await run("git", ["read-tree", "HEAD"], { env: gitEnvironment });
  if (paths.length) {
    await run("git", ["add", "--all", "--pathspec-from-file=-", "--pathspec-file-nul"], {
      env: gitEnvironment,
      input: paths.join("\0") + "\0",
    });
  }

  const indexEntries = parseNulList((await run("git", ["ls-files", "--stage", "-z"], { env: gitEnvironment })).stdout);
  for (const entry of indexEntries) {
    if (entry.startsWith("120000 ")) fail("A working-tree change introduced a symlink.");
    const fileName = entry.slice(entry.indexOf("\t") + 1);
    if (hasUnsafePath(fileName)) fail(`Workspace snapshot contains a forbidden path: ${fileName}`);
  }
  const tree = (await run("git", ["write-tree"], { env: gitEnvironment })).stdout.trim();
  const commit = (await run("git", ["commit-tree", tree, "-p", originalHead, "-m", "Temporary isolated app snapshot"], {
    env: {
      ...gitEnvironment,
      GIT_AUTHOR_NAME: "ClickMenu isolated test",
      GIT_AUTHOR_EMAIL: "clickmenu-isolated-test@invalid.local",
      GIT_COMMITTER_NAME: "ClickMenu isolated test",
      GIT_COMMITTER_EMAIL: "clickmenu-isolated-test@invalid.local",
    },
  })).stdout.trim();
  return commit;
}

async function initializeTemporaryWorktreeRepository(commonDirectory) {
  if (path.dirname(worktreeMetadataDir) !== tempRoot || path.basename(worktreeMetadataDir) !== "git-metadata")
    fail("Refusing to initialize worktree metadata outside the runner-owned temporary directory.");
  await run("git", ["init", "--bare", "--quiet", worktreeMetadataDir], { cwd: root, env: makeSafeEnvironment() });
  worktreeMetadataCreated = true;
  await assertPlainDirectory(worktreeMetadataDir);
  const metadataObjects = path.join(worktreeMetadataDir, "objects");
  await assertPlainDirectory(metadataObjects);
  const alternateObjectStores = [objectDir, path.join(commonDirectory, "objects")];
  await writeFile(path.join(metadataObjects, "info", "alternates"), `${alternateObjectStores.join("\n")}\n`, { flag: "wx" });
  const alternates = (await readFile(path.join(metadataObjects, "info", "alternates"), "utf8")).trim().split(/\r?\n/u);
  if (alternates.length !== 2 || alternates[0] !== objectDir || alternates[1] !== path.join(commonDirectory, "objects"))
    fail("Temporary worktree object alternates did not match the runner-owned snapshot and original object store.");
}

async function addTemporaryAppWorktree(snapshot) {
  try {
    await run("git", ["--git-dir", worktreeMetadataDir, "worktree", "add", "--detach", appDir, snapshot], { cwd: root, env: makeSafeEnvironment() });
    appWorktreeCreated = true;
  } catch (error) {
    const registrations = await run("git", ["--git-dir", worktreeMetadataDir, "worktree", "list", "--porcelain"], { cwd: root, env: makeSafeEnvironment(), allowFailure: true });
    if (registrations.stdout.split(/\r?\n/u).some((line) => line === `worktree ${appDir}`)) appWorktreeCreated = true;
    throw error;
  }
  await assertPlainDirectory(appDir);
}

async function reservePort() {
  const net = await import("node:net");
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close((error) => error ? reject(error) : resolve(address.port));
    });
  });
}

async function waitForNextReady(server) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (interruptedCode !== undefined) fail("Runner interrupted.");
    if (server.exitCode !== null) fail(`Next.js exited before health check (${server.exitCode}).`);
    if (/Environments:\s+\.env/iu.test(serverOutput)) fail("Next.js reported loading an environment file.");
    if (/Ready in \d+/iu.test(serverOutput)) return;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  fail("Next.js did not report ready within 120 seconds.");
}

const removeSignalHandlers = installSignalHandlers();
try {
  if (process.platform !== "win32") fail("This runner is currently validated only for Windows.");
  await assertOriginalGitState();
  const rootRealPath = await realpath(root);
  if (rootRealPath.toLowerCase() !== root.toLowerCase()) fail("Repository root resolves through a reparse point.");
  if (path.relative(root, tmpdir()) === "" || !path.relative(root, tmpdir()).startsWith(".."))
    fail("System temporary directory must be outside the repository.");
  await mkdir(resultsDirectory, { recursive: false });
  await mkdir(tempRoot, { recursive: false });
  tempCreated = true;
  if (!expectedTempName.test(path.basename(tempRoot))) fail("Unexpected temporary directory name.");
  await assertPlainDirectory(tempRoot);
  await assertPlainDirectory(path.dirname(tempRoot));

  await mkdir(path.join(objectDir, "info"), { recursive: true });
  const commonDirectory = path.resolve(root, (await run("git", ["rev-parse", "--git-common-dir"])).stdout.trim());
  await writeFile(path.join(objectDir, "info", "alternates"), path.join(commonDirectory, "objects"), { flag: "wx" });
  const gitEnvironment = await childEnvironment({ GIT_OBJECT_DIRECTORY: objectDir, GIT_INDEX_FILE: indexPath });

  const snapshot = await createWorkingTreeSnapshot(gitEnvironment);
  await initializeTemporaryWorktreeRepository(commonDirectory);
  await addTemporaryAppWorktree(snapshot);
  await assertNoAppEnvFiles(appDir);

  if (worktreeCheckMode) {
    const trackedSource = "components/customer/menu/MenuCategoryNavigation.tsx";
    const approvedUntrackedSource = "tests/e2e/order-management.spec.ts";
    const sameTextSource = async (relativePath) => {
      const original = (await readFile(path.join(root, relativePath), "utf8")).replaceAll("\r\n", "\n");
      const isolated = (await readFile(path.join(appDir, relativePath), "utf8")).replaceAll("\r\n", "\n");
      return original === isolated;
    };
    if (!await sameTextSource(trackedSource))
      fail("Worktree check did not preserve the current tracked working-tree version.");
    if (!await sameTextSource(approvedUntrackedSource))
      fail("Worktree check did not include the explicitly approved untracked E2E source.");
    process.stdout.write("Verified temporary worktree contains current tracked changes and approved untracked E2E source; no app server or database was started.\n");
    await removeTemporaryAppWorktree();
    try {
      await lstat(appDir);
      fail("Normal worktree removal left its checkout directory behind.");
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code !== "ENOENT") throw error;
    }
    const registrations = await run("git", ["--git-dir", worktreeMetadataDir, "worktree", "list", "--porcelain"], { cwd: root, env: makeSafeEnvironment() });
    if (registrations.stdout.split(/\r?\n/u).some((line) => line === `worktree ${appDir}`))
      fail("Normal worktree removal left a registration in the runner-owned metadata directory.");
    process.stdout.write("Verified normal Git worktree removal and metadata deregistration.\n");
    await addTemporaryAppWorktree(snapshot);
    await assertNoAppEnvFiles(appDir);
    process.stdout.write("Injecting a controlled post-creation failure to exercise failure cleanup.\n");
    throw new Error("Expected worktree-check cleanup probe.");
  }

  const nodeModules = await realpath(path.join(root, "node_modules"));
  if (path.basename(nodeModules).toLowerCase() !== "node_modules") fail("Unexpected dependency directory.");
  approvedDependencyTarget = nodeModules;
  await symlink(nodeModules, path.join(appDir, "node_modules"), "junction");
  const linkedDependencies = await realpath(path.join(appDir, "node_modules"));
  if (linkedDependencies.toLowerCase() !== nodeModules.toLowerCase()) fail("Dependency junction resolved to an unexpected target.");
  await assertNoAppEnvFiles(appDir);

  const nextPackage = JSON.parse(await readFile(path.join(nodeModules, "next", "package.json"), "utf8"));
  if (nextPackage.version !== "16.4.6") fail(`Unexpected Next.js version: ${nextPackage.version}`);
  const configSource = await readFile(path.join(nodeModules, "next", "dist", "server", "config.js"), "utf8");
  if (!configSource.includes("loadEnvConfig)(dir, phase === _constants.PHASE_DEVELOPMENT_SERVER"))
    fail("Installed Next.js environment-loading behavior did not match the audited source.");
  const healthSource = await readFile(path.join(appDir, "app", "browser-test", "health", "route.ts"), "utf8");
  if (!healthSource.includes("isLoopbackBrowserTestRequest") || /database|postgres|neon/iu.test(healthSource))
    fail("The health route no longer matches the reviewed database-independent implementation.");

  const databaseConfiguration = publicMenuMode || orderingMode || authenticationMode || adminMenuMode || qrManagementMode || orderManagementMode || restaurantSettingsMode ? await createVerifiedPostgres() : undefined;
  if (publicMenuMode || orderingMode || authenticationMode || adminMenuMode || qrManagementMode || orderManagementMode || restaurantSettingsMode) await migrateAndSeed(appDir, { ordering: orderingMode, authentication: authenticationMode, adminMenu: adminMenuMode, qrManagement: qrManagementMode, orderManagement: orderManagementMode, restaurantSettings: restaurantSettingsMode });

  const port = await reservePort();
  const baseURL = `http://127.0.0.1:${port}`;
  const serverEnvironment = await childEnvironment({
    PORT: String(port),
    ...(publicMenuMode || orderingMode || authenticationMode || adminMenuMode || qrManagementMode || orderManagementMode || restaurantSettingsMode ? { DATABASE_DRIVER: databaseConfiguration.driver, DATABASE_URL: databaseConfiguration.url } : {}),
    ...(orderingMode ? { DINE_IN_ORDER_INTAKE_ENABLED: "true", ORDER_TRACKING_RECOVERY_KEY: trackingRecoveryKey } : {}),
    ...(qrManagementMode ? { TABLE_QR_RECOVERY_KEY: tableQrRecoveryKey, SITE_URL: baseURL } : {}),
  });
  if (publicMenuMode || orderingMode || authenticationMode || adminMenuMode || qrManagementMode || orderManagementMode || restaurantSettingsMode) {
    assertLocalPostgresUrl(serverEnvironment.DATABASE_URL);
    if (serverEnvironment.DATABASE_DRIVER !== "postgres" || serverEnvironment.DATABASE_URL_POOLED !== undefined || serverEnvironment.DINE_IN_ORDER_INTAKE_ENABLED !== (orderingMode ? "true" : undefined) || serverEnvironment.ORDER_TRACKING_RECOVERY_KEY !== (orderingMode ? trackingRecoveryKey : undefined) || serverEnvironment.TABLE_QR_RECOVERY_KEY !== (qrManagementMode ? tableQrRecoveryKey : undefined) || serverEnvironment.SITE_URL !== (qrManagementMode ? baseURL : undefined) || Object.keys(serverEnvironment).some((name) => /^(?:NEON_|PG)/iu.test(name)))
      fail("The isolated app server environment contains an unexpected database, intake, or recovery setting.");
  }
  const nextCli = path.join(nodeModules, "next", "dist", "bin", "next");
  const server = spawnOwned(process.execPath, [nextCli, "dev", "--webpack", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: appDir,
    env: serverEnvironment,
  });
  await waitForNextReady(server);
  serverReady = true;

  const testPrefix = restaurantSettingsMode ? "CLICKMENU_RESTAURANT_SETTINGS" : orderManagementMode ? "CLICKMENU_ORDER_MANAGEMENT" : qrManagementMode ? "CLICKMENU_QR_MANAGEMENT" : adminMenuMode ? "CLICKMENU_ADMIN_MENU" : authenticationMode ? "CLICKMENU_AUTHENTICATION" : orderingMode ? "CLICKMENU_TABLE_ORDERING" : publicMenuMode ? "CLICKMENU_PUBLIC_MENU" : "CLICKMENU_APP_HEALTH";
  const playwrightEnvironment = await childEnvironment({
    [`${testPrefix}_BASE_URL`]: baseURL,
    [`${testPrefix}_RESULTS_DIR`]: resultsDirectory,
    ...(orderingMode ? { CLICKMENU_ACTIVE_TABLE_TOKEN: activeTableToken, CLICKMENU_INACTIVE_TABLE_TOKEN: inactiveTableToken } : {}),
    ...(authenticationMode ? { CLICKMENU_AUTH_TEST_PASSWORD: authTestPassword, CLICKMENU_AUTH_TEST_DATABASE_URL: databaseConfiguration.url } : {}),
    ...(adminMenuMode ? { CLICKMENU_ADMIN_MENU_PASSWORD: authTestPassword, CLICKMENU_ADMIN_MENU_DATABASE_URL: databaseConfiguration.url } : {}),
    ...(qrManagementMode ? { CLICKMENU_QR_MANAGEMENT_PASSWORD: authTestPassword, CLICKMENU_QR_MANAGEMENT_DATABASE_URL: databaseConfiguration.url, CLICKMENU_QR_MANAGEMENT_SENTINEL_ID: activeTableId } : {}),
    ...(orderManagementMode ? { CLICKMENU_ORDER_MANAGEMENT_PASSWORD: authTestPassword, CLICKMENU_ORDER_MANAGEMENT_DATABASE_URL: databaseConfiguration.url, CLICKMENU_ORDER_MANAGEMENT_FIXTURES: JSON.stringify(orderManagementFixtures) } : {}),
    ...(restaurantSettingsMode ? { CLICKMENU_RESTAURANT_SETTINGS_PASSWORD: authTestPassword, CLICKMENU_RESTAURANT_SETTINGS_DATABASE_URL: databaseConfiguration.url } : {}),
    ...(!publicMenuMode && !orderingMode ? { CLICKMENU_APP_HEALTH_TOKEN: healthToken } : {}),
  });
  const playwrightCli = path.join(nodeModules, "@playwright", "test", "cli.js");
  const config = path.join(appDir, "tests", "e2e", restaurantSettingsMode ? "restaurant-settings.config.ts" : orderManagementMode ? "order-management.config.ts" : qrManagementMode ? "qr-management.config.ts" : adminMenuMode ? "admin-menu.config.ts" : authenticationMode ? "authentication.config.ts" : orderingMode ? "table-ordering.config.ts" : publicMenuMode ? "public-menu.config.ts" : "app-health.config.ts");
  const browserTests = spawnOwned(process.execPath, [playwrightCli, "test", `--config=${config}`], {
    cwd: appDir,
    env: playwrightEnvironment,
  });
  exitCode = await waitForChild(browserTests);
  if (restaurantSettingsMode) {
    const helper = await import(pathToFileURL(path.join(appDir, "tests", "support", "restaurant-settings-fixture.mjs")).href);
    const { expectedSettings } = helper.createRestaurantSettingsFixture();
    const stored = await postgresPool.query("SELECT revision, payload, price_reviewed_revision, price_reviewed_at FROM restaurant_catalogs WHERE id = 1");
    const catalog = stored.rowCount === 1 ? JSON.parse(stored.rows[0].payload) : null;
    if (exitCode === 0 && (!catalog || stored.rows[0].revision !== 2 || catalog.revision !== 2 || !isDeepStrictEqual(catalog.settings, expectedSettings)))
      fail("Restaurant settings were not persisted exactly as the browser suite expected.");
    const state = await postgresPool.query("SELECT (SELECT count(*)::int FROM admin_credentials) AS admins, (SELECT count(*)::int FROM admin_audit_events) AS audits, (SELECT count(*)::int FROM sessions) AS sessions, (SELECT count(*)::int FROM restaurant_catalogs) AS catalogs, (SELECT count(*)::int FROM restaurant_tables) AS tables, (SELECT count(*)::int FROM dine_in_orders) AS orders, (SELECT count(*)::int FROM menu_images) AS images");
    const row = state.rows[0];
    if (row.admins !== 1 || row.audits !== 1 || row.sessions !== 2 || row.catalogs !== 1 || row.tables !== 0 || row.orders !== 0 || row.images !== 0)
      fail(`Restaurant-settings browser tests left unexpected records: ${JSON.stringify(row)}.`);
    const audit = await postgresPool.query("SELECT action, actor FROM admin_audit_events");
    if (audit.rowCount !== 1 || audit.rows[0].action !== "initialized" || audit.rows[0].actor !== "e2e-fixture") fail("Settings tests changed audit data beyond the generated administrator initialization.");
    process.stdout.write(`Verified settings database: host=127.0.0.1 port=${postgresPort} database=${postgresDatabase} driver=postgres version=${postgresVersion}; generated administrator, ${row.sessions} login sessions from two browser logins, one catalog at revision ${stored.rows[0].revision}, no tables, orders, or images. ${exitCode === 0 ? "All six settings persisted as asserted." : "Browser test did not complete; settings were inspected for failure isolation."}\n`);
  } else if (publicMenuMode) {
    const state = await postgresPool.query("SELECT (SELECT count(*) FROM restaurant_catalogs)::int AS catalogs, (SELECT count(*) FROM dine_in_orders)::int AS orders, (SELECT count(*) FROM restaurant_tables)::int AS tables, (SELECT count(*) FROM admin_credentials)::int AS admins, (SELECT count(*) FROM sessions)::int AS sessions, (SELECT count(*) FROM admin_audit_events)::int AS audit_events, (SELECT count(*) FROM rate_limits)::int AS rate_limits");
    const row = state.rows[0];
    if (row.catalogs !== 1 || row.orders !== 0 || row.tables !== 0 || row.admins !== 0 || row.sessions !== 0 || row.audit_events !== 0 || row.rate_limits !== 0)
      fail("Public-menu browser tests changed data outside the single seeded catalog fixture.");
    process.stdout.write(`Verified database: host=127.0.0.1 port=${postgresPort} database=${postgresDatabase} driver=postgres version=${postgresVersion}; only the test catalog exists, with no orders, tables, admin records, sessions, audit events, or rate-limit records.\n`);
  } else if (orderingMode) {
    const result = await postgresPool.query(`SELECT o.id, o.table_id, o.table_label_snapshot, o.customer_name, o.status, o.subtotal_millimes, o.total_millimes, i.product_name_snapshot, i.quantity, i.unit_price_millimes, i.line_subtotal_millimes, i.option_snapshots FROM dine_in_orders o JOIN dine_in_order_items i ON i.order_id = o.id ORDER BY o.customer_name, i.line_number`);
    const uiRows = result.rows.filter((row) => row.customer_name === "E2E Checkout Guest");
    const duplicateRows = result.rows.filter((row) => row.customer_name === "E2E Duplicate Guest");
    const expectedUi = [
      { product_name_snapshot: "Second test dish", quantity: 1, unit_price_millimes: "4200", line_subtotal_millimes: "4200", option_snapshots: [] },
      { product_name_snapshot: "Test dish", quantity: 2, unit_price_millimes: "7600", line_subtotal_millimes: "15200", option_snapshots: [{ id: "oat-milk", name: "Oat milk", priceAdjustmentMillimes: 800 }] },
    ];
    const actualUi = uiRows.map(({ product_name_snapshot, quantity, unit_price_millimes, line_subtotal_millimes, option_snapshots }) => ({ product_name_snapshot, quantity, unit_price_millimes, line_subtotal_millimes, option_snapshots }));
    if (uiRows.length !== 2 || uiRows.some((row) => row.table_id !== activeTableId || row.table_label_snapshot !== "E2E active table" || row.status !== "pending" || row.subtotal_millimes !== "19400" || row.total_millimes !== "19400") || !isDeepStrictEqual(actualUi, expectedUi))
      fail(`Persisted UI checkout rows did not match the expected test-owned snapshots. Actual: ${JSON.stringify(uiRows)}`);
    if (duplicateRows.length !== 1 || duplicateRows[0].table_id !== activeTableId || duplicateRows[0].table_label_snapshot !== "E2E active table" || duplicateRows[0].subtotal_millimes !== "7600" || result.rows.length !== 3)
      fail("Idempotent duplicate submission did not persist exactly one additional order.");
    const state = await postgresPool.query("SELECT (SELECT count(*) FROM restaurant_catalogs)::int AS catalogs, (SELECT count(*) FROM restaurant_tables)::int AS tables, (SELECT count(*) FROM dine_in_orders)::int AS orders, (SELECT count(*) FROM admin_credentials)::int AS admins, (SELECT count(*) FROM sessions)::int AS sessions, (SELECT count(*) FROM admin_audit_events)::int AS audit_events");
    const row = state.rows[0];
    if (row.catalogs !== 1 || row.tables !== 2 || row.orders !== 2 || row.admins !== 0 || row.sessions !== 0 || row.audit_events !== 0)
      fail("Unexpected test database state after table-ordering tests.");
    process.stdout.write(`Verified PostgreSQL order persistence for ${row.orders} test-owned orders: active table association, item/option snapshots, quantities, totals, and one idempotent replay; no admin or session records. Database target was 127.0.0.1:${postgresPort}/${postgresDatabase} (${postgresVersion}).\n`);
  } else if (authenticationMode) {
    const state = await postgresPool.query("SELECT (SELECT count(*)::int FROM admin_credentials) AS admins, (SELECT count(*)::int FROM admin_audit_events) AS audit_events, (SELECT count(*)::int FROM sessions) AS sessions, (SELECT count(*)::int FROM rate_limits) AS rate_limits, (SELECT count(*)::int FROM restaurant_catalogs) AS catalogs, (SELECT count(*)::int FROM dine_in_orders) AS orders, (SELECT count(*)::int FROM restaurant_tables) AS tables");
    const row = state.rows[0];
    if (row.admins !== 1 || row.audit_events !== 1 || row.sessions !== 1 || row.rate_limits < 1 || row.catalogs !== 0 || row.orders !== 0 || row.tables !== 0)
      fail("Authentication browser tests left unexpected database state.");
    const sessionStates = await postgresPool.query("SELECT count(*)::int AS total, count(*) FILTER (WHERE expires_at <= $1)::int AS expired, count(*) FILTER (WHERE credential_version <> (SELECT credential_version FROM admin_credentials WHERE id = 1))::int AS version_mismatched FROM sessions", [Date.now()]);
    if (sessionStates.rows[0].total !== 1 || sessionStates.rows[0].expired !== 0 || sessionStates.rows[0].version_mismatched !== 1)
      fail("Authentication session lifecycle did not leave exactly the expected stale credential-version row.");
    const audit = await postgresPool.query("SELECT action, actor FROM admin_audit_events");
    if (audit.rowCount !== 1 || audit.rows[0].action !== "initialized" || audit.rows[0].actor !== "e2e-fixture")
      fail("Authentication audit records did not match the single test-owned credential initialization.");
    process.stdout.write(`Verified auth database state: host=127.0.0.1 port=${postgresPort} database=${postgresDatabase} driver=postgres version=${postgresVersion}; one generated administrator and one initialization audit record, ${sessionStates.rows[0].total} hashed session record(s), ${row.rate_limits} rate-limit counter(s), no catalog/order/table data. Session status counts: expired=${sessionStates.rows[0].expired}, credential-version-mismatched=${sessionStates.rows[0].version_mismatched}.\n`);
  } else if (adminMenuMode) {
    const state = await postgresPool.query("SELECT (SELECT count(*)::int FROM admin_credentials) AS admins, (SELECT count(*)::int FROM admin_audit_events) AS audits, (SELECT count(*)::int FROM restaurant_catalogs) AS catalogs, (SELECT count(*)::int FROM restaurant_tables) AS tables, (SELECT count(*)::int FROM dine_in_orders) AS orders, (SELECT count(*)::int FROM menu_images) AS images");
    const row = state.rows[0];
    if (row.admins !== 1 || row.audits !== 1 || row.catalogs !== 1 || row.tables !== 0 || row.orders !== 0 || row.images !== 0)
      fail("Admin-menu tests left data outside the generated credential and test catalog fixtures.");
    if (exitCode === 0) {
      const stored = await postgresPool.query("SELECT revision, payload, price_reviewed_revision, price_reviewed_at FROM restaurant_catalogs WHERE id = 1");
      const finalCatalog = stored.rowCount === 1 ? JSON.parse(stored.rows[0].payload) : null;
      if (!finalCatalog || stored.rows[0].revision !== finalCatalog.revision || finalCatalog.categories.length !== 3 || finalCatalog.items.length !== 2 || finalCatalog.items.some((item) => item.name.en.includes("Batch 6")) || stored.rows[0].price_reviewed_revision !== null || stored.rows[0].price_reviewed_at !== null)
        fail("Final admin-menu catalog contents did not match the test-owned baseline after deletion.");
      process.stdout.write(`Verified admin-menu database: host=127.0.0.1 port=${postgresPort} database=${postgresDatabase} driver=postgres version=${postgresVersion}; generated database user matched before migrations, one credential/audit fixture, and the original two-dish/three-category catalog restored after browser cleanup; no orders, tables, or images.\n`);
    } else {
      process.stdout.write(`Verified admin-menu failure isolation: host=127.0.0.1 port=${postgresPort} database=${postgresDatabase} driver=postgres version=${postgresVersion}; no orders, tables, or images were created.\n`);
    }
  } else if (qrManagementMode) {
    const tables = await postgresPool.query("SELECT id, label, qr_token_hash, qr_version, qr_status, rotation_request_hash, rotation_token_ciphertext FROM restaurant_tables ORDER BY id");
    const sentinel = tables.rows.find((row) => row.id === activeTableId);
    const created = tables.rows.find((row) => row.id !== activeTableId);
    const sentinelHash = createHash("sha256").update(Buffer.from(activeTableToken, "base64url")).digest("hex");
    if (tables.rowCount !== 2 || !sentinel || sentinel.label !== "E2E QR sentinel table" || sentinel.qr_token_hash !== sentinelHash || sentinel.qr_version !== 1 || sentinel.qr_status !== "active")
      fail("QR browser tests modified or removed the unrelated test-owned sentinel table.");
    if (exitCode === 0 && (!created || created.label !== "E2E QR Lifecycle Table" || created.qr_status !== "deleted" || created.qr_token_hash !== null || created.qr_version !== 4 || created.rotation_request_hash !== null || created.rotation_token_ciphertext !== null))
      fail("QR lifecycle did not persist the expected soft-deleted credential state.");
    const state = await postgresPool.query("SELECT (SELECT count(*)::int FROM admin_credentials) AS admins, (SELECT count(*)::int FROM admin_audit_events) AS audits, (SELECT count(*)::int FROM sessions) AS sessions, (SELECT count(*)::int FROM restaurant_catalogs) AS catalogs, (SELECT count(*)::int FROM dine_in_orders) AS orders, (SELECT count(*)::int FROM rate_limits) AS rate_limits");
    const row = state.rows[0];
    if (row.admins !== 1 || row.audits !== 1 || row.sessions > 1 || row.catalogs !== 1 || row.orders !== 0 || row.rate_limits < (exitCode === 0 ? 1 : 0) || (exitCode === 0 && row.sessions !== 1))
      fail("QR browser tests left unexpected authentication, catalog, or order data.");
    const audit = await postgresPool.query("SELECT action, actor FROM admin_audit_events");
    if (audit.rowCount !== 1 || audit.rows[0].action !== "initialized" || audit.rows[0].actor !== "e2e-fixture") fail("QR tests changed audit data beyond the generated administrator initialization.");
    process.stdout.write(exitCode === 0
      ? `Verified QR database: host=127.0.0.1 port=${postgresPort} database=${postgresDatabase} driver=postgres version=${postgresVersion}; one generated admin/session fixture, one catalog, unchanged active sentinel table, one isolated QR soft-delete record, no orders, and only the initialization audit record.\n`
      : `Verified QR failure isolation: host=127.0.0.1 port=${postgresPort} database=${postgresDatabase} driver=postgres version=${postgresVersion}; sentinel table unchanged, no orders, and any partial QR changes remained inside this disposable database.\n`);
  } else if (orderManagementMode) {
    const ids = Object.values(orderManagementFixtures.orders).map((order) => order.id);
    const rows = await postgresPool.query("SELECT id, status, table_id, updated_at FROM dine_in_orders WHERE id = ANY($1::text[])", [ids]);
    const byId = new Map(rows.rows.map((row) => [row.id, row]));
    const expected = {
      lifecycle: "completed",
      rejected: "rejected",
      cancelled: "cancelled",
      "confirm-prepare": "preparing",
      unrelated: "pending",
    };
    if (exitCode === 0 && (rows.rowCount !== 5 || Object.entries(expected).some(([key, status]) => byId.get(orderManagementFixtures.orders[key].id)?.status !== status)))
      fail("Persisted order statuses did not match the expected UI lifecycle and unrelated-order baseline.");
    if (rows.rowCount !== 5 || byId.get(orderManagementFixtures.orders.unrelated.id)?.table_id !== orderManagementFixtures.orders.unrelated.tableId || Object.values(orderManagementFixtures.orders).some((order) => byId.get(order.id)?.table_id !== order.tableId))
      fail("Order management changed fixture table associations or lost an owned order.");
    const state = await postgresPool.query("SELECT (SELECT count(*)::int FROM admin_credentials) AS admins, (SELECT count(*)::int FROM admin_audit_events) AS audits, (SELECT count(*)::int FROM sessions) AS sessions, (SELECT count(*)::int FROM restaurant_catalogs) AS catalogs, (SELECT count(*)::int FROM restaurant_tables) AS tables, (SELECT count(*)::int FROM dine_in_orders) AS orders, (SELECT count(*)::int FROM dine_in_order_items) AS items, (SELECT count(*)::int FROM orders) AS legacy_orders, (SELECT count(*)::int FROM legacy_orders_archive) AS archive_rows");
    const row = state.rows[0];
    if (row.admins !== 1 || row.audits !== 1 || row.sessions !== 1 || row.catalogs !== 1 || row.tables !== 2 || row.orders !== 5 || row.items !== 5 || row.legacy_orders !== 1 || row.archive_rows !== 0)
      fail("Order management tests left data outside the administrator, catalog/table/order, and retained legacy fixture rows.");
    const audits = await postgresPool.query("SELECT action, actor FROM admin_audit_events");
    if (audits.rowCount !== 1 || audits.rows[0].action !== "initialized" || audits.rows[0].actor !== "e2e-fixture") fail("Order management altered audit records beyond fixture initialization.");
    process.stdout.write(exitCode === 0
      ? `Verified order database: host=127.0.0.1 port=${postgresPort} database=${postgresDatabase} driver=postgres version=${postgresVersion}; 5 service-created orders, 5 item snapshots, 2 unchanged table associations, persisted final statuses, one retained legacy-history fixture, and no unintended records.\n`
      : `Verified order failure isolation: host=127.0.0.1 port=${postgresPort} database=${postgresDatabase} driver=postgres version=${postgresVersion}; fixtures remained confined to the disposable database.\n`);
  }
} catch (error) {
  if (worktreeCheckMode && error instanceof Error && error.message === "Expected worktree-check cleanup probe.") {
    process.stdout.write("Controlled failure reached the runner cleanup path.\n");
    exitCode = 0;
  } else {
    process.stderr.write(`Isolated ${suiteName} run stopped safely: ${error instanceof Error ? error.message : "unknown error"}\n`);
    exitCode = 1;
  }
} finally {
  removeSignalHandlers();
  try {
    await cleanup();
    await assertOriginalGitState();
    if (worktreeCheckMode && (appWorktreeCreated || worktreeMetadataCreated || tempCreated))
      fail("Worktree check failure cleanup left runner-owned resources behind.");
  } catch (error) {
    process.stderr.write(`Runner cleanup/state verification failed: ${error instanceof Error ? error.message : "unknown error"}\n`);
    exitCode = 1;
  }
}

if (serverReady) process.stdout.write(restaurantSettingsMode ? "Restaurant settings persistence, public integration, and settings authorization/validation were exercised; no order intake setting exists in the admin UI.\n" : orderManagementMode ? (exitCode === 0 ? "Admin dine-in order board, status transitions, retained history, and customer tracking were exercised against the isolated test database.\n" : "The order management browser suite did not complete; only the scenarios reported as passing were exercised.\n") : qrManagementMode ? (exitCode === 0 ? "QR creation, lifecycle, token validity, recovery, and soft-delete behavior were exercised against the isolated test database; no orders were submitted.\n" : "The QR lifecycle browser suite did not complete; only the scenarios reported as passing were exercised, and no orders were submitted.\n") : adminMenuMode ? "Admin category/dish management and public-menu integration were exercised against the isolated test database.\n" : authenticationMode ? "Admin authentication and session behavior were exercised against the isolated test database.\n" : orderingMode ? "Table-token ordering, checkout, server validation, and isolated order persistence were exercised.\n" : publicMenuMode ? "Public menu routes and read-only order rejection were exercised.\n" : "Only /browser-test/health was exercised.\n");
process.stdout.write(`Playwright report directory: ${resultsDirectory}\n`);
process.exitCode = interruptedCode ?? exitCode;
