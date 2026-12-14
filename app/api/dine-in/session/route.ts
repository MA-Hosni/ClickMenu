import { withDelivery } from "../../staff-delivery"
import { ApiError, assertSameOrigin, jsonResponse, readBoundedJson, requestIsSecure, requireSecureTransport, routeError } from "../../../../lib/api-security"
import { enforceLimit } from "../../../../lib/rate-limit"
import { clientIp, postgresRateLimitStore } from "../../../../lib/rate-limit-store"
import { enabled } from "../../../../features/realtime/ably"
import { hashTableToken, isRestaurantTableId } from "../../../../features/tables/table-operations"
import { ownerCommand } from "../../../../features/orders/session"

export const POST = withDelivery(async (request) => {
  try {
    if (!enabled()) throw new ApiError("not_found", 404)
    requireSecureTransport(request)
    assertSameOrigin(request)
    await enforceLimit(postgresRateLimitStore(), "orderPerIp", "customer-command:" + clientIp(request))
    const body = await readBoundedJson(request, 8192)
    if (!body || typeof body !== "object") throw new ApiError("invalid_request", 400)
    const { tableToken, claim, action, ticket, revision } = body as Record<string, unknown>
    const qrHash = typeof tableToken === "string" && hashTableToken(tableToken)
    if (!qrHash || typeof claim !== "string" || !/^[a-f0-9]{64}$/.test(claim))
      throw new ApiError("invalid_request", 400)
    const size = Object.keys(body).length
    const proof = { claim, cookie: request.headers.get("cookie") ?? "", secure: requestIsSecure(request) }
    const key = request.headers.get("idempotency-key")
    if (action === "request" && size === 3)
      return jsonResponse(await ownerCommand(qrHash, proof, key, { action }))
    if (action === "cancel" && size === 5 && typeof ticket === "string" && isRestaurantTableId(ticket) &&
        typeof revision === "string" && /^[1-9]\d{0,15}$/.test(revision))
      return jsonResponse(await ownerCommand(qrHash, proof, key, { action, ticket, revision }))
    throw new ApiError("invalid_request", 400)
  } catch (error) {
    return routeError(error)
  }
})
