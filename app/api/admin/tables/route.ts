import { getCurrentUser } from "../../../auth";
import { createAdminTableCollectionHandlers } from "@/features/tables/admin-table-handlers";
import { createRestaurantTableStore } from "@/features/tables/table-store";
import { createTableOperations } from "@/features/tables/table-operations";

const handlers = createAdminTableCollectionHandlers({
  getCurrentUser,
  tables: createTableOperations(createRestaurantTableStore(), {
    siteUrl: process.env.SITE_URL,
  }),
});

export const GET = handlers.GET;
export const POST = handlers.POST;
