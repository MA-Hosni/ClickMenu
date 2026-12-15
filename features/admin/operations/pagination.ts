import "server-only"
import { ApiError } from "../../../lib/api-error"
import { isRestaurantTableId } from "../../tables/table-operations"

export function invalid(): never {
  throw new ApiError("invalid_request", 400)
}

// A cursor is a position, never authority. Reapply every filter on every read.
export function pagination(params: URLSearchParams, scope: string, history = false) {
  const allowed = history ? ["period", "from", "to", "outcome", "tableId"] : []
  for (const key of params.keys()) {
    if (!["limit", "cursor", ...allowed].includes(key) || params.getAll(key).length !== 1) invalid()
  }
  const value = params.get("limit") ?? "25"
  if (!/^[1-9]\d?$/.test(value) || Number(value) > 50) invalid()
  const encode = (id: string, time = 0) =>
    Buffer.from(JSON.stringify([scope, id, time])).toString("base64url")
  const cursor = params.get("cursor")
  const limit = Number(value)
  if (cursor === null) return { limit, encode }
  if (!cursor || cursor.length > 512) invalid()
  try {
    const [filter, id, time] = JSON.parse(Buffer.from(cursor, "base64url").toString())
    if (scope !== filter || typeof id !== "string" || !isRestaurantTableId(id) ||
        !Number.isSafeInteger(time) || (history ? time < 0 : time !== 0) || encode(id, time) !== cursor) invalid()
    return { limit, encode, id, time: Number(time) }
  } catch { invalid() }
}
