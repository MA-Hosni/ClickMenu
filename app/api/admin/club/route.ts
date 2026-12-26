import { readClub } from "@/features/admin/club/read"
import { change } from "@/features/admin/club/write"
import {
  assertSameOrigin,
  requireSecureTransport,
  jsonResponse,
  readBoundedJson,
  ApiError,
} from "@/lib/api-security"
import { enforceLimit } from "@/lib/rate-limit"
import { clientIp, postgresRateLimitStore } from "@/lib/rate-limit-store"
import { operationError } from "../operation-error"
export async function POST(request: Request) {
  try {
    requireSecureTransport(request)
    assertSameOrigin(request)
    await enforceLimit(postgresRateLimitStore(), "clubAdmin", clientIp(request))
    const body = await readBoundedJson(request, 8192)
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new ApiError("invalid_request", 400)
    const data = body as Record<string, unknown>
    const cookie = request.headers.get("cookie")
    const result =
      data.action === "read"
        ? await readClub(cookie, data)
        : await change(cookie, request.headers.get("idempotency-key"), data)
    return jsonResponse(result, 200, { "Cache-Control": "private, no-store" })
  } catch (error) {
    const response = operationError(
      error instanceof ApiError ? error : new ApiError("unavailable", 503)
    )
    response.headers.set("Cache-Control", "private, no-store")
    return response
  }
}
