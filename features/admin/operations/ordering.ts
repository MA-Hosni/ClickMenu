import "server-only"
import { eq } from "drizzle-orm"
import { restaurantSettings } from "../../../db/schema"
import type { DatabaseTransaction } from "../../../db/transaction"
import { checkoutEnabled } from "../../orders/order-intake"
import { stale } from "../../orders/ownership"
import { enabled } from "../../realtime/ably"
import { invalidateStaff } from "../../realtime/outbox"
import { runStaffCommand } from "./commands"
import { authorizeStaff } from "../auth/staff"

export async function orderingState(tx: DatabaseTransaction, lock = false) {
  const query = tx.select({ mode: restaurantSettings.mode, revision: restaurantSettings.revision })
    .from(restaurantSettings).where(eq(restaurantSettings.id, 1))
  const [row] = await (lock ? query.for("share") : query)
  const deploymentEnabled = enabled() && checkoutEnabled()
  const savedEnabled = row?.mode === "open"
  return { revision: row ? String(row.revision) : null, savedEnabled, deploymentEnabled,
    effectiveEnabled: deploymentEnabled && savedEnabled }
}

export function changeOrdering(cookie: string | null, key: string | null, open: boolean, expected: string) {
  return runStaffCommand({
    cookie, key, operation: "staff.ordering", targetKind: "restaurant_settings",
    canonical: [open, expected],
    async authorize() { /* Shared administrator authority covers the singleton. */ },
    async execute(tx) {
      const [row] = await tx.select({ revision: restaurantSettings.revision })
        .from(restaurantSettings).where(eq(restaurantSettings.id, 1)).for("update")
      if (!row || String(row.revision) !== expected) stale()
      await authorizeStaff(tx, cookie)
      const revision = row.revision + 1
      await tx.update(restaurantSettings).set({ mode: open ? "open" : "closed", revision })
        .where(eq(restaurantSettings.id, 1))
      await invalidateStaff(tx, "ordering", revision)
      return { resourceId: "1", revision, status: 200 }
    },
  })
}
