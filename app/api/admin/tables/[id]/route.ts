import { getCurrentUser } from "../../../../auth";
import { createAdminTableItemHandlers } from "@/features/tables/admin-table-handlers";
import { createRestaurantTableStore } from "@/features/tables/table-store";
import { createTableOperations } from "@/features/tables/table-operations";

const handlers = createAdminTableItemHandlers({
  getCurrentUser,
  tables: createTableOperations(createRestaurantTableStore(), {
    siteUrl: process.env.SITE_URL,
  }),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handlers.PATCH(request, (await params).id);
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handlers.DELETE(request, (await params).id);
}
