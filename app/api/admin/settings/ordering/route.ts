import { changeOrdering, orderingState } from "../../../../../features/admin/operations/ordering"
import { enabled } from "../../../../../features/realtime/ably"
import { ApiError, assertSameOrigin, jsonResponse, readBoundedJson, requireSecureTransport } from "../../../../../lib/api-security"
import { enforceLimit } from "../../../../../lib/rate-limit"
import { clientIp, postgresRateLimitStore } from "../../../../../lib/rate-limit-store"
import { withDelivery } from "../../../staff-delivery"
import { operationError } from "../../operation-error"
import { staffRead } from "../../staff-read"

export const GET = staffRead(async (tx, params) => {
  if (params.size) throw new ApiError("invalid_request", 400)
  return orderingState(tx)
})

export const POST = withDelivery(async request => {
  try {
    if (!enabled()) throw new ApiError("not_found", 404)
    requireSecureTransport(request)
    assertSameOrigin(request)
    await enforceLimit(postgresRateLimitStore(), "orderPerIp", "staff-operations:" + clientIp(request))
    const body = await readBoundedJson(request, 8192)
    if (!body || typeof body !== "object" || Object.keys(body).length !== 2 ||
        !("enabled" in body) || typeof body.enabled !== "boolean" ||
        !("expectedRevision" in body) || typeof body.expectedRevision !== "string" ||
        !/^[1-9]\d{0,15}$/.test(body.expectedRevision) || !Number.isSafeInteger(Number(body.expectedRevision)))
      throw new ApiError("invalid_request", 400)
    return jsonResponse(await changeOrdering(request.headers.get("cookie"), request.headers.get("idempotency-key"),
      body.enabled, body.expectedRevision), 200, { "Cache-Control": "private, no-store" })
  } catch (error) { return operationError(error) }
})
