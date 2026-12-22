import { ApiError } from "./api-security";
import { resolveClientIdentity as resolveIngressClientIdentity, trustedClientIp } from "./trusted-ingress";

export interface ClientIdentityOptions {
  environment: string | undefined;
  trustedHeader: string | undefined;
}

export const resolveClientIdentity = resolveIngressClientIdentity;

/** Resolve the configured identity or fail closed before using IP throttles. */
export function clientIp(request: Request): string {
  if (process.env.NODE_ENV === "production") {
    const identity = trustedClientIp(request);
    if (identity) return identity;
    throw new ApiError("Rate limiting is unavailable for this request.", 503);
  }
  const identity = resolveIngressClientIdentity(request, {
    environment: process.env.NODE_ENV,
    // Direct next dev requests have no trusted platform proxy.
    trustedHeader: process.env.NODE_ENV === "development" && process.env.TRUSTED_INGRESS_MODE
      ? undefined
      : process.env.TRUSTED_CLIENT_IP_HEADER,
  });
  if (!identity)
    throw new ApiError("Rate limiting is unavailable for this request.", 503);
  return identity;
}
