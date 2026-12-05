import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const INITIAL_MIGRATION_ID = "00000000-0000-0000-0000-000000000000";

export function getInitialMigrationFiles(projectRoot) {
  const migrationsDirectory = path.join(projectRoot, "drizzle");
  const initialMigrations = readdirSync(migrationsDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(migrationsDirectory, entry.name))
    .filter((directory) => {
      const snapshotPath = path.join(directory, "snapshot.json");
      try {
        const snapshot = JSON.parse(readFileSync(snapshotPath, "utf8"));
        return snapshot.prevIds?.includes(INITIAL_MIGRATION_ID) === true;
      } catch {
        return false;
      }
    });

  if (initialMigrations.length !== 1)
    throw new Error(`Expected one initial Drizzle migration, found ${initialMigrations.length}.`);

  return {
    migrationPath: path.join(initialMigrations[0], "migration.sql"),
    snapshotPath: path.join(initialMigrations[0], "snapshot.json"),
  };
}
