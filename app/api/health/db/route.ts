import { databaseReadiness } from "../../../../features/health/database-readiness";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return databaseReadiness(request, process.env.DB_READINESS_SECRET, async (signal) => {
    const { probeDatabase } = await import("@/db");
    signal.throwIfAborted();
    await probeDatabase(signal);
  });
}
