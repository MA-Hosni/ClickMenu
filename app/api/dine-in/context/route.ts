import { withDatabaseTransaction } from "../../../../db/transaction"
import { ApiError, assertSameOrigin, jsonResponse, readBoundedJson, requestIsSecure, requireSecureTransport, routeError } from "../../../../lib/api-security"
import { enforceLimit } from "../../../../lib/rate-limit"
import { clientIp, postgresRateLimitStore } from "../../../../lib/rate-limit-store"
import { hashTableToken } from "../../../../features/tables/table-operations"
import { hashIdempotencyKey } from "../../../../features/orders/crypto"
import { readBill } from "../../../../features/orders/session"
import { orderingState } from "../../../../features/admin/operations/ordering"
import { checkoutAccount } from "../../../../features/orders/visit-member"
import { lockSeat, observeSeat, visitTag } from "../../../../features/orders/ownership"

export async function POST(request: Request) {
  try {
    requireSecureTransport(request)
    assertSameOrigin(request)
    const store = postgresRateLimitStore()
    const ip = clientIp(request)
    await enforceLimit(store, "contextPerIp", ip)
    const body = await readBoundedJson(request, 8192)
    if (!body || typeof body !== "object" || !("tableToken" in body) ||
        typeof body.tableToken !== "string" ||
        Object.keys(body).some(k => !["page", "tableToken", "restart", "completed"].includes(k)))
      throw new ApiError("invalid_request", 400)
    const marker = "restart" in body ? body.restart : undefined
    const completed = "completed" in body ? body.completed : undefined
    if (marker !== undefined && (typeof marker !== "string" || !/^[a-f0-9]{64}$/.test(marker)) ||
        completed !== undefined && (!marker || typeof completed !== "string" ||
          !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(completed)))
      throw new ApiError("invalid_request", 400)
    const restart = marker ? { marker, completed, prepare: request.headers.get("X-ClickMenu-Prepare") === "1", pendingHash: hashIdempotencyKey(request.headers.get("Idempotency-Key")) } : undefined
    const qrHash = hashTableToken(body.tableToken)
    if (!qrHash) {
      await enforceLimit(store, "contextInvalidPerIp", ip)
      throw new ApiError("table_unavailable", 404)
    }
    const page = "page" in body ? body.page : 0
    if (typeof page !== "number" || !Number.isSafeInteger(page) || page < 0 || page > 214748364)
      throw new ApiError("invalid_request", 400)
    const result = await withDatabaseTransaction(async tx => {
      const { effectiveEnabled } = await orderingState(tx)
      const seat = await lockSeat(tx, { qrHash })
      const access = await observeSeat(tx, seat, request.headers.get("cookie") ?? "", requestIsSecure(request), restart)
      const session = seat.active ? await readBill(tx, seat.active.visit, access.state === "owner", page) : null
      const account = access.claim ? await checkoutAccount(tx, {
        claim: access.claim, cookie: request.headers.get("cookie") ?? "", secure: requestIsSecure(request),
      }) : undefined
      return { ...access, account, session, orderingEnabled: effectiveEnabled, tag: seat.active && visitTag(seat.active.visit.id) }
    }).catch(async error => {
      if (error instanceof ApiError && error.status === 404)
        await enforceLimit(store, "contextInvalidPerIp", ip)
      throw error
    })
    const response = jsonResponse({ state: result.state, claim: result.claim, account: result.account, session: result.session, paid: result.paid, recoverable: result.recoverable,
      orderingEnabled: result.orderingEnabled, restart: result.restart, restarted: result.restarted, submitted: result.submitted })
    if (result.tag) response.headers.set("X-ClickMenu-Visit", result.tag)
    response.headers.set("Cache-Control", "private, no-store")
    for (const cookie of result.cookies ?? []) response.headers.append("Set-Cookie", cookie)
    return response
  } catch (error) {
    return routeError(error)
  }
}
