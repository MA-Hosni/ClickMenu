import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import RestaurantPage, { TableMenuStatus } from "../../../components/customer/restaurant/RestaurantPage";
import { createRestaurantTableStore } from "@/features/tables/table-store";
import { createTableOperations } from "@/features/tables/table-operations";
import { readPublicCatalog } from "@/features/catalog/catalog-store";
import { isDineInOrderIntakeEnabled } from "@/features/orders/order-intake";
import { loadPublicTableMenu } from "../../../lib/public-table-menu";

export const metadata: Metadata = {
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function TableMenuRoute({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<TableMenuStatus loading />}>
      <ResolvedTableMenu params={params} />
    </Suspense>
  );
}

async function ResolvedTableMenu({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { token } = await params;
  const tables = createTableOperations(createRestaurantTableStore(), {
    siteUrl: process.env.SITE_URL,
  });
  const data = await loadPublicTableMenu(token, {
    resolveTable: tables.resolve,
    readCatalog: readPublicCatalog,
    isIntakeEnabled: isDineInOrderIntakeEnabled,
  });
  if (!data) {
    return <TableMenuStatus />;
  }

  return (
    <RestaurantPage
      menuOnly
      tableLabel={data.tableLabel}
      dineInTableToken={token}
      initialCatalog={data.catalog}
      intakeEnabled={data.intakeEnabled}
      sessionCheckout={process.env.CLICKMENU_V2_ENABLED === "true"}
    />
  );
}
