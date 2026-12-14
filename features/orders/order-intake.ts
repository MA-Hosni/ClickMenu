import "server-only";

export function checkoutEnabled(): boolean {
  return process.env.DINE_IN_ORDER_INTAKE_ENABLED === "true";
}

/** QR-only submissions are unavailable once session checkout is active. */
export function isDineInOrderIntakeEnabled(): boolean {
  return process.env.CLICKMENU_V2_ENABLED !== "true" && checkoutEnabled();
}
