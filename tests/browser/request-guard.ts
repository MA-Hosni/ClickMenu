const ALLOWED_HOST = /^(?:127\.0\.0\.1|localhost)(?::([0-9]{1,5}))?$/u;
const NEXT_FORWARDING_HEADERS = new Set([
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-port",
  "x-forwarded-proto",
]);
const LOOPBACK_ADDRESS = /^(?:127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/iu;

function isValidPort(value: string | null): value is string {
  if (!value || !/^\d{1,5}$/u.test(value)) return false;
  const port = Number(value);
  return port > 0 && port <= 65_535;
}

/** Host-header gate for the development-only browser-test routes. */
export function isLoopbackBrowserTestRequest(headers: Headers): boolean {
  const host = headers.get("host");
  if (!host) return false;
  const match = ALLOWED_HOST.exec(host);
  if (!match || (match[1] && !isValidPort(match[1]))) return false;

  const presentForwardingHeaders = new Set<string>();
  headers.forEach((_value, name) => {
    const normalized = name.toLowerCase();
    if (normalized === "forwarded" || normalized === "x-original-host" || normalized.startsWith("x-forwarded-"))
      presentForwardingHeaders.add(normalized);
  });
  if (presentForwardingHeaders.size === 0) return true;
  if (
    presentForwardingHeaders.size !== NEXT_FORWARDING_HEADERS.size ||
    [...presentForwardingHeaders].some((name) => !NEXT_FORWARDING_HEADERS.has(name))
  ) return false;

  const forwardedPort = headers.get("x-forwarded-port");
  const expectedPort = match[1] ?? "80";
  return headers.get("x-forwarded-host") === host &&
    forwardedPort === expectedPort &&
    headers.get("x-forwarded-proto") === "http" &&
    LOOPBACK_ADDRESS.test(headers.get("x-forwarded-for") ?? "");
}
