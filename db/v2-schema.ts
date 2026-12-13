// Independent V2 generation entry point. Never re-export these tables through V1.
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { OrderOptionSnapshot, RestaurantTableQrStatus } from "./schema";

export {
  restaurantCatalogs,
  menuImages,
  imageUploadCapacity,
  orders,
  legacyOrdersArchive,
  adminCredentials,
  adminAuditEvents,
  rateLimits,
} from "./schema";

const ms = (name: string) => bigint(name, { mode: "number" });
const amount = (name: string) => ms(name).notNull();
const revision = (name = "revision") => ms(name).notNull().default(1);
const record = () => ({
  id: text("id").primaryKey(),
  createdAt: ms("created_at").notNull(),
});
// Only static schema expressions, never application input.
const rule = (name: string, expression: string) =>
  check(name, sql.raw(expression));
const safe = (name: string) => name + " BETWEEN 0 AND 9007199254740991";

export const restaurantTables = pgTable(
  "restaurant_tables",
  {
    id: text("id").primaryKey(),
    occupancyGeneration: revision("occupancy_generation"),
    label: text("label").notNull(),
    qrTokenHash: text("qr_token_hash"),
    qrVersion: integer("qr_version").notNull().default(1),
    rotationRequestHash: text("rotation_request_hash"),
    rotationTokenCiphertext: text("rotation_token_ciphertext"),
    qrStatus: text("qr_status")
      .$type<RestaurantTableQrStatus>()
      .notNull()
      .default("active"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    rule("tables_generation", "occupancy_generation > 0"),
    uniqueIndex("restaurant_tables_label_unique").on(
      sql`lower(${table.label})`
    ),
    uniqueIndex("restaurant_tables_qr_token_hash_unique").on(table.qrTokenHash),
    check("restaurant_tables_qr_version_check", sql`${table.qrVersion} >= 1`),
    check(
      "restaurant_tables_qr_status_check",
      sql`${table.qrStatus} IN ('active', 'inactive', 'deleted')`
    ),
    check(
      "restaurant_tables_qr_credential_state_check",
      sql`(${table.qrStatus} IN ('active', 'inactive') AND ${table.qrTokenHash} IS NOT NULL) OR (${table.qrStatus} = 'deleted' AND ${table.qrTokenHash} IS NULL AND ${table.rotationRequestHash} IS NULL AND ${table.rotationTokenCiphertext} IS NULL)`
    ),
    check(
      "restaurant_tables_rotation_recovery_pair_check",
      sql`(${table.rotationRequestHash} IS NULL) = (${table.rotationTokenCiphertext} IS NULL)`
    ),
  ]
);

export const sessions = pgTable("sessions", {
  deviceId: text("device_id").notNull(),
  deviceLabel: text("device_label"),
  tokenHash: text("token_hash").primaryKey(),
  credentialVersion: integer("credential_version").notNull().default(0),
  expiresAt: bigint("expires_at", { mode: "number" }).notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export const tableVisits = pgTable(
  "table_visits",
  {
    ...record(),
    state: text("state").notNull().default("open"),
    orderingGate: text("ordering_gate").notNull().default("open"),
    revision: revision(),
    billRevision: revision("bill_revision"),
    lastActivityAt: ms("last_activity_at").notNull(),
    requestedAt: ms("requested_at"),
    requestedBy: text("requested_by"),
    closedAt: ms("closed_at"),
    closureKind: text("closure_kind"),
    reason: text("reason"),
    unresolvedMillimes: ms("unresolved_millimes"),
  },
  (t) => [
    index("visits_activity").on(t.state, t.lastActivityAt),
    rule(
      "visit_state",
      "state IN ('open','bill_requested','closed','exceptional')"
    ),
    rule(
      "visit_gate",
      "ordering_gate IN ('open','locked') AND (state = 'open' OR ordering_gate = 'locked')"
    ),
    rule("visit_revisions", "revision > 0 AND bill_revision > 0"),
    rule(
      "visit_request",
      "state <> 'bill_requested' OR requested_at IS NOT NULL"
    ),
    rule(
      "visit_terminal",
      "(closed_at IS NOT NULL) = (state IN ('closed','exceptional'))"
    ),
    rule(
      "visit_exception",
      "state <> 'exceptional' OR (closure_kind IN ('walkout','waiver','erroneous','other') AND closure_kind IS NOT NULL AND reason IS NOT NULL AND btrim(reason) <> '' AND unresolved_millimes IS NOT NULL)"
    ),
    rule("visit_balance", safe("unresolved_millimes")),
  ]
);

const visit = () =>
  text("visit_id")
    .notNull()
    .references(() => tableVisits.id);
const physicalTable = () =>
  text("table_id")
    .notNull()
    .references(() => restaurantTables.id);

export const visitTables = pgTable(
  "visit_tables",
  {
    ...record(),
    visitId: visit(),
    tableId: physicalTable(),
    generation: ms("generation").notNull(),
    assignedAt: ms("assigned_at").notNull(),
    releasedAt: ms("released_at"),
  },
  (t) => [
    uniqueIndex("one_active_visit_per_table")
      .on(t.tableId)
      .where(sql.raw("released_at IS NULL")),
    unique().on(t.visitId, t.id),
    unique().on(t.visitId, t.id, t.tableId),
    unique().on(t.tableId, t.generation),
    index("visit_assignments").on(t.visitId, t.assignedAt),
    rule("assignment_period", "generation > 0 AND released_at >= assigned_at"),
  ]
);

export const visitParticipants = pgTable(
  "visit_participants",
  {
    ...record(),
    visitId: visit(),
    assignmentId: text("assignment_id").notNull(),
    guestNumber: integer("guest_number").notNull(),
    nickname: text("nickname"),
    revokedAt: ms("revoked_at"),
  },
  (t) => [
    unique().on(t.visitId, t.guestNumber),
    unique().on(t.visitId, t.id),
    foreignKey({
      name: "participant_assignment",
      columns: [t.visitId, t.assignmentId],
      foreignColumns: [visitTables.visitId, visitTables.id],
    }),
    rule(
      "guest_details",
      "guest_number > 0 AND (nickname IS NULL OR length(nickname) <= 40)"
    ),
  ]
);

export const visitJoinRequests = pgTable(
  "visit_join_requests",
  {
    ...record(),
    tableId: physicalTable(),
    qrVersion: integer("qr_version").notNull(),
    generation: ms("generation").notNull(),
    deviceDigest: text("device_digest").notNull(),
    matchNumber: text("match_number").notNull(),
    nickname: text("nickname"),
    state: text("state").notNull().default("pending"),
    expiresAt: ms("expires_at").notNull(),
    decidedAt: ms("decided_at"),
    participantId: text("participant_id").references(
      () => visitParticipants.id
    ),
    encryptedExchange: text("encrypted_exchange"),
    exchangeExpiresAt: ms("exchange_expires_at"),
  },
  (t) => [
    uniqueIndex("pending_join_device")
      .on(t.tableId, t.deviceDigest)
      .where(sql.raw("state = 'pending'")),
    uniqueIndex("pending_join_number")
      .on(t.tableId, t.matchNumber)
      .where(sql.raw("state = 'pending'")),
    index("join_expiry").on(t.state, t.expiresAt),
    rule(
      "join_shape",
      "qr_version > 0 AND generation > 0 AND device_digest ~ '^[0-9a-f]{64}$' AND match_number ~ '^[0-9]{4}$' AND expires_at = created_at + 300000 AND (nickname IS NULL OR length(nickname) <= 40)"
    ),
    rule(
      "join_state",
      "state IN ('pending','approved','rejected','expired') AND (state = 'pending') = (decided_at IS NULL) AND (state = 'approved') = (participant_id IS NOT NULL)"
    ),
    rule(
      "join_exchange",
      "(encrypted_exchange IS NULL) = (exchange_expires_at IS NULL) AND (encrypted_exchange IS NULL OR state = 'approved')"
    ),
  ]
);

export const participantCredentials = pgTable(
  "participant_credentials",
  {
    ...record(),
    participantId: text("participant_id")
      .notNull()
      .references(() => visitParticipants.id),
    digest: text("digest").notNull().unique(),
    issuedAt: ms("issued_at").notNull(),
    revokedAt: ms("revoked_at"),
  },
  (t) => [
    uniqueIndex("one_active_credential")
      .on(t.participantId)
      .where(sql.raw("revoked_at IS NULL")),
    rule("credential_digest", "digest ~ '^[0-9a-f]{64}$'"),
  ]
);

export const preparationStations = pgTable(
  "preparation_stations",
  {
    ...record(),
    name: text("name").notNull().unique(),
    enabled: boolean("enabled").notNull().default(true),
    revision: revision(),
  },
  () => [rule("station_valid", "revision > 0 AND btrim(name) <> ''")]
);

const statusSql = sql.join(
  [
    "pending",
    "confirmed",
    "preparing",
    "ready",
    "completed",
    "rejected",
    "cancelled",
  ].map((status) => sql.raw(`'${status}'`)),
  sql`, `
);
const maxSafeInteger = sql.raw("9007199254740991");

// V2 ticket status is a projection. Fulfillment groups own preparation state.
export const dineInOrders = pgTable(
  "dine_in_orders",
  {
    id: text("id").primaryKey(),
    visitId: visit(),
    assignmentId: text("assignment_id").notNull(),
    participantId: text("participant_id").notNull(),
    origin: text("origin").notNull(),
    revision: revision(),
    trackingTokenHash: text("tracking_token_hash").notNull(),
    idempotencyKeyHash: text("idempotency_key_hash").notNull(),
    requestHash: text("request_hash").notNull(),
    tableId: text("table_id")
      .notNull()
      .references(() => restaurantTables.id, {
        onDelete: "restrict",
        onUpdate: "restrict",
      }),
    tableLabelSnapshot: text("table_label_snapshot").notNull(),
    status: text("status").notNull().default("pending"),
    subtotalMillimes: bigint("subtotal_millimes", { mode: "number" }).notNull(),
    totalMillimes: bigint("total_millimes", { mode: "number" }).notNull(),
    customerName: text("customer_name"),
    customerNotes: text("customer_notes"),
    trackingRecoveryVersion: integer("tracking_recovery_version"),
    trackingRecoveryNonce: text("tracking_recovery_nonce"),
    trackingRecoveryCiphertext: text("tracking_recovery_ciphertext"),
    trackingRecoveryAuthTag: text("tracking_recovery_auth_tag"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    unique().on(table.visitId, table.id),
    foreignKey({
      name: "ticket_participant",
      columns: [table.visitId, table.participantId],
      foreignColumns: [visitParticipants.visitId, visitParticipants.id],
    }),
    foreignKey({
      name: "ticket_assignment",
      columns: [table.visitId, table.assignmentId, table.tableId],
      foreignColumns: [
        visitTables.visitId,
        visitTables.id,
        visitTables.tableId,
      ],
    }),
    rule("ticket_origin", "origin IN ('guest','staff') AND revision > 0"),
    uniqueIndex("dine_in_orders_tracking_token_hash_unique").on(
      table.trackingTokenHash
    ),
    uniqueIndex("dine_in_orders_idempotency_key_hash_unique").on(
      table.idempotencyKeyHash
    ),
    index("dine_in_orders_status_created_idx").on(
      table.status,
      table.createdAt
    ),
    index("dine_in_orders_table_created_idx").on(
      table.tableId,
      table.createdAt
    ),
    index("dine_in_orders_created_id_idx").on(table.createdAt, table.id),
    check(
      "dine_in_orders_tracking_token_hash_check",
      sql`${table.trackingTokenHash} ~ '^[0-9a-f]{64}$'`
    ),
    check(
      "dine_in_orders_request_hash_check",
      sql`${table.requestHash} ~ '^[0-9a-f]{64}$'`
    ),
    check(
      "dine_in_orders_idempotency_key_hash_check",
      sql`${table.idempotencyKeyHash} ~ '^[0-9a-f]{64}$'`
    ),
    check(
      "dine_in_orders_status_check",
      sql`${table.status} IN (${statusSql})`
    ),
    check(
      "dine_in_orders_subtotal_millimes_check",
      sql`${table.subtotalMillimes} >= 0 AND ${table.subtotalMillimes} <= ${maxSafeInteger}`
    ),
    check(
      "dine_in_orders_total_millimes_check",
      sql`${table.totalMillimes} >= 0 AND ${table.totalMillimes} <= ${maxSafeInteger}`
    ),
    check(
      "dine_in_orders_total_equals_subtotal_check",
      sql`${table.totalMillimes} = ${table.subtotalMillimes}`
    ),
    check(
      "dine_in_orders_tracking_recovery_envelope_check",
      sql`(${table.trackingRecoveryVersion} IS NULL AND ${table.trackingRecoveryNonce} IS NULL AND ${table.trackingRecoveryCiphertext} IS NULL AND ${table.trackingRecoveryAuthTag} IS NULL) OR (${table.trackingRecoveryVersion} IS NOT NULL AND ${table.trackingRecoveryVersion} = 1 AND ${table.trackingRecoveryNonce} IS NOT NULL AND ${table.trackingRecoveryNonce} ~ '^[A-Za-z0-9+/]{16}$' AND ${table.trackingRecoveryCiphertext} IS NOT NULL AND ${table.trackingRecoveryCiphertext} ~ '^[A-Za-z0-9+/]{57}[AQgw]==$' AND ${table.trackingRecoveryAuthTag} IS NOT NULL AND ${table.trackingRecoveryAuthTag} ~ '^[A-Za-z0-9+/]{21}[AQgw]==$')`
    ),
  ]
);

export const dineInOrderItems = pgTable(
  "dine_in_order_items",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => dineInOrders.id, { onDelete: "restrict" }),
    stationIdSnapshot: text("station_id_snapshot"),
    visitId: visit(),
    lineNumber: integer("line_number").notNull(),
    productIdSnapshot: text("product_id_snapshot"),
    productNameSnapshot: text("product_name_snapshot").notNull(),
    quantity: integer("quantity").notNull(),
    unitPriceMillimes: bigint("unit_price_millimes", {
      mode: "number",
    }).notNull(),
    lineSubtotalMillimes: bigint("line_subtotal_millimes", {
      mode: "number",
    }).notNull(),
    optionSnapshots: jsonb("option_snapshots")
      .$type<OrderOptionSnapshot[]>()
      .notNull(),
  },
  (table) => [
    unique().on(table.visitId, table.id),
    foreignKey({
      name: "line_ticket",
      columns: [table.visitId, table.orderId],
      foreignColumns: [dineInOrders.visitId, dineInOrders.id],
    }),
    uniqueIndex("dine_in_order_items_order_line_unique").on(
      table.orderId,
      table.lineNumber
    ),
    check(
      "dine_in_order_items_line_number_check",
      sql`${table.lineNumber} > 0`
    ),
    check("dine_in_order_items_quantity_check", sql`${table.quantity} > 0`),
    check(
      "dine_in_order_items_unit_price_millimes_check",
      sql`${table.unitPriceMillimes} >= 0 AND ${table.unitPriceMillimes} <= ${maxSafeInteger}`
    ),
    check(
      "dine_in_order_items_line_subtotal_millimes_check",
      sql`${table.lineSubtotalMillimes} >= 0 AND ${table.lineSubtotalMillimes} <= ${maxSafeInteger}`
    ),
    check(
      "dine_in_order_items_line_total_check",
      sql`${table.lineSubtotalMillimes} = ${table.unitPriceMillimes} * ${table.quantity}`
    ),
    check(
      "dine_in_order_items_option_snapshots_array_check",
      sql`jsonb_typeof(${table.optionSnapshots}) = 'array'`
    ),
  ]
);

const required = (name: string) => text(name).notNull();
const line = () => required("line_id").references(() => dineInOrderItems.id);
const quantity = () => integer("quantity").notNull();
const stages =
  "('pending','confirmed','preparing','ready','served','rejected','cancelled','discarded')";

export const orderItemFulfillments = pgTable(
  "order_item_fulfillments",
  {
    ...record(),
    lineId: line(),
    quantity: quantity(),
    state: required("state"),
    revision: revision(),
    changedAt: amount("changed_at"),
  },
  (t) => [
    unique().on(t.lineId, t.id),
    index("fulfillment_queue").on(t.state, t.changedAt),
    rule(
      "fulfillment_valid",
      "quantity > 0 AND revision > 0 AND state IN " + stages
    ),
  ]
);

const fulfillment = () =>
  required("fulfillment_id").references(() => orderItemFulfillments.id);
export const orderItemEvents = pgTable(
  "order_item_events",
  {
    ...record(),
    lineId: line(),
    fulfillmentId: fulfillment(),
    fromState: text("from_state"),
    toState: required("to_state"),
    quantity: quantity(),
    actorRef: required("actor_ref"),
    reason: text("reason"),
    commandId: required("command_id"),
  },
  (t) => [
    foreignKey({
      name: "event_group",
      columns: [t.lineId, t.fulfillmentId],
      foreignColumns: [orderItemFulfillments.lineId, orderItemFulfillments.id],
    }),
    index("line_history").on(t.lineId, t.createdAt),
    rule(
      "event_valid",
      "quantity > 0 AND to_state IN " + stages + " AND from_state IN " + stages
    ),
  ]
);

export const cancellationRequests = pgTable(
  "cancellation_requests",
  {
    ...record(),
    fulfillmentId: fulfillment(),
    requesterId: required("requester_id").references(
      () => visitParticipants.id
    ),
    quantity: quantity(),
    status: required("status"),
    revision: revision(),
    decidedAt: ms("decided_at"),
    reason: text("reason"),
  },
  (t) => [
    uniqueIndex("pending_group_request")
      .on(t.fulfillmentId)
      .where(sql.raw("status = 'pending'")),
    rule(
      "cancellation_valid",
      "quantity > 0 AND revision > 0 AND status IN ('pending','approved','rejected') AND (status = 'pending') = (decided_at IS NULL)"
    ),
  ]
);

const settlement = () => ({
  ...record(),
  amountMillimes: amount("amount_millimes"),
  deviceId: required("device_id"),
  commandId: required("command_id").unique(),
});
export const payments = pgTable(
  "payments",
  {
    ...settlement(),
    visitId: visit(),
    billRevision: amount("bill_revision"),
    method: required("method"),
    cashReceivedMillimes: ms("cash_received_millimes"),
  },
  (t) => [
    unique().on(t.visitId, t.billRevision),
    unique().on(t.visitId, t.id),
    unique().on(t.id, t.amountMillimes),
    rule(
      "payment_valid",
      "bill_revision > 0 AND method IN ('cash','card','other') AND amount_millimes > 0 AND " +
        safe("amount_millimes")
    ),
    rule(
      "payment_cash",
      "cash_received_millimes IS NULL OR (method='cash' AND cash_received_millimes >= amount_millimes AND " +
        safe("cash_received_millimes") +
        ")"
    ),
  ]
);

export const paymentItems = pgTable(
  "payment_items",
  {
    ...record(),
    visitId: visit(),
    paymentId: required("payment_id"),
    lineId: line(),
    quantity: quantity(),
    unitMillimes: amount("unit_millimes"),
    totalMillimes: amount("total_millimes"),
    snapshot: jsonb("snapshot").notNull(),
  },
  (t) => [
    unique().on(t.paymentId, t.lineId),
    index("line_allocations").on(t.lineId),
    foreignKey({
      name: "allocation_payment",
      columns: [t.visitId, t.paymentId],
      foreignColumns: [payments.visitId, payments.id],
    }),
    foreignKey({
      name: "allocation_line",
      columns: [t.visitId, t.lineId],
      foreignColumns: [dineInOrderItems.visitId, dineInOrderItems.id],
    }),
    rule(
      "allocation_valid",
      "quantity > 0 AND " +
        safe("unit_millimes") +
        " AND " +
        safe("total_millimes") +
        " AND total_millimes = quantity * unit_millimes AND jsonb_typeof(snapshot)='object'"
    ),
  ]
);

export const paymentReversals = pgTable(
  "payment_reversals",
  {
    ...settlement(),
    paymentId: required("payment_id").unique(),
    reason: required("reason"),
  },
  (t) => [
    foreignKey({
      name: "full_reversal",
      columns: [t.paymentId, t.amountMillimes],
      foreignColumns: [payments.id, payments.amountMillimes],
    }),
    rule("reversal_reason", "btrim(reason) <> ''"),
  ]
);

export const assistanceRequests = pgTable(
  "assistance_requests",
  {
    ...record(),
    visitId: visit(),
    participantId: required("participant_id"),
    type: required("type"),
    state: required("state"),
    revision: revision(),
    acknowledgedAt: ms("acknowledged_at"),
    lastReminderAt: ms("last_reminder_at"),
    resolvedAt: ms("resolved_at"),
  },
  (t) => [
    foreignKey({
      name: "assistance_guest",
      columns: [t.visitId, t.participantId],
      foreignColumns: [visitParticipants.visitId, visitParticipants.id],
    }),
    uniqueIndex("active_assistance")
      .on(t.visitId, t.type)
      .where(sql.raw("state IN ('requested','acknowledged')")),
    rule(
      "assistance_valid",
      "revision > 0 AND type IN ('waiter','water','cutlery','bill','other') AND state IN ('requested','acknowledged','resolved','cancelled')"
    ),
  ]
);

export const restaurantSettings = pgTable(
  "restaurant_settings",
  {
    id: integer("id").primaryKey().default(1),
    revision: revision(),
    mode: required("mode"),
    timezone: required("timezone"),
    thresholds: jsonb("thresholds").notNull(),
    assistancePolicy: jsonb("assistance_policy").notNull(),
    limits: jsonb("limits").notNull(),
  },
  () => [
    rule(
      "settings_valid",
      "id=1 AND revision > 0 AND mode IN ('open','paused','closed') AND btrim(timezone) <> '' AND jsonb_typeof(thresholds)='object' AND jsonb_typeof(assistance_policy)='object' AND jsonb_typeof(limits)='object'"
    ),
  ]
);

export const activityEvents = pgTable(
  "activity_events",
  {
    ...record(),
    actorKind: required("actor_kind"),
    deviceRef: text("device_ref"),
    action: required("action"),
    targetKind: required("target_kind"),
    targetId: required("target_id"),
    outcome: required("outcome"),
    reason: text("reason"),
    commandId: required("command_id"),
  },
  (t) => [index("target_history").on(t.targetKind, t.targetId, t.createdAt)]
);

export const realtimeOutbox = pgTable(
  "realtime_outbox",
  {
    ...record(),
    eventType: required("event_type"),
    aggregateId: required("aggregate_id"),
    version: amount("version"),
    audience: required("audience"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: amount("next_attempt_at"),
    leaseUntil: ms("lease_until"),
    deliveredAt: ms("delivered_at"),
  },
  (t) => [
    index("outbox_due")
      .on(t.nextAttemptAt)
      .where(sql.raw("delivered_at IS NULL")),
    rule("outbox_valid", "attempts >= 0 AND version > 0"),
  ]
);

export const commandReceipts = pgTable(
  "command_receipts",
  {
    ...record(),
    actorScope: required("actor_scope"),
    operation: required("operation"),
    keyDigest: required("key_digest"),
    requestDigest: required("request_digest"),
    resourceId: required("resource_id"),
    resultRevision: amount("result_revision"),
    responseCode: integer("response_code").notNull(),
  },
  (t) => [
    unique().on(t.actorScope, t.operation, t.keyDigest),
    rule(
      "receipt_valid",
      "key_digest ~ '^[0-9a-f]{64}$' AND request_digest ~ '^[0-9a-f]{64}$' AND result_revision > 0 AND response_code BETWEEN 100 AND 599"
    ),
  ]
);
