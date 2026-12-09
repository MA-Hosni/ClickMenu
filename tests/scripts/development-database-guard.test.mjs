import test from "node:test";
import assert from "node:assert/strict";
import {
  ALLOWED_DEVELOPMENT_DATABASE_HOSTS,
  ALLOWED_DEVELOPMENT_DATABASE_NAME,
  verifyDevelopmentDatabase,
} from "../../scripts/development-database-guard.mjs";

const local = (driver = "postgres") => ({
  DATABASE_DRIVER: driver,
  DATABASE_URL: "postgresql://user:password@localhost:5432/clickmenu",
  ...(driver === "neon" ? { DATABASE_URL_POOLED: "postgresql://user:password@127.0.0.1:6432/clickmenu" } : {}),
});

test("allows loopback PostgreSQL without an allow-list", () => {
  assert.deepEqual(verifyDevelopmentDatabase(local()), {
    ok: true,
    message: "Development database target verified.",
  });
  assert.equal(verifyDevelopmentDatabase(local("neon")).ok, true);
});

test("defaults an unset driver to Neon and rejects an unsupported driver", () => {
  const defaultsToNeon = verifyDevelopmentDatabase({
    DATABASE_URL: "postgresql://user:password@localhost:5432/clickmenu",
  });
  assert.equal(defaultsToNeon.ok, false);
  assert.match(defaultsToNeon.message, /DATABASE_URL_POOLED/u);

  const unsupported = verifyDevelopmentDatabase({
    DATABASE_DRIVER: "other",
    DATABASE_URL: "postgresql://user:password@localhost:5432/clickmenu",
  });
  assert.equal(unsupported.ok, false);
  assert.match(unsupported.message, /DATABASE_DRIVER/u);
});

test("requires the pooled URL for Neon mode", () => {
  const environment = local("neon");
  delete environment.DATABASE_URL_POOLED;
  const result = verifyDevelopmentDatabase(environment);
  assert.equal(result.ok, false);
  assert.match(result.message, /DATABASE_URL_POOLED/u);
});

test("refuses a remote target when its allow-list is unset", () => {
  const result = verifyDevelopmentDatabase({
    DATABASE_DRIVER: "postgres",
    DATABASE_URL: "postgresql://user:password@db.example.invalid:5432/clickmenu",
  });
  assert.equal(result.ok, false);
  assert.match(result.message, new RegExp(ALLOWED_DEVELOPMENT_DATABASE_HOSTS));
  assert.match(result.message, /\.env\.example/u);
});

test("allows exact direct and pooled remote host entries", () => {
  const host = "db.example.invalid";
  const pooledHost = "db-pool.example.invalid";
  const environment = {
    DATABASE_DRIVER: "neon",
    DATABASE_URL: `postgresql://user:password@${host}:5432/clickmenu`,
    DATABASE_URL_POOLED: `postgresql://user:password@${pooledHost}:6432/clickmenu`,
    [ALLOWED_DEVELOPMENT_DATABASE_HOSTS]: `${host}, ${pooledHost}`,
    [ALLOWED_DEVELOPMENT_DATABASE_NAME]: "clickmenu",
  };
  assert.equal(verifyDevelopmentDatabase(environment).ok, true);
});

test("requires the remote database-name allow-list when the host is listed", () => {
  const result = verifyDevelopmentDatabase({
    ...local(),
    DATABASE_URL: "postgresql://user:password@db.example.invalid:5432/clickmenu",
    [ALLOWED_DEVELOPMENT_DATABASE_HOSTS]: "db.example.invalid",
  });
  assert.equal(result.ok, false);
  assert.match(result.message, new RegExp(ALLOWED_DEVELOPMENT_DATABASE_NAME));
});

test("matches case-insensitive trimmed host entries and ignores URL ports", () => {
  const result = verifyDevelopmentDatabase({
    ...local(),
    DATABASE_URL: "postgresql://user:password@DB.Example.Invalid:5544/clickmenu",
    [ALLOWED_DEVELOPMENT_DATABASE_HOSTS]: "  db.example.invalid  ",
    [ALLOWED_DEVELOPMENT_DATABASE_NAME]: "clickmenu",
  });
  assert.equal(result.ok, true);
});

test("rejects substring, prefix, suffix, and dotted suffix host matches", () => {
  for (const listed of [
    "not-db.example.invalid",
    "example.invalid",
    ".example.invalid",
    "db.example.invalid.evil",
    "evil-db.example.invalid",
    "evil-example.invalid",
  ]) {
    const result = verifyDevelopmentDatabase({
      ...local(),
      DATABASE_URL: "postgresql://user:password@db.example.invalid:5432/clickmenu",
      [ALLOWED_DEVELOPMENT_DATABASE_HOSTS]: listed,
      [ALLOWED_DEVELOPMENT_DATABASE_NAME]: "clickmenu",
    });
    assert.equal(result.ok, false, listed);
  }
});

test("documents that two separately allow-listed remote hosts are accepted as a pair", () => {
  const environment = {
    DATABASE_DRIVER: "neon",
    DATABASE_URL: "postgresql://user:password@direct.example.invalid:5432/clickmenu",
    DATABASE_URL_POOLED: "postgresql://user:password@pool.other.invalid:6432/clickmenu",
    [ALLOWED_DEVELOPMENT_DATABASE_HOSTS]: "direct.example.invalid,pool.other.invalid",
    [ALLOWED_DEVELOPMENT_DATABASE_NAME]: "clickmenu",
  };
  assert.equal(verifyDevelopmentDatabase(environment).ok, true);
});

test("rejects a database name mismatch", () => {
  const result = verifyDevelopmentDatabase({
    ...local(),
    DATABASE_URL: "postgresql://user:password@db.example.invalid:5432/clickmenu",
    [ALLOWED_DEVELOPMENT_DATABASE_HOSTS]: "db.example.invalid",
    [ALLOWED_DEVELOPMENT_DATABASE_NAME]: "different_database",
  });
  assert.equal(result.ok, false);
});

test("checks the database name on loopback when that variable is configured", () => {
  const result = verifyDevelopmentDatabase({
    ...local(),
    [ALLOWED_DEVELOPMENT_DATABASE_NAME]: "other_database",
  });
  assert.equal(result.ok, false);
  assert.match(result.message, new RegExp(ALLOWED_DEVELOPMENT_DATABASE_NAME));
});

test("rejects malformed connection URLs without exposing credentials", () => {
  const connection = "not-a-url-with-user:password";
  const result = verifyDevelopmentDatabase({
    DATABASE_DRIVER: "postgres",
    DATABASE_URL: connection,
  });
  assert.equal(result.ok, false);
  assert.doesNotMatch(result.message, /user|password|not-a-url-with-user/iu);
});

test("remote refusal names configuration and does not reveal URL contents", () => {
  const connection = "postgresql://private-user:private-password@blocked.example.invalid:5432/private-db";
  const result = verifyDevelopmentDatabase({ DATABASE_DRIVER: "postgres", DATABASE_URL: connection });
  assert.equal(result.ok, false);
  assert.match(result.message, /CLICKMENU_DEV_DATABASE_ALLOWED_HOSTS/u);
  assert.match(result.message, /\.env\.example/u);
  assert.doesNotMatch(result.message, /private-user|private-password|blocked\.example\.invalid|private-db|postgresql:\/\//u);
});
