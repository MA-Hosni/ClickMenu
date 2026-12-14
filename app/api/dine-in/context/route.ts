import { withDatabaseTransaction } from "../../../../db/transaction"
import { ApiError, assertSameOrigin, jsonResponse, readBoundedJson, requestIsSecure, requireSecureTransport, routeError } from "../../../../lib/api-security"
import { enforceLimit } from "../../../../lib/rate-limit"
import { clientIp, postgresRateLimitStore } from "../../../../lib/rate-limit-store"
import { enabled } from "../../../../features/realtime/ably"
import { hashTableToken } from "../../../../features/tables/table-operations"
import { lockSeat, observeSeat } from "../../../../features/orders/ownership"

export async function POST(request: Request) {
  try {
    if (!enabled()) throw new ApiError("not_found", 404)
    requireSecureTransport(request)
    assertSameOrigin(request)
    await enforceLimit(postgresRateLimitStore(), "orderTrackingPerIp", "context:" + clientIp(request))
    const body = await readBoundedJson(request, 8192)
    if (!body || typeof body !== "object" || !("tableToken" in body) ||
        typeof body.tableToken !== "string" || Object.keys(body).length !== 1) throw new ApiError("invalid_request", 400)
    const qrHash = hashTableToken(body.tableToken)
    if (!qrHash) throw new ApiError("table_unavailable", 404)
    const result = await withDatabaseTransaction(async tx =>
      observeSeat(tx, await lockSeat(tx, { qrHash }), request.headers.get("cookie") ?? "", requestIsSecure(request)))
    const response = jsonResponse({ state: result.state, claim: result.claim })
    for (const cookie of result.cookies ?? []) response.headers.append("Set-Cookie", cookie)
    return response
  } catch (error) {
    return routeError(error)
  }
}
