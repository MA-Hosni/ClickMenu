import "server-only";

import { ApiError } from "../../../lib/api-security";
import { and, eq, gt, inArray, or, sql } from "drizzle-orm";
import { withDatabaseTransaction, type DatabaseTransaction } from "../../../db/transaction";
import { getDb } from "../../../db";
import { hasDatabaseRows } from "../../../db/result";
import { imageUploadCapacity, menuImages, restaurantCatalogs } from "../../../db/schema";
import {
  deleteImageObject,
  getImageObject,
  putImageObject,
} from "../../../lib/s3-storage";
import { createImageStorage, withinImageDeadline, type ImageMetadata, type ImageMetadataStore, type ImageReservation } from "./image-storage";
import { MAX_IMAGES, type ImageType } from "./images";
import { IMAGE_AUDIT_LIMIT, type ImageAudit } from "./image-audit";

const CATALOG_ID = 1;
const CATALOG_LOCK = 719443;
const BATCH_SIZE = 25;
function rows<T>(result: unknown): T[] {
  if (!result || typeof result !== "object" || !("rows" in result) || !Array.isArray(result.rows))
    throw new Error("The database driver returned an invalid image lifecycle result.");
  return result.rows as T[];
}

export async function readImageAudit(): Promise<ImageAudit> {
  // Read capacity and the bounded list in one PostgreSQL statement snapshot.
  const result = await getDb().execute(sql`
    SELECT COALESCE((
      SELECT image_count FROM image_upload_capacity WHERE catalog_id = ${CATALOG_ID}
    ), 0) AS used,
    COALESCE((
      SELECT json_agg(json_build_object('id', id, 'createdAt', created_at, 'status', status)
        ORDER BY created_at DESC, id DESC)
      FROM (
        SELECT id, created_at, status FROM menu_images
        WHERE catalog_id = ${CATALOG_ID}
        ORDER BY created_at DESC, id DESC LIMIT ${IMAGE_AUDIT_LIMIT}
      ) AS recent
    ), '[]'::json) AS recent
  `);
  const [audit] = rows<Omit<ImageAudit, "limit">>(result);
  return { used: audit.used, limit: MAX_IMAGES, recent: audit.recent };
}

function mapRow(row: Record<string, unknown>): ImageMetadata {
  return {
    id: String(row.id), catalogId: Number(row.catalog_id), objectKey: String(row.object_key),
    contentType: row.content_type as ImageType, byteLength: Number(row.byte_length),
    status: row.status as ImageMetadata["status"], uploadRequestHash: String(row.upload_request_hash),
    contentSha256: String(row.content_sha256), createdAt: Number(row.created_at),
    readyAt: row.ready_at === null ? null : Number(row.ready_at),
    attachedAt: row.attached_at === null ? null : Number(row.attached_at),
    detachedAt: row.detached_at === null ? null : Number(row.detached_at),
    expiresAt: row.expires_at === null ? null : Number(row.expires_at),
    cleanupAttempts: Number(row.cleanup_attempts),
  };
}

async function lockCatalog(transaction: DatabaseTransaction) {
  await transaction.execute(sql`SELECT pg_advisory_xact_lock(${CATALOG_LOCK})`);
  const [catalog] = await transaction.select({ payload: restaurantCatalogs.payload })
    .from(restaurantCatalogs).where(eq(restaurantCatalogs.id, CATALOG_ID)).for("update").limit(1);
  if (!catalog) throw new Error("The catalog row is unavailable for image lifecycle operations.");
  return catalog.payload;
}

function uploadedImageIds(payload: string): Set<string> {
  const parsed: unknown = JSON.parse(payload);
  if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as { items?: unknown }).items))
    throw new Error("The saved catalog must be reset before image cleanup can run.");
  const ids = new Set<string>();
  for (const item of (parsed as { items: unknown[] }).items) {
    if (!item || typeof item !== "object" || Array.isArray(item))
      throw new Error("The saved catalog must be reset before image cleanup can run.");
    const image = (item as { image?: unknown }).image;
    if (image === null) continue;
    if (!image || typeof image !== "object" || Array.isArray(image))
      throw new Error("The saved catalog must be reset before image cleanup can run.");
    const record = image as { kind?: unknown; imageId?: unknown };
    if (record.kind === "uploaded" && typeof record.imageId === "string") ids.add(record.imageId);
    else if (record.kind !== "external") throw new Error("The saved catalog must be reset before image cleanup can run.");
  }
  return ids;
}

export function createPostgresImageMetadataStore(dependencies: {
  transaction?: typeof withDatabaseTransaction;
  database?: typeof getDb;
} = {}): ImageMetadataStore {
  const runTransaction = dependencies.transaction ?? withDatabaseTransaction;
  const database = dependencies.database ?? getDb;
  return {
  async reserve(metadata, maximum): Promise<ImageReservation> {
    return runTransaction(async (transaction) => {
      await lockCatalog(transaction);
      const [existing] = await transaction.select().from(menuImages)
        .where(and(eq(menuImages.catalogId, metadata.catalogId), eq(menuImages.uploadRequestHash, metadata.uploadRequestHash)))
        .for("update").limit(1);
      if (existing) return { kind: "existing", image: mapRow(existing as unknown as Record<string, unknown>) };
      const result = await transaction.execute(sql`
        WITH capacity AS (
          INSERT INTO image_upload_capacity (catalog_id, image_count)
          VALUES (${metadata.catalogId}, 1)
          ON CONFLICT (catalog_id) DO UPDATE
          SET image_count = image_upload_capacity.image_count + 1
          WHERE image_upload_capacity.image_count < ${maximum}
          RETURNING catalog_id
        )
        INSERT INTO menu_images
          (id, catalog_id, object_key, content_type, byte_length, status, upload_request_hash, content_sha256, created_at, expires_at, cleanup_attempts)
        SELECT ${metadata.id}, ${metadata.catalogId}, ${metadata.objectKey}, ${metadata.contentType}, ${metadata.byteLength},
          'uploading', ${metadata.uploadRequestHash}, ${metadata.contentSha256}, ${metadata.createdAt}, ${metadata.expiresAt}, 0
        FROM capacity RETURNING id
      `);
      return hasDatabaseRows(result) ? { kind: "reserved", image: metadata } : { kind: "full" };
    });
  },
  async markProvisional(id, readyAt, expiresAt) {
    const updated = await database().update(menuImages).set({ status: "provisional", readyAt, expiresAt })
      .where(and(eq(menuImages.id, id), eq(menuImages.status, "uploading"), gt(menuImages.expiresAt, readyAt)))
      .returning({ id: menuImages.id });
    return updated.length === 1;
  },
  async markDeletePending(id, deferUntil) {
    await database().update(menuImages).set({ status: "delete_pending", detachedAt: Date.now(), expiresAt: deferUntil ?? null })
      .where(and(eq(menuImages.id, id), eq(menuImages.status, "uploading")));
  },
  async get(id) {
    const [row] = await database().select().from(menuImages).where(eq(menuImages.id, id)).limit(1);
    return row ? mapRow(row as unknown as Record<string, unknown>) : null;
  },
  };
}

const metadataStore = createPostgresImageMetadataStore();

const storage = createImageStorage(metadataStore, {
  put: putImageObject,
  get: getImageObject,
  delete: deleteImageObject,
}, { cleanup: () => cleanupImages(5) });

export function saveImage(bytes: Uint8Array, contentType: ImageType, idempotencyKey: string) {
  return storage.saveImage(bytes, contentType, idempotencyKey);
}

export async function readImage(id: string, allowProvisional = false) {
  return storage.readImage(id, allowProvisional);
}

export type ImageCleanupResult = { selected: number; deleted: number; failed: number; retained: number };

export async function cleanupImages(batchSize = BATCH_SIZE, dependencies: {
  transaction?: typeof withDatabaseTransaction;
  database?: typeof getDb;
  deleteObject?: typeof deleteImageObject;
  now?: () => number;
} = {}): Promise<ImageCleanupResult> {
  const runTransaction = dependencies.transaction ?? withDatabaseTransaction;
  const database = dependencies.database ?? getDb;
  const removeObject = dependencies.deleteObject ?? deleteImageObject;
  const now = dependencies.now ?? Date.now;
  const startedAt = now();
  // The lease exceeds the whole batch's storage budget. A stopped worker's claim expires.
  const claimUntil = startedAt + 5 * 60_000;
  const limit = Math.max(1, Math.min(BATCH_SIZE, Math.trunc(batchSize)));
  const candidates = await runTransaction(async (transaction) => {
    const payload = await lockCatalog(transaction);
    uploadedImageIds(payload); // Fail closed on an unreset legacy catalog.
    const result = await transaction.execute(sql`
      WITH candidates AS (
        SELECT id FROM menu_images
        WHERE (status = 'delete_pending' AND (expires_at IS NULL OR expires_at <= ${startedAt}))
          OR (status IN ('uploading', 'provisional') AND expires_at <= ${startedAt})
        ORDER BY cleanup_attempts, created_at, id
        LIMIT ${limit}
        FOR UPDATE SKIP LOCKED
      )
      UPDATE menu_images AS image SET status = 'delete_pending', expires_at = ${claimUntil}
      FROM candidates WHERE image.id = candidates.id
      RETURNING image.id, image.catalog_id, image.object_key
    `);
    return rows<{ id: string; catalog_id: number; object_key: string }>(result);
  });
  const summary: ImageCleanupResult = { selected: candidates.length, deleted: 0, failed: 0, retained: 0 };
  for (const candidate of candidates) {
    const ownedClaim = and(eq(menuImages.id, candidate.id), eq(menuImages.status, "delete_pending"), eq(menuImages.expiresAt, claimUntil));
    try {
      const referenced = await runTransaction(async (transaction) => {
        const payload = await lockCatalog(transaction);
        return uploadedImageIds(payload).has(candidate.id);
      });
      if (referenced) {
        await runTransaction(async (transaction) => {
          const payload = await lockCatalog(transaction);
          if (uploadedImageIds(payload).has(candidate.id))
            await transaction.update(menuImages).set({ status: "attached", expiresAt: null, detachedAt: null }).where(ownedClaim);
        });
        summary.retained += 1;
        continue;
      }
      if (now() >= claimUntil - 5_000) break;
      await withinImageDeadline(removeObject(candidate.object_key), 5_000);
      const removed = await runTransaction(async (transaction) => {
        const payload = await lockCatalog(transaction);
        if (uploadedImageIds(payload).has(candidate.id)) {
          await transaction.update(menuImages).set({ status: "attached", expiresAt: null, detachedAt: null })
            .where(ownedClaim);
          return false;
        }
        const deleted = await transaction.delete(menuImages).where(ownedClaim).returning({ catalogId: menuImages.catalogId });
        if (!deleted.length) return false;
        const [quota] = await transaction.update(imageUploadCapacity)
          .set({ imageCount: sql`${imageUploadCapacity.imageCount} - 1` })
          .where(and(eq(imageUploadCapacity.catalogId, deleted[0].catalogId), sql`${imageUploadCapacity.imageCount} > 0`))
          .returning({ catalogId: imageUploadCapacity.catalogId });
        if (!quota) throw new Error("The image quota invariant is inconsistent.");
        return true;
      });
      if (removed) summary.deleted += 1;
      else summary.retained += 1;
    } catch {
      summary.failed += 1;
      try {
        await database().update(menuImages).set({ cleanupAttempts: sql`${menuImages.cleanupAttempts} + 1` })
          .where(ownedClaim);
      } catch { console.error("Could not record an image cleanup retry."); }
      console.error("An image cleanup item will be retried.");
    }
  }
  return summary;
}

export async function saveCatalogWithImages(expectedRevision: number, payload: string, revision: number, updatedAt: number, dependencies: {
  transaction?: typeof withDatabaseTransaction;
} = {}): Promise<boolean> {
  const runTransaction = dependencies.transaction ?? withDatabaseTransaction;
  const newIds = uploadedImageIds(payload);
  return runTransaction(async (transaction) => {
    const oldPayload = await lockCatalog(transaction);
    const [current] = await transaction.select({ revision: restaurantCatalogs.revision })
      .from(restaurantCatalogs).where(eq(restaurantCatalogs.id, CATALOG_ID)).limit(1);
    if (!current || current.revision !== expectedRevision) return false;
    const oldIds = uploadedImageIds(oldPayload);
    const ids = [...newIds];
    if (ids.length) {
      const valid = await transaction.select({ id: menuImages.id }).from(menuImages)
        .where(and(
          eq(menuImages.catalogId, CATALOG_ID),
          inArray(menuImages.id, ids),
          or(eq(menuImages.status, "attached"), and(eq(menuImages.status, "provisional"), gt(menuImages.expiresAt, Date.now()))),
        ));
      if (valid.length !== ids.length) throw new ApiError("A catalog photo is unknown, unready, or unavailable.", 400);
    }
    const updated = await transaction.update(restaurantCatalogs).set({
      payload, revision, updatedAt, priceReviewedRevision: null, priceReviewedAt: null,
    }).where(and(eq(restaurantCatalogs.id, CATALOG_ID), eq(restaurantCatalogs.revision, expectedRevision))).returning({ id: restaurantCatalogs.id });
    if (!updated.length) return false;
    for (const id of newIds) {
      await transaction.update(menuImages).set({ status: "attached", attachedAt: sql`COALESCE(${menuImages.attachedAt}, ${updatedAt})`, detachedAt: null, expiresAt: null })
        .where(and(eq(menuImages.id, id), eq(menuImages.catalogId, CATALOG_ID)));
    }
    for (const id of oldIds) {
      if (!newIds.has(id)) await transaction.update(menuImages).set({ status: "delete_pending", detachedAt: updatedAt })
        .where(and(eq(menuImages.id, id), eq(menuImages.catalogId, CATALOG_ID), eq(menuImages.status, "attached")));
    }
    return true;
  });
}
