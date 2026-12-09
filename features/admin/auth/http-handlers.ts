import "server-only";

import {
  assertSameOrigin,
  jsonResponse,
  readBoundedJson,
  requestIsSecure,
  requireSecureTransport,
  routeError,
} from "../../../lib/api-security";
import { enforceLimit, type RateLimitStore } from "../../../lib/rate-limit";

export function createAdminLoginHandler(dependencies: {
  getRateLimitStore(): RateLimitStore;
  getClientIp(request: Request): string;
  login(body: unknown): Promise<{ user: { name: string }; token: string }>;
  sessionCookie(token: string, secure: boolean): string;
}) {
  return async function POST(request: Request): Promise<Response> {
    try {
      requireSecureTransport(request);
      assertSameOrigin(request);
      const limits = dependencies.getRateLimitStore();
      await enforceLimit(limits, "adminLoginPerIp", dependencies.getClientIp(request));
      await enforceLimit(limits, "adminLoginPerAccount", "the-hood-admin");
      const body = await readBoundedJson(request, 2_000);
      const { user, token } = await dependencies.login(body);
      const secure = requestIsSecure(request);
      return jsonResponse(
        { user },
        200,
        { "Set-Cookie": dependencies.sessionCookie(token, secure) },
      );
    } catch (error) {
      return routeError(error);
    }
  };
}

export function createAdminSignoutHandler(dependencies: {
  endSession(cookieHeader: string | null): Promise<void>;
  clearedSessionCookie(secure: boolean): string;
}) {
  return async function POST(request: Request): Promise<Response> {
    try {
      requireSecureTransport(request);
      assertSameOrigin(request);
      await dependencies.endSession(request.headers.get("cookie"));
      const secure = requestIsSecure(request);
      return jsonResponse({ signedOut: true }, 200, {
        "Set-Cookie": dependencies.clearedSessionCookie(secure),
      });
    } catch (error) {
      return routeError(error);
    }
  };
}
