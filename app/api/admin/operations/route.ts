import { withDelivery } from "../../staff-delivery"
import { changeAvailability } from "../../../../features/catalog/availability"
import { processTicket } from "../../../../features/orders/session"
import { enabled } from "../../../../features/realtime/ably"
import { isRestaurantTableId } from "../../../../features/tables/table-operations"
import { ApiError, assertSameOrigin, jsonResponse, readBoundedJson, requireSecureTransport, routeError } from "../../../../lib/api-security"
import { enforceLimit } from "../../../../lib/rate-limit"
import { clientIp, postgresRateLimitStore } from "../../../../lib/rate-limit-store"

export const POST = withDelivery(async (request) => {
  try {
    if (!enabled()) throw new ApiError("not_found", 404)
    requireSecureTransport(request)
    assertSameOrigin(request)
    await enforceLimit(postgresRateLimitStore(), "orderPerIp", "staff-operations:" + clientIp(request))
    const body = await readBoundedJson(request, 8192)
    if (!body || typeof body !== "object") throw new ApiError("invalid_request", 400)
    const { ticket, status, reason, product, available, expectedRevision } = body as Record<string, unknown>
    if (typeof expectedRevision !== "string" || !/^[1-9]\d{0,15}$/.test(expectedRevision) ||
        !Number.isSafeInteger(Number(expectedRevision))) throw new ApiError("invalid_request", 400)
    const cookie = request.headers.get("cookie")
    const key = request.headers.get("idempotency-key")
    const fields = Object.keys(body).length
    if (fields === 3 && typeof product === "string" && product.trim() && product.length <= 256 && typeof available === "boolean")
      return jsonResponse(await changeAvailability(cookie, key, product, available, expectedRevision))
    if (typeof ticket !== "string" || !isRestaurantTableId(ticket) || typeof status !== "string" ||
        !["confirmed", "rejected", "preparing", "completed", "cancelled"].includes(status) ||
        (status === "cancelled" ? fields !== 4 || typeof reason !== "string" || !reason.trim() : fields !== 3))
      throw new ApiError("invalid_request", 400)
    return jsonResponse(await processTicket(cookie, key, ticket, expectedRevision, status,
      typeof reason === "string" ? reason.trim() : undefined))
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 503
    const codes: Record<number, string> = {
      400: "invalid_request", 401: "authentication_required", 403: "forbidden", 404: "not_found",
      413: "body_too_large", 415: "unsupported_media_type", 429: "rate_limited", 503: "unavailable",
    }
    if (status === 409) return routeError(error)
    return routeError(new ApiError(codes[status] ?? "unavailable", status,
      error instanceof ApiError ? error.retryAfterSeconds : undefined))
  }
})
