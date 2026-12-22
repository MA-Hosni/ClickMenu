import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { restaurantCatalogs } from "@/db/schema";
import { jsonResponse, routeError } from "@/lib/api-security";

export const dynamic = "force-dynamic";

// Only public branding leaves the database. Never expose the historical revision-zero seed.
export async function GET() {
  try {
    const [row] = await getDb()
      .select({
        name: sql<string | null>`CASE WHEN ${restaurantCatalogs.revision} > 0
          THEN ${restaurantCatalogs.payload}::jsonb #>> '{settings,name}' END`,
      })
      .from(restaurantCatalogs)
      .where(eq(restaurantCatalogs.id, 1))
      .limit(1);
    return jsonResponse({ name: row?.name?.trim() || "ClickMenu" });
  } catch (error) {
    return routeError(error);
  }
}
