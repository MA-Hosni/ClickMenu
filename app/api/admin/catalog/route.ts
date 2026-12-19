import { withDelivery } from "../../staff-delivery";
import { getCurrentUser } from "../../../auth";
import {
  jsonResponse,
  requireAdmin,
  routeError,
} from "../../../../lib/api-security";
import { readCatalog, saveCatalog } from "@/features/catalog/catalog-store";
import { createAdminCatalogPutHandler } from "@/features/catalog/admin-catalog-handlers";
import { createEmptyCatalog } from "@/features/catalog/menu-data";

export const PUT = withDelivery(createAdminCatalogPutHandler({
  getCurrentUser,
  readCatalog,
  saveCatalog,
}));

export async function GET() {
  try {
    requireAdmin(await getCurrentUser());
    return jsonResponse((await readCatalog()) ?? createEmptyCatalog());
  } catch (error) {
    return routeError(error);
  }
}
