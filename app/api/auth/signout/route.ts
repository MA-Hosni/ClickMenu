import { after } from "next/server";
import { dispatchSessions } from "@/features/realtime/outbox";
import { clearedSessionCookie, endSession } from "@/features/admin/auth/session";
import { postgresAuthStore } from "@/features/admin/auth/auth-store";
import { createAdminSignoutHandler } from "@/features/admin/auth/http-handlers";

export const POST = createAdminSignoutHandler({
  endSession: async (cookieHeader) => {
    if (await endSession(postgresAuthStore(), cookieHeader)) after(() => dispatchSessions());
  },
  clearedSessionCookie,
});
