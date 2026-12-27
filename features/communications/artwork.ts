import "server-only"
import sharp from "sharp"
import { randomUUID } from "node:crypto"
import { sql } from "drizzle-orm"
import { withDatabaseTransaction as transaction } from "../../db/transaction"
import {
  getImageObject,
  putImageObject,
  deleteImageObject,
} from "../../lib/s3-storage"
import { validateImageBytes } from "../catalog/images/image-validation.mjs"
import { invalid } from "../admin/club/terms"
import { authorizeStaff } from "../admin/auth/staff"

function key(id: string) {
  if (!/^[a-f0-9-]{36}$/.test(id)) invalid()
  return "campaigns/" + id + ".jpg"
}
export async function encodeArtwork(bytes: Uint8Array, type: string) {
  try {
    if (
      !bytes.length ||
      bytes.length > 3000000 ||
      (await validateImageBytes(bytes)).contentType !== type
    )
      invalid()
    const jpeg = await sharp(bytes)
      .rotate()
      .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#fff" })
      .jpeg({ quality: 82 })
      .toBuffer()
    if (jpeg.length > 900000) invalid()
    return jpeg
  } catch {
    return invalid()
  }
}
export async function upload(
  cookie: string | null,
  bytes: Uint8Array,
  type: string
) {
  const image = await encodeArtwork(bytes, type)
  const id = randomUUID()
  await transaction(async (tx) => {
    await authorizeStaff(tx, cookie)
    await tx.execute<Record<string, unknown>>(
      sql`insert into campaign_media(id,created_at) values(${id},${Date.now()})`
    )
  })
  await putImageObject(key(id), image, "image/jpeg")
  await transaction(async (tx) => {
    await authorizeStaff(tx, cookie)
    await tx.execute<Record<string, unknown>>(
      sql`update campaign_media set ready=true where id=${id} and not retiring`
    )
  })
  return { id }
}
export async function artwork(id: string | null) {
  if (!id) return
  try {
    const bytes = await getImageObject(key(id), AbortSignal.timeout(3000))
    if (bytes && bytes.length <= 900000) return Buffer.from(bytes)
  } catch {
    /* Content and reward remain readable when storage is down. */
  }
}
export async function cleanupArtwork() {
  const rows = await transaction(async (tx) => {
    const candidates = await tx.execute<{
      id: string
    }>(sql`select id from campaign_media a
 where created_at<${Date.now() - 86400000} and not exists(select from campaigns c where c.artwork=a.id)
 order by created_at limit 3 for update skip locked`)
    const keys: string[] = []
    for (const { id } of candidates.rows) {
      const r = await tx.execute<
        Record<string, unknown>
      >(sql`update campaign_media set retiring=true where id=${id}
 and not exists(select from campaigns where artwork=${id}) returning id`)
      if (r.rows.length) keys.push(id)
    }
    return keys
  })
  for (const id of rows) {
    await deleteImageObject(key(id))
    await transaction((tx) =>
      tx.execute<Record<string, unknown>>(
        sql`delete from campaign_media where id=${id} and retiring`
      )
    )
  }
}
