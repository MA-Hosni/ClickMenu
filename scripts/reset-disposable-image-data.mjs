import { pathToFileURL } from "node:url";
import { Pool } from "pg";
import { S3Client, ListObjectsV2Command, DeleteObjectCommand } from "@aws-sdk/client-s3";
import nextEnv from "@next/env";
import { verifyDevelopmentDatabase } from "./development-database-guard.mjs";
import { verifyDisposableImageResetTarget } from "./disposable-image-reset-guard.mjs";

export async function resetDisposableImageData({ environment = process.env, argument, log = console.log } = {}) {
  const checked = verifyDisposableImageResetTarget(argument, environment, verifyDevelopmentDatabase);
  if (!checked.ok) throw new Error(checked.message);
  const endpoint = environment.AWS_ENDPOINT_URL_S3;
  const accessKeyId = environment.AWS_ACCESS_KEY_ID;
  const secretAccessKey = environment.AWS_SECRET_ACCESS_KEY;
  if (!endpoint || !accessKeyId || !secretAccessKey) throw new Error("S3 storage configuration is required for reset.");
  const pool = new Pool({ connectionString: environment.DATABASE_URL, max: 1 });
  const storage = new S3Client({ endpoint, region: environment.AWS_REGION || "eu-central-1", credentials: { accessKeyId, secretAccessKey }, forcePathStyle: true });
  let client;
  let removedObjects = 0;
  let lifecycleLockHeld = false;
  try {
    client = await pool.connect();
    // Matches the catalog/reservation lock; operators must also stop traffic to drain uploads already between DB and S3.
    await client.query("SELECT pg_advisory_lock(719443)");
    lifecycleLockHeld = true;
    await client.query("BEGIN");
    const result = await client.query("SELECT payload, revision FROM restaurant_catalogs WHERE id = 1 FOR UPDATE");
    if (result.rows[0]) {
      let catalog;
      try { catalog = JSON.parse(result.rows[0].payload); } catch { throw new Error("Catalog JSON is invalid; reset stopped before removing image metadata."); }
      if (!Array.isArray(catalog.items) || catalog.items.some((item) => !item || typeof item !== "object" || Array.isArray(item)))
        throw new Error("Catalog item references are invalid; reset stopped before removing image metadata.");
      catalog.items = catalog.items.map((item) => ({ ...item, image: null }));
      catalog.revision = result.rows[0].revision + 1;
      await client.query(
        "UPDATE restaurant_catalogs SET payload = $1, revision = $2, updated_at = $3, price_reviewed_revision = NULL, price_reviewed_at = NULL WHERE id = 1",
        [JSON.stringify(catalog), catalog.revision, Date.now()],
      );
    }
    await client.query("COMMIT");
    await client.query("BEGIN");
    await client.query("DELETE FROM menu_images");
    await client.query("DELETE FROM image_upload_capacity");
    await client.query("COMMIT");

    let continuationToken;
    do {
      const page = await storage.send(new ListObjectsV2Command({ Bucket: "uploads", Prefix: "menu-images/", ContinuationToken: continuationToken }));
      for (const object of page.Contents ?? []) {
        if (object.Key && /^menu-images\/[a-f0-9]{32}$/.test(object.Key)) {
          await storage.send(new DeleteObjectCommand({ Bucket: "uploads", Key: object.Key }));
          removedObjects += 1;
        }
      }
      continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (continuationToken);
    log(`Disposable image reset completed; removed ${removedObjects} image objects.`);
    return { removedObjects };
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { /* transaction may already be committed */ }
    throw error;
  } finally {
    if (client && lifecycleLockHeld) {
      try { await client.query("SELECT pg_advisory_unlock(719443)"); }
      catch { console.error("Could not release the image reset advisory lock cleanly."); }
    }
    client?.release();
    await pool.end();
    storage.destroy();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  nextEnv.loadEnvConfig(process.cwd());
  resetDisposableImageData({ argument: process.argv[2] }).catch((error) => {
    console.error(error instanceof Error ? error.message : "Disposable image reset failed.");
    process.exitCode = 1;
  });
}
