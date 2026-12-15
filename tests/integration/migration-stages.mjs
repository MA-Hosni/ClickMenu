import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { randomBytes, randomUUID } from "node:crypto"

const load = createRequire(import.meta.url)

// Called only inside the disposable admin_test database. Keep each stage's rows
// through the next migration to catch incompatibilities with existing data.
export async function checkCurrentWorkflows(stage, query, password) {
  assert.equal(process.env.CLICKMENU_V2_ENABLED, "false")
  assert.equal(process.env.REALTIME_ENABLED, "false")
  const { disabledReads } = await import("./operations.mjs")
  await disabledReads()
  const { postgresAuthStore } = load("../../features/admin/auth/auth-store.ts")
  const { loginAdminWithPassword } = load("../../features/admin/auth/password-auth.ts")
  const { getSessionUser, sessionCookie, endSession } = load("../../features/admin/auth/session.ts")
  const { createAdminTableCollectionHandlers, createAdminTableItemHandlers } = load(
    "../../features/tables/admin-table-handlers.ts"
  )
  const { createRestaurantTableStore } = load("../../features/tables/table-store.ts")
  const { createTableOperations } = load("../../features/tables/table-operations.ts")
  const { readPublicCatalog } = load("../../features/catalog/catalog-store.ts")
  const { POST: checkout } = load("../../app/api/dine-in/orders/route.ts")
  const { GET: track } = load("../../app/api/dine-in/orders/[id]/tracking/route.ts")
  const { createDineInOrderListGetHandler } = load("../../features/orders/order-list.ts")
  const { listDineInOrderSummaries } = load("../../features/orders/order-list-store.ts")
  const { createDineInOrderDetailGetHandler } = load("../../features/orders/order-detail.ts")
  const { getDineInOrderDetail } = load("../../features/orders/order-detail-store.ts")
  const { createDineInOrderStatusPatchHandler } = load("../../features/orders/order-status.ts")
  const { updateDineInOrderStatus, confirmAndPrepareDineInOrder } = load(
    "../../features/orders/order-status-store.ts"
  )
  const { queryDineInOrderDashboardSummary } = load("../../features/orders/order-dashboard-summary.ts")
  const { getDb } = load("../../db")

  const origin = "https://localhost"
  const store = postgresAuthStore()
  const { token } = await loginAdminWithPassword(store, { password })
  const cookie = sessionCookie(token, true).split(";")[0]
  const getCurrentUser = () => getSessionUser(store, cookie)
  assert.ok(await getCurrentUser())
  const request = (body, method = "POST", headers = {}) =>
    new Request(origin, {
      method,
      headers: { origin, "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    })
  const json = async (response, status = 200) => {
    assert.equal(response.status, status)
    return response.json()
  }

  const tables = createTableOperations(createRestaurantTableStore(), { siteUrl: origin })
  const collection = createAdminTableCollectionHandlers({ getCurrentUser, tables })
  const item = createAdminTableItemHandlers({ getCurrentUser, tables })
  const { table, url } = await json(await collection.POST(request({ label: "Table " + stage })), 201)
  const original = new URL(url).pathname.split("/").pop()
  assert.equal((await tables.resolve(original)).label, table.label)
  const label = "Chef's table " + stage
  await json(await item.PATCH(request({ label }, "PATCH"), table.id))
  const rotation = { rotationId: randomUUID(), expectedVersion: 1 }
  const rotated = await json(await item.rotate(request(rotation), table.id))
  assert.equal((await json(await item.rotate(request(rotation), table.id))).url, rotated.url)
  assert.equal((await json(await item.recover(table.id))).url, rotated.url)
  const tableToken = new URL(rotated.url).pathname.split("/").pop()
  assert.equal(await tables.resolve(original), null)
  assert.deepEqual(await tables.resolve(tableToken), { label })

  const catalog = await readPublicCatalog()
  assert.equal(catalog.items[0].price, 6800)
  const items = catalog.items.map((dish, i) => ({
    productId: dish.id,
    quantity: i ? 1 : 2,
    optionIds: i ? [] : [dish.options[0].id],
  }))
  const headers = { "idempotency-key": randomBytes(32).toString("base64url") }
  const submit = () => checkout(request({ tableToken, items }, "POST", headers))
  const receipt = await json(await submit(), 201)
  // Simulate losing the response after commit, then retry the same command.
  assert.deepEqual(await json(await submit()), receipt)
  const { orderId, trackingToken } = receipt
  const context = { params: Promise.resolve({ id: orderId }) }
  const tracking = async () =>
    json(
      await track(
        new Request(origin, {
          headers: { authorization: "Bearer " + trackingToken },
        }),
        context
      )
    )
  assert.equal((await tracking()).status, "pending")
  const list = createDineInOrderListGetHandler({ getCurrentUser, list: listDineInOrderSummaries })
  const detail = createDineInOrderDetailGetHandler({ getCurrentUser, getOrder: getDineInOrderDetail })
  const { orders } = await json(await list(new Request(origin)))
  const through = await json(await list(new Request(origin + "/api/admin/dine-in/orders?to=2099-12-31")))
  assert.ok(through.orders.some(row => row.orderId === orderId))
  assert.equal(orders.filter((row) => row.orderId === orderId).length, 1)
  assert.equal((await queryDineInOrderDashboardSummary(getDb())).pendingCount, 1)
  const order = await json(await detail(new Request(origin), context))
  assert.equal(order.tableLabel, label)
  assert.equal(order.totalMillimes, 19000)
  assert.deepEqual(
    order.items.map((row) => row.lineTotalMillimes),
    [4200, 14800]
  )
  assert.equal(order.items[1].options[0].priceAdjustmentMillimes, 600)
  const persisted = await query("SELECT id FROM dine_in_orders WHERE table_id=$1", [table.id])
  assert.deepEqual(persisted.rows, [{ id: orderId }])
  if (stage >= 4) {
    const result = await query(
      `SELECT t.occupancy_generation, o.revision, o.visit_id, i.visit_id AS line_visit,
        i.station_id_snapshot FROM restaurant_tables t JOIN dine_in_orders o ON o.table_id=t.id
        JOIN dine_in_order_items i ON i.order_id=o.id WHERE o.id=$1`,
      [orderId]
    )
    assert.equal(result.rowCount, 2)
    for (const row of result.rows)
      assert.deepEqual(row, {
        occupancy_generation: "1",
        revision: "1",
        visit_id: null,
        line_visit: null,
        station_id_snapshot: null,
      })
  }
  const patch = createDineInOrderStatusPatchHandler({
    getCurrentUser,
    updateStatus: updateDineInOrderStatus,
    confirmAndPrepare: confirmAndPrepareDineInOrder,
  })
  await json(await patch(request({ status: "confirmed" }, "PATCH"), context))
  assert.equal((await tracking()).status, "confirmed")
  await endSession(store, cookie)
  assert.equal(await getCurrentUser(), null)
  assert.equal((await list(new Request(origin))).status, 401)
  console.log(
    "PASS",
    stage,
    "migrations: login, tables, QR, catalog, checkout, retry, tracking, admin reads, transition and logout"
  )
}
