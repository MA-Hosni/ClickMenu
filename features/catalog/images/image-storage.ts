import { createHash } from "node:crypto";
import { ApiError } from "../../../lib/api-security";
import { MAX_IMAGES, IMAGE_ID_PATTERN, type ImageType } from "./images";

export type ImageStatus = "uploading" | "provisional" | "attached" | "delete_pending";
export type ImageMetadata = {
  id: string;
  catalogId: number;
  objectKey: string;
  contentType: ImageType;
  byteLength: number;
  status: ImageStatus;
  uploadRequestHash: string;
  contentSha256: string;
  createdAt: number;
  readyAt: number | null;
  attachedAt: number | null;
  detachedAt: number | null;
  expiresAt: number | null;
  cleanupAttempts: number;
};

export type ImageReservation =
  | { kind: "reserved"; image: ImageMetadata }
  | { kind: "existing"; image: ImageMetadata }
  | { kind: "full" };

export interface ImageMetadataStore {
  reserve(metadata: ImageMetadata, maximum: number): Promise<ImageReservation>;
  markProvisional(id: string, readyAt: number, expiresAt: number): Promise<boolean>;
  markDeletePending(id: string): Promise<void>;
  get(id: string): Promise<ImageMetadata | null>;
}

export interface ImageObjectStore {
  put(key: string, bytes: Uint8Array, contentType: ImageType): Promise<void>;
  get(key: string): Promise<Uint8Array<ArrayBuffer> | null>;
  delete(key: string): Promise<void>;
}

const OBJECT_KEY_PATTERN = /^menu-images\/[a-f0-9]{32}$/;
const PROVISIONAL_LIFETIME_MS = 24 * 60 * 60 * 1000;

export function createImageStorage(
  metadataStore: ImageMetadataStore,
  objectStore: ImageObjectStore,
  dependencies: {
    idFactory?: () => string;
    now?: () => number;
    cleanup?: () => Promise<unknown>;
  } = {},
) {
  const idFactory = dependencies.idFactory ?? (() => crypto.randomUUID().replaceAll("-", ""));
  const now = dependencies.now ?? Date.now;

  return {
    async saveImage(
      bytes: Uint8Array,
      contentType: ImageType,
      idempotencyKey: string,
    ): Promise<{ imageId: string }> {
      // Opportunistic maintenance is best effort; an object-store outage does not block uploads.
      try { await dependencies.cleanup?.(); } catch { console.error("Image cleanup was unavailable before upload."); }

      if (!/^[\x21-\x7e]{16,200}$/.test(idempotencyKey))
        throw new ApiError("Provide a valid image upload idempotency key.", 400);
      const id = idFactory();
      const contentSha256 = createHash("sha256").update(bytes).digest("hex");
      const uploadRequestHash = createHash("sha256")
        .update(`clickmenu:image-upload:catalog:1:${idempotencyKey}`)
        .digest("hex");
      const metadata: ImageMetadata = {
        id,
        catalogId: 1,
        objectKey: `menu-images/${id}`,
        contentType,
        byteLength: bytes.byteLength,
        status: "uploading",
        uploadRequestHash,
        contentSha256,
        createdAt: now(),
        readyAt: null,
        attachedAt: null,
        detachedAt: null,
        expiresAt: now() + PROVISIONAL_LIFETIME_MS,
        cleanupAttempts: 0,
      };
      const reservation = await metadataStore.reserve(metadata, MAX_IMAGES);
      if (reservation.kind === "full")
        throw new ApiError(`You can store up to ${MAX_IMAGES} photos. Reuse an existing photo or contact support.`, 400);
      const row = reservation.image;
      if (row.contentSha256 !== contentSha256)
        throw new ApiError("This image upload key was already used for different photo content.", 409);
      if (row.status === "provisional" || row.status === "attached")
        return { imageId: row.id };
      if (row.status === "delete_pending")
        throw new ApiError("This photo upload is being cleaned up. Start a new upload.", 409);
      if (reservation.kind === "existing")
        throw new ApiError("This photo upload is still in progress. Retry shortly.", 409);

      try {
        await objectStore.put(row.objectKey, bytes, contentType);
        const stored = await objectStore.get(row.objectKey);
        if (!stored || stored.byteLength !== bytes.byteLength || createHash("sha256").update(stored).digest("hex") !== contentSha256)
          throw new Error("Stored photo verification failed.");
        const readyAt = now();
        if (!await metadataStore.markProvisional(row.id, readyAt, readyAt + PROVISIONAL_LIFETIME_MS))
          throw new ApiError("This photo upload expired. Start a new upload.", 409);
      } catch (error) {
        try { await metadataStore.markDeletePending(row.id); } catch { console.error("Failed image upload could not be marked for cleanup."); }
        throw error;
      }
      return { imageId: row.id };
    },

    async readImage(id: string, allowProvisional = false): Promise<{
      bytes: Uint8Array<ArrayBuffer>;
      contentType: ImageType;
      provisional: boolean;
    } | null> {
      if (!IMAGE_ID_PATTERN.test(id)) return null;
      const metadata = await metadataStore.get(id);
      if (!metadata || !OBJECT_KEY_PATTERN.test(metadata.objectKey)) return null;
      const provisional = metadata.status === "provisional";
      if (metadata.status !== "attached" && !(allowProvisional && provisional)) return null;
      const bytes = await objectStore.get(metadata.objectKey);
      return bytes ? { bytes, contentType: metadata.contentType, provisional } : null;
    },
  };
}
