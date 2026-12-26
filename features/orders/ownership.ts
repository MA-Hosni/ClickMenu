import "server-only"
import { createHash, createHmac, hkdfSync, randomBytes, randomUUID } from "node:crypto"
import { and, eq, isNull, sql } from "drizzle-orm"
import {
  adminCredentials, restaurantTables, tableVisits, visitTables, visitParticipants, participantCredentials,
  orderItemFulfillments, orderItemEvents,
} from "../../db/schema"
import type { DatabaseTransaction } from "../../db/transaction"
import { ApiError } from "../../lib/api-error"
import { recordActivity } from "../admin/operations/activity"
import type { NewDineInOrderItem } from "./order-persistence"

export type CheckoutProof = { restart?: string; hold?: string; account?: string; cookie: string; claim: string; secure: boolean }
export type TicketLinks = { visitId: string; assignmentId: string; participantId: string }

export function stale(): never {
  throw new ApiError("stale_revision", 409)
}

function hash(...parts: string[]) {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex")
}

// Equality marker only. Never accept it as an ordering or tracking proof.
export function visitTag(visitId: string) {
  return hash("clickmenu:receipt-visit:v1", visitId)
}

export function orderIntent(contentHash: string, qrHash: string, claim: string, digest: string, account?: string, hold?: string) {
  return hash("claim", contentHash, qrHash, claim, digest, ...(account ? [account] : []), ...(hold ? [hold] : []))
}

// Lock the physical row even for vacancy. Read the assignment in a subsequent
// READ COMMITTED statement so a waiter sees the previous claimant's commit.
export async function lockSeat(tx: DatabaseTransaction, lookup: { qrHash: string } | { tableId: string }) {
  const [table] = await tx.select({
    id: restaurantTables.id, generation: restaurantTables.occupancyGeneration,
    qrHash: restaurantTables.qrTokenHash, label: restaurantTables.label,
  }).from(restaurantTables).where(and(
    eq(restaurantTables.qrStatus, "active"),
    // Enabled workflows require the fifth migration and initialized staff recovery.
    sql`exists (select 1 from ${adminCredentials} where ${adminCredentials.sessionRevision} > 0)`,
    "qrHash" in lookup ? eq(restaurantTables.qrTokenHash, lookup.qrHash) : eq(restaurantTables.id, lookup.tableId)
  )).for("update")
  if (!table?.qrHash) throw new ApiError("table_unavailable", 404)
  const [assignment] = await tx.select().from(visitTables)
    .where(and(eq(visitTables.tableId, table.id), isNull(visitTables.releasedAt)))
  if (!assignment) return { table, active: null }
  const [visit] = await tx.select().from(tableVisits).where(eq(tableVisits.id, assignment.visitId)).for("update")
  if (visit?.state !== "open" || visit.orderingGate !== "open" || assignment.generation !== table.generation) stale()
  const assigned = await tx.select({ id: visitTables.id }).from(visitTables)
    .where(and(eq(visitTables.visitId, visit.id), isNull(visitTables.releasedAt)))
  const slots = await tx.select().from(visitParticipants).where(eq(visitParticipants.visitId, visit.id)).for("update")
  if (assigned.length !== 1 || slots.length !== 1 || slots[0].revokedAt !== null ||
      slots[0].assignmentId !== assignment.id) stale()
  const slot = slots[0]
  const [credential] = await tx.select().from(participantCredentials)
    .where(and(eq(participantCredentials.participantId, slot.id), isNull(participantCredentials.revokedAt)))
    .for("update")
  return { table, active: { visit, assignment, slot, credential } }
}

type Seat = Awaited<ReturnType<typeof lockSeat>>

// Independent cookie names also protect against late Set-Cookie responses
// from simultaneous initialization. No candidate is authority until bound.
function cookieTag(tableId: string, secret: string) {
  const key = Buffer.from(process.env.TABLE_QR_RECOVERY_KEY ?? "", "base64")
  if (key.length !== 32) throw new ApiError("unavailable", 503)
  // Domain-separated from QR encryption. A chosen cookie value cannot be bound.
  const signingKey = hkdfSync("sha256", key, tableId, "ClickMenu ordering candidate", 32)
  return createHmac("sha256", Buffer.from(signingKey)).update(secret).digest("hex").slice(0, 32)
}

function candidates(seat: Seat, cookie: string, secure: boolean) {
  const prefix = (secure ? "__Host-" : "") + "cm-order-" + seat.table.id + "-"
  const proofs = cookie.split(";").flatMap(pair => {
    const [name, value] = pair.trim().split("=")
    if (!name.startsWith(prefix) || !/^[A-Za-z0-9_-]{43}$/.test(value ?? "") ||
        name !== prefix + cookieTag(seat.table.id, value)) return []
    return [{ name, digest: hash("ordering", seat.table.id, value) }]
  })
  return { prefix, proofs }
}

function fingerprint({ table, active }: Seat, digest: string) {
  return hash(table.id, table.qrHash!, String(table.generation), active?.visit.id ?? "vacant",
    String(active?.visit.revision ?? 0), active ? "unowned" : "available", digest)
}

// Only the proof retired by this close and the immediately preceding assignment qualify.
async function retiredOwner(tx: DatabaseTransaction, seat: Seat, proofs: { digest: string }[],
  restart?: { pendingHash: string | null; completed?: string }, replayVisit?: string) {
  if (seat.active || !proofs.length) return
  const { rows } = await tx.execute<{ digest: string; submitted: boolean; recoverable: boolean }>(sql`SELECT c.digest,
    b.visit_id IS NOT NULL AS recoverable,
    EXISTS (SELECT FROM dine_in_orders o WHERE o.visit_id=v.id
      AND ${restart?.completed ? sql`o.id=${restart.completed}` : sql`o.idempotency_key_hash=${restart?.pendingHash ?? null}`}) AS submitted
    FROM participant_credentials c JOIN visit_participants s ON s.id=c.participant_id
    JOIN visit_tables a ON a.id=s.assignment_id JOIN table_visits v ON v.id=a.visit_id
    LEFT JOIN visit_settlements b ON b.visit_id=v.id AND b.kind='discounted'
      AND b.gross>0 AND b.discount=b.gross AND b.net=0 AND b.tender=0 AND b.payment_id IS NULL
    WHERE c.digest IN (${sql.join(proofs.map(p => sql`${p.digest}`), sql`, `)}) AND a.table_id=${seat.table.id}
      AND a.generation=${seat.table.generation - 1} AND c.revoked_at=v.closed_at AND a.released_at=v.closed_at
      AND s.revoked_at=v.closed_at AND v.state='closed'
      AND (b.visit_id IS NOT NULL OR EXISTS (SELECT FROM payments WHERE visit_id=v.id))
      ${replayVisit ? sql`AND v.id=${replayVisit}` : sql``}`)
  return rows[0]
}

export async function settledReplay(tx: DatabaseTransaction, seat: Seat, proof: CheckoutProof,
  visitId: string, orderId: string) {
  const retired = await retiredOwner(tx, seat, candidates(seat, proof.cookie, proof.secure).proofs,
    { completed: orderId, pendingHash: null }, visitId)
  if (!retired?.submitted) stale()
  if (proof.restart !== undefined
    ? proof.restart !== hash("paid", fingerprint(seat, retired.digest))
    : !retired.recoverable) stale()
  // The caller must still match the complete frozen request hash before returning any receipt.
  return retired.digest
}

export async function observeSeat(tx: DatabaseTransaction, seat: Seat, cookie: string, secure: boolean,
  restart?: { prepare?: boolean; marker: string; pendingHash: string | null; completed?: string }) {
  const { proofs, prefix } = candidates(seat, cookie, secure)
  const owner = seat.active?.credential
  if (owner) return proofs.some(p => p.digest === owner.digest)
    ? { state: "owner", claim: roundIntent(seat, owner.id) } : { state: "other" }
  const state = seat.active ? "unowned" : "available"
  const attrs = "; Path=/; HttpOnly; SameSite=Lax" + (secure ? "; Secure" : "")
  let restarted = false, submitted = false
  const previous = proofs[0]
  if (previous) {
    const [used] = await tx.select({ id: participantCredentials.id }).from(participantCredentials)
      .where(eq(participantCredentials.digest, previous.digest))
    // A retired proof can acknowledge only its own immediately preceding settled
    // visit. Never return its ID, amount or bill, or reuse the proof for ordering.
    if (!seat.active && (used || proofs.length > 1)) {
      const retired = await retiredOwner(tx, seat, proofs, restart)
      if (retired) {
        const marker = hash("paid", fingerprint(seat, retired.digest))
        if (restart?.marker !== marker) return { state, paid: true, restart: marker, recoverable: retired.recoverable || undefined }
        // Never rotate proof in the response that first confirms an uncertain order.
        if (restart.prepare && restart.pendingHash && retired.submitted)
          return { state, paid: true, restart: marker, submitted: true, recoverable: retired.recoverable || undefined }
        restarted = true
        submitted = retired.submitted
      }
    }
    if (!used && !restarted) return { state, claim: fingerprint(seat, previous.digest) }
  }
  const value = randomBytes(32).toString("base64url")
  const name = prefix + cookieTag(seat.table.id, value)
  return {
    state, claim: fingerprint(seat, hash("ordering", seat.table.id, value)),
    restarted: restarted || undefined, submitted: restarted ? submitted : undefined,
    cookies: [...proofs.map(p => p.name + "=; Max-Age=0" + attrs), name + "=" + value + "; Max-Age=2592000" + attrs],
  }
}

export function authorizeReplay(seat: Seat, proof: CheckoutProof, visitId: string | null) {
  const owner = seat.active?.credential
  if (!owner || seat.active?.visit.id !== visitId ||
      !candidates(seat, proof.cookie, proof.secure).proofs.some(p => p.digest === owner.digest)) stale()
  return owner.digest
}

// Assignment generation and credential ID form the ownership epoch. Ticket
// changes must not invalidate other deliberate rounds from the same owner.
function roundIntent({ table, active }: Seat, credentialId: string) {
  return hash("round", table.id, table.qrHash!, String(table.generation), active!.visit.id,
    active!.assignment.id, credentialId)
}

export function requireOwner(seat: Seat, proof: CheckoutProof) {
  const active = seat.active
  if (!active?.credential || proof.claim !== roundIntent(seat, active.credential.id)) stale()
  authorizeReplay(seat, proof, active.visit.id)
  return active
}

export async function claimSeat(tx: DatabaseTransaction, seat: Seat, proof: CheckoutProof, now: number) {
  if (seat.active?.credential) {
    const { visit, assignment, slot, credential } = requireOwner(seat, proof)
    await tx.update(tableVisits).set({
      revision: visit.revision + 1, billRevision: visit.billRevision + 1, lastActivityAt: now,
    }).where(eq(tableVisits.id, visit.id))
    return {
      links: { visitId: visit.id, assignmentId: assignment.id, participantId: slot.id },
      deviceRef: credential.id, digest: credential.digest, action: "ordering.round",
    }
  }
  const candidate = candidates(seat, proof.cookie, proof.secure).proofs
    .find(p => fingerprint(seat, p.digest) === proof.claim)
  if (!candidate) stale()
  let links: TicketLinks
  if (seat.active) {
    const { visit, assignment, slot } = seat.active
    links = { visitId: visit.id, assignmentId: assignment.id, participantId: slot.id }
    await tx.update(tableVisits).set({
      revision: visit.revision + 1, billRevision: visit.billRevision + 1, lastActivityAt: now,
    }).where(eq(tableVisits.id, visit.id))
  } else {
    const visitId = randomUUID(), assignmentId = randomUUID(), participantId = randomUUID()
    links = { visitId, assignmentId, participantId }
    const generation = seat.table.generation + 1
    await tx.update(restaurantTables).set({ occupancyGeneration: generation }).where(eq(restaurantTables.id, seat.table.id))
    await tx.insert(tableVisits).values({ id: visitId, createdAt: now, lastActivityAt: now })
    await tx.insert(visitTables).values({
      id: assignmentId, createdAt: now, visitId, tableId: seat.table.id, generation, assignedAt: now,
    })
    await tx.insert(visitParticipants).values({ id: participantId, createdAt: now, visitId, assignmentId, guestNumber: 1 })
  }
  const [bound] = await tx.insert(participantCredentials).values({
    id: randomUUID(), createdAt: now, participantId: links.participantId, issuedAt: now, digest: candidate.digest,
  }).onConflictDoNothing().returning({ id: participantCredentials.id })
  if (!bound) stale()
  return { links, deviceRef: bound.id, digest: candidate.digest, action: "ordering.claim" }
}

export async function recordOrder(tx: DatabaseTransaction, items: NewDineInOrderItem[], deviceRef: string, now: number, action: string) {
  const commandId = randomUUID()
  const groups = items.map(item => ({
    id: randomUUID(), createdAt: now, lineId: item.id, quantity: item.quantity, state: "pending", changedAt: now,
  }))
  await tx.insert(orderItemFulfillments).values(groups)
  await tx.insert(orderItemEvents).values(groups.map(group => ({
    id: randomUUID(), createdAt: now, lineId: group.lineId, fulfillmentId: group.id,
    quantity: group.quantity, toState: group.state, actorRef: deviceRef, commandId,
  })))
  await recordActivity(tx, {
    actorKind: "guest", deviceRef, action, targetKind: "order",
    targetId: items[0].orderId, outcome: "success", commandId,
  })
}
