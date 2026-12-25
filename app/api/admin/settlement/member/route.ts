import { withDelivery } from "../../../staff-delivery"
import { cashierMember } from "../../../../../features/orders/cashier-member"
import {
  assertSameOrigin,
  jsonResponse,
  readBoundedJson,
  requireSecureTransport,
} from "../../../../../lib/api-security"
import { enforceLimit } from "../../../../../lib/rate-limit"
import {
  clientIp,
  postgresRateLimitStore,
} from "../../../../../lib/rate-limit-store"
import { operationError } from "../../operation-error"

export const POST = withDelivery(async (request) => {
  try {
    requireSecureTransport(request)
    assertSameOrigin(request)
    await enforceLimit(
      postgresRateLimitStore(),
      "cashierMember",
      clientIp(request)
    )
    const result = await cashierMember(
      request.headers.get("cookie"),
      request.headers.get("idempotency-key"),
      await readBoundedJson(request, 2048)
    )
    return jsonResponse(result, 200, { "Cache-Control": "private, no-store" })
  } catch (error) {
    const response = operationError(error, "settlement")
    response.headers.set("Cache-Control", "private, no-store")
    return response
  }
})
