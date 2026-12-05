import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;

const authorizedDatabase = {
  database: "neondb",
  host: "ep-withered-fire-b9ad6mw9.c-7.eu-central-1.aws.neon.tech",
  pooledHost: "ep-withered-fire-b9ad6mw9-pooler.c-7.eu-central-1.aws.neon.tech",
};

loadEnvConfig(process.cwd());

function matchesTarget(value, expectedHost) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (
      ["postgres:", "postgresql:"].includes(url.protocol) &&
      url.hostname === expectedHost &&
      url.pathname === `/${authorizedDatabase.database}`
    );
  } catch {
    return false;
  }
}

if (
  process.env.DATABASE_DRIVER !== "neon" ||
  !matchesTarget(process.env.DATABASE_URL, authorizedDatabase.host) ||
  !matchesTarget(process.env.DATABASE_URL_POOLED, authorizedDatabase.pooledHost)
) {
  console.error(
    "Development startup stopped: configure DATABASE_URL and DATABASE_URL_POOLED for the authorized development Neon database.",
  );
  process.exitCode = 1;
} else {
  console.info("Development database target verified.");
}
