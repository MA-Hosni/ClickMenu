import "server-only"
import { eq } from "drizzle-orm"
import { upgradeStoredCatalog, validateCatalog } from "./catalog-validation"
import { ApiError } from "../../lib/api-error"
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
      const revision = row.revision + 1
      // The human review checks every dish and option, including unavailable ones.
      // Validate the whole menu but retain the original JSON fields when patching.
      const catalog = validateCatalog(upgradeStoredCatalog(data))
      if (catalog.revision !== row.revision) stale()
      const index = catalog.items.findIndex(item => item.id === product)
      if (index < 0 || data.items[index].id !== product) stale()
      if (catalog.items[index].available === available)
        return { resourceId: product, revision: row.revision, status: 200, unchanged: true }
      if (revision > 2_000_000_000) throw new ApiError("invalid_revision", 409)
      const now = Date.now()
      const reviewed = row.priceReviewedRevision === row.revision &&
        row.priceReviewedAt !== null && Number.isSafeInteger(row.priceReviewedAt) &&
        row.priceReviewedAt > 0 && row.priceReviewedAt <= now
      data.items[index].available = available
      data.revision = revision
      await tx.update(restaurantCatalogs).set({
        revision, payload: JSON.stringify(data), updatedAt: now,
        priceReviewedAt: reviewed ? row.priceReviewedAt : null,
        priceReviewedRevision: reviewed ? revision : null,
      }).where(eq(restaurantCatalogs.id, 1))
      await invalidateStaff(tx, "catalog", revision)
      return { resourceId: product, revision, status: 200 }
    },
  })
}
