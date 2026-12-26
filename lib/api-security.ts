import { report, type Area } from "./monitoring/report";
import { mutationOriginAllowed, trustedRequestIsSecure, TrustedIngressConfigurationError } from "./trusted-ingress";
import { ApiError } from "./api-error";
export { ApiError } from "./api-error";

export interface RequestIdentity {
  name: string;
}

/** Requires the server-validated singleton administrator session. */
export function requireAdmin(user: RequestIdentity | null): void {
  if (!user)
    throw new ApiError("Sign in to manage your restaurant menu.", 401);
}

export function assertSameOrigin(request: Request): void {
  if (!mutationOriginAllowed(request))
    throw new ApiError("This request must come from the same website.", 403);
}

export function requestIsSecure(request: Request): boolean {
  return trustedRequestIsSecure(request);
}

export function requireSecureTransport(request: Request): void {
  if (process.env.NODE_ENV === "production" && !requestIsSecure(request))
    throw new ApiError("HTTPS is required for this endpoint.", 403);
}

/** Reads at most `maximumBytes` of the body, whatever Content-Length claims. */
export async function readBoundedBytes(
  request: Request,
  maximumBytes: number,
): Promise<Uint8Array> {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maximumBytes)
    throw new ApiError("This request is too large.", 413);
  if (!request.body) throw new ApiError("The request body is empty.", 400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > maximumBytes) {
      await reader.cancel();
      throw new ApiError("This request is too large.", 413);
    }
    chunks.push(value);
  }
  const buffer = new Uint8Array(length);
  let position = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, position);
    position += chunk.byteLength;
  }
  return buffer;
}

export async function readBoundedJson(
  request: Request,
  maximumBytes = 250_000,
): Promise<unknown> {
  return (await readSizedJson(request, maximumBytes)).value;
}

export async function readSizedJson(
  request: Request,
  maximumBytes: number,
): Promise<{ value: unknown; bytes: number }> {
  if (
    !request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json")
  )
    throw new ApiError("Send the request as JSON.", 415);
  const buffer = await readBoundedBytes(request, maximumBytes);
  try {
    return { value: JSON.parse(new TextDecoder().decode(buffer)), bytes: buffer.byteLength };
  } catch {
    throw new ApiError("The request contains invalid JSON.", 400);
  }
}

export function jsonResponse(
  value: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return Response.json(value, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
  });
}

export function routeError(error: unknown, area: Area = "api"): Response {
  if (!(error instanceof ApiError)) report(error, area);
  if (error instanceof ApiError)
    return jsonResponse(
      { error: error.message },
      error.status,
      error.status === 429
        ? { "Retry-After": String(Math.max(1, error.retryAfterSeconds ?? 1)) }
        : {},
    );
  // Driver errors can contain SQL, parameters, or connection details.
  if (error instanceof TrustedIngressConfigurationError)
    console.error(error.message);
  else console.error("Click Menu API failed.");
  return jsonResponse(
    { error: "Something went wrong on our side. Please try again shortly." },
    503,
  );
}
