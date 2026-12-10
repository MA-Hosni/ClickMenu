import { Client } from "pg";
import { verifyDevelopmentDatabase } from "./development-database-guard.mjs";

export function verifyDisposableImageResetTarget(argument, environment) {
  const urlValue = environment.DATABASE_URL;
  if (!urlValue) return { ok: false, message: "DATABASE_URL is required." };
  const connection = { connectionString: urlValue, max: 1 };
  let target;
  try {
    const url = new URL(urlValue);
    const host = url.hostname.replace(/^\[|\]$/gu, "");
    const database = url.pathname.slice(1);
    const effective = new Client(connection).connectionParameters;
    const targetOverride = [...url.searchParams.keys()].some((key) =>
      ["host", "hostaddr", "port", "database", "dbname", "service"].includes(key.toLowerCase()));
    if (targetOverride || !host || !database || host !== effective.host || database !== effective.database)
      return { ok: false, message: "DATABASE_URL must identify the effective PostgreSQL host and database without overrides." };
    target = `${host}/${database}`;
  } catch {
    return { ok: false, message: "DATABASE_URL is malformed." };
  }
  if (argument !== `--confirm-target=${target}`)
    return { ok: false, message: "Pass --confirm-target=<database-host>/<database-name> for the exact disposable target." };
  const verified = verifyDevelopmentDatabase(environment);
  if (!verified.ok) return { ok: false, message: "The development database guard refused the reset target." };
  return { ok: true, connection };
}
