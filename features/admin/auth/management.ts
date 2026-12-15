import { report } from "../../../lib/monitoring/report"
import "server-only"
import { withDatabaseTransaction } from "../../../db/transaction"
import {
  ApiError,
  assertSameOrigin,
  jsonResponse,
  readBoundedJson,
  requestIsSecure,
  requireSecureTransport,
} from "../../../lib/api-security"
import { enforceLimit } from "../../../lib/rate-limit"
import { clientIp, postgresRateLimitStore } from "../../../lib/rate-limit-store"
import { enabled, staffGrant } from "../../realtime/ably"
import { authorizeStaff, changeCredentials, listActivity, listSessions } from "./staff"
import { clearedSessionCookie, readSessionToken } from "./session"

type Action = "sessions" | "activity" | "change-password" | "revoke-all" | "grant"

export function staffHandler(action: Action) {
  return async (request: Request) => {
    try {
      if (!enabled()) throw new ApiError("not_found", 404)
      requireSecureTransport(request)
      const cookie = request.headers.get("cookie")
      if (!readSessionToken(cookie)) throw new ApiError("authentication_required", 401)
      if (action === "sessions") return jsonResponse({ sessions: await listSessions(cookie) })
      if (action === "activity")
        return jsonResponse(await listActivity(cookie, new URL(request.url).searchParams.get("cursor")))
      assertSameOrigin(request)
      const body = await readBoundedJson(request, 8192)
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError("invalid_request", 400)
      const fields = body as Record<string, unknown>
      const limits = postgresRateLimitStore()
      if (action === "grant") {
        if (fields.audience !== "staff" || Object.keys(fields).length !== 1)
          throw new ApiError("forbidden", 403)
        await enforceLimit(limits, "staffGrantPerIp", "grant:" + clientIp(request))
        const session = await withDatabaseTransaction((tx) => authorizeStaff(tx, cookie))
        return jsonResponse(staffGrant(session.expiresAt))
      }
      const change = action === "change-password"
      if (
        typeof fields.currentPassword !== "string" ||
        !fields.currentPassword ||
        (change && typeof fields.newPassword !== "string") ||
        Object.keys(fields).length !== (change ? 2 : 1)
      )
        throw new ApiError("invalid_request", 400)
      await enforceLimit(limits, "adminLoginPerIp", "credentials:" + clientIp(request))
      await withDatabaseTransaction((tx) => authorizeStaff(tx, cookie))
      await enforceLimit(limits, "adminLoginPerAccount", "credentials:admin")
      await changeCredentials(cookie, fields.currentPassword, change ? String(fields.newPassword) : undefined)
      return jsonResponse({ signedOut: true }, 200, {
        "Set-Cookie": clearedSessionCookie(requestIsSecure(request)),
      })
    } catch (error) {
      if (!(error instanceof ApiError)) report(error, action === "grant" ? "realtime" : "staff")
      const status = error instanceof ApiError ? error.status : 503
      const code =
        (
          {
            400: "invalid_request",
            401: "authentication_required",
            403: "forbidden",
            404: "not_found",
            413: "body_too_large",
            415: "invalid_request",
            429: "rate_limited",
          } as Record<number, string>
        )[status] ?? "unavailable"
      return jsonResponse(
        { error: code, code },
        status === 415 ? 400 : status,
        error instanceof ApiError && error.retryAfterSeconds
          ? { "Retry-After": String(error.retryAfterSeconds) }
          : {}
      )
    }
  }
}
