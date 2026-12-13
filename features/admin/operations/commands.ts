import "server-only"
import { randomUUID } from "node:crypto"
import { and, eq, sql } from "drizzle-orm"
import { commandReceipts as receipts } from "../../../db/schema"
import { withDatabaseTransaction, type DatabaseTransaction } from "../../../db/transaction"
import { ApiError } from "../../../lib/api-error"
import { sha256 } from "../../../lib/crypto"
import { hashIdempotencyKey } from "../../orders/crypto"
import { authorizeStaff } from "../auth/staff"
import { recordActivity } from "./activity"
import { dispatchSessions } from "../../realtime/outbox"
import { enabled } from "../../realtime/ably"

type Outcome = { resourceId: string; revision: number; status: 200 | 201 | 202 }
type Command = {
  cookie: string | null
  key: string | null
  operation: string
  targetKind: string
  reason?: string
  // Validated, normalized, non-secret fields in contract order, including target and expected revision.
  canonical: readonly (string | number | boolean | null)[]
  authorize(tx: DatabaseTransaction): Promise<void>
  execute(tx: DatabaseTransaction, commandId: string): Promise<Outcome>
}

// For retryable staff commands only. Authentication and order recovery have separate contracts.
export async function runStaffCommand(command: Command) {
  if (!enabled()) throw new ApiError("not_found", 404)
  const keyDigest = hashIdempotencyKey(command.key)
  if (!keyDigest || (command.reason && [...command.reason].length > 500))
    throw new ApiError("invalid_request", 400)
  const actorScope = "admin:1"
  const { operation, targetKind, reason } = command
  const requestDigest = await sha256(JSON.stringify([targetKind, reason ?? null, command.canonical]))
  const lock = JSON.stringify([actorScope, operation, keyDigest])
  const outcome = await withDatabaseTransaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${lock}, 0))`)
    const staff = await authorizeStaff(tx, command.cookie)
    await command.authorize(tx)
    const [saved] = await tx
      .select()
      .from(receipts)
      .where(
        and(
          eq(receipts.actorScope, actorScope),
          eq(receipts.operation, operation),
          eq(receipts.keyDigest, keyDigest)
        )
      )
    if (saved) {
      if (saved.requestDigest !== requestDigest) throw new ApiError("idempotency_conflict", 409)
      return { resourceId: saved.resourceId, revision: String(saved.resultRevision), status: 200 }
    }
    const id = randomUUID()
    // The operation owns domain checks, expected revision and any required invalidations in tx.
    const { resourceId, revision, status } = await command.execute(tx, id)
    if (!Number.isSafeInteger(revision) || revision < 1) throw new Error("Invalid revision")
    await tx
      .insert(receipts)
      .values({
        id,
        createdAt: Date.now(),
        actorScope,
        operation,
        keyDigest,
        requestDigest,
        resourceId,
        resultRevision: revision,
        responseCode: status,
      })
    await recordActivity(tx, {
      actorKind: "staff",
      deviceRef: staff.deviceId,
      action: operation,
      targetKind,
      targetId: resourceId,
      outcome: "success",
      commandId: id,
      reason,
    })
    return { resourceId, revision: String(revision), status }
  })
  await dispatchSessions()
  return outcome
}
