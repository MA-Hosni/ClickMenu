import "server-only"
import { randomUUID } from "node:crypto"
import { and, eq, inArray, sql, type SQL } from "drizzle-orm"
import type { DatabaseTransaction } from "../../db/transaction"
import { dineInOrders, dineInOrderItems, orderItemEvents, orderItemFulfillments, payments, tableVisits } from "../../db/schema"
import { ApiError } from "../../lib/api-error"
import { invalidateStaff } from "../realtime/outbox"
import { runCommand, runStaffCommand } from "../admin/operations/commands"
import { lockSeat, requireOwner, stale, type CheckoutProof } from "./ownership"

type Visit = typeof tableVisits.$inferSelect

export function checkedMillimes(value: string) {
  if (!/^\d+$/.test(value)) throw new ApiError("unavailable", 503)
  const amount = Number(value)
  if (!Number.isSafeInteger(amount) || amount < 0) throw new ApiError("unavailable", 503)
  return amount
}

// Both detail and the paged overview use the same per-visit ledger in
// their own statement snapshot. Only the visit selection differs.
export function visitLedger(filter: SQL) {
  return sql`
    WITH lines AS (
      SELECT o.visit_id, o.id, o.status, i.line_subtotal_millimes AS amount, f.state,
        (i.id IS NOT NULL AND i.visit_id IS NOT DISTINCT FROM o.visit_id
          AND f.id IS NOT NULL AND f.quantity=i.quantity
          AND i.unit_price_millimes::numeric*i.quantity=i.line_subtotal_millimes
          AND sum(i.line_subtotal_millimes) OVER (PARTITION BY o.id)=o.total_millimes
          AND count(*) OVER (PARTITION BY i.id)=1
          AND f.state=CASE WHEN o.status='completed' THEN 'served' ELSE o.status END) AS valid
      FROM dine_in_orders o LEFT JOIN dine_in_order_items i ON i.order_id=o.id
      LEFT JOIN order_item_fulfillments f ON f.line_id=i.id WHERE ${filter}
    )
    SELECT visit_id, count(DISTINCT id)::int AS count, bool_and(valid) AS valid,
      count(DISTINCT id) FILTER (WHERE status NOT IN ('completed','cancelled','rejected'))::int AS unfinished,
      count(*) FILTER (WHERE status='completed')::int AS allocations,
      coalesce(sum(amount) FILTER (WHERE state IN ('confirmed','preparing','served')),0)::text AS accepted,
      coalesce(sum(amount) FILTER (WHERE state='pending'),0)::text AS pending FROM lines GROUP BY visit_id
  `
}

export async function ledger(tx: DatabaseTransaction, visit: Visit) {
  const result = await tx.execute<{ accepted: string; pending: string; valid: boolean; count: number; unfinished: number; allocations: number }>(
    visitLedger(sql`o.visit_id=${visit.id}`)
  )
  const summary = result.rows[0]
  if (!summary?.valid) throw new ApiError("unavailable", 503)
  return { ...summary, accepted: checkedMillimes(summary.accepted), pending: checkedMillimes(summary.pending) }
}

export async function readBill(tx: DatabaseTransaction, visit: Visit, owner: boolean, page: number,
  summary?: Awaited<ReturnType<typeof ledger>>) {
  summary ??= await ledger(tx, visit)
  const offset = page * 10
  if (offset >= summary.count) stale()
  const orders = await tx.select({
    id: dineInOrders.id, time: dineInOrders.createdAt, status: dineInOrders.status, revision: dineInOrders.revision,
  }).from(dineInOrders).where(eq(dineInOrders.visitId, visit.id))
    .orderBy(dineInOrders.createdAt, dineInOrders.id).limit(10).offset(offset)
  const lines = await tx.select({
    order: dineInOrderItems.orderId, name: dineInOrderItems.productNameSnapshot,
    quantity: dineInOrderItems.quantity, unit: dineInOrderItems.unitPriceMillimes,
    total: dineInOrderItems.lineSubtotalMillimes, options: dineInOrderItems.optionSnapshots,
  }).from(dineInOrderItems).where(inArray(dineInOrderItems.orderId, orders.map(o => o.id)))
    .orderBy(dineInOrderItems.lineNumber)
  return {
    billRevision: String(visit.billRevision), requested: visit.requestedAt !== null,
    accepted: summary.accepted, pending: summary.pending, count: summary.count, page,
    rounds: orders.map((order, index) => {
      const items = lines.filter(line => line.order === order.id).map(line => ({
        name: line.name, quantity: line.quantity, unit: line.unit, total: line.total,
        options: line.options.map(option => {
          if (typeof option.name !== "string" || !Number.isSafeInteger(option.priceAdjustmentMillimes))
            throw new ApiError("unavailable", 503)
          return { name: option.name, price: option.priceAdjustmentMillimes }
        }),
      }))
      return {
        number: offset + index + 1, time: order.time, status: order.status, items,
        total: checkedMillimes(String(items.reduce((sum, line) => sum + BigInt(line.total), BigInt(0)))),
        // The ID locates a browser-local capability. It grants no tracking access.
        ...(owner ? { trackingOrderId: order.id } : {}),
        ...(owner && order.status === "pending" ? { cancel: { ticket: order.id, revision: String(order.revision) } } : {}),
      }
    }),
  }
}

type Action = { action: "request" } | { action: "cancel"; ticket: string; revision: string }

export async function ownerCommand(qrHash: string, proof: CheckoutProof, key: string | null, input: Action) {
  let visit: Visit
  let deviceRef: string
  const result = await runCommand({
    key, operation: "customer." + input.action, targetKind: input.action === "cancel" ? "order" : "visit",
    canonical: [qrHash, proof.claim, ...(input.action === "cancel" ? [input.ticket, input.revision] : [])],
    async execute(tx, commandId) {
      const now = Date.now()
      const revision = visit.revision + 1
      if (input.action === "request") {
        if (visit.requestedAt !== null)
          return { resourceId: visit.id, revision: visit.revision, status: 200, unchanged: true }
        await tx.update(tableVisits).set({ requestedAt: now, requestedBy: deviceRef, revision, lastActivityAt: now })
          .where(eq(tableVisits.id, visit.id))
        await invalidateStaff(tx, visit.id, revision)
        return { resourceId: visit.id, revision, status: 200 }
      }
      return moveTicket(tx, visit, input.ticket, input.revision, "cancelled", deviceRef, commandId, true)
    },
  }, "customer:" + proof.claim, async tx => {
    const active = requireOwner(await lockSeat(tx, { qrHash }), proof)
    visit = active.visit
    deviceRef = active.credential.id
    return { actorKind: "guest", actorScope: JSON.stringify([visit.id, deviceRef]), deviceRef }
  })
  return { revision: result.revision }
}

export function canProcess(from: string, to: string, reason?: string) {
  if (to === "cancelled")
    return !!reason?.trim() && ["pending", "confirmed", "preparing", "completed"].includes(from)
  return (from === "pending" && (to === "confirmed" || to === "rejected")) ||
    (from === "confirmed" && to === "preparing") || (from === "preparing" && to === "completed")
}

async function moveTicket(tx: DatabaseTransaction, visit: Visit, ticketId: string, expectedRevision: string,
  status: string, deviceRef: string, commandId: string, customer: boolean, reason?: string) {
  const now = Date.now()
  const revision = visit.revision + 1
  const [paid] = await tx.select({ id: payments.id }).from(payments).where(eq(payments.visitId, visit.id)).limit(1)
  if (paid) stale()
  const [ticket] = await tx.select({ revision: dineInOrders.revision, status: dineInOrders.status })
    .from(dineInOrders).where(and(eq(dineInOrders.id, ticketId), eq(dineInOrders.visitId, visit.id))).for("update")
  if (!ticket || String(ticket.revision) !== expectedRevision) stale()
  const from = ticket.status
  if (customer ? from !== "pending" || status !== "cancelled" : !canProcess(from, status, reason))
    throw new ApiError("invalid_transition", 409)
  const previous = from === "completed" ? "served" : from
  const next = status === "completed" ? "served" : status
  const lines = await tx.select({ id: dineInOrderItems.id, quantity: dineInOrderItems.quantity })
    .from(dineInOrderItems).where(eq(dineInOrderItems.orderId, ticketId)).orderBy(dineInOrderItems.id).for("update")
  if (!lines.length) stale()
  const groups = await tx.select().from(orderItemFulfillments)
    .where(inArray(orderItemFulfillments.lineId, lines.map(l => l.id)))
    .orderBy(orderItemFulfillments.lineId, orderItemFulfillments.id).for("update")
  if (groups.length !== lines.length || groups.some((g, i) =>
    g.state !== previous || g.lineId !== lines[i].id || g.quantity !== lines[i].quantity)) stale()
  await tx.update(orderItemFulfillments).set({
    state: next, revision: sql`revision + 1`, changedAt: now,
  }).where(inArray(orderItemFulfillments.id, groups.map(g => g.id)))
  await tx.insert(orderItemEvents).values(groups.map(g => ({
    id: randomUUID(), lineId: g.lineId, fulfillmentId: g.id, quantity: g.quantity,
    fromState: previous, toState: next, reason, actorRef: deviceRef, commandId, createdAt: now,
  })))
  await tx.update(dineInOrders).set({ status, revision: ticket.revision + 1, updatedAt: now })
    .where(eq(dineInOrders.id, ticketId))
  await tx.update(tableVisits).set({ revision, billRevision: visit.billRevision + 1, lastActivityAt: now })
    .where(eq(tableVisits.id, visit.id))
  await invalidateStaff(tx, visit.id, revision)
  return { resourceId: ticketId, revision: ticket.revision + 1, status: 200 as const }
}

export function processTicket(cookie: string | null, key: string | null, ticket: string,
  expectedRevision: string, status: string, reason?: string) {
  let visit: Visit
  return runStaffCommand({
    cookie, key, operation: "staff.ticket", targetKind: "order", reason,
    canonical: [ticket, expectedRevision, status],
    async authorize(tx) {
      // Resolve immutable routing fields only. Never lock a ticket ahead of its table.
      const [route] = await tx.select({ tableId: dineInOrders.tableId, visitId: dineInOrders.visitId,
        assignment: dineInOrders.assignmentId }).from(dineInOrders).where(eq(dineInOrders.id, ticket))
      if (!route?.visitId) throw new ApiError("not_found", 404)
      const { active } = await lockSeat(tx, { tableId: route.tableId })
      if (!active || active.visit.id !== route.visitId || active.assignment.id !== route.assignment) stale()
      visit = active.visit
    },
    execute: (tx, id, device) => moveTicket(tx, visit, ticket, expectedRevision, status, device, id, false, reason),
  })
}
