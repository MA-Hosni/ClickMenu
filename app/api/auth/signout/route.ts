import { clearedSessionCookie, endSession } from "@/features/admin/auth/session";
import { postgresAuthStore } from "@/features/admin/auth/auth-store";
import { createAdminSignoutHandler } from "@/features/admin/auth/http-handlers";

export const POST = createAdminSignoutHandler({
  endSession: (cookieHeader) => endSession(postgresAuthStore(), cookieHeader),
  clearedSessionCookie,
});
