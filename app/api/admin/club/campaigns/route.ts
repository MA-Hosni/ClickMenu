import {
  assertSameOrigin,
  jsonResponse,
  requireSecureTransport,
  readSizedJson,
  readBoundedBytes,
  ApiError,
} from "@/lib/api-security"
import { enforceLimit } from "@/lib/rate-limit"
import { clientIp, postgresRateLimitStore } from "@/lib/rate-limit-store"
import { command, directory, preview } from "@/features/communications/admin"
import { upload } from "@/features/communications/artwork"
import { withDatabaseTransaction } from "@/db/transaction"
import { authorizeStaff } from "@/features/admin/auth/staff"
import { operationError } from "../../operation-error"
export async function POST(request: Request) {
  try {
    requireSecureTransport(request)
    assertSameOrigin(request)
    const ip = clientIp(request)
    await enforceLimit(postgresRateLimitStore(), "clubAdmin", ip)
    const cookie = request.headers.get("cookie")
    const type = request.headers.get("content-type") || ""
    let result
    if (type.startsWith("image/")) {
      await enforceLimit(postgresRateLimitStore(), "clubArtwork", ip)
      await withDatabaseTransaction((tx) => authorizeStaff(tx, cookie))
      result = await upload(
        cookie,
        await readBoundedBytes(request, 3000000),
        type
      )
    } else {
      const { value } = await readSizedJson(request, 65536)
      if (!value || typeof value !== "object" || Array.isArray(value))
        throw new ApiError("invalid_request", 400)
      const b = value as Record<string, unknown>
      if (b.action === "test")
        await enforceLimit(postgresRateLimitStore(), "clubTest", ip)
      result =
        b.action === "list" || b.action === "activity"
          ? await directory(cookie, b)
          : b.action === "preview" || b.action === "test"
            ? await preview(cookie, b, b.action === "test")
            : await command(cookie, request.headers.get("idempotency-key"), b)
    }
    return jsonResponse(result, 200, { "Cache-Control": "private, no-store" })
  } catch (e) {
    const r = operationError(
      e instanceof ApiError ? e : new ApiError("unavailable", 503)
    )
    r.headers.set("Cache-Control", "private, no-store")
    return r
  }
}
