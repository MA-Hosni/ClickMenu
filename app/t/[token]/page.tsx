import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import RestaurantPage from "../../../components/customer/restaurant/RestaurantPage";
import { createRestaurantTableStore } from "@/features/tables/table-store";
import { createTableOperations } from "@/features/tables/table-operations";
import { readPublicCatalog } from "@/features/catalog/catalog-store";
import { checkoutEnabled } from "@/features/orders/order-intake";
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
    <Suspense fallback={<p className="table-menu-loading">Loading table menu…</p>}>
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
    isIntakeEnabled: checkoutEnabled,
  });
  if (!data) {
    return (
      <main className="grid min-h-[60vh] content-center items-center justify-items-center gap-3 px-6 py-12 text-center" role="alert">
        <p className="eyebrow">The Hood</p>
        <h1>This table QR link is unavailable</h1>
        <p className="text-muted-foreground">Ask restaurant staff for the current QR code for your table.</p>
      </main>
    );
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
