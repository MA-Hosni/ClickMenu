import nextEnv from "@next/env";
import { verifyDevelopmentDatabase } from "./development-database-guard.mjs";

// npm runs this preflight and next dev in separate processes. Match the CLI
// defaults before expanding development files.
if (process.env.NODE_ENV && process.env.NODE_ENV !== "development") {
  console.error("Development startup stopped: unset NODE_ENV or use development.");
  process.exit(1);
}
process.env.NODE_ENV = "development";
process.env.NEXT_RUNTIME = "nodejs"; // next dev also overrides inherited values.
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
