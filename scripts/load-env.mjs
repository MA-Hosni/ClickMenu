import nextEnv from "@next/env";

// Preload before Drizzle Kit's bundled dotenv can populate process.env.
nextEnv.loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production", {
  info() {},
  error() { throw new Error("Unable to load Next.js environment files."); },
});
