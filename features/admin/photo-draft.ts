import { MAX_IMAGE_BYTES } from "../catalog/images/image-constants";

/** Thrown when even the smallest JPEG is over the server's limit. */
export class PhotoTooDetailed extends Error {}

const MAX_EDGE = 1200;

/** Shrinks a phone photo to a menu-sized JPEG before it leaves the browser. */
export async function resizePhoto(file: File): Promise<Blob> {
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


export type PhotoDraft = {
  file: File;
  key: string;
  jpeg?: Blob;
  uploaded?: { imageId: string; retryAfter: number };
  committedImageId?: string;
};

export async function uploadPhotoDraft(draft: PhotoDraft, fallback: string): Promise<string> {
  if (draft.uploaded && Date.now() < draft.uploaded.retryAfter) return draft.uploaded.imageId;
  const startedAt = Date.now();
  const response = await fetch("/api/admin/images", {
    method: "POST",
    headers: { "Content-Type": "image/jpeg", "Idempotency-Key": draft.key },
    body: draft.jpeg,
  });
  const data = await response.json() as { imageId?: string; error?: string; code?: string };
  if (response.status === 409 && data.code === "image_upload_terminal") {
    draft.key = crypto.randomUUID();
    draft.uploaded = undefined;
  }
  if (!response.ok || !data.imageId || !/^[a-f0-9]{32}$/.test(data.imageId))
    throw new Error(data.error || fallback);
  // Revalidate on a later save before a provisional upload can expire.
  draft.uploaded = { imageId: data.imageId, retryAfter: startedAt + 60_000 };
  return data.imageId;
}
