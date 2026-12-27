import { withDatabaseTransaction } from "@/db/transaction"
import { authorizeStaff } from "@/features/admin/auth/staff"
import { analytics } from "@/features/admin/operations/analytics"
import { jsonResponse, requireSecureTransport } from "@/lib/api-security"
import { operationError } from "../../operation-error"

export async function GET(request: Request) {
  try {
    requireSecureTransport(request)
    const result = await withDatabaseTransaction(async (tx) => {
      const { expiresAt } = await authorizeStaff(tx, request.headers.get("cookie"))
      const data = await analytics(tx, new URL(request.url).searchParams)
      return { data, expiresAt }
    })
    return jsonResponse(result, 200, { "Cache-Control": "private, no-store" })
  } catch (error) {
    return operationError(error)
  }
}
