import { withDelivery } from "../../staff-delivery";
import { createDineInOrderPostHandler } from "../../../../features/orders/order-api";
import { submitDineInOrder } from "../../../../features/orders/order-service";
import { ApiError, requestIsSecure } from "../../../../lib/api-security";
import { postgresRateLimitStore } from "../../../../lib/rate-limit-store";

export const POST = withDelivery(createDineInOrderPostHandler({
  async submit(body, key, charge, request) {
    if (!body || typeof body !== "object" || !("claim" in body) ||
        typeof body.claim !== "string" || !/^[a-f0-9]{64}$/.test(body.claim))
      throw new ApiError("invalid_request", 400);
    const { claim, account, hold, ...order } = body as Record<string, unknown> & { claim: string };
    if (hold !== undefined && (!account || typeof hold !== "string" || !/^[a-f0-9-]{36}$/.test(hold)))
      throw new ApiError("invalid_request", 400);
    if (account !== undefined && (typeof account !== "string" || !/^[a-f0-9]{64}$/.test(account)))
      throw new ApiError("invalid_request", 400);
    return submitDineInOrder.submit(order, key, charge, {
      restart: request.headers.get("X-ClickMenu-Restart") ?? undefined,
      claim, account, hold, cookie: request.headers.get("cookie") ?? "", secure: requestIsSecure(request),
    });
  },
  getRateLimitStore: postgresRateLimitStore,
}), { createdOnly: true });
