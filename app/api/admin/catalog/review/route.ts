import { getCurrentUser } from "../../../../auth";
import {
  jsonResponse,
  requireAdmin,
  routeError,
} from "../../../../../lib/api-security";
import {
  readCatalogReviewState,
  reviewCatalogPrices,
} from "@/features/catalog/catalog-store";
import { createAdminCatalogReviewPostHandler } from "@/features/catalog/admin-catalog-handlers";

export const POST = createAdminCatalogReviewPostHandler({
  getCurrentUser,
  reviewCatalogPrices,
});

export async function GET() {
  try {
    requireAdmin(await getCurrentUser());
    return jsonResponse(await readCatalogReviewState());
  } catch (error) {
    return routeError(error);
  }
}
