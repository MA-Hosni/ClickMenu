import "server-only"
import { randomUUID } from "node:crypto"
import { and, desc, eq, gt, isNotNull, lte, sql } from "drizzle-orm"
import { activityEvents, adminAuditEvents, adminCredentials, sessions } from "../../../db/schema"
import { withDatabaseTransaction, type DatabaseTransaction } from "../../../db/transaction"
import { ApiError } from "../../../lib/api-error"
import { readSessionToken, SESSION_TTL_MS, sha256 } from "./session"
import { hashAdminPassword, verifyPassword } from "./password-auth"
import { recordActivity } from "../operations/activity"
import { invalidateSessions } from "../../realtime/outbox"

export function activeSession(now: number, version: number) {
  return and(
    isNotNull(sessions.deviceId),
    eq(sessions.credentialVersion, version),
    gt(sessions.expiresAt, now),
    gt(sessions.createdAt, now - SESSION_TTL_MS),
    lte(sessions.createdAt, now)
  )
}

export async function lockCredential(tx: DatabaseTransaction, write: boolean) {
  const [row] = await tx
    .select({
      version: adminCredentials.credentialVersion,
      passwordHash: adminCredentials.passwordHash,
    })
    .from(adminCredentials)
    .where(eq(adminCredentials.id, 1))
    .for(write ? "update" : "share")
  if (!row) throw new ApiError("authentication_required", 401)
  return row
}

export async function authorizeStaff(tx: DatabaseTransaction, cookie: string | null, write = false) {
  const token = readSessionToken(cookie)
  if (!token) throw new ApiError("authentication_required", 401)
  const hash = await sha256(token)
  const credential = await lockCredential(tx, write)
  const [row] = await tx
    .select({
      deviceId: sessions.deviceId,
      expiresAt: sessions.expiresAt,
      createdAt: sessions.createdAt,
    })
    .from(sessions)
    .where(and(eq(sessions.tokenHash, hash), activeSession(Date.now(), credential.version)))
    .for("share")
  if (!row?.deviceId) throw new ApiError("authentication_required", 401)
  return {
    deviceId: row.deviceId,
    version: credential.version,
    expiresAt: Math.min(row.expiresAt, row.createdAt + SESSION_TTL_MS),
  }
}

export async function sessionChange(
  tx: DatabaseTransaction,
  deviceId: string | null,
  action: "login" | "logout" | "revoke-all" | "change-password",
  commandId = randomUUID()
) {
  const [row] = await tx
    .update(adminCredentials)
    .set({
      sessionRevision: sql`${adminCredentials.sessionRevision} + 1`,
    })
    .where(eq(adminCredentials.id, 1))
    .returning({ revision: adminCredentials.sessionRevision })
  await recordActivity(tx, {
    actorKind: "staff",
    deviceRef: deviceId,
    action,
    targetKind: "administrator",
    targetId: "1",
    outcome: "success",
    commandId,
  })
  await invalidateSessions(tx, row.revision)
}

export async function changeCredentials(cookie: string | null, current: string, replacement?: string) {
  return withDatabaseTransaction(async (tx) => {
    const staff = await authorizeStaff(tx, cookie, true)
    const [credential] = await tx
      .select({ hash: adminCredentials.passwordHash })
      .from(adminCredentials)
      .where(eq(adminCredentials.id, 1))
    if (!(await verifyPassword(current, credential.hash))) throw new ApiError("forbidden", 403)
    const passwordHash = replacement === undefined ? undefined : await hashAdminPassword(replacement)
    const now = Date.now()
    if (staff.expiresAt <= now) throw new ApiError("authentication_required", 401)
    const action = passwordHash ? "change-password" : "revoke-all"
    const id = randomUUID()
    await tx
      .update(adminCredentials)
      .set({
        credentialVersion: staff.version + 1,
        ...(passwordHash ? { passwordHash, passwordChangedAt: now } : {}),
      })
      .where(eq(adminCredentials.id, 1))
    await tx.delete(sessions)
    await tx.insert(adminAuditEvents).values({ id, action, actor: "staff", createdAt: now })
    await sessionChange(tx, staff.deviceId, action, id)
  })
}

export async function listSessions(cookie: string | null) {
  return withDatabaseTransaction(async (tx) => {
    const staff = await authorizeStaff(tx, cookie)
    const rows = await tx
      .select({
        deviceId: sessions.deviceId,
        deviceLabel: sessions.deviceLabel,
        createdAt: sessions.createdAt,
        expiresAt: sessions.expiresAt,
      })
      .from(sessions)
      .where(activeSession(Date.now(), staff.version))
      .orderBy(desc(sessions.createdAt))
      .limit(100)
    return rows.map((row) => ({
      ...row,
      current: row.deviceId === staff.deviceId,
      expiresAt: Math.min(row.expiresAt, row.createdAt + SESSION_TTL_MS),
    }))
  })
}

export async function listActivity(cookie: string | null, cursor: string | null) {
  return withDatabaseTransaction(async (tx) => {
    await authorizeStaff(tx, cookie)
    if (cursor && !/^\d{1,15}:[a-f0-9-]{36}$/.test(cursor)) throw new ApiError("invalid_request", 400)
    const [time, id] = cursor?.split(":") ?? []
    const a = activityEvents
    const rows = await tx
      .select({
        id: a.id,
        createdAt: a.createdAt,
        actorKind: a.actorKind,
        deviceRef: a.deviceRef,
        action: a.action,
        targetKind: a.targetKind,
        targetId: a.targetId,
        outcome: a.outcome,
        reason: a.reason,
        commandId: a.commandId,
      })
      .from(a)
      .where(cursor ? sql`(${a.createdAt}, ${a.id}) < (${time}::bigint, ${id})` : undefined)
      .orderBy(desc(a.createdAt), desc(a.id))
      .limit(51)
    return {
      events: rows.slice(0, 50),
      nextCursor: rows.length > 50 ? rows[49].createdAt + ":" + rows[49].id : null,
    }
  })
}
