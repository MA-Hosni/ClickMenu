import { Client as NeonClient } from "@neondatabase/serverless";
import { Client } from "pg";

export const ALLOWED_DEVELOPMENT_DATABASE_HOSTS = "CLICKMENU_DEV_DATABASE_ALLOWED_HOSTS";
export const ALLOWED_DEVELOPMENT_DATABASE_NAME = "CLICKMENU_DEV_DATABASE_ALLOWED_NAME";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

const TARGET_PARAMETERS = new Set(["host", "hostaddr", "port", "database", "dbname", "service", "options", "connectionstring"]);

function parseConnection(value, Driver = Client) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!["postgres:", "postgresql:"].includes(url.protocol)) return null;
    const host = url.hostname.replace(/^\[|\]$/gu, "").toLowerCase();
    const database = url.pathname.slice(1);
    if (!host || !database || database.includes("/") || url.hash || url.port === "0") return null;
    for (const key of url.searchParams.keys()) {
      if (TARGET_PARAMETERS.has(key.toLowerCase())) return null;
    }

    // Construct without connecting. Refuse targets that the driver interprets differently.
    const effective = new Driver({ connectionString: value }).connectionParameters;
    if (host !== effective.host.toLowerCase() || database !== effective.database ||
        effective.port !== Number(url.port || 5432)) return null;
    return { host, database };
  } catch {
    return null;
  }
}

function targetFailure(connection, variable, environment) {
  if (!connection) {
    return `Development startup stopped: ${variable} is malformed or is not a PostgreSQL URL.`;
  }

  const allowedDatabase = environment[ALLOWED_DEVELOPMENT_DATABASE_NAME];
  if (LOOPBACK_HOSTS.has(connection.host)) {
    if (allowedDatabase && connection.database !== allowedDatabase) {
      return `Development startup stopped: ${variable} does not target ${ALLOWED_DEVELOPMENT_DATABASE_NAME}.`;
    }
    return null;
  }

  const allowedHosts = (environment[ALLOWED_DEVELOPMENT_DATABASE_HOSTS] ?? "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
  if (!allowedHosts.includes(connection.host)) {
    return `Development startup stopped: ${variable} uses a remote host that is not allow-listed. Configure ${ALLOWED_DEVELOPMENT_DATABASE_HOSTS} in .env.local; see .env.example.`;
  }
  if (!allowedDatabase) {
    return `Development startup stopped: remote database targets require ${ALLOWED_DEVELOPMENT_DATABASE_NAME}; configure it in .env.local using .env.example.`;
  }
  if (connection.database !== allowedDatabase) {
    return `Development startup stopped: ${variable} does not target ${ALLOWED_DEVELOPMENT_DATABASE_NAME}.`;
  }
  return null;
}

export function verifyDevelopmentDatabase(environment = process.env) {
  const driver = environment.DATABASE_DRIVER || "neon";
  if (driver !== "neon" && driver !== "postgres") {
    return { ok: false, message: "Development startup stopped: DATABASE_DRIVER must be 'neon' or 'postgres'." };
  }

  const direct = parseConnection(environment.DATABASE_URL);
  const directFailure = targetFailure(direct, "DATABASE_URL", environment);
  if (directFailure) return { ok: false, message: directFailure };

  if (driver === "postgres") {
    if (environment.DATABASE_URL_POOLED) {
      return { ok: false, message: "Development startup stopped: unset DATABASE_URL_POOLED when DATABASE_DRIVER=postgres." };
    }
    return { ok: true, message: "Development database target verified." };
  }

  const pooled = parseConnection(environment.DATABASE_URL_POOLED, NeonClient);
  const pooledFailure = targetFailure(pooled, "DATABASE_URL_POOLED", environment);
  if (pooledFailure) return { ok: false, message: pooledFailure };
  if (LOOPBACK_HOSTS.has(direct.host) !== LOOPBACK_HOSTS.has(pooled.host)) {
    return { ok: false, message: "Development startup stopped: do not mix loopback and remote database targets." };
  }
  if (direct.database !== pooled.database) {
    return { ok: false, message: "Development startup stopped: direct and pooled URLs must target the same database." };
  }
  return { ok: true, message: "Development database target verified." };
}
