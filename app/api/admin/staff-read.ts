import { withDatabaseTransaction, type DatabaseTransaction } from "../../../db/transaction"
import { authorizeStaff } from "../../../features/admin/auth/staff"
import { enabled } from "../../../features/realtime/ably"
import { ApiError, jsonResponse, requireSecureTransport } from "../../../lib/api-security"
import { operationError } from "./operation-error"

export function staffRead(read: (tx: DatabaseTransaction, params: URLSearchParams) => Promise<unknown>) {
  return async (request: Request) => {
    try {
      if (!enabled()) throw new ApiError("not_found", 404)
      requireSecureTransport(request)
      const result = await withDatabaseTransaction(async tx => {
        await authorizeStaff(tx, request.headers.get("cookie"))
        return read(tx, new URL(request.url).searchParams)
      })
      return jsonResponse(result, 200, { "Cache-Control": "private, no-store" })
    } catch (error) { return operationError(error) }
  }
}
