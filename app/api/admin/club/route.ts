import { readClub } from "@/features/admin/club/read"
import { clubBodyLimit } from "@/features/admin/club/terms"
import { change } from "@/features/admin/club/write"
import {
  assertSameOrigin,
  requireSecureTransport,
  jsonResponse,
  readSizedJson,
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
    const { value: body, bytes } = await readSizedJson(request, clubBodyLimit("tiers"))
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new ApiError("invalid_request", 400)
    const data = body as Record<string, unknown>
    if (bytes > clubBodyLimit(data.action)) throw new ApiError("body_too_large", 413)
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
