import "server-only";

import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { restaurantTables, tableVisits, visitTables } from "../../db/schema";
import { getDb } from "../../db";
import { queryDineInOrderDashboardSummary } from "./order-dashboard-summary";

export async function getDineInOrderDashboardSummary() {
  const db = getDb();
  const summary = await queryDineInOrderDashboardSummary(db);
  const requested = await db.select({ label: restaurantTables.label }).from(tableVisits)
    .innerJoin(visitTables, eq(visitTables.visitId, tableVisits.id))
    .innerJoin(restaurantTables, eq(restaurantTables.id, visitTables.tableId))
    .where(and(eq(tableVisits.state, "open"), isNotNull(tableVisits.requestedAt), isNull(visitTables.releasedAt)))
    .orderBy(tableVisits.requestedAt);
  return { ...summary, billRequests: requested.map(t => t.label) };
}
