import { clientIp } from "@/lib/client-ip"
import { readReport } from "@/features/admin/operations/report-admission"
import {
  ApiError,
  assertSameOrigin,
  jsonResponse,
  requireSecureTransport,
} from "@/lib/api-security"
import { operationError } from "../../operation-error"

export async function GET(request: Request) {
  try {
    requireSecureTransport(request)
    // A navigation cannot supply this application header. It is intent only,
    // never a substitute for the staff session or the trusted ingress checks.
    const headers = request.headers
    const mode = headers.get("sec-fetch-mode")
    if (
      headers.get("x-clickmenu-report") !== "1" ||
      (headers.has("sec-fetch-site") && headers.get("sec-fetch-site") !== "same-origin") ||
      (headers.has("sec-fetch-dest") && headers.get("sec-fetch-dest") !== "empty") ||
      (mode !== null && mode !== "cors" && mode !== "same-origin")
    )
      throw new ApiError("forbidden", 403)
    if (headers.has("origin")) assertSameOrigin(request)
    const result = await readReport(
      request.headers.get("cookie"),
      clientIp(request),
      new URL(request.url).searchParams,
      request.signal
    )
    return jsonResponse(result, 200, { "Cache-Control": "private, no-store" })
  } catch (error) {
    const response = operationError(error)
    response.headers.set("Cache-Control", "private, no-store")
    return response
  }
}
