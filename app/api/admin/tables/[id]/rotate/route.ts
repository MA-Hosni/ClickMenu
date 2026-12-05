import { getCurrentUser } from "../../../../../auth";
import { createAdminTableItemHandlers } from "@/features/tables/admin-table-handlers";
import { createRestaurantTableStore } from "@/features/tables/table-store";
import { createTableOperations } from "@/features/tables/table-operations";

const handlers = createAdminTableItemHandlers({
  getCurrentUser,
  tables: createTableOperations(createRestaurantTableStore(), {
    siteUrl: process.env.SITE_URL,
  }),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handlers.rotate(request, (await params).id);
}
