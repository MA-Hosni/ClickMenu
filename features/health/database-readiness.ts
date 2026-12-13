import "server-only";
import { sameSecret } from "../admin/auth/session";

function result(status: number) {
  return Response.json({ success: status === 200 }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function databaseReadiness(
  request: Request,
  secret: string | undefined,
  probe: (signal: AbortSignal) => Promise<void>,
) {
  if (!secret || !/^[a-f0-9]{64}$/u.test(secret) ||
      !sameSecret(request.headers.get("authorization") ?? "", "Bearer " + secret)) {
    return result(404);
  }

  const controller = new AbortController();
  const deadline = Promise.withResolvers<never>();
  const timeout = setTimeout(() => {
    controller.abort();
    deadline.reject(controller.signal.reason);
  }, 5_000);
  try {
    await Promise.race([probe(controller.signal), deadline.promise]);
    return result(200);
  } catch {
    return result(503);
  } finally {
    clearTimeout(timeout);
  }
}
