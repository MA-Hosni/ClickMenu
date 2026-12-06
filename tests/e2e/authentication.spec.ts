import { createHash } from "node:crypto";
import { createServer, type Server } from "node:http";
import { Pool } from "pg";
import { test, expect } from "./fixtures";
import { isExpectedNavigationCancellation } from "./helpers";

const baseURL = process.env.CLICKMENU_AUTHENTICATION_BASE_URL;
const password = process.env.CLICKMENU_AUTH_TEST_PASSWORD;
const databaseURL = process.env.CLICKMENU_AUTH_TEST_DATABASE_URL;
if (!baseURL || !password || !databaseURL) {
  throw new Error("Authentication tests require the isolated app runner environment.");
}

const pool = new Pool({ connectionString: databaseURL, ssl: false, max: 1, connectionTimeoutMillis: 3_000 });
let attackerServer: Server | undefined;
let attackerOrigin: string;

test.beforeAll(async () => {
  const server = createServer((_request, response) => {
    const html = `<!doctype html><html><body>
      <form id="login" action="${baseURL}/api/auth/login" method="post"><button>Send login</button></form>
      <form id="signout" action="${baseURL}/api/auth/signout" method="post"><button>Send signout</button></form>
      <form id="catalog" action="${baseURL}/api/admin/catalog" method="get"><button>Read protected API</button></form>
    </body></html>`;
    response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    response.end(html);
  });
  attackerServer = server;
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not bind the local cross-origin test page.");
  attackerOrigin = `http://127.0.0.1:${address.port}`;
});

test.afterAll(async () => {
  await pool.end();
  if (attackerServer?.listening) await new Promise<void>((resolve, reject) => attackerServer?.close((error) => error ? reject(error) : resolve()));
});

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

test("navigation cancellation diagnostics require a same-origin request interrupted by a later main-frame navigation", () => {
  const request = {
    errorText: "net::ERR_ABORTED",
    requestOrigin: "http://127.0.0.1:3000",
    pageOrigin: "http://127.0.0.1:3000",
    requestBelongsToMainFrame: true,
    navigationWasExplicitlyStarted: true,
    navigationRequestObserved: true,
    navigationCommittedFromRequestDocument: true,
    navigationIsMainFrame: true,
  };
  expect(isExpectedNavigationCancellation(request)).toBe(true);
  expect(isExpectedNavigationCancellation({ ...request, navigationWasExplicitlyStarted: false })).toBe(false);
  expect(isExpectedNavigationCancellation({ ...request, requestBelongsToMainFrame: false })).toBe(false);
  expect(isExpectedNavigationCancellation({ ...request, navigationRequestObserved: false })).toBe(false);
  expect(isExpectedNavigationCancellation({ ...request, navigationCommittedFromRequestDocument: false })).toBe(false);
  expect(isExpectedNavigationCancellation({ ...request, navigationIsMainFrame: false })).toBe(false);
  expect(isExpectedNavigationCancellation({ ...request, requestOrigin: "http://127.0.0.1:4000" })).toBe(false);
  expect(isExpectedNavigationCancellation({ ...request, errorText: "net::ERR_CONNECTION_RESET" })).toBe(false);
});

async function submitCrossOriginForm(page: import("@playwright/test").Page, formId: string, targetPath: string) {
  await page.goto(attackerOrigin);
  const responsePromise = page.waitForResponse((response) =>
    new URL(response.url()).origin === baseURL && new URL(response.url()).pathname === targetPath && response.request().method() === (formId === "catalog" ? "GET" : "POST"),
  );
  await page.locator(`#${formId}`).evaluate((form: HTMLFormElement) => form.requestSubmit());
  return responsePromise;
}

async function loginThroughForm(page: import("@playwright/test").Page, secret: string) {
  await page.goto(`${baseURL}/admin/login`);
  const field = page.getByLabel("Password");
  await field.fill(secret);
  const response = page.waitForResponse((candidate) => candidate.url() === `${baseURL}/api/auth/login` && candidate.request().method() === "POST");
  await page.getByRole("button", { name: "Sign in" }).click();
  return response;
}

async function apiResult(page: import("@playwright/test").Page, endpoint: string, init?: RequestInit) {
  return page.evaluate(async ({ url, request }) => {
    const response = await fetch(url, request);
    return { status: response.status, body: await response.json() };
  }, { url: endpoint, request: init });
}

test("public pages load while admin pages and protected APIs reject unauthenticated access", async ({ page, diagnostics }) => {
  expect((await page.goto(`${baseURL}/`))?.status()).toBe(200);
  await page.waitForLoadState("networkidle");
  expect((await page.goto(`${baseURL}/menu`))?.status()).toBe(200);
  await page.waitForLoadState("networkidle");

  diagnostics.expectedHttpResponses.push({ path: "/api/admin/catalog", status: 401, count: 2 });
  diagnostics.expectedHttpResponses.push({ path: "/api/admin/catalog/review", status: 401, count: 1 });
  expect((await apiResult(page, "/api/me")).status).toBe(200);
  const catalog = await apiResult(page, "/api/admin/catalog");
  expect(catalog.status).toBe(401);

  const reviewResponsePromise = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/admin/catalog/review");
  await page.goto(`${baseURL}/admin/menu`);
  await expect(page).toHaveURL(`${baseURL}/admin/login`);
  await page.waitForLoadState("networkidle");
  expect((await reviewResponsePromise).status()).toBe(401);
  await expect(page.getByLabel("Password")).toBeVisible();

  const crossOriginCatalog = await submitCrossOriginForm(page, "catalog", "/api/admin/catalog");
  expect(crossOriginCatalog.status()).toBe(401);
  expect((await crossOriginCatalog.json()).error).toBe("Sign in to manage your restaurant menu.");
  expect((await pool.query("SELECT count(*)::int AS count FROM sessions")).rows[0].count).toBe(0);
});

test("invalid and missing passwords show generic rejection and create no session", async ({ page, diagnostics }) => {
  diagnostics.expectedHttpResponses.push({ path: "/api/auth/login", status: 401, count: 2 });
  await page.goto(`${baseURL}/admin/login`);
  const passwordInput = page.getByLabel("Password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(passwordInput).toBeFocused();
  expect(await passwordInput.evaluate((input: HTMLInputElement) => input.validity.valueMissing)).toBe(true);

  const missing = await apiResult(page, "/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  expect(missing.status).toBe(401);
  expect(missing.body.error).toBe("The password is incorrect.");

  const response = await loginThroughForm(page, "Definitely-Wrong-Password-940!");
  expect(response.status()).toBe(401);
  await expect(page.locator("p[role='alert']")).toHaveText("The password is incorrect.");
  expect(await response.json()).toEqual({ error: "The password is incorrect." });
  const state = await pool.query("SELECT (SELECT count(*)::int FROM sessions) AS sessions, (SELECT count(*)::int FROM admin_audit_events) AS audits");
  expect(state.rows[0]).toEqual({ sessions: 0, audits: 1 });
});

test("successful login persists a protected session, same-origin logout revokes it, and cross-origin auth is rejected", async ({ page, context, diagnostics }) => {
  diagnostics.expectedHttpResponses.push(
    { path: "/api/auth/login", status: 403, count: 1 },
    { path: "/api/auth/signout", status: 403, count: 1 },
    { path: "/api/admin/catalog", status: 401, count: 1 },
  );
  const response = await loginThroughForm(page, password);
  expect(response.status()).toBe(200);
  await expect(page).toHaveURL(`${baseURL}/admin/menu`);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  const [cookie] = await context.cookies(baseURL);
  expect(cookie?.name).toBe("tabletap_session");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.secure).toBe(false);
  expect(cookie?.sameSite).toBe("Lax");
  expect(cookie?.path).toBe("/");
  expect(cookie?.expires).toBeGreaterThan(Date.now() / 1000 + 29 * 24 * 60 * 60);
  const sessionHash = digest(cookie.value);
  const session = await pool.query("SELECT credential_version, expires_at, created_at FROM sessions WHERE token_hash = $1", [sessionHash]);
  expect(session.rowCount).toBe(1);
  expect(session.rows[0].credential_version).toBe(1);
  expect(Number(session.rows[0].expires_at)).toBeGreaterThan(Date.now() + 29 * 24 * 60 * 60_000);

  const crossOriginLogin = await submitCrossOriginForm(page, "login", "/api/auth/login");
  expect(crossOriginLogin.status()).toBe(403);
  expect((await crossOriginLogin.json()).error).toBe("This request must come from the same website.");
  const crossOriginSignout = await submitCrossOriginForm(page, "signout", "/api/auth/signout");
  expect(crossOriginSignout.status()).toBe(403);
  expect((await crossOriginSignout.json()).error).toBe("This request must come from the same website.");
  expect((await apiResult(page, "/api/me")).body.user).toEqual({ name: "The Hood" });

  const signout = await apiResult(page, `${baseURL}/api/auth/signout`, { method: "POST" });
  expect(signout.status).toBe(200);
  expect(signout.body.signedOut).toBe(true);
  expect((await pool.query("SELECT count(*)::int AS count FROM sessions WHERE token_hash = $1", [sessionHash])).rows[0].count).toBe(0);
  expect((await context.cookies(baseURL)).some((entry) => entry.name === cookie.name)).toBe(false);
  await context.addCookies([cookie]);
  expect((await apiResult(page, "/api/me")).body.user).toBeNull();
  const replay = await apiResult(page, "/api/admin/catalog");
  expect(replay.status).toBe(401);
});

test("expired and credential-version-mismatched sessions are rejected", async ({ page, context, diagnostics }) => {
  diagnostics.expectedHttpResponses.push({ path: "/api/admin/catalog", status: 401, count: 2 });
  let response = await loginThroughForm(page, password);
  expect(response.status()).toBe(200);
  await page.waitForLoadState("networkidle");
  let [cookie] = await context.cookies(baseURL);
  const expiredHash = digest(cookie.value);
  await pool.query("UPDATE sessions SET expires_at = $2 WHERE token_hash = $1", [expiredHash, Date.now() - 1]);
  expect((await apiResult(page, "/api/me")).body.user).toBeNull();
  expect((await apiResult(page, "/api/admin/catalog")).status).toBe(401);

  await context.clearCookies();
  response = await loginThroughForm(page, password);
  expect(response.status()).toBe(200);
  await page.waitForLoadState("networkidle");
  [cookie] = await context.cookies(baseURL);
  const versionHash = digest(cookie.value);
  await pool.query("UPDATE admin_credentials SET credential_version = credential_version + 1 WHERE id = 1");
  expect((await apiResult(page, "/api/me")).body.user).toBeNull();
  expect((await apiResult(page, "/api/admin/catalog")).status).toBe(401);
  const stale = await pool.query("SELECT count(*)::int AS count FROM sessions WHERE token_hash = $1 AND credential_version <> (SELECT credential_version FROM admin_credentials WHERE id = 1)", [versionHash]);
  expect(stale.rows[0].count).toBe(1);
});

test("login rate limiting rejects the attempt after the configured ten-request window", async ({ page, diagnostics }) => {
  await page.goto(`${baseURL}/`);
  const subjectHash = createHash("sha256").update("development:loopback").digest("hex");
  const key = `adminLoginPerIp:${subjectHash}`;
  const current = await pool.query("SELECT count, window_start FROM rate_limits WHERE key = $1", [key]);
  const count = current.rowCount && Number(current.rows[0].window_start) === Math.floor(Date.now() / 900_000) * 900_000
    ? Number(current.rows[0].count)
    : 0;
  expect(count).toBeLessThanOrEqual(10);
  const remaining = 10 - count;
  diagnostics.expectedHttpResponses.push(
    { path: "/api/auth/login", status: 401, count: remaining },
    { path: "/api/auth/login", status: 429, count: 1 },
  );
  for (let attempt = 0; attempt < remaining; attempt++) {
    const result = await apiResult(page, `${baseURL}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: `${password}wrong` }),
    });
    expect(result.status).toBe(401);
  }
  const limited = await apiResult(page, `${baseURL}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: `${password}wrong` }),
  });
  expect(limited.status).toBe(429);
  expect(limited.body.error).toBe("Too many sign-in attempts. Please wait a few minutes.");
  const finalCount = await pool.query("SELECT count FROM rate_limits WHERE key = $1", [key]);
  expect(Number(finalCount.rows[0].count)).toBe(11);
});
