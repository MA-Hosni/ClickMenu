import { withDelivery } from "../../../staff-delivery"
import { eq } from "drizzle-orm"
import { participantCredentials, tableVisits } from "../../../../../db/schema"
import { withDatabaseTransaction } from "../../../../../db/transaction"
import { authorizeStaff } from "../../../../../features/admin/auth/staff"
import { runStaffCommand } from "../../../../../features/admin/operations/commands"
import { lockSeat, stale } from "../../../../../features/orders/ownership"
import { enabled } from "../../../../../features/realtime/ably"
import { isRestaurantTableId } from "../../../../../features/tables/table-operations"
import { ApiError, assertSameOrigin, jsonResponse, readBoundedJson, requireSecureTransport, routeError } from "../../../../../lib/api-security"
import { enforceLimit } from "../../../../../lib/rate-limit"
import { clientIp, postgresRateLimitStore } from "../../../../../lib/rate-limit-store"

function revision(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value))
}

export async function GET(request: Request) {
  try {
    if (!enabled()) throw new ApiError("not_found", 404)
    requireSecureTransport(request)
    const tableId = new URL(request.url).searchParams.get("tableId")
    if (typeof tableId !== "string" || !isRestaurantTableId(tableId)) throw new ApiError("invalid_request", 400)
    return jsonResponse(await withDatabaseTransaction(async tx => {
      await authorizeStaff(tx, request.headers.get("cookie"))
      const { table, active } = await lockSeat(tx, { tableId })
      if (!active?.credential) throw new ApiError("not_found", 404)
      return { tableId, visitId: active.visit.id, generation: String(table.generation), expectedRevision: String(active.visit.revision) }
    }))
  } catch (error) {
    return routeError(error)
  }
}

export const POST = withDelivery(async (request) => {
  try {
    if (!enabled()) throw new ApiError("not_found", 404)
    requireSecureTransport(request)
    assertSameOrigin(request)
    await enforceLimit(postgresRateLimitStore(), "staffGrantPerIp", "reset:" + clientIp(request))
    const body = await readBoundedJson(request, 8192)
    if (!body || typeof body !== "object" || Object.keys(body).length !== 5) throw new ApiError("invalid_request", 400)
    const { tableId, visitId, expectedRevision, generation, confirmed } = body as Record<string, unknown>
    if (confirmed !== true || typeof tableId !== "string" || !isRestaurantTableId(tableId) ||
        typeof visitId !== "string" || !isRestaurantTableId(visitId) ||
        !revision(expectedRevision) || !revision(generation)) throw new ApiError("invalid_request", 400)
    let current: Awaited<ReturnType<typeof lockSeat>>["active"]
    const outcome = await runStaffCommand({
      cookie: request.headers.get("cookie"), key: request.headers.get("idempotency-key"),
      operation: "ordering.reset", targetKind: "visit",
      canonical: [tableId, visitId, generation, expectedRevision, confirmed],
      // All authenticated administrators have the same scope. A replay only
      // reauthorizes the original visit, never mutates its current credential.
      async authorize(tx) {
        const { active, table } = await lockSeat(tx, { tableId })
        if (active?.visit.id !== visitId || String(table.generation) !== generation) stale()
        current = active
      },
      async execute(tx) {
        if (!current?.credential || String(current.visit.revision) !== expectedRevision) stale()
        const now = Date.now()
        await tx.update(participantCredentials).set({ revokedAt: now })
          .where(eq(participantCredentials.id, current.credential.id))
        const revision = current.visit.revision + 1
        await tx.update(tableVisits).set({ revision, lastActivityAt: now }).where(eq(tableVisits.id, visitId))
        return { resourceId: visitId, revision, status: 200 }
      },
    })
    return jsonResponse(outcome)
  } catch (error) {
    return routeError(error)
  }
})
