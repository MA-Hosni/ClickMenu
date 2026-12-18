import type { DineInOrderStatus } from "./dine-in-orders-list";

export type DineInOrderCardActionRequest =
  | { status: "confirmed" | "preparing" | "completed" | "rejected"; reason?: never }
  | { status: "cancelled"; reason: string };

export function getDineInOrderCardActions(status: DineInOrderStatus): readonly ("preparing" | "completed" | "rejected")[] {
  switch (status) {
    case "pending": return ["rejected"];
    case "confirmed": return ["preparing"];
    case "preparing": return ["completed"];
    default: return [];
  }
}

export type DineInOrderCardActionError = "unauthorized" | "conflict" | "unavailable" | "network";
