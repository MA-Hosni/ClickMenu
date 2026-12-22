export type DatabaseDriver = "neon" | "postgres";

export function resolveDatabaseDriver(
  environment: NodeJS.ProcessEnv = process.env,
): DatabaseDriver {
  const driver = environment.DATABASE_DRIVER || "neon";
  if (driver !== "neon" && driver !== "postgres")
    throw new Error("DATABASE_DRIVER must be either 'neon' or 'postgres'.");
  if (driver === "postgres" && environment.DATABASE_URL_POOLED)
    throw new Error("DATABASE_URL_POOLED is not allowed with DATABASE_DRIVER=postgres.");
  return driver;
}

// Pin current pg verification before legacy modes switch to libpq semantics.
export function verifiedConnectionString(value: string): string {
  const query = value.indexOf("?");
  if (query < 0) return value;
  return value.slice(0, query) + value.slice(query).replace(
    /([?&]sslmode=)(?:prefer|require|verify-ca)(?=&|$)/g, "$1verify-full",
  );
}

export interface DatabaseRuntimeConfiguration {
  driver: "neon" | "postgres";
  connectionString: string;
}

export function resolveDatabaseRuntimeConfiguration(
  environment: NodeJS.ProcessEnv = process.env,
): DatabaseRuntimeConfiguration {
  const driver = resolveDatabaseDriver(environment);

  const variable = driver === "postgres" ? "DATABASE_URL" : "DATABASE_URL_POOLED";
  const connectionString = environment[variable];
  if (!connectionString)
    throw new Error(`${variable} is required for the ${driver} database driver.`);

  return { driver, connectionString: verifiedConnectionString(connectionString) };
}
