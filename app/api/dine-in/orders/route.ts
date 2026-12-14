import { dispatchSessions } from "../../../../features/realtime/outbox";
import { createDineInOrderPostHandler } from "../../../../features/orders/order-api";
import { submitDineInOrder } from "../../../../features/orders/order-service";
import { checkoutEnabled, isDineInOrderIntakeEnabled } from "../../../../features/orders/order-intake";
import { ApiError, requestIsSecure } from "../../../../lib/api-security";
import { postgresRateLimitStore } from "../../../../lib/rate-limit-store";

export const POST = createDineInOrderPostHandler({
  isIntakeEnabled: checkoutEnabled,
  async submit(body, key, charge, request) {
    if (isDineInOrderIntakeEnabled()) return submitDineInOrder.submit(body, key, charge);
    if (!body || typeof body !== "object" || !("claim" in body) ||
        typeof body.claim !== "string" || !/^[a-f0-9]{64}$/.test(body.claim))
      throw new ApiError("invalid_request", 400);
    const { claim, ...order } = body;
    const result = await submitDineInOrder.submit(order, key, charge, {
      claim, cookie: request.headers.get("cookie") ?? "", secure: requestIsSecure(request),
    });
    if (!result.replayed) await dispatchSessions();
    return result;
  },
  getRateLimitStore: postgresRateLimitStore,
});
