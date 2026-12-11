import type { Metadata } from "next";
import { cache } from "react";
import { connection } from "next/server";
import RestaurantPage from "../../components/customer/restaurant/RestaurantPage";
import { readPublicCatalog } from "@/features/catalog/catalog-store";
import { menuItemImageSource } from "@/lib/menu-item-image";

const readCatalogForRequest = cache(async () => {
  try {
    return await readPublicCatalog();
  } catch {
    return undefined;
  }
});

/**
 * A shared menu link previews as the restaurant itself: its name, tagline,
 * and first dish photo.
 */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  await searchParams;
  try {
    const catalog = await readCatalogForRequest();
    if (!catalog) return {};
    const { settings, items } = catalog;
    const title = `${settings.name} · Menu`;
    const description = settings.tagline.replace(/\s+/g, " ");
    const photo = items.find((item) => item.available)?.image;
    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: "website",
        images: photo ? [{ url: menuItemImageSource(photo)! }] : undefined,
      },
    };
  } catch {
    // A preview is a nicety; the menu itself must still load.
    return {};
  }
}

export default async function Menu() {
  await connection();
  const catalog = await readCatalogForRequest();
  return <RestaurantPage menuOnly initialCatalog={catalog} />;
}
