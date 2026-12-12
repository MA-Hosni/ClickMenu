"use client";

import { useEffect, useState, type ComponentProps } from "react";
import DishPhoto from "@/components/customer/shared/DishPhoto";

export default function AdminDishPhoto({ file, ...props }: ComponentProps<typeof DishPhoto> & { file?: File }) {
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    let active = true;
    queueMicrotask(() => {
      if (active) setPreview({ file, url });
    });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return <DishPhoto {...props} src={file ? (preview?.file === file ? preview?.url ?? "" : "") : props.src} />;
}
