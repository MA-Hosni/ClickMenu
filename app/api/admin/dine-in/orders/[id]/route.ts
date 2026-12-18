import { getCurrentUser } from "../../../../../auth";
import { createDineInOrderDetailGetHandler } from "../../../../../../features/orders/order-detail";
import { getDineInOrderDetail } from "../../../../../../features/orders/order-detail-store";

export const GET = createDineInOrderDetailGetHandler({
  getCurrentUser,
  getOrder: getDineInOrderDetail,
});
