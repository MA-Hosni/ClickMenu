import { defineConfig } from "drizzle-kit";

// Generation only. The rehearsal runner provisions its own empty PostgreSQL databases.
export default defineConfig({
  schema: "./db/v2-schema.ts",
  out: "./drizzle-v2",
  dialect: "postgresql",
  migrations: { schema: "public", table: "__drizzle_v2_migrations" },
});
