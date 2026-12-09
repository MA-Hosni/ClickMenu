import { sessionCookie } from "@/features/admin/auth/session";
import { postgresAuthStore } from "@/features/admin/auth/auth-store";
import {
  clientIp,
  postgresRateLimitStore,
} from "../../../../lib/rate-limit-store";
import { loginAdminWithPassword } from "@/features/admin/auth/password-auth";
import { createAdminLoginHandler } from "@/features/admin/auth/http-handlers";

export const POST = createAdminLoginHandler({
  getRateLimitStore: postgresRateLimitStore,
  getClientIp: clientIp,
  login: (body) => loginAdminWithPassword(postgresAuthStore(), body),
  sessionCookie,
});
