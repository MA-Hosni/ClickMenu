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
    const { claim, ...order } = body;
    return submitDineInOrder.submit(order, key, charge, {
      claim, cookie: request.headers.get("cookie") ?? "", secure: requestIsSecure(request),
    });
  },
  getRateLimitStore: postgresRateLimitStore,
}), { createdOnly: true });
