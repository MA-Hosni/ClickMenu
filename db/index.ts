
import "server-only";

import { neon } from "@neondatabase/serverless";
import { Pool as PostgresPool } from "pg";
import type { PgAsyncDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

import { resolveDatabaseRuntimeConfiguration } from "./runtime-config";
import { closePool, getOrCreatePool } from "./pool";
import { createNeonHttpDatabase, createPostgresDatabase } from "./database-clients";
import { relations } from "./relational-schema";

type DatabaseGlobals = typeof globalThis & {
  __clickMenuPostgresPool?: PostgresPool;
};

const configuration = resolveDatabaseRuntimeConfiguration();

function createPostgresPool(): PostgresPool {
  const globals = globalThis as DatabaseGlobals;
  return getOrCreatePool({
    get pool() { return globals.__clickMenuPostgresPool; },
    set pool(value) { globals.__clickMenuPostgresPool = value; },
  }, () => {
    const pool = new PostgresPool({
      connectionString: configuration.connectionString,
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 5_000,
      allowExitOnIdle: true,
    });
    pool.on("error", () => {
      console.error("An idle PostgreSQL connection failed.");
    });
    return pool;
  });
}

const db: PgAsyncDatabase<PgQueryResultHKT, typeof relations> = configuration.driver === "postgres"
  ? createPostgresDatabase(createPostgresPool())
  : createNeonHttpDatabase(configuration.connectionString);

export function getDb() {
  return db;
}

export type Database = typeof db;

export async function closePostgresDatabasePool(): Promise<void> {
  const globals = globalThis as DatabaseGlobals;
  await closePool({
    get pool() { return globals.__clickMenuPostgresPool; },
    set pool(value) { globals.__clickMenuPostgresPool = value; },
  });
}

// Use the application driver. A timed-out pg connection must not return to the pool.
export async function probeDatabase(signal: AbortSignal): Promise<void> {
  if (configuration.driver === "neon") {
    await neon(configuration.connectionString).query("SELECT 1", [], { fetchOptions: { signal } });
    return;
  }

  const query = { text: "SELECT 1", query_timeout: 3_000 };
  await createPostgresPool().query(query);
}
