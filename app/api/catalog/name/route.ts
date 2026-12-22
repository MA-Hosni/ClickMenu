import { readPublicRestaurantName } from "@/features/catalog/catalog-store";
import { jsonResponse, routeError } from "@/lib/api-security";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return jsonResponse({ name: await readPublicRestaurantName() });
  } catch (error) {
    return routeError(error);
  }
}
