import "server-only"
import { createHmac, timingSafeEqual } from "node:crypto"
import { eq } from "drizzle-orm"
import {
  dineInOrders,
  members,
  payments,
  tableVisits,
  visitMembers,
} from "../../db/schema"
import {
  withDatabaseTransaction,
  type DatabaseTransaction,
} from "../../db/transaction"
import { ApiError } from "../../lib/api-error"
import { authorizeStaff } from "../admin/auth/staff"
import { readSessionToken } from "../admin/auth/session"
import { runStaffCommand } from "../admin/operations/commands"
import { otpKey } from "../members/security"
import { invalidateStaff } from "../realtime/outbox"
import { isRestaurantTableId } from "../tables/table-operations"
import { associationEnabled, associationRequested, linkVisit } from "./visit-member"
import { lockSeat, stale } from "./ownership"

const identity = { fullName: members.fullName, phone: members.phone }
function masked(row: { fullName: string; phone: string }) {
  const digits = row.phone.replace(/\D/g, "")
  return {
    initials: row.fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => [...word][0] + "…")
      .join(" "),
    suffix: digits.length > 3 ? digits.slice(-3) : "",
  }
}

export async function reviewMember(tx: DatabaseTransaction, visitId: string) {
  const [row] = await tx
    .select(identity)
    .from(visitMembers)
    .innerJoin(members, eq(members.id, visitMembers.memberId))
    .where(eq(visitMembers.visitId, visitId))
  // Only an unlinked visit needs to distinguish lookup availability.
  if (row) return masked(row)
  return await associationEnabled(tx) ? null : false as const
}

function invalid(): never {
  throw new ApiError("invalid_request", 400)
}
function positive(n: unknown): n is string {
  return (
    typeof n === "string" &&
    /^[1-9]\d*$/.test(n) &&
    Number.isSafeInteger(Number(n))
  )
}

export async function cashierMember(
  cookie: string | null,
  key: string | null,
  body: unknown
) {
  if (!associationRequested()) throw new ApiError("not_found", 404)
  if (!body || typeof body !== "object") invalid()
  const {
    tableId,
    visitId,
    generation,
    expectedRevision,
    billRevision,
    code,
    match,
    confirmed,
  } = body as Record<string, unknown>
  if (
    typeof tableId !== "string" ||
    !isRestaurantTableId(tableId) ||
    typeof visitId !== "string" ||
    !isRestaurantTableId(visitId) ||
    !positive(generation) ||
    !positive(expectedRevision) ||
    !positive(billRevision) ||
    typeof code !== "string" ||
    !/^[a-zA-Z2-9 -]{8,24}$/.test(code)
  )
    invalid()
  const normalized = code.replace(/[ -]/g, "").toUpperCase()
  if (!/^[A-HJKMNP-Z2-9]{8}$/.test(normalized)) invalid()
  const scope = [
    tableId,
    visitId,
    generation,
    expectedRevision,
    billRevision,
    normalized,
  ]
  const lookup =
    confirmed === undefined &&
    match === undefined &&
    Object.keys(body).length === 6
  if (
    !lookup &&
    (confirmed !== true ||
      typeof match !== "string" ||
      !/^\d{13}\.[a-f0-9]{64}$/.test(match) ||
      Object.keys(body).length !== 8)
  )
    invalid()

  const candidate = async (tx: DatabaseTransaction) => {
    if (!await associationEnabled(tx)) throw new ApiError("not_found",404)
    const { table, active } = await lockSeat(tx, { tableId })
    if (
      !active ||
      active.visit.id !== visitId ||
      String(table.generation) !== generation ||
      String(active.visit.revision) !== expectedRevision ||
      String(active.visit.billRevision) !== billRevision
    )
      stale()
    const tickets = await tx
      .select({ id: dineInOrders.id })
      .from(dineInOrders)
      .where(eq(dineInOrders.visitId, visitId))
      .orderBy(dineInOrders.id)
      .for("update")
    if (
      !tickets.length ||
      (
        await tx
          .select({ id: payments.id })
          .from(payments)
          .where(eq(payments.visitId, visitId))
      ).length ||
      (
        await tx
          .select({ id: visitMembers.visitId })
          .from(visitMembers)
          .where(eq(visitMembers.visitId, visitId))
      ).length
    )
      stale()
    const [row] = await tx
      .select({ ...identity, id: members.id, revision: members.revision })
      .from(members)
      .where(eq(members.code, normalized))
      .for("share")
    await authorizeStaff(tx, cookie)
    if (!row) throw new ApiError("not_found", 404)
    const sign = (expires: number) =>
      createHmac("sha256", otpKey(process.env.MEMBER_OTP_KEY))
        .update(
          JSON.stringify([
            "visit-match-v1",
            readSessionToken(cookie),
            scope,
            row.id,
            row.revision,
            expires,
          ])
        )
        .digest("hex")
    return { row, sign, visit: active.visit }
  }
  if (lookup)
    return withDatabaseTransaction(async (tx) => {
      await authorizeStaff(tx, cookie)
      const { row, sign } = await candidate(tx)
      const expires = Date.now() + 120000
      return { ...masked(row), match: expires + "." + sign(expires) }
    })
  if (typeof match !== "string") invalid()
  return runStaffCommand({
    cookie,
    key,
    operation: "staff.link_member",
    targetKind: "visit",
    canonical: [...scope, match],
    async authorize() {},
    async execute(tx, commandId) {
      const { row, sign, visit } = await candidate(tx)
      const [time, signature] = match.split(".")
      if (
        Date.now() >= Number(time) ||
        !timingSafeEqual(
          Buffer.from(signature),
          Buffer.from(sign(Number(time)))
        )
      )
        stale()
      await linkVisit(tx, visitId, row.id, { source: "cashier", commandId })
      const revision = visit.revision + 1
      await tx
        .update(tableVisits)
        .set({
          revision,
          billRevision: visit.billRevision + 1,
          lastActivityAt: Date.now(),
        })
        .where(eq(tableVisits.id, visitId))
      await invalidateStaff(tx, visitId, revision)
      return { resourceId: visitId, revision, status: 200 }
    },
  })
}
