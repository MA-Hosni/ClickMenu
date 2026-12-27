import "server-only"
import { and, eq } from "drizzle-orm"
import { setTimeout as delay } from "node:timers/promises"
import { mailJobs, members } from "../../db/schema"
import { withDatabaseTransaction } from "../../db/transaction"
import { readPublicRestaurantName } from "../catalog/catalog-store"
import { createMemberAuth, type DeliverOtp } from "../members/auth"
import { emailIdentity } from "../members/identity"
import { charge } from "../members/limits"
import { OTP_LIFETIME } from "../members/security"
import { sender } from "./smtp"
import { template } from "./templates"
import {block} from "./budget"
import {clubLink} from "./campaign"
import {clubSettings} from "../../db/schema"

export const deliverOtp: DeliverOtp = async ({ email, language, purpose }) => {
  const send = sender()
  const render = template(purpose, language, await readPublicRestaurantName())
  return async code => {
    const outcome=await send(email,render(code))
    if(outcome==="blocked")await withDatabaseTransaction(block)
    return outcome==="sent"?"sent":"failed"
  }
}

// Claim one committed event. Only this invocation can retry an explicit 4xx.
// Cleanup quarantines abandoned attempts instead of resending uncertain mail.
export async function welcome(memberId?: string) {
  const send = sender()
  const brand = await readPublicRestaurantName()
  const job = await withDatabaseTransaction(async tx => {
    const [row] = await tx.select({
      id: mailJobs.id, email: members.email, name: members.fullName, language: mailJobs.language,
    }).from(mailJobs).innerJoin(members, eq(mailJobs.memberId, members.id))
      .where(and(eq(mailJobs.purpose, "welcome"), eq(mailJobs.status, "queued"),
        memberId ? eq(mailJobs.memberId, memberId) : undefined))
      .orderBy(mailJobs.createdAt, mailJobs.id).limit(1).for("update", { of: mailJobs, skipLocked: true })
    if (!row) return
    const email = emailIdentity(row.email).email
    const [club]=await tx.select({brand:clubSettings.brand}).from(clubSettings).limit(1)
    const letter = template("welcome", row.language, club?.brand||brand, row.name,clubLink(process.env.SITE_URL))()
    const claimedAt = Date.now()
    if (!await charge(tx, "welcome", "smtp", claimedAt)) return
    await tx.update(mailJobs).set({ status: "sending", attempts: 1, updatedAt: claimedAt })
      .where(eq(mailJobs.id, row.id))
    return { id: row.id, email, letter, claimedAt }
  })
  if (!job) return false
  // The same abandonment deadline as cleanup, including a stalled commit.
  let claimedAt = job.claimedAt
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (Date.now() >= claimedAt + OTP_LIFETIME) break
    const result = await send(job.email, job.letter)
    const retry = result === "transient" && attempt === 1
    if(result==="blocked")await withDatabaseTransaction(block)
    if (retry) await delay(1000)
    claimedAt = Date.now()
    const [updated] = await withDatabaseTransaction(tx => tx.update(mailJobs).set({
      updatedAt: claimedAt, attempts: retry ? attempt + 1 : attempt,
      status: retry ? "sending" : result === "sent" ? "sent" : "failed",
      failure: retry || result === "sent" ? null : result === "uncertain" ? "interrupted" : "delivery",
    }).where(and(eq(mailJobs.id, job.id), eq(mailJobs.status, "sending"), eq(mailJobs.attempts, attempt)))
      .returning({ id: mailJobs.id }))
    if (!updated || !retry) break
    if(!await withDatabaseTransaction(tx=>charge(tx,"welcome","smtp",Date.now()))) {
      await withDatabaseTransaction(tx=>tx.update(mailJobs).set({status:"failed",failure:"delivery",attempts:1})
        .where(and(eq(mailJobs.id,job.id),eq(mailJobs.status,"sending"),eq(mailJobs.attempts,2))))
      break
    }
  }
  return true
}

export async function maintainMembership() {
  await createMemberAuth().cleanup()
  for (let i = 0; i < 5; i++) if (!await welcome()) break
}

// Background failure must never serialize driver or provider details.
export function background(work: () => Promise<unknown>) {
  return async () => {
    try { await work() } catch { console.error("Membership background operation unavailable.") }
  }
}
