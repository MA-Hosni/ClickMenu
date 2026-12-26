import "server-only"
import { randomUUID } from "node:crypto"
import { activityEvents } from "../../../db/schema"
import type { DatabaseTransaction } from "../../../db/transaction"

type Activity = Pick<
  typeof activityEvents.$inferInsert,
  "actorKind" | "deviceRef" | "action" | "targetKind" | "targetId" | "outcome" | "reason" | "commandId" | "clubChange"
>

export async function recordActivity(tx: DatabaseTransaction, event: Activity) {
  const { actorKind, deviceRef, action, targetKind, targetId, outcome, reason, commandId } = event
  await tx.insert(activityEvents).values({
    id: randomUUID(),
    createdAt: Date.now(),
    actorKind,
    deviceRef,
    action,
    targetKind,
    targetId,
    outcome,
    reason,
    clubChange: event.clubChange,
    commandId,
  })
}
