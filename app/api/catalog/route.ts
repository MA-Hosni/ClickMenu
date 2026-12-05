import { readPublicCatalog } from "@/features/catalog/catalog-store";
import { createPublicCatalogHandler } from "@/features/catalog/public-catalog";

export const GET = createPublicCatalogHandler(readPublicCatalog);
