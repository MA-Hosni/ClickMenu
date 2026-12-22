import type { Metadata } from "next";
import { Suspense } from "react";
import CustomerOrderTracking from "../../../components/customer/ordering/CustomerOrderTracking";

export const metadata: Metadata = {
  title: "Order tracking · ClickMenu",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

async function TrackingContent({ params }: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  return <CustomerOrderTracking orderId={orderId} />;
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
