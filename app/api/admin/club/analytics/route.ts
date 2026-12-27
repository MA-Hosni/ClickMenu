import { clientIp } from "@/lib/client-ip"
import { readReport } from "@/features/admin/operations/report-admission"
import { jsonResponse, requireSecureTransport } from "@/lib/api-security"
import { operationError } from "../../operation-error"

export async function GET(request: Request) {
  try {
    requireSecureTransport(request)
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
