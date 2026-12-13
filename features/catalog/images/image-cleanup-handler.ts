import { timingSafeEqual } from "node:crypto";
import { assertSameOrigin, jsonResponse, requireAdmin, requireSecureTransport, routeError } from "../../../lib/api-security";
import type { RequestIdentity } from "../../../lib/api-security";

function matchesSecret(candidate: string, expected: string): boolean {
  const left = Buffer.from(candidate);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function createImageCleanupHandler(dependencies: {
  getCurrentUser: () => Promise<RequestIdentity | null>;
  cleanup: () => Promise<{ selected: number; deleted: number; failed: number; retained: number }>;
  secret?: () => string | undefined;
  environment?: () => string | undefined;
}) {
  return async function GET(request: Request): Promise<Response> {
    try {
      const secret = dependencies.secret?.() ?? process.env.CRON_SECRET;
      const authorization = request.headers.get("authorization") ?? "";
      const bearer = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
      const cronAuthenticated = Boolean(secret && matchesSecret(bearer, secret));
      if (request.method === "POST") {
        requireSecureTransport(request);
        requireAdmin(await dependencies.getCurrentUser());
        assertSameOrigin(request);
      } else if ((dependencies.environment?.() ?? process.env.VERCEL_ENV) === "preview" || !cronAuthenticated) {
        return jsonResponse({ error: "Not found." }, 404);
      }
      const result = await dependencies.cleanup();
      return jsonResponse(result);
    } catch (error) {
      return routeError(error);
    }
  };
}
