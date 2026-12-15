import { report } from "../../../lib/monitoring/report"
import { ApiError, routeError } from "../../../lib/api-security"

export function operationError(error: unknown, area: "staff" | "settlement" = "staff") {
  if (!(error instanceof ApiError) || error.message === "unavailable") report(error, area)
  const status = error instanceof ApiError ? error.status : 503
  const codes: Record<number, string> = {
    400: "invalid_request", 401: "authentication_required", 403: "forbidden", 404: "not_found",
    413: "body_too_large", 415: "unsupported_media_type", 429: "rate_limited", 503: "unavailable",
  }
  if (status === 409) return routeError(error)
  return routeError(new ApiError(codes[status] ?? "unavailable", status,
    error instanceof ApiError ? error.retryAfterSeconds : undefined))
}
