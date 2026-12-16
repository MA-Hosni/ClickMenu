"use client";

/* eslint-disable @next/next/no-img-element -- Catalog image URLs may be arbitrary HTTPS URLs or private same-origin image routes; a configured Next image allowlist is not available. */

import { useCallback, useState } from "react";
import { Utensils } from "lucide-react";
import { cn } from "cn";
import type { MenuItemImage } from "../../../lib/types";
import { menuItemImageSource } from "../../../lib/menu-item-image";

export default function DishPhoto({
  src: image,
  alt,
  className = "",
  eager = false,
}: {
  src: MenuItemImage | string;
  alt: string;
  className?: string;
  eager?: boolean;
}) {
  const src = typeof image === "string" ? image : menuItemImageSource(image);
  // Only the app's root-relative asset paths inherit the page policy.
  const external = typeof image === "string"
    ? !/^\/[a-z0-9_-]/iu.test(image)
    : image?.kind === "external";
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  // A server-rendered image can finish with an error before hydration installs onError.
  const checkImage = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete && !image.naturalWidth) setFailedSrc(src);
  }, [src]);
  const failed = src !== null && failedSrc === src;

  if (!src || failed) {
    return (
      <div
        className={cn(
          "photo-fallback bg-card flex flex-col items-center justify-center gap-3 text-center text-muted-foreground text-[0.8125rem]",
          className,
          "flex flex-col items-center justify-center text-center",
        )}
        role="img"
        aria-label={alt}
      >
        <Utensils size={32} />
        <span>{alt}</span>
      </div>
    );
  }

  return (
    <img
      ref={checkImage}
      className={className}
      referrerPolicy={external ? "no-referrer" : undefined}
      src={src}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      onError={() => setFailedSrc(src)}
    />
  );
}
