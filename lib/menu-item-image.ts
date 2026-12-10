import type { MenuItemImage } from "./types";

/** Converts the catalog's explicit image union into a browser-visible source. */
export function menuItemImageSource(image: MenuItemImage): string | null {
  if (!image) return null;
  return image.kind === "uploaded" ? `/api/images/${image.imageId}` : image.url;
}
