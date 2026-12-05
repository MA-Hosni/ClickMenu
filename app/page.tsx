import { connection } from "next/server";
import RestaurantPage from "@/components/customer/restaurant/RestaurantPage";
import { readPublicCatalog } from "@/features/catalog/catalog-store";

export default async function Home() {
  await connection();

  let initialCatalog;
  try {
    initialCatalog = await readPublicCatalog();
  } catch {
    // Fall back to the storefront's existing API error and retry behavior.
  }

  return <RestaurantPage initialCatalog={initialCatalog} />;
}
