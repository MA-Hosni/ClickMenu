import "server-only";
import { report } from "../../lib/monitoring/report";

import { ApiError, assertSameOrigin, jsonResponse, readBoundedJson, requireSecureTransport } from "../../lib/api-security";
import { enforceLimit, type RateLimitStore } from "../../lib/rate-limit";
import { clientIp } from "../../lib/client-ip";
import { DineInOrderDomainError } from "./order-domain";
import { DineInOrderServiceError, type DineInOrderReceipt } from "./order-service";

export interface DineInOrderApiDependencies {
  isIntakeEnabled(): boolean;
  submit(
    request: unknown,
    idempotencyKey: unknown,
    chargeNewOrderTable: (stableTableId: string) => Promise<void>,
    transport: Request,
  ): Promise<DineInOrderReceipt>;
  getRateLimitStore(): RateLimitStore;
  getClientIp?(request: Request): string;
}

function handledError(error: unknown): Response | null {
  if (error instanceof ApiError) {
    if (error.message === "ordering_disabled")
      return jsonResponse({ code: error.message, error: "Ordering is temporarily unavailable." }, 503);
    const code = error.message === "stale_revision" || error.message === "table_unavailable"
      ? error.message : error.status === 429 ? "rate_limited" : "request_rejected";
    return jsonResponse(
      { code, error: error.message },
      error.status,
      error.status === 429
        ? { "Retry-After": String(Math.max(1, error.retryAfterSeconds ?? 1)) }
        : {},
    );
  }
  if (error instanceof DineInOrderServiceError) {
    const status = error.code === "idempotency_conflict" ? 409 : 404;
    return jsonResponse({ code: error.code, error: error.message }, status);
  }
  if (error instanceof DineInOrderDomainError) {
    switch (error.code) {
      case "catalog_not_ready":
      case "catalog_not_reviewed":
        return jsonResponse({ code: error.code, error: "Ordering is temporarily unavailable for this menu." }, 409);
      case "invalid_table_context":
        return jsonResponse({ code: error.code, error: "This table QR is invalid or inactive." }, 404);
      case "invalid_request":
      case "invalid_idempotency_key":
      case "invalid_selection":
        return jsonResponse({ code: error.code, error: error.message }, 400);
    }
  }
  return null;
}

export function createDineInOrderPostHandler(dependencies: DineInOrderApiDependencies) {
  return async function POST(request: Request): Promise<Response> {
    if (!dependencies.isIntakeEnabled())
      return jsonResponse(
        { code: "ordering_disabled", error: "Ordering is temporarily unavailable." },
        503,
      );

    try {
      requireSecureTransport(request);
      assertSameOrigin(request);
      const ip = (dependencies.getClientIp ?? clientIp)(request);
      const limits = dependencies.getRateLimitStore();
      await enforceLimit(limits, "orderPerIp", `order:ip:${ip}`);

      const body = await readBoundedJson(request, 20_000);
      const key = request.headers.get("idempotency-key");
      const receipt = await dependencies.submit(body, key, async (stableTableId) => {
        await enforceLimit(limits, "orderPerTable", `order:table:${stableTableId}`);
      }, request);
      return jsonResponse({
        orderId: receipt.orderId,
        trackingToken: receipt.trackingToken,
        status: receipt.status,
        createdAt: receipt.createdAt,
      }, receipt.replayed ? 200 : 201);
    } catch (error) {
      if (error instanceof ApiError && error.message === "unavailable") report(error, "checkout");
      const response = handledError(error);
      if (response) return response;
      // Driver errors may contain SQL and parameters; keep them out of the
      // public response and logs. The transaction adapter discards uncertain clients.
      report(error, "checkout");
      console.error("Dine-in order persistence failed.");
      return jsonResponse(
        { error: "We could not submit your order. Please retry with the same idempotency key." },
        500,
      );
    }
  };
}
