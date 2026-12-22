import "server-only"
import { eq } from "drizzle-orm"
import { restaurantSettings } from "../../../db/schema"
import type { DatabaseTransaction } from "../../../db/transaction"
import { stale } from "../../orders/ownership"
import { invalidateStaff } from "../../realtime/outbox"
import { runStaffCommand } from "./commands"
import { authorizeStaff } from "../auth/staff"

export async function orderingState(tx: DatabaseTransaction, lock = false) {
  const query = tx.select({ mode: restaurantSettings.mode, revision: restaurantSettings.revision })
    .from(restaurantSettings).where(eq(restaurantSettings.id, 1))
  const [row] = await (lock ? query.for("share") : query)
  // Revision zero represents a closed, unconfigured restaurant. Reads never write.
  const savedEnabled = row?.mode === "open"
  return { revision: String(row?.revision ?? 0), savedEnabled, effectiveEnabled: savedEnabled }
}

export function changeOrdering(cookie: string | null, key: string | null, open: boolean, expected: string) {
  return runStaffCommand({
    cookie, key, operation: "staff.ordering", targetKind: "restaurant_settings",
    canonical: [open, expected],
    async authorize() { /* Shared administrator authority covers the singleton. */ },
    async execute(tx) {
      const mode = open ? "open" : "closed"
      const revision = Number(expected) + 1
      if (expected === "0") {
        // Only one first command may create the settings. A competing admin must refresh.
        const [created] = await tx.insert(restaurantSettings).values({
          id: 1, revision, mode, timezone: "Africa/Tunis",
          thresholds: {}, assistancePolicy: {}, limits: {},
        }).onConflictDoNothing().returning({ id: restaurantSettings.id })
        if (!created) stale()
        await authorizeStaff(tx, cookie)
      } else {
        const [row] = await tx.select({ revision: restaurantSettings.revision })
          .from(restaurantSettings).where(eq(restaurantSettings.id, 1)).for("update")
        if (!row || String(row.revision) !== expected) stale()
        await authorizeStaff(tx, cookie)
        await tx.update(restaurantSettings).set({ mode, revision }).where(eq(restaurantSettings.id, 1))
      }
      await invalidateStaff(tx, "ordering", revision)
      return { resourceId: "1", revision, status: 200 }
    },
  })
}
