import "server-only"
import { eq } from "drizzle-orm"
import { restaurantCatalogs } from "../../db/schema"
import { runStaffCommand } from "../admin/operations/commands"
import { stale } from "../orders/ownership"
import { invalidateStaff } from "../realtime/outbox"

export function changeAvailability(cookie: string | null, key: string | null, product: string, available: boolean, expectedRevision: string) {
  return runStaffCommand({
    cookie, key, operation: "staff.availability", targetKind: "product",
    canonical: [product, available, expectedRevision],
    async authorize() { /* Singleton catalog is shared by all authenticated staff. */ },
    async execute(tx) {
      const [row] = await tx.select().from(restaurantCatalogs).where(eq(restaurantCatalogs.id, 1)).for("update")
      if (!row || String(row.revision) !== expectedRevision) stale()
      // Patch only the persisted flag. Do not serialize a browser draft or normalize unrelated fields.
      const data = JSON.parse(row.payload)
      const matches = data.items.filter((item: { id: string }) => item.id === product)
      if (matches.length !== 1 || typeof matches[0].available !== "boolean") stale()
      if (matches[0].available === available)
        return { resourceId: product, revision: row.revision, status: 200, unchanged: true }
      const revision = row.revision + 1
      matches[0].available = available
      data.revision = revision
      await tx.update(restaurantCatalogs).set({
        revision, payload: JSON.stringify(data), updatedAt: Date.now(),
        priceReviewedAt: null, priceReviewedRevision: null,
      }).where(eq(restaurantCatalogs.id, 1))
      await invalidateStaff(tx, "catalog", revision)
      return { resourceId: product, revision, status: 200 }
    },
  })
}
