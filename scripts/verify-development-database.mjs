import nextEnv from "@next/env";
import { verifyDevelopmentDatabase } from "./development-database-guard.mjs";

nextEnv.loadEnvConfig(process.cwd());

const result = verifyDevelopmentDatabase(process.env);
if (!result.ok) {
  console.error(result.message);
  process.exitCode = 1;
} else {
  console.info(result.message);
}
