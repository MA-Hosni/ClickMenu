import "server-only"
import { createHash } from "node:crypto"
import { eq } from "drizzle-orm"
import { members, memberSessions, visitMembers } from "../../db/schema"
import type { DatabaseTransaction } from "../../db/transaction"
import {
  memberToken,
  sessionActive,
  sessionDigest,
  validSessionToken,
} from "../members/security"
import { stale, type CheckoutProof } from "./ownership"

// M03 has no live activation. Only disposable, loopback PostgreSQL fixtures opt in.
export function associationEnabled() {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.CLICKMENU_TEST_ASSOCIATION === "1" &&
    process.env.DATABASE_DRIVER === "postgres" &&
    new URL(process.env.DATABASE_URL!).hostname === "127.0.0.1"
  )
}

async function currentAccount(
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
  if (lock) {
    const id = session.memberId
    await tx
      .select({ id: members.id })
      .from(members)
      .where(eq(members.id, id))
      .for("update")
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
  return { account, memberId: session.memberId }
}

export async function checkoutAccount(
  tx: DatabaseTransaction,
  proof: CheckoutProof
) {
  if (associationEnabled())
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
  if (!associationEnabled()) stale()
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

export async function associateOrder(
  tx: DatabaseTransaction,
  proof: CheckoutProof,
  visitId: string,
  orderId: string
) {
  if (!associationEnabled()) {
    if (proof.account) stale()
    return
  }
  const current = await currentAccount(tx, proof, true)
  if (proof.account !== current?.account) stale()
  if (current)
    await linkVisit(tx, visitId, current.memberId, {
      source: "automatic",
      orderId,
    })
}
