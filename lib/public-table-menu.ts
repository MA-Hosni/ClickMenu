import type { Catalog } from "./types";

/** Resolve the table before loading The Hood's public catalog. */
export async function loadPublicTableMenu(
  token: string,
  dependencies: {
    resolveTable: (token: string) => Promise<{ label: string } | null>;
    readCatalog: () => Promise<Catalog | null>;
    isIntakeEnabled: () => boolean;
  },
): Promise<{ tableLabel: string; catalog: Catalog; intakeEnabled: boolean } | null> {
  const table = await dependencies.resolveTable(token);
  if (!table) return null;
  const catalog = await dependencies.readCatalog();
  if (!catalog) return null;
  return { tableLabel: table.label, catalog, intakeEnabled: dependencies.isIntakeEnabled() };
}
