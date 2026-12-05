import { isIP } from "node:net";
import { ApiError } from "./api-security";

export interface ClientIdentityOptions {
  environment: string | undefined;
  trustedHeader: string | undefined;
}

const HEADER_NAME_PATTERN = /^[!#$%&'*+.^_`|~0-9a-z-]+$/u;
const LOCAL_DEVELOPMENT_IDENTITY = "development:loopback";

function normalizeIpAddress(value: string): string | null {
  const address = value.trim();
  const version = isIP(address);
  if (!version) return null;
  if (version === 4) return address;

  const hostname = new URL(`http://[${address}]/`).hostname;
  const canonical = hostname.slice(1, -1).toLowerCase();
  const [left, right = ""] = canonical.split("::");
  const leftGroups = left ? left.split(":") : [];
  const rightGroups = right ? right.split(":") : [];
  const groups = [
    ...leftGroups,
    ...Array(8 - leftGroups.length - rightGroups.length).fill("0"),
    ...rightGroups,
  ];

  if (groups.slice(0, 5).every((group) => group === "0") && groups[5] === "ffff") {
    const high = Number.parseInt(groups[6], 16);
    const low = Number.parseInt(groups[7], 16);
    return [high >> 8, high & 255, low >> 8, low & 255].join(".");
  }
  return canonical;
}

/**
 * Resolves identity only from an explicitly trusted single-IP header. In
 * direct local development, all loopback requests share a throttled local
 * bucket; client-supplied forwarding headers are ignored.
 */
export function resolveClientIdentity(
  request: Request,
  options: ClientIdentityOptions,
): string | null {
  const configuredHeader = options.trustedHeader?.trim().toLowerCase();
  if (configuredHeader) {
    if (!HEADER_NAME_PATTERN.test(configuredHeader)) return null;
    const value = request.headers.get(configuredHeader);
    return value ? normalizeIpAddress(value) : null;
  }

  if (options.environment === "development") {
    const hostname = new URL(request.url).hostname.toLowerCase();
    if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]")
      return LOCAL_DEVELOPMENT_IDENTITY;
  }

  return null;
}

/** Resolve the configured identity or fail closed before using IP throttles. */
export function clientIp(request: Request): string {
  const identity = resolveClientIdentity(request, {
    environment: process.env.NODE_ENV,
    trustedHeader: process.env.TRUSTED_CLIENT_IP_HEADER,
  });
  if (!identity)
    throw new ApiError("Rate limiting is unavailable for this request.", 503);
  return identity;
}
