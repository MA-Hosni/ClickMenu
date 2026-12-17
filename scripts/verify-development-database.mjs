import nextEnv from "@next/env";
import { verifyDevelopmentDatabase } from "./development-database-guard.mjs";

// npm runs this preflight and next dev in separate processes. Match the CLI
// default before expanding $NODE_ENV and explicitly select development files.
if (process.env.NODE_ENV && process.env.NODE_ENV !== "development") {
  console.error("Development startup stopped: unset NODE_ENV or use development.");
  process.exit(1);
}
process.env.NODE_ENV = "development";
nextEnv.loadEnvConfig(process.cwd(), true, {
  info() {},
  error() {
    console.error("Development startup stopped: unable to load environment files.");
    process.exit(1);
  },
});

const result = verifyDevelopmentDatabase(process.env);
if (!result.ok) {
  console.error(result.message);
  process.exitCode = 1;
} else {
  console.info(result.message);
}
