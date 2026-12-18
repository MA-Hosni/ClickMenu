import "server-only";

export function checkoutEnabled(): boolean {
  return process.env.DINE_IN_ORDER_INTAKE_ENABLED === "true";
}
