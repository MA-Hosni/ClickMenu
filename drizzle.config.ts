import { spawnSync } from "node:child_process";

import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";
import { resolveDatabaseDriver } from "./db/driver-config";

config({ path: ".env" });

const driver = resolveDatabaseDriver(process.env);
if (driver === "postgres" && process.env.DATABASE_URL_POOLED)
  throw new Error("DATABASE_URL_POOLED is ambiguous in local PostgreSQL migration mode.");

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not configured");
}

// Cover both npm run db:migrate and the direct Drizzle Kit CLI.
if (process.argv.slice(2).includes("migrate")) {
  const check = spawnSync(process.execPath, ["scripts/check-migration-target.mjs"], {
    stdio: "ignore", timeout: 30000, killSignal: "SIGKILL",
  });
  if (check.status !== 0)
    throw new Error("Migration target unverified. Require empty public or an intact commercial migration prefix.");
}

export default defineConfig({
  schema: "./db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",

  dbCredentials: {
    url: connectionString,
  },

  migrations: {
    schema: "public",
    table: "__drizzle_migrations",
  },
});
