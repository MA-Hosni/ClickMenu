import { spawnSync } from "node:child_process";

import { defineConfig } from "drizzle-kit";
import { resolveDatabaseDriver, verifiedConnectionString } from "./db/driver-config";

resolveDatabaseDriver();
const connectionString = verifiedConnectionString(process.env.DATABASE_URL ?? "");

if (!connectionString) {
  throw new Error("DATABASE_URL is not configured");
}

// Cover both npm run db:migrate and the direct Drizzle Kit CLI.
if (process.argv.slice(2).includes("migrate")) {
  const check = spawnSync(process.execPath, ["scripts/check-migration-target.mjs"], {
    env: { ...process.env, DATABASE_URL: connectionString },
    stdio: "ignore", timeout: 30000, killSignal: "SIGKILL",
  });
  if (check.status === 2)
    throw new Error("Migration target unverified. Missing or invalid public.table_visits.opening_policy binding to public.pin_visit_policy().");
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
