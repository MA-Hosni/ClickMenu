import { randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { drizzle } from "drizzle-orm/node-postgres";
import { createTestCatalog } from "./catalog-fixture.mjs";
import "./register-types.mjs";

const requireTs = createRequire(import.meta.url);
const { createTransactionRunner } = requireTs("../../db/transaction.ts");
const { createPostgresDineInOrderPersistence } = requireTs("../../features/orders/order-persistence.ts");
const { createDineInOrderService } = requireTs("../../features/orders/order-service.ts");
const { createTrackingTokenRecovery } = requireTs("../../features/orders/tracking-token-recovery.ts");
const { hashTableToken } = requireTs("../../features/tables/table-operations.ts");
const schema = requireTs("../../db/schema.ts");

export async function createOrderManagementFixtures(pool, recoveryKey) {
  const catalog = createTestCatalog();
  catalog.settings = {
    name: "ClickMenu Order E2E Cafe",
    tagline: "Order management test",
    description: "Temporary test-owned catalog",
    address: "Local test address",
    hours: "Daily, test hours",
    publicUrl: "",
  };
  catalog.items[0].name.en = "E2E Test Dish";
  catalog.items[0].options[0].label.en = "E2E Test Extra";
  catalog.revision = 1;
  const now = Date.now();
  await pool.query(
    "INSERT INTO restaurant_catalogs (id, payload, revision, updated_at, price_reviewed_revision, price_reviewed_at) VALUES (1, $1, 1, $2, 1, $2)",
    [JSON.stringify(catalog), now],
  );

  const tableFixtures = [
    { id: randomUUID(), label: "Window Table", token: randomBytes(32).toString("base64url") },
    { id: randomUUID(), label: "Patio Table", token: randomBytes(32).toString("base64url") },
  ];
  for (const table of tableFixtures) {
    const tokenHash = hashTableToken(table.token);
    if (!tokenHash) throw new Error("Generated order fixture table token failed validation.");
    await pool.query(
      "INSERT INTO restaurant_tables (id, label, qr_token_hash, qr_version, qr_status, created_at, updated_at) VALUES ($1, $2, $3, 1, 'active', $4, $4)",
      [table.id, table.label, tokenHash, now],
    );
  }

  const transactions = createTransactionRunner({
    acquire: () => pool.connect(),
    createHandle: (client) => drizzle({ client, schema }),
    executeCommand: (client, command) => client.query(command),
    release: (client, error) => client.release(error),
  });
  const persistence = createPostgresDineInOrderPersistence(transactions);
  const recovery = createTrackingTokenRecovery(recoveryKey);
  const service = createDineInOrderService(persistence, { recovery: () => recovery });
  const requests = [
    { key: "lifecycle", customerName: "E2E Lifecycle Guest", table: tableFixtures[0] },
    { key: "rejected", customerName: "E2E Rejected Guest", table: tableFixtures[0] },
    { key: "cancelled", customerName: "E2E Cancelled Guest", table: tableFixtures[0] },
    { key: "confirm-prepare", customerName: "E2E Kitchen Guest", table: tableFixtures[0] },
    { key: "unrelated", customerName: "E2E Unrelated Guest", table: tableFixtures[1] },
  ];
  const seededOrders = {};
  for (const fixture of requests) {
    const receipt = await service.submit({
      tableToken: fixture.table.token,
      customerName: fixture.customerName,
      notes: "E2E order note",
      items: [{ productId: "test-dish", quantity: 2, optionIds: ["test-option"] }],
    }, randomBytes(32).toString("base64url"));
    if (receipt.status !== "pending" || receipt.replayed) throw new Error("Order fixture service did not create a new pending order.");
    seededOrders[fixture.key] = {
      id: receipt.orderId,
      trackingToken: receipt.trackingToken,
      tableId: fixture.table.id,
      tableLabel: fixture.table.label,
      customerName: fixture.customerName,
    };
  }

  const legacyPayload = {
    id: "e2e-legacy-history-1",
    createdAt: now,
    status: "new",
    updatedAt: now,
    language: "en",
    name: "E2E Legacy Guest",
    notes: "Retained legacy record",
    lines: [{ name: "Legacy tea", options: ["Mint"], quantity: 1 }],
  };
  await pool.query(
    "INSERT INTO orders (id, owner_id, created_at, payload) VALUES ($1, $2, $3, $4)",
    [legacyPayload.id, "the-hood-legacy-storage", now, JSON.stringify(legacyPayload)],
  );

  const state = await pool.query(
    "SELECT (SELECT count(*)::int FROM restaurant_catalogs) AS catalogs, (SELECT count(*)::int FROM restaurant_tables) AS tables, (SELECT count(*)::int FROM dine_in_orders) AS orders, (SELECT count(*)::int FROM dine_in_order_items) AS items, (SELECT count(*)::int FROM orders) AS legacy_orders",
  );
  const row = state.rows[0];
  if (row.catalogs !== 1 || row.tables !== 2 || row.orders !== 5 || row.items !== 5 || row.legacy_orders !== 1)
    throw new Error("Order management fixtures did not persist through the real order service.");

  return { tables: tableFixtures.map(({ id, label }) => ({ id, label })), orders: seededOrders, legacyOrderId: legacyPayload.id };
}
