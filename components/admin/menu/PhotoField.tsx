"use client";

import { Button } from "@/components/ui/button";

import { useRef, useState } from "react";
import { ImageUp, Link2 } from "lucide-react";
import { MAX_IMAGE_BYTES } from "@/features/catalog/images/image-constants";
import { localizeError, useAdminCopy } from "../../../features/admin/i18n/admin-copy";
import { Input } from "../../ui/input";
import type { MenuItemImage } from "@/lib/types";

/** Thrown when even the smallest JPEG is over the server's limit. */
class PhotoTooDetailed extends Error {}

const MAX_EDGE = 1200;

/** Shrinks a phone photo to a menu-sized JPEG before it leaves the browser. */
async function resizePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.85, 0.75, 0.6, 0.45]) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    if (blob && blob.size <= MAX_IMAGE_BYTES) return blob;
  }
  throw new PhotoTooDetailed();
}

export default function PhotoField({
  value,
  onChange,
}: {
  value: MenuItemImage;
  onChange: (image: MenuItemImage) => void;
}) {
  const { t } = useAdminCopy();
  const input = useRef<HTMLInputElement>(null);
  const retryKey = useRef<{ fingerprint: string; key: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [showLink, setShowLink] = useState(
    () => !value || value.kind === "external",
  );

  async function upload(file: File) {
    setError("");
    setUploading(true);
    try {
      const photo = await resizePhoto(file);
      const digest = await crypto.subtle.digest("SHA-256", await photo.arrayBuffer());
      const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const idempotencyKey = retryKey.current?.fingerprint === fingerprint
        ? retryKey.current.key
        : crypto.randomUUID();
      retryKey.current = { fingerprint, key: idempotencyKey };
      const response = await fetch("/api/admin/images", {
        method: "POST",
        headers: { "Content-Type": "image/jpeg", "Idempotency-Key": idempotencyKey },
        body: photo,
      });
      const data = (await response.json()) as { imageId?: string; error?: string; code?: string };
      if (response.status === 409 && data.code === "image_upload_terminal") retryKey.current = null;
      if (!response.ok || !data.imageId)
        throw new Error(data.error || t.photoFailed);
      retryKey.current = null;
      onChange({ kind: "uploaded", imageId: data.imageId });
    } catch (cause) {
      setError(
        cause instanceof PhotoTooDetailed
          ? t.photoTooDetailed
          : cause instanceof Error && cause.message
            ? localizeError(cause.message, t)
            : t.photoFailed,
      );
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="block text-[0.8125rem] font-medium mb-5">
      <span className="block">{t.photo}</span>
      <div className="flex flex-wrap items-center gap-[8px_18px] mt-2">
        <Button variant="unstyled"
          type="button"
          className="border border-admin-control rounded-[6px] min-h-9.5 inline-flex items-center justify-center gap-2 p-[8px_14px] text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] text-admin-ink bg-admin-surface hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink [@media(max-width:640px)]:min-h-11"
          onClick={() => input.current?.click()}
          disabled={uploading}
        >
          <ImageUp size={16} />
          {uploading ? t.uploading : t.uploadPhoto}
        </Button>
        <Button variant="unstyled"
          type="button"
          className="inline-flex items-center gap-1.75 bg-none border-0 p-[8px_0] text-admin-ink text-[0.8125rem]! hover:underline"
          onClick={() => setShowLink((open) => !open)}
          aria-expanded={showLink}
        >
          <Link2 size={15} />
          {t.useLink}
        </Button>
        {value && (
          <Button variant="unstyled"
            type="button"
            className="inline-flex items-center gap-1.75 bg-none border-0 p-[8px_0] text-admin-ink text-[0.8125rem]! hover:underline"
          onClick={() => onChange(null)}
          >
            {t.removePhoto}
          </Button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
        }}
      />
      {showLink && (
          <Input
          className="block w-full border border-admin-control rounded-[6px] p-[10px_12px] min-h-10 bg-admin-surface text-admin-ink text-[0.875rem] mt-2 outline-offset-2 [@media(max-width:640px)]:text-[1rem] [@media(max-width:640px)]:min-h-11"
          aria-label={t.photoLink}
          value={value?.kind === "external" ? value.url : ""}
          onChange={(e) => onChange(e.target.value ? { kind: "external", url: e.target.value } : null)}
          placeholder="https://…"
        />
      )}
      {error ? (
        <small className="block text-[0.8125rem] font-normal leading-normal mt-2 text-admin-error" role="alert">
          {error}
        </small>
      ) : (
        <small className="block text-admin-muted text-[0.8125rem] font-normal leading-normal mt-2">
          {t.photoHint}
        </small>
      )}
    </div>
  );
}
