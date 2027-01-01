import "server-only"
import { createHash } from "node:crypto"
import { eq, sql } from "drizzle-orm"
import { members, memberSessions, visitMembers } from "../../db/schema"
import type { DatabaseTransaction } from "../../db/transaction"
import {
  SESSION_LIFETIME,
  memberToken,
  sessionActive,
  sessionDigest,
  validSessionToken,
} from "../members/security"
import { stale, type CheckoutProof } from "./ownership"

// Both opt-in paths require an installed membership and tier foundation.
export function associationRequested() {
  if (process.env.CLICKMENU_ASSOCIATION_ENABLED === "1") return true
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.CLICKMENU_TEST_ASSOCIATION === "1" &&
    process.env.DATABASE_DRIVER === "postgres" &&
    new URL(process.env.DATABASE_URL!).hostname === "127.0.0.1"
  )
}

export async function associationEnabled(tx: DatabaseTransaction) {
  if (!associationRequested()) return false
  const { rows } = await tx.execute<{id:string}>(sql`SELECT p.id FROM club_settings c
    JOIN loyalty_policies p ON p.id=c.policy JOIN tier_versions t ON t.policy=p.id
    WHERE c.id=1 AND t.rank IN (0,1,2) GROUP BY p.id HAVING count(*)=3`)
  return rows.length === 1
}

export async function currentAccount(
  tx: DatabaseTransaction,
  proof: CheckoutProof,
  lock: boolean
) {
  const token = memberToken(proof.cookie, proof.secure)
  if (!validSessionToken(token)) return
  const digest = sessionDigest(token)
  const read = () =>
    tx
      .select()
      .from(memberSessions)
      .where(eq(memberSessions.tokenDigest, digest))
  let [session] = await read()
  if (!session || !sessionActive(session, Date.now())) return
  let fullName: string | undefined
  if (lock) {
    const id = session.memberId
    const [member] = await tx
      .select({ fullName: members.fullName })
      .from(members)
      .where(eq(members.id, id))
      .for("update")
    if (!member) stale()
    fullName = member.fullName
    ;[session] = await read().for("share")
    if (
      !session ||
      session.memberId !== id ||
      !sessionActive(session, Date.now())
    )
      return
  }
  const account = createHash("sha256")
    .update(JSON.stringify(["checkout", proof.claim, digest]))
    .digest("hex")
  return { account, memberId: session.memberId, fullName, expiresAt: Math.min(session.expiresAt, session.createdAt + SESSION_LIFETIME) }
}

export async function checkoutAccount(
  tx: DatabaseTransaction,
  proof: CheckoutProof
) {
  if (await associationEnabled(tx))
    return (await currentAccount(tx, proof, false))?.account
}

// Both callers hold the physical seat and open visit until commit.
export async function linkVisit(
  tx: DatabaseTransaction,
  visitId: string,
  memberId: string,
  origin:
    | { source: "automatic"; orderId: string }
    | { source: "cashier"; commandId: string }
) {
  if (!await associationEnabled(tx)) stale()
  const [inserted] = await tx
    .insert(visitMembers)
    .values({
      visitId,
      memberId,
      linkedAt: Date.now(),
      ...origin,
    })
    .onConflictDoNothing({ target: visitMembers.visitId })
    .returning({ id: visitMembers.visitId })
  if (!inserted && origin.source === "cashier") stale()
}

export async function orderingMember(
  tx: DatabaseTransaction,
  proof: CheckoutProof
) {
  if (!await associationEnabled(tx)) {
    if (proof.account) stale()
    return
  }
  const current = await currentAccount(tx, proof, true)
  if (proof.account !== current?.account) stale()
  return current
}
