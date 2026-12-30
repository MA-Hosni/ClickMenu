import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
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

export const DINE_IN_ORDER_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "completed",
  "rejected",
  "cancelled",
] as const;

export type DineInOrderStatus = (typeof DINE_IN_ORDER_STATUSES)[number];
export type RestaurantTableQrStatus = "active" | "inactive" | "deleted";

export interface OrderOptionSnapshot {
  id: string;
  name: string;
  priceAdjustmentMillimes: number;
}

// Restaurant menu and settings, stored as a JSON payload.
export const restaurantCatalogs = pgTable("restaurant_catalogs", {
  id: integer("id").primaryKey().default(1),
  payload: text("payload").notNull(),
  revision: integer("revision").notNull(),
  priceReviewedRevision: integer("price_reviewed_revision"),
  priceReviewedAt: bigint("price_reviewed_at", { mode: "number" }),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
}, (table) => [
  check("restaurant_catalogs_singleton_check", sql`${table.id} = 1`),
  check(
    "restaurant_catalogs_price_review_state_pair_check",
    sql`(${table.priceReviewedRevision} IS NULL) = (${table.priceReviewedAt} IS NULL)`,
  ),
  check(
    "restaurant_catalogs_price_review_revision_check",
    sql`${table.priceReviewedRevision} IS NULL OR ${table.priceReviewedRevision} = ${table.revision}`,
  ),
]);

// Uploaded restaurant food photos.
export const menuImages = pgTable(
  "menu_images",
  {
    id: text("id").primaryKey(),
    catalogId: integer("catalog_id").notNull().references(() => restaurantCatalogs.id, { onDelete: "cascade" }),
    objectKey: text("object_key").notNull(),
    contentType: text("content_type").notNull(),
    byteLength: integer("byte_length").notNull(),
    status: text("status").$type<"uploading" | "provisional" | "attached" | "delete_pending">().notNull(),
    uploadRequestHash: text("upload_request_hash").notNull(),
    contentSha256: text("content_sha256").notNull(),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    readyAt: bigint("ready_at", { mode: "number" }),
    attachedAt: bigint("attached_at", { mode: "number" }),
    detachedAt: bigint("detached_at", { mode: "number" }),
    expiresAt: bigint("expires_at", { mode: "number" }),
    cleanupAttempts: integer("cleanup_attempts").notNull().default(0),
  },
  (table) => [
    uniqueIndex("menu_images_object_key_unique").on(table.objectKey),
    uniqueIndex("menu_images_catalog_upload_request_unique").on(table.catalogId, table.uploadRequestHash),
    index("menu_images_expired_idx").on(table.expiresAt).where(sql`${table.status} IN ('uploading', 'provisional')`),
    index("menu_images_delete_pending_idx").on(table.createdAt).where(sql`${table.status} = 'delete_pending'`),
    check("menu_images_id_check", sql`${table.id} ~ '^[a-f0-9]{32}$'`),
    check("menu_images_object_key_check", sql`${table.objectKey} ~ '^menu-images/[a-f0-9]{32}$'`),
    check("menu_images_content_type_check", sql`${table.contentType} IN ('image/jpeg', 'image/png', 'image/webp')`),
    check("menu_images_byte_length_check", sql`${table.byteLength} BETWEEN 1 AND 700000`),
    check("menu_images_status_check", sql`${table.status} IN ('uploading', 'provisional', 'attached', 'delete_pending')`),
    check("menu_images_upload_hash_check", sql`${table.uploadRequestHash} ~ '^[a-f0-9]{64}$'`),
    check("menu_images_content_hash_check", sql`${table.contentSha256} ~ '^[a-f0-9]{64}$'`),
    check("menu_images_cleanup_attempts_check", sql`${table.cleanupAttempts} >= 0`),
  ],
);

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

// Restaurant floor plan and public QR credentials.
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
    qrStatus: text("qr_status").$type<RestaurantTableQrStatus>().notNull().default("active"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (table) => [
    rule("tables_generation", "occupancy_generation > 0"),
    uniqueIndex("restaurant_tables_label_unique").on(sql`lower(${table.label})`),
    uniqueIndex("restaurant_tables_qr_token_hash_unique").on(table.qrTokenHash),
    check("restaurant_tables_qr_version_check", sql`${table.qrVersion} >= 1`),
    check("restaurant_tables_qr_status_check", sql`${table.qrStatus} IN ('active', 'inactive', 'deleted')`),
    check(
      "restaurant_tables_qr_credential_state_check",
      sql`(${table.qrStatus} IN ('active', 'inactive') AND ${table.qrTokenHash} IS NOT NULL) OR (${table.qrStatus} = 'deleted' AND ${table.qrTokenHash} IS NULL AND ${table.rotationRequestHash} IS NULL AND ${table.rotationTokenCiphertext} IS NULL)`,
    ),
    check(
      "restaurant_tables_rotation_recovery_pair_check",
      sql`(${table.rotationRequestHash} IS NULL) = (${table.rotationTokenCiphertext} IS NULL)`,
    ),
  ],
);

// One-row counter reserved atomically with each menu image metadata insert.
export const imageUploadCapacity = pgTable(
  "image_upload_capacity",
  {
    catalogId: integer("catalog_id").primaryKey().references(() => restaurantCatalogs.id, { onDelete: "cascade" }),
    imageCount: integer("image_count").notNull(),
  },
  (table) => [
    check("image_upload_capacity_count_check", sql`${table.imageCount} >= 0 AND ${table.imageCount} <= 300`),
  ],
);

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
  DINE_IN_ORDER_STATUSES.map((status) => sql.raw(`'${status}'`)),
  sql`, `,
);
const maxSafeInteger = sql.raw("9007199254740991");

// Current checkout omits the entire visit context until visit-aware submission ships.
export const dineInOrders = pgTable(
  "dine_in_orders",
  {
    id: text("id").primaryKey(),
    visitId: text("visit_id").references(() => tableVisits.id),
    assignmentId: text("assignment_id"),
    participantId: text("participant_id"),
    origin: text("origin"),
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
    rule(
      "ticket_origin",
      "revision > 0 AND num_nonnulls(visit_id, assignment_id, participant_id, origin) IN (0, 4) AND (origin IS NULL OR origin IN ('guest','staff'))"
    ),
    uniqueIndex("dine_in_orders_tracking_token_hash_unique").on(
      table.trackingTokenHash,
    ),
    uniqueIndex("dine_in_orders_idempotency_key_hash_unique").on(
      table.idempotencyKeyHash,
    ),
    index("dine_in_orders_status_created_idx").on(table.status, table.createdAt),
    index("dine_in_orders_table_created_idx").on(table.tableId, table.createdAt),
    index("dine_in_orders_created_id_idx").on(table.createdAt, table.id),
    check(
      "dine_in_orders_tracking_token_hash_check",
      sql`${table.trackingTokenHash} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "dine_in_orders_request_hash_check",
      sql`${table.requestHash} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "dine_in_orders_idempotency_key_hash_check",
      sql`${table.idempotencyKeyHash} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      "dine_in_orders_status_check",
      sql`${table.status} IN (${statusSql})`,
    ),
    check(
      "dine_in_orders_subtotal_millimes_check",
      sql`${table.subtotalMillimes} >= 0 AND ${table.subtotalMillimes} <= ${maxSafeInteger}`,
    ),
    check(
      "dine_in_orders_total_millimes_check",
      sql`${table.totalMillimes} >= 0 AND ${table.totalMillimes} <= ${maxSafeInteger}`,
    ),
    check(
      "dine_in_orders_total_equals_subtotal_check",
      sql`${table.totalMillimes} = ${table.subtotalMillimes}`,
    ),
    check(
      "dine_in_orders_tracking_recovery_envelope_check",
      sql`(${table.trackingRecoveryVersion} IS NULL AND ${table.trackingRecoveryNonce} IS NULL AND ${table.trackingRecoveryCiphertext} IS NULL AND ${table.trackingRecoveryAuthTag} IS NULL) OR (${table.trackingRecoveryVersion} IS NOT NULL AND ${table.trackingRecoveryVersion} = 1 AND ${table.trackingRecoveryNonce} IS NOT NULL AND ${table.trackingRecoveryNonce} ~ '^[A-Za-z0-9+/]{16}$' AND ${table.trackingRecoveryCiphertext} IS NOT NULL AND ${table.trackingRecoveryCiphertext} ~ '^[A-Za-z0-9+/]{57}[AQgw]==$' AND ${table.trackingRecoveryAuthTag} IS NOT NULL AND ${table.trackingRecoveryAuthTag} ~ '^[A-Za-z0-9+/]{21}[AQgw]==$')`,
    ),
  ],
);

export const dineInOrderItems = pgTable(
  "dine_in_order_items",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => dineInOrders.id, { onDelete: "restrict" }),
    visitId: text("visit_id").references(() => tableVisits.id),
    stationIdSnapshot: text("station_id_snapshot"),
    lineNumber: integer("line_number").notNull(),
    productIdSnapshot: text("product_id_snapshot"),
    productNameSnapshot: text("product_name_snapshot").notNull(),
    quantity: integer("quantity").notNull(),
    unitPriceMillimes: bigint("unit_price_millimes", { mode: "number" }).notNull(),
    lineSubtotalMillimes: bigint("line_subtotal_millimes", { mode: "number" }).notNull(),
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
      table.lineNumber,
    ),
    check("dine_in_order_items_line_number_check", sql`${table.lineNumber} > 0`),
    check("dine_in_order_items_quantity_check", sql`${table.quantity} > 0`),
    check(
      "dine_in_order_items_unit_price_millimes_check",
      sql`${table.unitPriceMillimes} >= 0 AND ${table.unitPriceMillimes} <= ${maxSafeInteger}`,
    ),
    check(
      "dine_in_order_items_line_subtotal_millimes_check",
      sql`${table.lineSubtotalMillimes} >= 0 AND ${table.lineSubtotalMillimes} <= ${maxSafeInteger}`,
    ),
    check(
      "dine_in_order_items_line_total_check",
      sql`${table.lineSubtotalMillimes} = ${table.unitPriceMillimes} * ${table.quantity}`,
    ),
    check(
      "dine_in_order_items_option_snapshots_array_check",
      sql`jsonb_typeof(${table.optionSnapshots}) = 'array'`,
    ),
  ],
);

// Singleton administrator credential. Row id is constrained to exactly 1.
export const adminCredentials = pgTable("admin_credentials", {
  id: integer("id").primaryKey(),
  passwordHash: text("password_hash").notNull(),
  credentialVersion: integer("credential_version").notNull().default(1),
  sessionRevision: revision("session_revision"),
  passwordChangedAt: bigint("password_changed_at", { mode: "number" }),
}, (table) => [
  check("admin_credentials_singleton_check", sql`${table.id} = 1`),
]);

// Records credential changes without storing credentials or password hashes.
export const adminAuditEvents = pgTable("admin_audit_events", {
  id: text("id").primaryKey(),
  action: text("action").notNull(),
  actor: text("actor").notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

// Authenticated browser sessions.
export const sessions = pgTable("sessions", {
  deviceId: text("device_id"),
  deviceLabel: text("device_label"),
  tokenHash: text("token_hash").primaryKey(),
  credentialVersion: integer("credential_version").notNull().default(0),
  expiresAt: bigint("expires_at", { mode: "number" }).notNull(),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
}, () => [
  rule("sessions_device_required", "device_id IS NOT NULL AND btrim(device_id) <> ''"),
]);

// Request rate-limit counters.
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: bigint("window_start", { mode: "number" }).notNull(),
  count: integer("count").notNull(),
});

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
    itemCount: integer("item_count").notNull(),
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
    clubChange: jsonb("club_change"),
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

type MemberLanguage = "en" | "fr" | "ar";
type ChallengePurpose = "register" | "login";
const memberEmail = "length(email) BETWEEN 3 AND 254 AND email !~ '[[:space:]]' AND email_key = lower(email COLLATE \"C\")";
const memberProfile = "length(btrim(full_name)) BETWEEN 1 AND 120 AND length(btrim(phone)) BETWEEN 1 AND 32 AND birthday BETWEEN DATE '0001-01-01' AND DATE '9999-12-31'";

export const members = pgTable("members", {
  ...record(),
  email: required("email"),
  emailKey: required("email_key").unique(),
  fullName: required("full_name"),
  phone: required("phone"),
  birthday: date("birthday", { mode: "string" }).notNull(),
  language: required("language").$type<MemberLanguage>(),
  code: required("code").unique(),
  updatedAt: amount("updated_at"),
  revision: revision(),
}, (t) => [
  index("members_joined").on(t.createdAt, t.id),
  rule("member_identity", memberEmail + " AND " + memberProfile),
  rule("member_valid", "language IN ('en','fr','ar') AND code ~ '^[A-HJKMNP-Z2-9]{8}$' AND revision > 0 AND created_at >= 0 AND updated_at >= created_at"),
]);

// Terminal rows retain only challenge metadata. No recoverable OTP is stored.
export const visitMembers = pgTable("visit_members", {
  visitId: required("visit_id").primaryKey().references(() => tableVisits.id),
  memberId: required("member_id").references(() => members.id),
  source: required("source").$type<"automatic" | "cashier">(),
  linkedAt: amount("linked_at"),
  orderId: text("order_id"),
  commandId: text("command_id").references(() => commandReceipts.id),
}, t => [
  unique("visit_member_pair").on(t.visitId, t.memberId),
  index("visit_member_history").on(t.memberId, t.linkedAt, t.visitId),
  foreignKey({ columns: [t.visitId, t.orderId], foreignColumns: [dineInOrders.visitId, dineInOrders.id] }),
  rule("visit_member_origin", "linked_at >= 0 AND ((source = 'automatic' AND order_id IS NOT NULL AND command_id IS NULL) OR (source = 'cashier' AND order_id IS NULL AND command_id IS NOT NULL))"),
]);

export const memberChallenges = pgTable("member_challenges", {
  ...record(),
  purpose: required("purpose").$type<ChallengePurpose>(),
  language: required("language").$type<MemberLanguage>(),
  state: required("state").$type<"open" | "consumed" | "superseded" | "expired" | "failed">().default("open"),
  attempts: integer("attempts").notNull().default(0),
  expiresAt: amount("expires_at"),
  closedAt: ms("closed_at"),
  codeDigest: text("code_digest"),
  email: text("email"),
  emailKey: text("email_key"),
  fullName: text("full_name"),
  phone: text("phone"),
  birthday: date("birthday", { mode: "string" }),
}, (t) => [
  uniqueIndex("member_challenge_current").on(t.emailKey, t.purpose).where(sql`${t.state} = 'open'`),
  index("member_challenge_expiry").on(t.expiresAt).where(sql`${t.state} = 'open'`),
  rule("member_challenge_valid", "purpose IN ('register','login') AND language IN ('en','fr','ar') AND attempts BETWEEN 0 AND 5 AND expires_at > created_at"),
  rule("member_challenge_payload",
    "(state = 'open' AND closed_at IS NULL AND attempts < 5 AND code_digest IS NOT NULL AND code_digest ~ '^[0-9a-f]{64}$' AND " +
    "email IS NOT NULL AND email_key IS NOT NULL AND " + memberEmail +
    " AND ((purpose = 'register' AND num_nonnulls(full_name,phone,birthday) = 3 AND " + memberProfile +
    ") OR (purpose = 'login' AND num_nonnulls(full_name,phone,birthday) = 0))) OR " +
    "(state IN ('consumed','superseded','expired','failed') AND closed_at IS NOT NULL AND closed_at >= created_at AND " +
    "num_nonnulls(code_digest,email,email_key,full_name,phone,birthday) = 0)"),
]);

export const memberSessions = pgTable("member_sessions", {
  tokenDigest: text("token_digest").primaryKey(),
  memberId: required("member_id").references(() => members.id),
  createdAt: amount("created_at"),
  expiresAt: amount("expires_at"),
  revokedAt: ms("revoked_at"),
}, (t) => [
  index("member_sessions_member").on(t.memberId),
  index("member_sessions_expiry").on(t.expiresAt),
  rule("member_session_valid", "token_digest ~ '^[0-9a-f]{64}$' AND expires_at > created_at AND (revoked_at IS NULL OR revoked_at >= created_at)"),
]);

export const campaignMedia = pgTable("campaign_media", {
  ...record(), ready: boolean("ready").notNull().default(false), retiring: boolean("retiring").notNull().default(false),
});
export const campaigns = pgTable("campaigns", {
  ...record(), revision: integer("revision").notNull(), name: required("name"), content: jsonb("content").notNull(),
  artwork: text("artwork").references(()=>campaignMedia.id), reward: text("reward").references(()=>rewardVersions.id),
  state: required("state"), zone: required("zone"), due: ms("due"), cutoff: ms("cutoff"),
}, t => [
  index("campaign_directory").on(t.createdAt,t.id),
  rule("campaign_state", "revision>0 AND state IN ('draft','published','paused','canceled') AND ((state='draft' AND due IS NULL AND cutoff IS NULL) OR (state<>'draft' AND due IS NOT NULL AND cutoff IS NOT NULL AND due>=cutoff))"),
]);
export const mailJobs = pgTable("mail_jobs", {
  ...record(),
  memberId: text("member_id").references(() => members.id),
  challengeId: text("challenge_id").references(() => memberChallenges.id).unique(),
  purpose: required("purpose").$type<ChallengePurpose | "welcome" | "tier" | "stamp" | "gift" | "birthday" | "campaign">(),
  campaign: text("campaign").references(()=>campaigns.id),
  due: amount("due").default(0), lease: text("lease"), priority: integer("priority").notNull().default(1),
  language: required("language").$type<MemberLanguage>(),
  status: required("status").$type<"queued" | "sending" | "sent" | "failed" | "skipped" | "canceled">(),
  attempts: integer("attempts").notNull(),
  updatedAt: amount("updated_at"),
  failure: text("failure").$type<"delivery" | "interrupted">(),
}, (t) => [
  uniqueIndex("mail_welcome_once").on(t.memberId).where(sql`${t.purpose} = 'welcome'`),
  index("mail_member_history").on(t.memberId, t.createdAt),
  index("mail_sending").on(t.updatedAt).where(sql`${t.status} = 'sending'`),
  unique("campaign_member_once").on(t.campaign,t.memberId),
  index("mail_due").on(t.priority,t.due,t.id).where(sql`${t.status} = 'queued'`),
  rule("mail_campaign", "(purpose='campaign')=(campaign IS NOT NULL) AND attempts>=0 AND (lease IS NULL OR status='sending')"),
  rule("mail_recipient", "(purpose IN ('welcome','tier','stamp','gift','birthday','campaign') AND member_id IS NOT NULL AND challenge_id IS NULL) OR " +
    "(purpose IN ('register','login') AND challenge_id IS NOT NULL AND status <> 'queued')"),
  rule("mail_delivery", "language IN ('en','fr','ar') AND updated_at >= created_at AND " +
    "((status = 'queued' AND (attempts = 0 OR (purpose IN ('campaign','tier','gift','stamp','birthday') AND attempts BETWEEN 1 AND 2))) OR (status IN ('sending','sent','failed') AND attempts > 0) OR (status IN ('canceled','skipped') AND purpose IN ('campaign','tier','stamp','gift','birthday'))) AND " +
    "(status = 'failed') = (failure IS NOT NULL) AND (failure IS NULL OR failure IN ('delivery','interrupted'))"),
]);

export const rewardVersions = pgTable("reward_versions", {
  id: required("id").primaryKey(),
  definition: required("definition"),
  version: integer("version").notNull(),
  kind: required("kind"),
  value: ms("value"),
  target: text("target"),
  extras: boolean("extras").notNull().default(false),
  minimum: amount("minimum").default(0),
  maximum: ms("maximum"),
  days: integer("days").notNull(),
  labels: jsonb("labels"),
}, t => [
  unique().on(t.definition, t.version),
  rule("reward_terms", "version>0 AND days>0 AND minimum>=0 AND (maximum IS NULL OR maximum>0) AND (" +
    "(kind IN ('fixed','percent') AND target IS NULL AND value IS NOT NULL AND value>0 AND (kind='fixed' OR value<=10000)) OR " +
    "(kind IN ('dish','category','choice') AND value IS NULL AND (kind='choice')=(target IS NULL)))"),
]);

export const loyaltyPolicies = pgTable("loyalty_policies", {
  id: required("id").primaryKey(),
  goal: integer("goal"),
  daily: integer("daily").notNull().default(1),
  minimum: amount("minimum").default(1),
  reward: text("reward").references(() => rewardVersions.id),
}, () => [rule("stamp_terms", "daily>0 AND minimum>=0 AND (goal IS NOT NULL OR reward IS NULL) AND (goal IS NULL OR goal>0)")]);

const policy = () => required("policy").references(() => loyaltyPolicies.id);
export const tierVersions = pgTable("tier_versions", {
  id: required("id").primaryKey(), policy: policy(),
  rank: integer("rank").notNull(), threshold: amount("threshold"), bps: integer("bps").notNull(),
  presentation: jsonb("presentation"),
  level: required("level"), archived:boolean("archived").notNull().default(false),
}, t => [
  unique().on(t.policy, t.rank), unique().on(t.policy,t.level), uniqueIndex("active_level_threshold").on(t.policy,t.threshold).where(sql`not archived`),
  rule("tier_terms", "threshold>=0 AND rank>=0 AND (rank=0)=(threshold=0) AND bps BETWEEN 0 AND 10000"),
]);

export const clubSettings = pgTable("club_settings", {
  id: integer("id").primaryKey(), revision: revision(), policy: policy(), brand: text("brand"),
}, () => [rule("single_club", "id=1 AND revision>0")]);

export const visitPolicies = pgTable("visit_policies", {
  visitId: visit().primaryKey(), policy: policy(),
});

const totals = () => ({
  gross: amount("gross"), eligible: amount("eligible"), discount: amount("discount"), net: amount("net"),
});
const balanced = "gross BETWEEN 0 AND 9007199254740991 AND eligible BETWEEN 0 AND gross AND discount BETWEEN 0 AND eligible AND net=gross-discount";
export const visitSettlements = pgTable("visit_settlements", {
  visitId: visit().primaryKey(),
  commandId: required("command_id").unique().references(() => commandReceipts.id),
  revision: amount("revision"), billRevision: amount("bill_revision"),
  memberId: text("member_id"), paymentId: text("payment_id").unique(),
  kind: required("kind"), createdAt: amount("created_at"),
  zone: required("zone"), localDate: date("local_date").notNull(),
  policy: policy(), tier: text("tier").references(() => tierVersions.id),
  rateSource: text("rate_source").references(() => tierVersions.id),
  award: text("award"), tender: amount("tender"), unresolved: amount("unresolved"), ...totals(),
}, t => [
  foreignKey({ columns: [t.visitId,t.memberId], foreignColumns: [visitMembers.visitId,visitMembers.memberId] }),
  foreignKey({ columns: [t.visitId,t.paymentId], foreignColumns: [payments.visitId,payments.id] }),
  rule("bill_balance", balanced + " AND num_nonnulls(tier,award)=CASE WHEN discount>0 THEN 1 ELSE 0 END AND (discount=0 OR member_id IS NOT NULL)"),
  rule("bill_outcome", "(payment_id IS NOT NULL)=(kind='paid') AND tender=CASE WHEN kind='paid' THEN net ELSE 0 END " +
    "AND unresolved=CASE WHEN kind='unpaid' THEN gross ELSE 0 END AND (" +
    "(kind='paid' AND net>0) OR (kind IN ('zero','rejected') AND gross=0) OR " +
    "(kind='discounted' AND net=0 AND gross>0) OR (kind='unpaid' AND gross>0 AND discount=0))"),
]);

export const settlementLines = pgTable("settlement_lines", {
  visitId: required("visit_id").references(() => visitSettlements.visitId),
  lineId: required("line_id").primaryKey(),
  quantity: integer("quantity").notNull(), unit: amount("unit"),
  selectedUnit: integer("selected_unit"), ...totals(),
}, t => [
  foreignKey({ columns:[t.visitId,t.lineId], foreignColumns:[dineInOrderItems.visitId,dineInOrderItems.id] }),
  index("close_lines").on(t.visitId),
  uniqueIndex("one_selected_unit").on(t.visitId).where(sql`${t.selectedUnit} IS NOT NULL`),
  rule("line_balance", balanced + " AND quantity>0 AND gross=unit::numeric*quantity AND (selected_unit IS NULL OR selected_unit BETWEEN 1 AND quantity)"),
]);

const recipient = () => required("member_id").references(() => members.id);
const origin = () => required("visit_id").references(() => visitSettlements.visitId);
export const loyaltyEntries = pgTable("loyalty_entries", {
  ...record(), visitId: origin(), memberId: recipient(), policy: policy(),
  localDate: date("local_date").notNull(), spend: amount("spend"),
  stamps: integer("stamps").notNull(), card: integer("card"),
  reversal: text("reversal").unique().references(() => paymentReversals.id),
  original: text("original").unique(), dayCount: integer("day_count").notNull(),
}, t => [
  uniqueIndex("one_credit").on(t.visitId).where(sql`${t.original} IS NULL`),
  index("stamp_days").on(t.memberId,t.localDate), index("card_entries").on(t.memberId,t.card),
  rule("credit_sign", "(original IS NULL)=(reversal IS NULL) AND (card IS NULL)=(stamps=0) AND " +
    "((original IS NULL AND spend>0 AND stamps IN (0,1)) OR (original IS NOT NULL AND spend<0 AND stamps IN (-1,0)))"),
]);

export const tierEvents = pgTable("tier_events", {
  scheduleRevision: bigint("schedule_revision", {mode:"number"}),
  ...record(), memberId: recipient(), entry: required("entry").references(() => loyaltyEntries.id),
  tier: required("tier").references(() => tierVersions.id), revoked: text("revoked").unique(),
}, t => [unique().on(t.entry,t.tier), index("member_rank").on(t.memberId)]);

export const levelGrants = pgTable("level_grants", {
  ...record(), memberId:recipient(), source:required("source").references(()=>tierVersions.id),
  qualification:text("qualification").references(()=>tierEvents.id)
},t=>[index("level_grants_member").on(t.memberId)]);

export const issuedRewards = pgTable("issued_rewards", {
  ...record(), memberId: recipient(), visitId: text("visit_id").unique().references(() => visitSettlements.visitId),
  origin: required("origin").default("stamp"), source: text("source"),
  starts: ms("starts"), zone: text("zone"), year: integer("birthday_year"),
  reward: required("reward").references(() => rewardVersions.id),
  card: integer("card"), generation: integer("generation"),
  expiresAt: amount("expires_at"),
}, t => [unique().on(t.memberId,t.card,t.generation), unique().on(t.memberId,t.id),
  unique().on(t.memberId,t.origin,t.source), unique().on(t.memberId,t.year),
  index("wallet_member").on(t.memberId,t.expiresAt),
  rule("grant_origin", "(origin='stamp' AND num_nonnulls(visit_id,card,generation)=3 AND num_nonnulls(source,starts,zone,birthday_year)=0) OR " +
    "(origin IN ('manual','campaign','birthday','points') AND num_nonnulls(visit_id,card,generation)=0 AND num_nonnulls(source,starts,zone)=3 AND length(source)>0 AND starts<expires_at AND (origin='birthday')=(birthday_year IS NOT NULL))"),
  rule("grant_valid", "generation>0 AND card>0 AND expires_at>created_at")]);

export const rewardEvents = pgTable("reward_events", {
  ...record(), award: required("award").references(() => issuedRewards.id),
  visitId: origin(), action: required("action"),
}, t => [unique().on(t.award,t.visitId,t.action),
  rule("award_action", "action IN ('redeem','restore','void','expired','deficit')")]);

export const rewardDefinitions = pgTable("reward_definitions", {
  id: required("id").primaryKey(), enabled: boolean("enabled").notNull(),
});

export const birthdayPolicies = pgTable("birthday_policies", {
  id: required("id").primaryKey(), memberId: text("member_id").unique().references(() => members.id),
  reward: text("reward").references(() => rewardVersions.id),
  prior: integer("prior"), following: integer("following"), firstDay: date("first_day"), lastDay: date("last_day"),
}, () => [
  rule("birthday_scope", "id=coalesce(member_id,'global') AND member_id IS DISTINCT FROM 'global'"),
  rule("birthday_window", "(reward IS NULL AND num_nonnulls(prior,following,first_day,last_day)=0) OR (reward IS NOT NULL AND " +
    "((prior>=0 AND following>=0 AND num_nonnulls(prior,following)=2 AND num_nonnulls(first_day,last_day)=0) OR " +
    "(first_day<=last_day AND num_nonnulls(first_day,last_day)=2 AND num_nonnulls(prior,following)=0)))"),
]);

export const birthdayNotices = pgTable("birthday_notices", {
  ...record(), award: required("award").references(() => issuedRewards.id),
  offset: integer("days_before").notNull(), language: required("language"),
}, t => [unique().on(t.award,t.offset), rule("notice_purpose","days_before IN (7,1,0) AND language IN ('en','fr','ar')")]);

export const rewardHolds = pgTable("reward_holds", {
  award: required("award").primaryKey(), memberId: recipient(), token: required("token").unique(),
  visitId: text("visit_id").unique(), lineId: text("line_id"), orderId: text("order_id").references(() => dineInOrders.id),
  draft: jsonb("draft").notNull(), until: ms("lease_end"), createdAt: amount("created_at"),
}, t => [
  foreignKey({columns:[t.memberId,t.award],foreignColumns:[issuedRewards.memberId,issuedRewards.id]}),
  foreignKey({columns:[t.visitId,t.memberId],foreignColumns:[visitMembers.visitId,visitMembers.memberId]}),
  foreignKey({columns:[t.visitId,t.lineId],foreignColumns:[dineInOrderItems.visitId,dineInOrderItems.id]}),
  uniqueIndex("member_draft").on(t.memberId).where(sql`${t.visitId} IS NULL`),
  rule("lease_shape","(visit_id IS NULL AND order_id IS NULL AND line_id IS NULL AND lease_end IS NOT NULL AND lease_end>created_at) OR (visit_id IS NOT NULL AND order_id IS NOT NULL AND lease_end IS NULL)"),
]);

export const rewardSelections = pgTable("reward_selections", {
  ...record(), award: required("award").references(()=>issuedRewards.id), action: required("action"),
  visitId: text("visit_id").references(()=>tableVisits.id), lineId: text("line_id"), token: required("token"),
}, t=>[unique().on(t.token,t.action),rule("selection_action","action IN ('draft','submit','release','consume')")]);

export const rewardItems = pgTable("reward_items", {
  lineId: required("line_id").primaryKey().references(()=>dineInOrderItems.id),
  category: required("category"), base: amount("base"),
},()=>[rule("reward_base","base>=0")]);

export const rewardTargets = pgTable("reward_targets", {
  reward: required("reward").primaryKey().references(()=>rewardVersions.id),
  name: jsonb("name").notNull(),
  retired: boolean("retired").notNull().default(false),
});

// Immutable snapshots. Accrual is derived from original signed settlement evidence.
export const pointsPrograms = pgTable("points_programs", {
  revision: amount("revision").primaryKey(),
  active: boolean("active").notNull(), welcome: integer("welcome").notNull(), rate: integer("rate").notNull(),
}, () => [rule("point_rates","rate BETWEEN 1 AND 1000 AND welcome>=0")]);
const programRevision = () => amount("program").references(()=>pointsPrograms.revision);
export const pointsSteps = pgTable("points_steps", {
  program: programRevision(), milestone: required("milestone"), threshold: integer("threshold").notNull(),
  reward: required("reward").references(()=>rewardVersions.id), active: boolean("active").notNull(),
}, t=>[unique().on(t.program,t.milestone),rule("positive_threshold","threshold>0"),
  uniqueIndex("active_threshold").on(t.program,t.threshold).where(sql`${t.active}`)]);
export const pointsRegistrations = pgTable("points_registrations", {
  memberId: recipient().primaryKey(), program: programRevision(),
});
export const pointsCredits = pgTable("points_credits", {
  entry: required("entry").primaryKey().references(()=>loyaltyEntries.id), program: programRevision(),
});
export const pointsUnlocks = pgTable("points_unlocks", {
  award: required("award").primaryKey().references(()=>issuedRewards.id), program: programRevision(), milestone: required("milestone"),
}, t=>[foreignKey({columns:[t.program,t.milestone],foreignColumns:[pointsSteps.program,pointsSteps.milestone]})]);
