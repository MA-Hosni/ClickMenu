import "server-only";

import type { TicketLinks } from "./ownership";
import { and, eq, sql } from "drizzle-orm";
import { dineInOrders, restaurantCatalogs, restaurantTables } from "../../db/schema";
import { withDatabaseTransaction } from "../../db/transaction";
import type { DatabaseTransaction } from "../../db/transaction";

export interface ExistingDineInOrder {
  visitId?: string | null;
  id: string;
  trackingTokenHash: string;
  idempotencyKeyHash: string;
  requestHash: string;
  status: string;
  createdAt: number;
  trackingRecoveryVersion: number | null;
  trackingRecoveryNonce: string | null;
  trackingRecoveryCiphertext: string | null;
  trackingRecoveryAuthTag: string | null;
}

export interface LockedCatalogRecord {
  payload: string;
  revision: number;
  priceReviewedRevision: number | null;
  priceReviewedAt: number | null;
}

export interface LockedRestaurantTable {
  id: string;
  label: string;
  qrTokenHash: string;
}

export interface NewDineInOrder {
  links?: TicketLinks;
  id: string;
  trackingTokenHash: string;
  idempotencyKeyHash: string;
  requestHash: string;
  tableId: string;
  tableLabelSnapshot: string;
  status: "pending";
  subtotalMillimes: number;
  totalMillimes: number;
  customerName: string | null;
  customerNotes: string | null;
  trackingRecoveryVersion: 1;
  trackingRecoveryNonce: string;
  trackingRecoveryCiphertext: string;
  trackingRecoveryAuthTag: string;
  createdAt: number;
  updatedAt: number;
}

export interface NewDineInOrderItem {
  visitId?: string;
  id: string;
  orderId: string;
  lineNumber: number;
  productIdSnapshot: string;
  productNameSnapshot: string;
  quantity: number;
  unitPriceMillimes: number;
  lineSubtotalMillimes: number;
  optionSnapshots: {
    id: string;
    name: string;
    priceAdjustmentMillimes: number;
  }[];
}

export interface InsertedDineInOrder {
  id: string;
  tableLabelSnapshot: string;
  status: string;
  subtotalMillimes: number;
  totalMillimes: number;
  createdAt: number;
  updatedAt: number;
}

export interface InsertedDineInOrderItem {
  lineNumber: number;
  quantity: number;
  unitPriceMillimes: number;
  lineSubtotalMillimes: number;
}

export interface DineInOrderPersistence<Transaction> {
  withTransaction<Result>(callback: (transaction: Transaction) => Promise<Result>): Promise<Result>;
  lockIdempotencyKey(transaction: Transaction, idempotencyKeyHash: string): Promise<void>;
  findByIdempotencyKeyHash(transaction: Transaction, hash: string, session?: boolean): Promise<ExistingDineInOrder | null>;
  lockCatalog(transaction: Transaction): Promise<LockedCatalogRecord | null>;
  lockActiveTable(transaction: Transaction, tokenHash: string): Promise<LockedRestaurantTable | null>;
  insertOrder(transaction: Transaction, order: NewDineInOrder): Promise<InsertedDineInOrder | null>;
  insertItems(transaction: Transaction, items: NewDineInOrderItem[]): Promise<InsertedDineInOrderItem[]>;
}

export type DineInOrderTransaction = DatabaseTransaction;

export type DineInOrderTransactionRunner = <Result>(
  callback: (transaction: DineInOrderTransaction) => Promise<Result>,
) => Promise<Result>;

/**
 * Builds the shared PostgreSQL persistence statements around a transaction
 * runner. Production supplies the Neon WebSocket runner; local integration
 * tests supply a node-postgres runner over disposable PostgreSQL. New-order
 * lock order is idempotency advisory lock, catalog row, then table row.
 */
export function createPostgresDineInOrderPersistence(
  withTransaction: DineInOrderTransactionRunner = withDatabaseTransaction,
): DineInOrderPersistence<DineInOrderTransaction> {
  return {
    withTransaction,

    async lockIdempotencyKey(transaction, idempotencyKeyHash) {
      // hashtextextended maps the digest to PostgreSQL's signed 64-bit advisory
      // key without converting it through a JavaScript number. A 64-bit collision
      // only serializes unrelated requests; the unique digest index is authoritative.
      await transaction.execute(sql`
      SELECT pg_advisory_xact_lock(hashtextextended(${idempotencyKeyHash}, 0::bigint))
    `);
    },

    async findByIdempotencyKeyHash(transaction, hash, session = false) {
      const [row] = await transaction
        .select({
          id: dineInOrders.id,
          ...(session ? { visitId: dineInOrders.visitId } : {}),
          trackingTokenHash: dineInOrders.trackingTokenHash,
          idempotencyKeyHash: dineInOrders.idempotencyKeyHash,
          requestHash: dineInOrders.requestHash,
          status: dineInOrders.status,
          createdAt: dineInOrders.createdAt,
          trackingRecoveryVersion: dineInOrders.trackingRecoveryVersion,
          trackingRecoveryNonce: dineInOrders.trackingRecoveryNonce,
          trackingRecoveryCiphertext: dineInOrders.trackingRecoveryCiphertext,
          trackingRecoveryAuthTag: dineInOrders.trackingRecoveryAuthTag,
        })
        .from(dineInOrders)
        .where(eq(dineInOrders.idempotencyKeyHash, hash))
        .limit(1);
      return row ?? null;
    },

    async lockCatalog(transaction) {
      const [row] = await transaction
        .select({
          payload: restaurantCatalogs.payload,
          revision: restaurantCatalogs.revision,
          priceReviewedRevision: restaurantCatalogs.priceReviewedRevision,
          priceReviewedAt: restaurantCatalogs.priceReviewedAt,
        })
        .from(restaurantCatalogs)
        .where(eq(restaurantCatalogs.id, 1))
        .limit(1)
        .for("share");
      return row ?? null;
    },

    async lockActiveTable(transaction, tokenHash) {
      const [row] = await transaction
        .select({
          id: restaurantTables.id,
          label: restaurantTables.label,
          qrTokenHash: restaurantTables.qrTokenHash,
        })
        .from(restaurantTables)
        .where(and(
          eq(restaurantTables.qrTokenHash, tokenHash),
          eq(restaurantTables.qrStatus, "active"),
        ))
        .limit(1)
        .for("share");
      return row?.qrTokenHash ? { ...row, qrTokenHash: row.qrTokenHash } : null;
    },

    // Use explicit columns on both paths. Drizzle's values() also names omitted
    // columns with DEFAULT, breaking checkout on migration three.
    async insertOrder(transaction, order) {
      const { rows } = await transaction.execute<{
        id: string;
        table_label_snapshot: string;
        status: string;
        subtotal_millimes: string;
        total_millimes: string;
        created_at: string;
        updated_at: string;
      }>(sql`
        INSERT INTO dine_in_orders (
          id, tracking_token_hash, idempotency_key_hash, request_hash, table_id, table_label_snapshot,
          status, subtotal_millimes, total_millimes, customer_name, customer_notes,
          tracking_recovery_version, tracking_recovery_nonce, tracking_recovery_ciphertext,
          tracking_recovery_auth_tag, created_at, updated_at
          ${order.links ? sql`, visit_id, assignment_id, participant_id, origin` : sql``}
        ) VALUES (
          ${order.id}, ${order.trackingTokenHash}, ${order.idempotencyKeyHash}, ${order.requestHash},
          ${order.tableId}, ${order.tableLabelSnapshot}, ${order.status}, ${order.subtotalMillimes},
          ${order.totalMillimes}, ${order.customerName}, ${order.customerNotes},
          ${order.trackingRecoveryVersion}, ${order.trackingRecoveryNonce}, ${order.trackingRecoveryCiphertext},
          ${order.trackingRecoveryAuthTag}, ${order.createdAt}, ${order.updatedAt}
          ${order.links ? sql`, ${order.links.visitId}, ${order.links.assignmentId}, ${order.links.participantId}, 'guest'` : sql``}
        ) ON CONFLICT (idempotency_key_hash) DO NOTHING
        RETURNING id, table_label_snapshot, status, subtotal_millimes, total_millimes, created_at, updated_at
      `);
      const row = rows[0];
      if (!row) return null;
      // Raw PostgreSQL results return bigint as text. The service verifies safe
      // integer amounts and timestamps against the original snapshot before commit.
      return {
        id: row.id,
        tableLabelSnapshot: row.table_label_snapshot,
        status: row.status,
        subtotalMillimes: Number(row.subtotal_millimes),
        totalMillimes: Number(row.total_millimes),
        createdAt: Number(row.created_at),
        updatedAt: Number(row.updated_at),
      };
    },

    async insertItems(transaction, items) {
      const values = items.map(item => sql`(
        ${item.id}, ${item.orderId}, ${item.lineNumber}, ${item.productIdSnapshot},
        ${item.productNameSnapshot}, ${item.quantity}, ${item.unitPriceMillimes},
        ${item.lineSubtotalMillimes}, ${JSON.stringify(item.optionSnapshots)}::jsonb
        ${item.visitId ? sql`, ${item.visitId}` : sql``}
      )`);
      const { rows } = await transaction.execute<{
        line_number: number;
        quantity: number;
        unit_price_millimes: string;
        line_subtotal_millimes: string;
      }>(sql`
        INSERT INTO dine_in_order_items (
          id, order_id, line_number, product_id_snapshot, product_name_snapshot, quantity,
          unit_price_millimes, line_subtotal_millimes, option_snapshots
          ${items[0].visitId ? sql`, visit_id` : sql``}
        ) VALUES ${sql.join(values, sql`, `)}
        RETURNING line_number, quantity, unit_price_millimes, line_subtotal_millimes
      `);
      return rows.map(row => ({
        lineNumber: row.line_number,
        quantity: row.quantity,
        unitPriceMillimes: Number(row.unit_price_millimes),
        lineSubtotalMillimes: Number(row.line_subtotal_millimes),
      }));
    },
  };
}

export const postgresDineInOrderPersistence = createPostgresDineInOrderPersistence();
