import { randomBytes, randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { lstat, mkdir, readFile, readdir, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const approvedUntracked = new Set([
  "tests/e2e/app-health.config.ts",
  "tests/e2e/app-health.spec.ts",
  "tests/e2e/fixtures.ts",
  "tests/e2e/helpers.spec.ts",
  "tests/e2e/helpers.ts",
  "tests/e2e/playwright.config.ts",
  "tests/e2e/run-app-health.mjs",
  "tests/e2e/run-smoke.mjs",
  "tests/e2e/smoke.spec.ts",
]);
const ignoredNames = /^(?:\.env(?:\..*)?|\.aws|\.vercel|\.git|\.next|node_modules|\.npmrc|coverage)$/iu;
const sensitiveNames = /(^|[._-])(credential|credentials|creds|secret|secrets|private[-_]?key|id_rsa|id_ed25519|service[-_]?account|cert|certs|certificate|certificates)([._-]|$)/iu;
const sensitiveExtensions = new Set([".cer", ".crt", ".der", ".jks", ".key", ".keystore", ".p12", ".pfx", ".pem", ".ppk"]);
const healthToken = randomBytes(32).toString("base64url");
const runId = randomUUID();
const tempRoot = path.join(tmpdir(), `clickmenu-app-health-${runId}`);
const appDir = path.join(tempRoot, "app");
const objectDir = path.join(tempRoot, "objects");
const indexPath = path.join(tempRoot, "index");
const resultsDirectory = path.join(tmpdir(), `clickmenu-app-health-results-${runId}`);
const expectedTempName = /^clickmenu-app-health-[0-9a-f-]{36}$/u;
const children = new Set();
let tempCreated = false;
let appWorktreeCreated = false;
let serverReady = false;
let interruptedCode;
let exitCode = 1;
let originalHead;
let originalBranch;
let originalIndexSignature;
let serverOutput = "";

function fail(message) {
  throw new Error(message);
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? root,
      env: options.env ?? process.env,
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
    stream.setEncoding("utf8").on("data", (chunk) => {
      serverOutput += chunk;
      process[stream === child.stdout ? "stdout" : "stderr"].write(chunk);
    });
  }
  return child;
}

async function stopChild(child) {
  if (!child?.pid || child.exitCode !== null) return;
  await new Promise((resolve) => {
    const killer = spawn("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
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
    if (/^(?:DATABASE_|NEON_|PG)/iu.test(name)) fail(`Forbidden database environment variable in child environment: ${name}`);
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

async function assertNoRootEnvFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = entries.filter((entry) => /^\.env(?:\..*)?$/iu.test(entry.name));
  if (files.length) fail(`Environment files are present in the app directory: ${files.map((entry) => entry.name).join(", ")}`);
}

async function childEnvironment(extra = {}) {
  return makeSafeEnvironment(extra);
}

let cleanupPromise;
async function cleanup() {
  return cleanupPromise ??= (async () => {
    for (const child of [...children].reverse()) await stopChild(child);
    if (appWorktreeCreated) {
      if (path.dirname(appDir) !== tempRoot || !path.basename(tempRoot).startsWith("clickmenu-app-health-"))
        fail("Refusing to remove an unexpected app worktree.");
      const gitEnvironment = await childEnvironment({ GIT_OBJECT_DIRECTORY: objectDir });
      await run("git", ["worktree", "remove", "--force", appDir], { cwd: root, env: gitEnvironment });
      appWorktreeCreated = false;
    }
    if (tempCreated) {
      if (path.dirname(tempRoot) !== path.resolve(tmpdir()) || !expectedTempName.test(path.basename(tempRoot)))
        fail("Refusing to remove an unexpected temporary snapshot directory.");
      await assertPlainDirectory(tempRoot);
      await rm(tempRoot, { recursive: true, force: false, maxRetries: 5, retryDelay: 200 });
      tempCreated = false;
    }
  })();
}

async function assertOriginalGitState() {
  const head = (await run("git", ["rev-parse", "HEAD"])).stdout.trim();
  const branchResult = await run("git", ["symbolic-ref", "-q", "HEAD"], { allowFailure: true });
  const branch = branchResult.code === 0 ? branchResult.stdout.trim() : "(detached)";
  const [stagedEntries, indexFlags] = await Promise.all([
    run("git", ["ls-files", "--stage", "-z"]),
    run("git", ["ls-files", "-v", "-z"]),
  ]);
  const indexSignature = createHash("sha256")
    .update(stagedEntries.stdout)
    .update(indexFlags.stdout)
    .digest("hex");
  if (originalHead !== undefined && head !== originalHead) fail("The original Git HEAD changed during the runner.");
  if (originalBranch !== undefined && branch !== originalBranch) fail("The original Git branch changed during the runner.");
  if (originalIndexSignature !== undefined && indexSignature !== originalIndexSignature) fail("The original Git index entries changed during the runner.");
  originalHead ??= head;
  originalBranch ??= branch;
  originalIndexSignature ??= indexSignature;
}

async function createWorkingTreeSnapshot(gitEnvironment) {
  const tracked = parseNulList((await run("git", ["ls-files", "-z"])).stdout);
  const untracked = parseNulList((await run("git", ["ls-files", "--others", "--exclude-standard", "-z"])).stdout);
  // The tracked template belongs in the repository, never in the test app.
  const envTemplate = ".env.example";
  for (const name of [...tracked.filter((name) => name !== envTemplate), ...untracked]) {
    if (hasUnsafePath(name)) fail(`Workspace contains a forbidden path: ${name}`);
  }
  for (const name of untracked) if (!approvedUntracked.has(name)) fail(`Unapproved untracked file: ${name}`);

  const headEntries = (await run("git", ["ls-tree", "-r", "-z", "HEAD"])).stdout.split("\0").filter(Boolean);
  for (const entry of headEntries) if (entry.startsWith("120000 ")) fail("Tracked symlinks are not allowed in the app snapshot.");

  const changed = parseNulList((await run("git", ["diff", "--name-only", "--no-renames", "-z", "HEAD", "--"])).stdout);
  const paths = [...new Set([...changed, ...untracked])].filter((name) => name !== envTemplate);
  await run("git", ["read-tree", "HEAD"], { env: gitEnvironment });
  await run("git", ["update-index", "--force-remove", "--", envTemplate], { env: gitEnvironment });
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
  try {
    await run("git", ["worktree", "add", "--detach", appDir, snapshot], { cwd: root, env: gitEnvironment });
    appWorktreeCreated = true;
  } catch (error) {
    const registrations = await run("git", ["worktree", "list", "--porcelain"], { cwd: root, allowFailure: true });
    if (registrations.stdout.split(/\r?\n/u).some((line) => line === `worktree ${appDir}`)) appWorktreeCreated = true;
    throw error;
  }
  await assertPlainDirectory(appDir);
  await assertNoRootEnvFiles(appDir);

  const nodeModules = await realpath(path.join(root, "node_modules"));
  if (path.basename(nodeModules).toLowerCase() !== "node_modules") fail("Unexpected dependency directory.");
  await symlink(nodeModules, path.join(appDir, "node_modules"), "junction");
  const linkedDependencies = await realpath(path.join(appDir, "node_modules"));
  if (linkedDependencies.toLowerCase() !== nodeModules.toLowerCase()) fail("Dependency junction resolved to an unexpected target.");
  await assertNoRootEnvFiles(appDir);

  const nextPackage = JSON.parse(await readFile(path.join(nodeModules, "next", "package.json"), "utf8"));
  if (nextPackage.version !== "16.4.6") fail(`Unexpected Next.js version: ${nextPackage.version}`);
  const configSource = await readFile(path.join(nodeModules, "next", "dist", "server", "config.js"), "utf8");
  if (!configSource.includes("loadEnvConfig)(dir, phase === _constants.PHASE_DEVELOPMENT_SERVER"))
    fail("Installed Next.js environment-loading behavior did not match the audited source.");
  const healthDir = path.join(appDir, "app", "browser-test", "health");
  await mkdir(healthDir, { recursive: true });
  await writeFile(path.join(healthDir, "route.ts"), 'export { GET } from "../../../tests/browser/health-route";\n', { flag: "wx" });
  const healthSource = await readFile(path.join(appDir, "tests", "browser", "health-route.ts"), "utf8");
  if (!healthSource.includes("isLoopbackBrowserTestRequest") || /database|postgres|neon/iu.test(healthSource))
    fail("The health route no longer matches the reviewed database-independent implementation.");

  const port = await reservePort();
  const baseURL = `http://127.0.0.1:${port}`;
  const serverEnvironment = await childEnvironment({ PORT: String(port) });
  const nextCli = path.join(nodeModules, "next", "dist", "bin", "next");
  const server = spawnOwned(process.execPath, [nextCli, "dev", "--webpack", "--hostname", "127.0.0.1", "--port", String(port)], {
    cwd: appDir,
    env: serverEnvironment,
  });
  await waitForNextReady(server);
  serverReady = true;

  const playwrightEnvironment = await childEnvironment({
    CLICKMENU_APP_HEALTH_BASE_URL: baseURL,
    CLICKMENU_APP_HEALTH_RESULTS_DIR: resultsDirectory,
    CLICKMENU_APP_HEALTH_TOKEN: healthToken,
  });
  const playwrightCli = path.join(nodeModules, "@playwright", "test", "cli.js");
  const config = path.join(appDir, "tests", "e2e", "app-health.config.ts");
  const browserTests = spawnOwned(process.execPath, [playwrightCli, "test", `--config=${config}`], {
    cwd: appDir,
    env: playwrightEnvironment,
  });
  exitCode = await waitForChild(browserTests);
} catch (error) {
  process.stderr.write(`Isolated app health run stopped safely: ${error instanceof Error ? error.message : "unknown error"}\n`);
  exitCode = 1;
} finally {
  removeSignalHandlers();
  try {
    await cleanup();
    await assertOriginalGitState();
  } catch (error) {
    process.stderr.write(`Runner cleanup/state verification failed: ${error instanceof Error ? error.message : "unknown error"}\n`);
    exitCode = 1;
  }
}

if (serverReady) process.stdout.write("Only /browser-test/health was exercised.\n");
process.stdout.write(`Playwright report directory: ${resultsDirectory}\n`);
process.exitCode = interruptedCode ?? exitCode;
