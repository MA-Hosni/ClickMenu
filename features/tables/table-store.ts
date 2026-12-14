import "server-only";

import { and, asc, eq, isNull, ne, sql } from "drizzle-orm";
import { hasDatabaseRows } from "../../db/result";
import { withDatabaseTransaction } from "../../db/transaction";
import { enabled } from "../realtime/ably";
import { getDb } from "../../db";
import { restaurantTables, visitTables } from "../../db/schema";
import type {
  RestaurantTable,
  RestaurantTableStore,
  TableChanges,
} from "./table-operations";

export function createRestaurantTableStore(): RestaurantTableStore {
  const db = getDb();

  async function readRecoveryRow(id: string) {
    const [row] = await db
      .select({
        qrVersion: restaurantTables.qrVersion,
        qrTokenHash: restaurantTables.qrTokenHash,
        rotationRequestHash: restaurantTables.rotationRequestHash,
        rotationTokenCiphertext: restaurantTables.rotationTokenCiphertext,
        qrStatus: restaurantTables.qrStatus,
      })
      .from(restaurantTables)
      .where(eq(restaurantTables.id, id))
      .limit(1);
    return row ?? null;
  }

  return {
    async list() {
      return db
        .select({
          id: restaurantTables.id,
          label: restaurantTables.label,
          ...(enabled() ? { billRequested: sql<boolean>`exists (
            select 1 from visit_tables a join table_visits v on v.id=a.visit_id
            where a.table_id=restaurant_tables.id and a.released_at is null
              and v.state='open' and v.requested_at is not null
          )` } : {}),
          qrStatus: restaurantTables.qrStatus,
          qrVersion: restaurantTables.qrVersion,
          createdAt: restaurantTables.createdAt,
          updatedAt: restaurantTables.updatedAt,
        })
        .from(restaurantTables)
        .orderBy(asc(restaurantTables.label));
    },
    async readStatus(id) {
      const [row] = await db
        .select({ qrStatus: restaurantTables.qrStatus })
        .from(restaurantTables)
        .where(eq(restaurantTables.id, id))
        .limit(1);
      return row ?? null;
    },
    async hasLabel(label, exceptId) {
      const conditions = [sql`lower(${restaurantTables.label}) = lower(${label})`];
      if (exceptId) conditions.push(ne(restaurantTables.id, exceptId));
      const [row] = await db
        .select({ id: restaurantTables.id })
        .from(restaurantTables)
        .where(and(...conditions))
        .limit(1);
      return Boolean(row);
    },
    async insert(table: RestaurantTable & { qrTokenHash: string }) {
      // Drizzle expands omitted columns to DEFAULT, including occupancy_generation
      // on installations where that column does not exist yet.
      const result = await db.execute(sql`
        INSERT INTO restaurant_tables (id, label, qr_token_hash, qr_status, qr_version, created_at, updated_at)
        VALUES (${table.id}, ${table.label}, ${table.qrTokenHash}, ${table.qrStatus},
                ${table.qrVersion}, ${table.createdAt}, ${table.updatedAt})
        ON CONFLICT DO NOTHING RETURNING id
      `);
      return hasDatabaseRows(result);
    },
    async update(id: string, changes: TableChanges, updatedAt: number, expectedStatus?: RestaurantTable["qrStatus"]) {
      if (changes.qrStatus === "inactive" && enabled()) {
        return withDatabaseTransaction(async tx => {
          const [row] = await tx.select({ status: restaurantTables.qrStatus }).from(restaurantTables)
            .where(eq(restaurantTables.id, id)).for("update");
          if (!row || (expectedStatus && row.status !== expectedStatus)) return false;
          const [occupied] = await tx.select({ id: visitTables.id }).from(visitTables)
            .where(and(eq(visitTables.tableId, id), isNull(visitTables.releasedAt)));
          if (occupied) return false;
          await tx.update(restaurantTables).set({ ...changes, updatedAt, occupancyGeneration: sql`occupancy_generation + 1` }).where(eq(restaurantTables.id, id));
          return true;
        });
      }
      const [row] = await db
        .update(restaurantTables)
        .set({ ...changes, updatedAt })
        .where(and(
          eq(restaurantTables.id, id),
          ...(expectedStatus ? [eq(restaurantTables.qrStatus, expectedStatus)] : []),
        ))
        .returning({ id: restaurantTables.id });
      return Boolean(row);
    },
    async deleteCredential(id: string, updatedAt: number) {
      const [row] = await db
        .update(restaurantTables)
        .set({
          qrStatus: "deleted",
          qrTokenHash: null,
          qrVersion: sql`${restaurantTables.qrVersion} + 1`,
          rotationRequestHash: null,
          rotationTokenCiphertext: null,
          updatedAt,
        })
        .where(and(
          eq(restaurantTables.id, id),
          eq(restaurantTables.qrStatus, "inactive"),
          sql`${restaurantTables.qrTokenHash} IS NOT NULL`,
        ))
        .returning({ id: restaurantTables.id });
      return Boolean(row);
    },
    readRotation: readRecoveryRow,
    readCurrentRecovery: readRecoveryRow,
    async rotateToken(id, expectedVersion, qrTokenHash, rotationRequestHash, rotationTokenCiphertext, updatedAt, expectedStatus) {
      const [row] = await db
        .update(restaurantTables)
        .set({
          qrTokenHash,
          qrStatus: "active",
          qrVersion: sql`${restaurantTables.qrVersion} + 1`,
          rotationRequestHash,
          rotationTokenCiphertext,
          updatedAt,
        })
        .where(
          and(
            eq(restaurantTables.id, id),
            eq(restaurantTables.qrVersion, expectedVersion),
            eq(restaurantTables.qrStatus, expectedStatus),
          ),
        )
        .returning({ qrVersion: restaurantTables.qrVersion });
      return row?.qrVersion ?? null;
    },
    async exists(id) {
      const [row] = await db
        .select({ id: restaurantTables.id })
        .from(restaurantTables)
        .where(eq(restaurantTables.id, id))
        .limit(1);
      return Boolean(row);
    },
    async resolveActive(qrTokenHash) {
      const [row] = await db
        .select({ label: restaurantTables.label })
        .from(restaurantTables)
        .where(
          and(
            eq(restaurantTables.qrTokenHash, qrTokenHash),
            eq(restaurantTables.qrStatus, "active"),
          ),
        )
        .limit(1);
      return row ?? null;
    },
  };
}
