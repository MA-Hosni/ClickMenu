import "server-only";
import { isIP } from "node:net";

export type TrustedIngressMode = "vercel" | "cloudflare" | "proxy-overwrite";

export interface TrustedIngressConfiguration {
  mode: TrustedIngressMode;
  clientIpHeader: string;
  publicOrigin: string;
  allowedOrigins: ReadonlySet<string>;
}

export class TrustedIngressConfigurationError extends Error {
  constructor(variable: string, expected: string) {
    super(`Invalid ${variable}: ${expected}.`);
    this.name = "TrustedIngressConfigurationError";
  }
}

const HEADER_NAME_PATTERN = /^[!#$%&'*+.^_`|~0-9a-z-]+$/iu;
const LOCAL_DEVELOPMENT_IDENTITY = "development:loopback";

function configurationError(variable: string, expected: string): never {
  throw new TrustedIngressConfigurationError(variable, expected);
}

function hasValidHostname(hostname: string): boolean {
  const normalized = hostname.startsWith("[") && hostname.endsWith("]")
    ? hostname.slice(1, -1)
    : hostname;
  if (isIP(normalized)) return true;
  if (normalized.length > 253 || normalized.includes("*")) return false;
  return normalized.split(".").every((label) =>
    label.length > 0 && label.length <= 63 &&
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/iu.test(label),
  );
}

function parseHttpsOrigin(value: string, variable: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return configurationError(variable, "provide one canonical HTTPS origin");
  }
  if (
    parsed.protocol !== "https:" ||
    !hasValidHostname(parsed.hostname) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname !== "/"
  ) return configurationError(variable, "provide one canonical HTTPS origin without credentials, path, query, or fragment");
  return parsed.origin;
}

export function parseTrustedIngressConfiguration(
  environment: Record<string, string | undefined>,
): TrustedIngressConfiguration {
  const modeValue = environment.TRUSTED_INGRESS_MODE?.trim().toLowerCase();
  if (modeValue !== "vercel" && modeValue !== "cloudflare" && modeValue !== "proxy-overwrite")
    return configurationError("TRUSTED_INGRESS_MODE", "set vercel, cloudflare, or proxy-overwrite");

  const header = environment.TRUSTED_CLIENT_IP_HEADER?.trim().toLowerCase();
  const requiredHeader = modeValue === "vercel" ? "x-real-ip" : modeValue === "cloudflare" ? "cf-connecting-ip" : undefined;
  if (requiredHeader && header !== requiredHeader)
    return configurationError("TRUSTED_CLIENT_IP_HEADER", `set ${requiredHeader} for ${modeValue} mode`);
  if (!requiredHeader && (!header || !HEADER_NAME_PATTERN.test(header)))
    return configurationError("TRUSTED_CLIENT_IP_HEADER", "set one valid HTTP header name for proxy-overwrite mode");

  const publicOrigin = parseHttpsOrigin(environment.SITE_URL ?? "", "SITE_URL");
  const allowedOrigins = new Set([publicOrigin]);
  const additional = environment.TRUSTED_ADDITIONAL_ORIGINS?.trim() ?? "";
  if (additional) {
    const entries = additional.split(",");
    for (const entry of entries) {
      const trimmed = entry.trim();
      if (!trimmed || trimmed.includes("*"))
        return configurationError("TRUSTED_ADDITIONAL_ORIGINS", "use comma-separated exact HTTPS origins without wildcards or empty entries");
      allowedOrigins.add(parseHttpsOrigin(trimmed, "TRUSTED_ADDITIONAL_ORIGINS"));
    }
  }

  return { mode: modeValue, clientIpHeader: header!, publicOrigin, allowedOrigins };
}

export function createTrustedIngressConfigurationReader(
  environment: () => string | undefined,
  variables: () => Record<string, string | undefined>,
): () => TrustedIngressConfiguration | null {
  let cached: TrustedIngressConfiguration | undefined;
  return () => {
    if (environment() !== "production") return null;
    cached ??= parseTrustedIngressConfiguration(variables());
    return cached;
  };
}

let runtimeConfigurationKey: string | undefined;
let runtimeConfiguration: TrustedIngressConfiguration | undefined;

export function trustedIngressConfiguration(): TrustedIngressConfiguration | null {
  if (process.env.NODE_ENV !== "production") return null;
  const variables = process.env;
  const key = JSON.stringify([
    variables.TRUSTED_INGRESS_MODE,
    variables.TRUSTED_CLIENT_IP_HEADER,
    variables.SITE_URL,
    variables.TRUSTED_ADDITIONAL_ORIGINS,
  ]);
  if (runtimeConfigurationKey !== key) {
    const parsed = parseTrustedIngressConfiguration(variables);
    runtimeConfiguration = parsed;
    runtimeConfigurationKey = key;
  }
  return runtimeConfiguration!;
}

export function normalizeIpAddress(value: string): string | null {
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

export function trustedClientIp(request: Request): string | null {
  const config = trustedIngressConfiguration();
  if (!config) return null;
  const value = request.headers.get(config.clientIpHeader)?.trim();
  if (!value || value.includes(",")) return null;
  return normalizeIpAddress(value);
}

export function resolveClientIdentity(
  request: Request,
  options: { environment: string | undefined; trustedHeader: string | undefined },
): string | null {
  const configuredHeader = options.trustedHeader?.trim().toLowerCase();
  if (configuredHeader) {
    if (!HEADER_NAME_PATTERN.test(configuredHeader)) return null;
    const value = request.headers.get(configuredHeader);
    return value && !value.includes(",") ? normalizeIpAddress(value) : null;
  }
  if (options.environment === "development") {
    const hostname = new URL(request.url).hostname.toLowerCase();
    if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]")
      return LOCAL_DEVELOPMENT_IDENTITY;
  }
  return null;
}

export function trustedRequestIsSecure(request: Request): boolean {
  const config = trustedIngressConfiguration();
  if (new URL(request.url).protocol === "https:") return true;
  if (!config) {
    return request.headers.get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase() === "https";
  }
  const scheme = request.headers.get("x-forwarded-proto")?.trim().toLowerCase();
  if (scheme !== "https" && scheme !== "http") return false;
  return scheme === "https";
}

function isExactHttpsOrigin(value: string): string | null {
  try {
    const parsed = new URL(value);
    if (
    parsed.protocol !== "https:" || !hasValidHostname(parsed.hostname) || parsed.username || parsed.password ||
      parsed.pathname !== "/" || parsed.search || parsed.hash || parsed.origin !== value
    ) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function isTrustedMutationOrigin(origin: string | null): boolean {
  const config = trustedIngressConfiguration();
  if (!origin) return false;
  if (!config) return false;
  const parsedOrigin = isExactHttpsOrigin(origin);
  return parsedOrigin !== null && config.allowedOrigins.has(parsedOrigin);
}

export function mutationOriginAllowed(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (process.env.NODE_ENV === "production") {
    trustedIngressConfiguration();
    return isTrustedMutationOrigin(origin);
  }
  const destination = new URL(request.url).origin;
  if (!origin) return false;
  if (origin === destination) return true;

  let originUrl: URL;
  const destinationUrl = new URL(destination);
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }
  const host = request.headers.get("host");
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const forwardedPort = request.headers.get("x-forwarded-port");
  const defaultPort = originUrl.protocol === "https:" ? "443" : "80";
  const originPort = originUrl.port || defaultPort;
  return process.env.NODE_ENV === "development" &&
    destinationUrl.hostname === "localhost" &&
    (originUrl.hostname === "127.0.0.1" || originUrl.hostname === "[::1]") &&
    originUrl.protocol === destinationUrl.protocol &&
    originUrl.origin === origin &&
    host === originUrl.host &&
    forwardedHost === host &&
    forwardedProto === originUrl.protocol.slice(0, -1) &&
    forwardedPort === originPort;
}

export function canonicalPublicOrigin(siteUrl?: string): string {
  const config = trustedIngressConfiguration();
  if (config) return config.publicOrigin;
  if (!siteUrl) throw new Error("SITE_URL is not configured.");
  let parsed: URL;
  try {
    parsed = new URL(siteUrl);
  } catch {
    throw new Error("SITE_URL must be an absolute HTTP or HTTPS URL.");
  }
  const local = ["localhost", "127.0.0.1", "[::1]", "0.0.0.0"].includes(parsed.hostname);
  if ((parsed.protocol !== "https:" && !(parsed.protocol === "http:" && local)) || parsed.username || parsed.password)
    throw new Error("SITE_URL must be an absolute HTTP or HTTPS URL.");
  return parsed.origin;
}
