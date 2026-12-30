import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import "../../support/register-types.mjs";
import { getInitialMigrationFiles } from "../../support/migrations.mjs";

const requireTs = createRequire(import.meta.url);
const { is } = requireTs("drizzle-orm");
const { getTableConfig, PgDialect, PgTable } = requireTs("drizzle-orm/pg-core");
const schema = requireTs("../../../db/schema.ts");
const dialect = new PgDialect();
const maxSafeInteger = "9007199254740991";
const migrationFiles = getInitialMigrationFiles(fileURLToPath(new URL("../../../", import.meta.url)));

function tableConfig(table) {
  return getTableConfig(table);
}

function checkSql(table, name) {
  const check = tableConfig(table).checks.find((entry) => entry.name === name);
  assert.ok(check, `missing check constraint ${name}`);
  return dialect.sqlToQuery(check.value).sql;
}

function column(table, name) {
  const found = tableConfig(table).columns.find((entry) => entry.name === name);
  assert.ok(found, `missing column ${name}`);
  return found;
}

describe("normalized dine-in order schema", () => {
  it("defines the six permitted states and rejects unknown status values in its check", () => {
    const expected = [
      "pending", "confirmed", "preparing", "completed", "rejected", "cancelled",
    ];
    assert.deepEqual(schema.DINE_IN_ORDER_STATUSES, expected);
    for (const status of expected)
      assert.ok(schema.DINE_IN_ORDER_STATUSES.includes(status));
    assert.equal(schema.DINE_IN_ORDER_STATUSES.includes("shipped"), false);
    const sql = checkSql(schema.dineInOrders, "dine_in_orders_status_check");
    for (const status of expected) assert.ok(sql.includes(`'${status}'`));
    assert.equal(sql.includes("'shipped'"), false);
  });

  it("uses BIGINT fixed-scale amounts with nonnegative JavaScript safe-integer checks", () => {
    for (const [table, name, constraint] of [
      [schema.dineInOrders, "subtotal_millimes", "dine_in_orders_subtotal_millimes_check"],
      [schema.dineInOrders, "total_millimes", "dine_in_orders_total_millimes_check"],
      [schema.dineInOrderItems, "unit_price_millimes", "dine_in_order_items_unit_price_millimes_check"],
      [schema.dineInOrderItems, "line_subtotal_millimes", "dine_in_order_items_line_subtotal_millimes_check"],
    ]) {
      assert.equal(column(table, name).getSQLType(), "bigint");
      const sql = checkSql(table, constraint);
      assert.ok(sql.includes(">= 0"));
      assert.ok(sql.includes(`<= ${maxSafeInteger}`));
    }
    assert.equal(tableConfig(schema.dineInOrders).columns.some((entry) => entry.name === "currency"), false);
    assert.match(
      checkSql(schema.dineInOrders, "dine_in_orders_total_equals_subtotal_check"),
      /total_millimes.*subtotal_millimes/,
    );
    assert.match(
      checkSql(schema.dineInOrderItems, "dine_in_order_items_line_total_check"),
      /unit_price_millimes.*quantity/,
    );
  });

  it("preserves order and table relationships without mutable catalog foreign keys", () => {
    const orderForeignKeys = tableConfig(schema.dineInOrders).foreignKeys;
    const targets = (keys) => keys.map((key) => tableConfig(key.reference().foreignTable).name).sort();
    assert.deepEqual(targets(orderForeignKeys), ["restaurant_tables", "table_visits", "visit_participants", "visit_tables"]);
    const tableKey = orderForeignKeys.find((key) => key.reference().foreignTable === schema.restaurantTables);
    assert.equal(tableKey.onDelete, "restrict");
    assert.equal(tableKey.onUpdate, "restrict");
    const itemForeignKeys = tableConfig(schema.dineInOrderItems).foreignKeys;
    assert.deepEqual(targets(itemForeignKeys), ["dine_in_orders", "dine_in_orders", "table_visits"]);
    const orderKey = itemForeignKeys.find((key) => key.reference().columns[0].name === "order_id");
    assert.equal(orderKey.onDelete, "restrict");
    assert.equal(column(schema.dineInOrderItems, "option_snapshots").getSQLType(), "jsonb");
    assert.match(
      checkSql(schema.dineInOrderItems, "dine_in_order_items_option_snapshots_array_check"),
      /jsonb_typeof.*array/,
    );
    for (const name of ["product_id_snapshot", "product_name_snapshot"])
      assert.ok(column(schema.dineInOrderItems, name));
  });

  it("omits both serialized stores from the commercial baseline", () => {
    assert.equal("orders" in schema, false);
    assert.equal("legacyOrdersArchive" in schema, false);
    assert.doesNotMatch(readFileSync(migrationFiles.migrationPath, "utf8"), /"(orders|legacy_orders_archive)"/u);
  });

  it("keeps idempotency uniqueness and the stable order-history index", () => {
    const order = tableConfig(schema.dineInOrders);
    assert.equal(column(schema.dineInOrders, "idempotency_key_hash").notNull, true);
    assert.equal(column(schema.dineInOrders, "request_hash").notNull, true);
    assert.equal(order.columns.some((entry) => entry.name === "idempotency_key"), false);
    assert.ok(order.indexes.some((entry) => entry.config.name === "dine_in_orders_idempotency_key_hash_unique" && entry.config.unique));
    assert.match(
      checkSql(schema.dineInOrders, "dine_in_orders_idempotency_key_hash_check"),
      /idempotency_key_hash.*\^\[0-9a-f\]\{64\}\$/,
    );
    const historyIndex = order.indexes.find((entry) => entry.config.name === "dine_in_orders_created_id_idx");
    assert.ok(historyIndex);
    assert.deepEqual(historyIndex.config.columns.map((entry) => entry.name), ["created_at", "id"]);
  });

  it("matches every Drizzle table to the initial migration and reviewed increment", () => {
    const increment = new URL("../../../drizzle/20261224204816_member_foundation/", import.meta.url);
    const baseSql = readFileSync(migrationFiles.migrationPath, "utf8");
    const links = new URL("../../../drizzle/20261225092600_visit_members/", import.meta.url);
    const accounting = new URL("../../../drizzle/20261225184611_settlement_loyalty/", import.meta.url);
    const rewards = new URL("../../../drizzle/20261226103822_rewards/", import.meta.url);
    const targets = new URL("../../../drizzle/20261226104952_reward_targets/", import.meta.url);
    const admin = new URL("../../../drizzle/20261226153705_club_administration/", import.meta.url);
    const communications = new URL("../../../drizzle/20261226210212_communications/", import.meta.url);
    const legacyPoints = new URL("../../../drizzle/20261229080000_club_points/", import.meta.url);
    const program = new URL("../../../drizzle/20261229205943_points_program/", import.meta.url);
    const levels = new URL("../../../drizzle/20261230124101_membership_levels/",import.meta.url)
    const migration = readFileSync(new URL("migration.sql",levels),"utf8")+readFileSync(new URL("migration.sql",program),"utf8")+readFileSync(new URL("migration.sql",legacyPoints),"utf8")+readFileSync(new URL("migration.sql", communications),"utf8") + readFileSync(new URL("migration.sql", admin), "utf8") + readFileSync(new URL("migration.sql", targets), "utf8") + readFileSync(new URL("migration.sql", rewards), "utf8") + readFileSync(new URL("migration.sql", accounting), "utf8") + "\n" + readFileSync(new URL("migration.sql", links), "utf8") + "\n" + baseSql + "\n" + readFileSync(new URL("migration.sql", increment), "utf8");
    const snapshot = JSON.parse(readFileSync(migrationFiles.snapshotPath, "utf8"));
    const diff = JSON.parse(readFileSync(new URL("snapshot.json", increment), "utf8"));
    assert.equal(diff.type, "diff");
    assert.equal(diff.dialect, "postgres");
    assert.deepEqual(diff.prevIds, [snapshot.id]);
    const linkDiff = JSON.parse(readFileSync(new URL("snapshot.json", links), "utf8"));
    assert.deepEqual(linkDiff.prevIds, [diff.id]);
    const baselineNames = [
      "activity_events",
      "admin_audit_events",
      "admin_credentials",
      "assistance_requests",
      "cancellation_requests",
      "command_receipts",
      "dine_in_order_items",
      "dine_in_orders",
      "image_upload_capacity",
      "menu_images",
      "order_item_events",
      "order_item_fulfillments",
      "participant_credentials",
      "payment_items",
      "payment_reversals",
      "payments",
      "preparation_stations",
      "rate_limits",
      "realtime_outbox",
      "restaurant_catalogs",
      "restaurant_settings",
      "restaurant_tables",
      "sessions",
      "table_visits",
      "visit_join_requests",
      "visit_participants",
      "visit_tables",
    ];

    assert.equal(snapshot.type, "base");
    assert.equal(snapshot.dialect, "postgres");
    assert.deepEqual(snapshot.prevIds, ["00000000-0000-0000-0000-000000000000"]);
    assert.deepEqual(snapshot.ddl.filter(row => row.entityType === "tables").map(row => row.name).sort(), baselineNames);
    assert.equal((baseSql.match(/CREATE TABLE /g) ?? []).length, baselineNames.length);
    for (const { op, row } of [...diff.deltas, ...linkDiff.deltas]) {
      assert.equal(op, "create");
      snapshot.ddl.push(row);
    }
    const closeDiff = JSON.parse(readFileSync(new URL("snapshot.json", accounting), "utf8"));
    assert.deepEqual(closeDiff.prevIds, [linkDiff.id]);
    for (const { op, row, key } of closeDiff.deltas) {
      if (op === "alter") assert.equal(key, 'checks\u0000["public","mail_jobs","mail_recipient"]');
      else { assert.equal(op, "create"); snapshot.ddl.push(row); }
    }
    const rewardDiff = JSON.parse(readFileSync(new URL("snapshot.json", rewards), "utf8"));
    assert.deepEqual(rewardDiff.prevIds, [closeDiff.id]);
    for (const {op,row,key,set} of rewardDiff.deltas) {
      if (op==="alter") {
        assert.match(key,/issued_rewards.*(card|visit_id|generation)/);
        assert.deepEqual(set,{notNull:false});
      } else { assert.equal(op,"create"); snapshot.ddl.push(row); }
    }
    const targetDiff = JSON.parse(readFileSync(new URL("snapshot.json", targets), "utf8"));
    assert.deepEqual(targetDiff.prevIds,[rewardDiff.id]);
    for (const {op,row} of targetDiff.deltas) {
      assert.equal(op,"create");
      snapshot.ddl.push(row);
    }
    const clubDiff = JSON.parse(readFileSync(new URL("snapshot.json", admin), "utf8"));
    assert.deepEqual(clubDiff.prevIds,[targetDiff.id]);
    for (const {op,row} of clubDiff.deltas) {
      assert.equal(op,"create");
      assert.equal(row.entityType,"columns");
      snapshot.ddl.push(row);
    }
    const mailDiff = JSON.parse(readFileSync(new URL("snapshot.json", communications),"utf8"));
    assert.deepEqual(mailDiff.prevIds,[clubDiff.id]);
    for (const {op,row,key} of mailDiff.deltas) {
      if(op==="alter") assert.ok(["mail_delivery","mail_recipient"].some(name=>key==="checks\u0000"+JSON.stringify(["public","mail_jobs",name])));
      else { assert.equal(op,"create"); snapshot.ddl.push(row); }
    }
    const legacy = JSON.parse(readFileSync(new URL("snapshot.json",legacyPoints),"utf8"));
    assert.deepEqual(legacy.prevIds,[mailDiff.id]);
    const rules = JSON.parse(readFileSync(new URL("snapshot.json",program),"utf8"));
    assert.deepEqual(rules.prevIds,[legacy.id]);
    for(const {op,row} of rules.deltas){assert.equal(op,"create");snapshot.ddl.push(row)}
    const levelsDiff=JSON.parse(readFileSync(new URL("snapshot.json",levels),"utf8"))
    assert.deepEqual(levelsDiff.prevIds,[rules.id])
    for(const {op,row,key} of levelsDiff.deltas){
      if(op==="drop"){
        assert.equal(key,'uniques\u0000["public","tier_versions","tier_versions_policy_threshold_unique"]')
        snapshot.ddl=snapshot.ddl.filter(r=>r.name!=="tier_versions_policy_threshold_unique")
      }else{assert.equal(op,"create");snapshot.ddl.push(row)}
    }
    const expectedTableNames = [...baselineNames,"level_grants","points_programs","points_steps","points_credits","points_registrations","points_unlocks", "campaign_media", "campaigns", "reward_targets", "reward_holds","reward_selections","reward_definitions","reward_items","birthday_policies","birthday_notices", "visit_settlements", "settlement_lines", "tier_versions",
      "reward_versions", "loyalty_policies", "club_settings", "visit_policies", "loyalty_entries",
      "issued_rewards", "reward_events", "tier_events", "mail_jobs", "member_challenges", "member_sessions", "members", "visit_members"].sort();
    const snapshotTables = snapshot.ddl.filter(({ entityType }) => entityType === "tables");
    assert.deepEqual(snapshotTables.map(({ name }) => name).sort(), expectedTableNames);
    assert.equal((migration.match(/CREATE TABLE /g) ?? []).length, expectedTableNames.length);
    assert.doesNotMatch(migration, /\bcurrency\b|\busers\b|\blogin_codes\b|owner_credential_events/iu);
    assert.match(migration, /CREATE TABLE "image_upload_capacity"/u);

    const tables = Object.values(schema).filter(value => is(value, PgTable));
    assert.deepEqual(tables.map(table => tableConfig(table).name).sort(), expectedTableNames);
    for (const table of tables) {
      const config = tableConfig(table);
      assert.ok(snapshotTables.some(({ name }) => name === config.name));
      const snapshotColumns = snapshot.ddl
        .filter(({ entityType, table }) => entityType === "columns" && table === config.name)
        .map(({ name }) => name)
        .sort();
      assert.deepEqual(snapshotColumns, config.columns.map(({ name }) => name).sort());
      const snapshotChecks = snapshot.ddl
        .filter(({ entityType, table }) => entityType === "checks" && table === config.name)
        .map(({ name }) => name)
        .sort();
      assert.deepEqual(snapshotChecks, config.checks.map(({ name }) => name).sort());
      const snapshotIndexes = snapshot.ddl
        .filter(({ entityType, table }) => entityType === "indexes" && table === config.name)
        .map(({ name }) => name)
        .sort();
      assert.deepEqual(snapshotIndexes, config.indexes.map(({ config: index }) => index.name).sort());
      const snapshotForeignKeys = snapshot.ddl
        .filter(({ entityType, table }) => entityType === "fks" && table === config.name);
      assert.equal(snapshotForeignKeys.length, config.foreignKeys.length);
      const tableStart = migration.indexOf(`CREATE TABLE "${config.name}"`);
      assert.notEqual(tableStart, -1, `migration missing table ${config.name}`);
      const tableEnd = migration.indexOf("--> statement-breakpoint", tableStart);
      const tableSql = migration.slice(tableStart, tableEnd === -1 ? undefined : tableEnd);
      for (const { name } of config.columns)
        assert.ok(tableSql.includes(`"${name}"`) || migration.includes(`ALTER TABLE "${config.name}" ADD COLUMN "${name}" `), `migration missing column ${config.name}.${name}`);
      const alters = migration.split('ALTER TABLE "' + config.name + '" ADD CONSTRAINT ').slice(1)
        .map(sql => sql.split(";")[0]);
      for (const { name } of config.checks)
        assert.ok(tableSql.includes(`CONSTRAINT "${name}"`) || alters.some(sql => sql.startsWith(`"${name}" CHECK`)), `missing check ${name}`);
      assert.equal(alters.filter(sql => sql.includes("FOREIGN KEY (")).length, config.foreignKeys.length);
      for (const { config: index } of config.indexes)
        assert.ok(migration.includes(`INDEX "${index.name}"`), `migration missing index ${index.name}`);
    }
  });
});
