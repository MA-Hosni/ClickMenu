import type { Metadata } from "next";
import { cache, Suspense } from "react";
import { connection } from "next/server";
import { readPublicCatalog } from "@/features/catalog/catalog-store";
import CustomerOrderTracking from "../../../components/customer/ordering/CustomerOrderTracking";

const restaurantName = cache(async () => {
  await connection();
  try {
    return (await readPublicCatalog()).settings.name || "ClickMenu";
  } catch {
    // Tracking must remain usable during a catalog outage.
    return "ClickMenu";
  }
});

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: `Order tracking · ${await restaurantName()}`,
    referrer: "no-referrer",
    robots: { index: false, follow: false },
  };
}

async function TrackingContent({ params }: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  return <CustomerOrderTracking orderId={orderId} restaurantName={await restaurantName()} />;
}

export default function CustomerOrderTrackingRoute({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  return (
    <Suspense fallback={<main className="mx-auto min-h-screen w-[min(760px,90%)] pt-6 pb-18" aria-busy="true" />}>
      <TrackingContent params={params} />
    </Suspense>
  );
}
