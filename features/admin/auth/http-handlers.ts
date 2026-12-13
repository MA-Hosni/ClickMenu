import "server-only";
import type { DatabaseTransaction } from "../../../db/transaction";

import {
  ApiError,
  assertSameOrigin,
  jsonResponse,
  readBoundedJson,
  readBoundedBytes,
  requestIsSecure,
  requireSecureTransport,
  routeError,
} from "../../../lib/api-security";
import { checkLimit, clearLimit, enforceLimit, type RateLimitStore, withLimitLock } from "../../../lib/rate-limit";

export function createAdminLoginHandler(dependencies: {
  getRateLimitStore(): RateLimitStore;
  getClientIp(request: Request): string;
  login(body: unknown, tx?: DatabaseTransaction): Promise<{ user: { name: string }; token: string }>;
  sessionCookie(token: string, secure: boolean): string;
}) {
  return async function POST(request: Request): Promise<Response> {
    try {
      requireSecureTransport(request);
      assertSameOrigin(request);
      const limits = dependencies.getRateLimitStore();
      await enforceLimit(limits, "adminLoginPerIp", `login:ip:${dependencies.getClientIp(request)}`);
      const body = await readBoundedJson(request, 2_000);
      const accountSubject = "login:account:the-hood-admin";
      const { user, token } = await withLimitLock(
        limits,
        "adminLoginPerAccount",
        accountSubject,
        async (tx) => {
          await checkLimit(limits, "adminLoginPerAccount", accountSubject);
          try {
            const result = await dependencies.login(body, tx);
            await clearLimit(limits, "adminLoginPerAccount", accountSubject);
            return result;
          } catch (error) {
            if (error instanceof ApiError && error.status === 401)
              await enforceLimit(limits, "adminLoginPerAccount", accountSubject);
            throw error;
          }
        },
      );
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
      if (request.body) await readBoundedBytes(request, 8192);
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
