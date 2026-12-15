import { hkdfSync } from "node:crypto"
import { readSessionToken } from "../../../../features/admin/auth/session"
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

// Separately derived bytes for a public storage namespace and a wrapping key.
// Neither grants staff access. A new login changes both, even on the same device.
function recovery(cookie: string | null, tableId: string) {
  const token = readSessionToken(cookie)
  if (!token) throw new ApiError("authentication_required", 401)
  const material = Buffer.from(hkdfSync("sha256", token, tableId, "ClickMenu settlement recovery v1", 48))
  return {
    "X-Settlement-Scope": material.subarray(0, 16).toString("hex"),
    "X-Settlement-Key": material.subarray(16).toString("base64"),
  }
}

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
    const cookie = request.headers.get("cookie")
    const result = await withDatabaseTransaction(async tx => {
      await authorizeStaff(tx, cookie)
      if (table) return reviewSettlement(tx, id, page)
      return settlementHistory(tx, id, page)
    })
    return jsonResponse(result, 200, { "Cache-Control": "private, no-store", ...(table ? recovery(cookie, table) : {}) })
  } catch (error) { return operationError(error, "settlement") }
}

export const POST = withDelivery(async request => {
  try {
    if (!enabled()) throw new ApiError("not_found", 404)
    requireSecureTransport(request)
    assertSameOrigin(request)
    await enforceLimit(postgresRateLimitStore(), "orderPerIp", "settlement:" + clientIp(request))
    const body = await readBoundedJson(request, 8192)
    const cookie = request.headers.get("cookie")
    const scope = request.headers.get("X-Settlement-Scope")
    if (scope !== null && (!body || typeof body !== "object" || !("tableId" in body) ||
        typeof body.tableId !== "string" || !isRestaurantTableId(body.tableId) ||
        recovery(cookie, body.tableId)["X-Settlement-Scope"] !== scope))
      throw new ApiError("authentication_required", 401)
    return jsonResponse(await settle(cookie, request.headers.get("idempotency-key"), body))
  } catch (error) { return operationError(error, "settlement") }
})
