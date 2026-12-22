import assert from "node:assert/strict";
import pg from "pg";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import "../support/register-types.mjs";

const requireTs = createRequire(import.meta.url);
const { resolveDatabaseDriver, resolveDatabaseRuntimeConfiguration, verifiedConnectionString } = requireTs("../../db/driver-config.ts");

describe("database driver configuration", () => {
  it("preserves Neon as the default and uses the pooled Neon URL", () => {
    assert.equal(resolveDatabaseDriver({ DATABASE_URL_POOLED: "neon-url" }), "neon");
    assert.deepEqual(resolveDatabaseRuntimeConfiguration({ DATABASE_URL_POOLED: "neon-url" }), {
      driver: "neon",
      connectionString: "neon-url",
    });
  });

  it("accepts explicit Neon selection", () => {
    assert.deepEqual(resolveDatabaseRuntimeConfiguration({
      DATABASE_DRIVER: "neon",
      DATABASE_URL_POOLED: "neon-url",
    }), { driver: "neon", connectionString: "neon-url" });
  });

  it("requires the local URL and rejects conflicting pooled configuration", () => {
    assert.throws(() => resolveDatabaseRuntimeConfiguration({ DATABASE_DRIVER: "postgres" }), /DATABASE_URL is required/u);
    assert.throws(() => resolveDatabaseRuntimeConfiguration({
      DATABASE_DRIVER: "postgres",
      DATABASE_URL: "local-url",
      DATABASE_URL_POOLED: "neon-url",
    }), /not allowed/u);
    assert.deepEqual(resolveDatabaseRuntimeConfiguration({
      DATABASE_DRIVER: "postgres",
      DATABASE_URL: "local-url",
    }), { driver: "postgres", connectionString: "local-url" });
  });

  it("rejects unexpected nonempty driver values without falling back", () => {
    assert.throws(() => resolveDatabaseRuntimeConfiguration({
      DATABASE_DRIVER: "POSTGRES",
      DATABASE_URL: "local-url",
      DATABASE_URL_POOLED: "neon-url",
    }), /DATABASE_DRIVER/u);
    assert.throws(() => resolveDatabaseRuntimeConfiguration({
      DATABASE_DRIVER: "",
    }), /DATABASE_URL_POOLED/u);
  });
});

it("accepts remote Neon in development and pins pg TLS verification", () => {
  const credentials = "postgresql://user:p&sslmode=require&ss@localhost/menu";
  assert.equal(verifiedConnectionString(credentials), credentials);
  const base = "postgresql://user:p%40ss@ep-example-pooler.eu.aws.neon.tech/menu?";
  for (const mode of ["prefer", "require", "verify-ca", "verify-full"]) {
    const url = base + "sslmode=" + mode + "&channel_binding=require";
    const expected = base + "sslmode=verify-full&channel_binding=require";
    assert.equal(verifiedConnectionString(url), expected);
    const client = new pg.Client({ connectionString: verifiedConnectionString(url) });
    assert.ok(client.ssl);
    assert.notEqual(client.ssl.rejectUnauthorized, false);
    assert.equal(client.ssl.checkServerIdentity, undefined);
    assert.deepEqual(resolveDatabaseRuntimeConfiguration({
      NODE_ENV: "development", DATABASE_URL_POOLED: url,
    }), { driver: "neon", connectionString: expected });
  }
});
