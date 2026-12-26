import "server-only"
import { randomUUID } from "node:crypto"
import { and, eq, isNull, sql } from "drizzle-orm"
import { mailJobs, memberChallenges as challenges, members, memberSessions as sessions, restaurantSettings } from "../../db/schema"
import { withDatabaseTransaction, type DatabaseTransaction } from "../../db/transaction"
import { loginIdentity, MemberInputError, registration, type Profile } from "./identity"
import { allocateOtp, charge, reserveSend, subject } from "./limits"
import {
  bearer, challengeActive, matchesOtp, MAX_ATTEMPTS, memberCode, otp, otpDigest, otpKey,
  OTP_LIFETIME, sessionActive, sessionDigest, SESSION_LIFETIME, generation, validSessionToken,
} from "./security"

type Challenge = typeof challenges.$inferSelect
type Purpose = Challenge["purpose"]
type Options = {
  transaction?: typeof withDatabaseTransaction
  now?: () => number
  secret?: string
  generateCode?: () => string
  defer?: (work: () => Promise<void>) => void
}

// Finish asynchronous preparation first. The returned function must submit
// immediately, without another queue, delay or retry. Never log the message.
export type DeliverOtp = (message: {
  challengeId: string
  purpose: Purpose
  email: string
  language: Profile["language"]
}) => Promise<(code: string) => Promise<"sent" | "failed">>

export type MemberSession = { memberId: string; token: string; expiresAt: number }

const validHandle = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value)

function cleared(state: Exclude<Challenge["state"], "open">, closedAt: number) {
  return { state, closedAt, codeDigest: null, email: null, emailKey: null, fullName: null, phone: null, birthday: null }
}

async function findMember(tx: DatabaseTransaction, emailKey: string) {
  const [member] = await tx.select({ id: members.id, language: members.language, email: members.email })
    .from(members).where(eq(members.emailKey, emailKey))
  return member
}

async function verifiedIdentity(tx: DatabaseTransaction, row: Challenge, now: number, generate: () => string) {
  if (!row.emailKey || !row.email) throw new Error("invalid_challenge")
  const existing = await findMember(tx, row.emailKey)
  if (existing) return existing.id
  if (row.purpose !== "register" || !row.fullName || !row.phone || !row.birthday)
    throw new Error("invalid_challenge")

  const id = randomUUID()
  for (let attempt = 0; attempt < 5; attempt++) {
    // A conflict must not abort the transaction or write over an existing profile.
    const [created] = await tx.insert(members).values({
      id, email: row.email, emailKey: row.emailKey, fullName: row.fullName,
      phone: row.phone, birthday: row.birthday, language: row.language,
      createdAt: now, updatedAt: now, code: generate(),
    }).onConflictDoNothing().returning({ id: members.id })
    if (created) {
      await tx.insert(mailJobs).values({
        id: randomUUID(), purpose: "welcome", memberId: id, language: row.language,
        createdAt: now, updatedAt: now, attempts: 0, status: "queued",
      })
      return id
    }
    const winner = await findMember(tx, row.emailKey)
    if (winner) return winner.id
  }
  throw new Error("member_code_unavailable")
}

export function createMemberAuth(options: Options = {}) {
  const clock = options.now ?? Date.now
  const transaction = options.transaction ?? withDatabaseTransaction
  const key = () => otpKey(options.secret ?? process.env.MEMBER_OTP_KEY)

  async function run<T>(work: (tx: DatabaseTransaction) => Promise<T>) {
    try {
      return await transaction(work)
    } catch {
      // Drizzle errors can include SQL parameters. Never propagate them.
      throw new Error("member_auth_unavailable")
    }
  }

  async function request(purpose: Purpose, input: unknown, trustedIp: string, deliver: DeliverOtp): Promise<string> {
    if (purpose !== "register" && purpose !== "login") throw new MemberInputError("request")
    const secret = key()
    const id = bearer()
    const delivery = await run(async tx => {
      if (!await charge(tx, "requestIp", subject(secret, trustedIp), clock())) return null
      let identity: Profile | ReturnType<typeof loginIdentity>
      try {
        if (purpose === "register") {
          const [settings] = await tx.select({ timezone: restaurantSettings.timezone }).from(restaurantSettings)
          const today = new Intl.DateTimeFormat("sv-SE", { timeZone: settings?.timezone ?? "Africa/Tunis" }).format(clock())
          identity = registration(input, today)
        } else {
          identity = loginIdentity(input)
        }
      } catch (error) {
        // Keep the IP charge and avoid discarding a pooled connection on bad input.
        if (error instanceof MemberInputError) return error
        throw error
      }
      const pending = "fullName" in identity ? identity : undefined
      const { emailKey } = identity
      if (!await reserveSend(tx, subject(secret, emailKey), clock)) return null
      const member = await findMember(tx, emailKey)
      const language = member?.language ?? pending?.language
      if (!language || !await allocateOtp(tx, purpose, clock)) return null
      const now = clock()
      await tx.update(challenges).set(cleared("superseded", now)).where(and(
        eq(challenges.emailKey, emailKey), eq(challenges.purpose, purpose), eq(challenges.state, "open"),
      ))
      const code = otp()
      const jobId = randomUUID()
      const email = member?.email ?? identity.email
      await tx.insert(challenges).values({
        id, purpose, email, emailKey, language, createdAt: now, expiresAt: now + OTP_LIFETIME,
        codeDigest: otpDigest(secret, id, purpose, emailKey, code),
        fullName: pending?.fullName, phone: pending?.phone, birthday: pending?.birthday,
      })
      await tx.insert(mailJobs).values({
        id: jobId, challengeId: id, memberId: member?.id, purpose, language,
        createdAt: now, updatedAt: now, status: "sending", attempts: 1,
      })
      return { jobId, code, message: { challengeId: id, email, language, purpose } }
    })
    if (delivery instanceof MemberInputError) throw delivery
    // Opaque handles have identical shape for a missing login and throttled send.
    if (!delivery) return id
    const work = () => dispatch(delivery, deliver)
    if (options.defer) options.defer(work)
    else await work()
    return id
  }

  async function dispatch(delivery: {
    jobId: string; code: string; message: Parameters<DeliverOtp>[0]
  }, deliver: DeliverOtp) {
    const { challengeId: id, purpose } = delivery.message
    const sending = and(eq(mailJobs.id, delivery.jobId), eq(mailJobs.challengeId, id),
      eq(mailJobs.purpose, purpose), eq(mailJobs.attempts, 1), eq(mailJobs.status, "sending"))
    let submit: Awaited<ReturnType<DeliverOtp>> | undefined
    try {
      submit = await deliver(delivery.message)
    } catch {
      // Record preparation failure without transport diagnostics.
    }

    const current = await run(async tx => {
      const [row] = await tx.select({
        state: challenges.state, attempts: challenges.attempts,
        createdAt: challenges.createdAt, expiresAt: challenges.expiresAt,
      }).from(challenges).innerJoin(mailJobs, eq(mailJobs.challengeId, challenges.id))
        .where(and(eq(challenges.id, id), eq(challenges.purpose, purpose), sending))
      return row
    })
    // The read transaction has released its connection. Check time again here.
    const eligible = current && challengeActive(current, clock())
    let sent = false
    if (eligible && submit) {
      try {
        sent = await submit(delivery.code) === "sent"
      } catch {
        // Never propagate provider errors or retry a possibly accepted code.
      }
    }
    await run(async tx => {
      // Keep the challenge-before-mail lock order used by verify and cleanup.
      const [row] = await tx.select({ state: challenges.state, expiresAt: challenges.expiresAt })
        .from(challenges).where(eq(challenges.id, id)).for("update")
      const now = clock()
      const [finished] = await tx.update(mailJobs).set({
        updatedAt: now, status: sent ? "sent" : "failed",
        failure: sent ? null : eligible ? "delivery" : "interrupted",
      }).where(sending).returning({ id: mailJobs.id })
      if (finished && !sent && row.state === "open") {
        await tx.update(challenges).set(cleared(now >= row.expiresAt ? "expired" : "failed", now))
          .where(eq(challenges.id, id))
      }
    })
  }

  async function verify(purpose: Purpose, id: unknown, digits: unknown, trustedIp: string): Promise<MemberSession | null> {
    if (!validHandle(id) || typeof digits !== "string" || !/^[0-9]{6}$/.test(digits)) return null
    const secret = key()
    return run(async tx => {
      if (!await charge(tx, "verifyIp", subject(secret, trustedIp), clock())) return null
      const [row] = await tx.select().from(challenges).where(eq(challenges.id, id)).for("update")
      if (!row || row.purpose !== purpose || !row.emailKey || !row.codeDigest) return null
      const allowed = await charge(tx, "checks", subject(secret, row.emailKey), clock())
      const now = clock()
      if (!challengeActive(row, now)) {
        if (now >= row.expiresAt)
          await tx.update(challenges).set(cleared("expired", now)).where(eq(challenges.id, id))
        return null
      }
      if (!allowed) return null
      if (!matchesOtp(row.codeDigest, otpDigest(secret, id, purpose, row.emailKey, digits))) {
        const attempts = row.attempts + 1
        await tx.update(challenges).set({
          attempts, ...(attempts >= MAX_ATTEMPTS ? cleared("failed", now) : {}),
        }).where(eq(challenges.id, id))
        // Denial is a normal committed result, including the final failed attempt.
        return null
      }

      const memberId = await verifiedIdentity(tx, row, now, options.generateCode ?? memberCode)
      await tx.update(challenges).set(cleared("consumed", now)).where(eq(challenges.id, id))
      await tx.update(mailJobs).set({ memberId }).where(eq(mailJobs.challengeId, id))
      const token = bearer() + "." + generation(id)
      const expiresAt = now + SESSION_LIFETIME
      await tx.insert(sessions).values({ tokenDigest: sessionDigest(token), memberId, createdAt: now, expiresAt })
      return { memberId, token, expiresAt }
    })
  }

  async function activeSession(token: unknown) {
    if (!validSessionToken(token)) return null
    return run(async tx => {
      const [row] = await tx.select().from(sessions).where(eq(sessions.tokenDigest, sessionDigest(token)))
      return row && sessionActive(row, clock()) ? { memberId: row.memberId, expiresAt: row.expiresAt } : null
    })
  }

  async function session(token: unknown) {
    return (await activeSession(token))?.memberId ?? null
  }

  async function revoke(token: unknown) {
    if (!validSessionToken(token)) return
    await run(async tx => {
      await tx.update(sessions).set({ revokedAt: clock() }).where(and(
        eq(sessions.tokenDigest, sessionDigest(token)), isNull(sessions.revokedAt),
      ))
    })
  }

  async function cleanup() {
    await run(async tx => {
      const now = clock()
      await tx.update(challenges).set(cleared("expired", now)).where(sql`id IN
        (SELECT id FROM member_challenges WHERE state='open' AND expires_at <= ${now}
         ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED)`)
      await tx.execute(sql`DELETE FROM member_sessions WHERE token_digest IN
        (SELECT token_digest FROM member_sessions WHERE expires_at <= ${now}
         ORDER BY expires_at LIMIT 100 FOR UPDATE SKIP LOCKED)`)
      await tx.execute(sql`UPDATE mail_jobs SET status='failed', failure='interrupted', lease=null, updated_at=${now}
        WHERE id IN (SELECT id FROM mail_jobs WHERE status='sending' AND updated_at <= ${now - OTP_LIFETIME}
          ORDER BY updated_at LIMIT 100 FOR UPDATE SKIP LOCKED)`)
    })
  }

  return { request, verify, session, activeSession, revoke, cleanup }
}
