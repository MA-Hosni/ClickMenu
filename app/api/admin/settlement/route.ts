import { withDelivery } from "../../staff-delivery"
import { withDatabaseTransaction } from "../../../../db/transaction"
import { authorizeStaff } from "../../../../features/admin/auth/staff"
import { reviewSettlement, settle, settlementHistory } from "../../../../features/orders/settlement"
import { enabled } from "../../../../features/realtime/ably"
import { isRestaurantTableId } from "../../../../features/tables/table-operations"
import { ApiError, assertSameOrigin, jsonResponse, readBoundedJson, requireSecureTransport } from "../../../../lib/api-security"
import { enforceLimit } from "../../../../lib/rate-limit"
import { clientIp, postgresRateLimitStore } from "../../../../lib/rate-limit-store"
import { operationError } from "../operation-error"

export async function GET(request: Request) {
  try {
    if (!enabled()) throw new ApiError("not_found", 404)
    requireSecureTransport(request)
    const params = new URL(request.url).searchParams
    const table = params.get("tableId"), visit = params.get("visitId")
    const id = table ?? visit
    const page = Number(params.get("page") ?? "0")
    if (!id || !isRestaurantTableId(id) || (table !== null && visit !== null) ||
        !Number.isSafeInteger(page) || page < 0 || page > 214748364)
      throw new ApiError("invalid_request", 400)
    return jsonResponse(await withDatabaseTransaction(async tx => {
      await authorizeStaff(tx, request.headers.get("cookie"))
      if (table) return reviewSettlement(tx, id, page)
      return settlementHistory(tx, id, page)
    }), 200, { "Cache-Control": "private, no-store" })
  } catch (error) { return operationError(error) }
}

export const POST = withDelivery(async request => {
  try {
    if (!enabled()) throw new ApiError("not_found", 404)
    requireSecureTransport(request)
    assertSameOrigin(request)
    await enforceLimit(postgresRateLimitStore(), "orderPerIp", "settlement:" + clientIp(request))
    const body = await readBoundedJson(request, 8192)
    return jsonResponse(await settle(request.headers.get("cookie"), request.headers.get("idempotency-key"), body))
  } catch (error) { return operationError(error) }
})
