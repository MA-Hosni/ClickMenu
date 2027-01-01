import { offerSteps, reactivationStep } from "../loyalty/read-public-program"
import "server-only"
import { setTimeout as delay } from "node:timers/promises"
import { eq, sql } from "drizzle-orm"
import { getDb } from "../../db"
import { members } from "../../db/schema"
import { ApiError, assertSameOrigin, jsonResponse, readBoundedJson, requestIsSecure, requireSecureTransport } from "../../lib/api-security"
import { enforceLimit } from "../../lib/rate-limit"
import { clientIp, postgresRateLimitStore } from "../../lib/rate-limit-store"
import { background, deliverOtp, welcome } from "../communications/member-mail"
import { mailConfig } from "../communications/smtp"
import { createMemberAuth, type MemberSession } from "./auth"
import { generation, OTP_LIFETIME, RESEND_DELAY, sessionGeneration, validSessionToken } from "./security"
import type { ClubError, ClubResponses, Progress } from "./contracts"
import { MemberInputError } from "./identity"

type Action = keyof ClubResponses
type Schedule = (work: () => Promise<void>) => void
import { cookieName, memberToken } from "./security"

export function memberCookie(secure: boolean, session: MemberSession) {
  const lifetime = "Expires=" + new Date(session.expiresAt).toUTCString()
  return cookieName(secure) + "=" + session.token +
    "; Path=/; HttpOnly; SameSite=Lax; " + lifetime + (secure ? "; Secure" : "")
}

function token(request: Request, secure: boolean) {
  return memberToken(request.headers.get("cookie"), secure)
}

function reply(body: ClubResponses[Action] | ClubError, status = 200, headers: Record<string, string> = {}) {
  return jsonResponse(body, status, { "Cache-Control": "private, no-store", ...headers })
}

function anonymous(inactive: string) {
  return reply({ member: null }, 200, { "X-Club-Inactive": inactive })
}

const errors: Record<number, ClubError["error"]> = {
  400: "invalid_input", 403: "forbidden", 413: "too_large", 415: "media_type", 429: "rate_limited",
}

export function clubHandler(action: Action, schedule: Schedule) {
  const method = action === "session" ? "GET" : "POST"
  const auth = createMemberAuth({ defer: work => schedule(background(work)) })
  return async (request: Request): Promise<Response> => {
    if (request.method !== method) return reply({ error: "method" }, 405, { Allow: method })
    try {
      requireSecureTransport(request)
      const secure = requestIsSecure(request)
      if (action === "session") {
        const bearer = token(request, secure)
        if (!validSessionToken(bearer)) return anonymous("none")
        const ip = clientIp(request)
        await enforceLimit(postgresRateLimitStore(), "clubSession", ip)
        const active = await auth.activeSession(bearer)
        // M01-B returns an indistinguishable anonymous body for tagged cookies.
        // Only a reader that checked this exact generation can reconcile its logout.
        if (!active) return anonymous(sessionGeneration(bearer))
        const [member] = await getDb().select({
          fullName: members.fullName, email: members.email, phone: members.phone,
          birthday: members.birthday, language: members.language, code: members.code, createdAt: members.createdAt,
          progress: sql<{
            brand:Progress["brand"]; presentation:Progress["presentation"]; rank:number; bps:number; spend:string; points:number|null; upcoming:Progress["upcoming"]; next:string|null; stamps:Progress["stamps"]
            reactivation: Progress["reactivation"]
          } | null>`(SELECT to_jsonb(progression) FROM (SELECT t.rank,rate.bps,t.archived,a.brand,t.presentation,
          club_points(${active.memberId}) AS points,
          (SELECT (${offerSteps(active.memberId)})->0 FROM points_programs
            WHERE revision=(select max(revision) from points_programs) AND active) AS upcoming,
          (${reactivationStep(active.memberId)}) AS reactivation,
          CASE WHEN p.goal IS NOT NULL AND (p.reward IS NULL OR stamp_offer(${active.memberId},c.seq,p.reward)) THEN jsonb_build_object(
            'count',c.credits,'goal',p.goal,'deficit',c.deficit, 'minimum',p.minimum,'daily',p.daily,
            'kind',prize.kind,'value',coalesce(prize.value,0),'maximum',coalesce(prize.maximum,0),'names',target.name,
            'days',prize.days,'redemption',coalesce(prize.minimum,0),'extras',prize.extras) END AS stamps,
          (SELECT coalesce(sum(spend),0)::text FROM loyalty_entries WHERE member_id=${active.memberId}) AS spend,
          (SELECT min(threshold)::text FROM tier_versions WHERE policy=t.policy AND NOT archived AND rank>t.rank) AS next
          FROM club_settings a JOIN tier_versions t ON t.policy=a.policy AND t.rank=member_rank(${active.memberId})
          JOIN tier_versions rate ON rate.id=level_rate(${active.memberId},t.id)
          CROSS JOIN LATERAL open_card(${active.memberId},a.policy) c
          JOIN loyalty_policies p ON p.id=c.terms
          LEFT JOIN reward_versions prize ON prize.id=p.reward
          LEFT JOIN reward_targets target ON target.reward=prize.id WHERE a.id=1) progression)` }).from(members).where(eq(members.id,active.memberId))
        const serverTime = Date.now()
        if (!member || serverTime >= active.expiresAt) return anonymous(sessionGeneration(bearer))
        const { progress, ...profile } = member
        let available: Progress | undefined
        if (progress) {
          const spend = Number(progress.spend), next = progress.next === null ? null : Number(progress.next)
          if ((progress.points!==null&&!Number.isSafeInteger(progress.points)) || !Number.isSafeInteger(spend) || (next !== null && !Number.isSafeInteger(next))) throw new RangeError()
          available = { ...progress, points:progress.points ?? undefined, spend, next, brand:progress.brand??undefined,presentation:progress.presentation??undefined }
        }
        return reply({
          member: { ...profile, progress: available },
          generation: sessionGeneration(bearer), expiresAt: active.expiresAt, serverTime,
        })
      }

      assertSameOrigin(request)
      if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
        return reply({ error: "media_type" }, 415)
      const ip = clientIp(request)
      if (action !== "logout") await enforceLimit(postgresRateLimitStore(), "clubIngress", ip)
      const body = await readBoundedJson(request, 4096)
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new MemberInputError("request")
      if (action === "logout") {
        if (Object.keys(body).some(key => key !== "generation")) throw new MemberInputError("request")
        const bearer = token(request, secure)
        if (validSessionToken(bearer)) {
          await enforceLimit(postgresRateLimitStore(), "clubLogout", ip)
          if (("generation" in body ? body.generation : undefined) !== sessionGeneration(bearer))
            return reply({ error: "session_changed" }, 409)
          await auth.revoke(bearer)
        }
        // A delayed deletion would erase a successor cookie. Revocation is final.
        return reply({ authenticated: false })
      }
      const { purpose, ...input } = body as Record<string, unknown>
      if (purpose !== "register" && purpose !== "login") throw new MemberInputError("request")
      if (action === "challenge") {
        // Preflight for every identity, even missing accounts. Never await SMTP here.
        mailConfig()
        const start = performance.now()
        const challengeId = await auth.request(purpose, input, ip, deliverOtp)
        await delay(Math.max(0, 250 - (performance.now() - start)))
        return reply({ challengeId, generation: generation(challengeId), lifetimeMs: OTP_LIFETIME, resendMs: RESEND_DELAY }, 202)
      }
      if (Object.keys(input).some(k => k !== "code" && k !== "challengeId")) throw new MemberInputError("request")
      if (await auth.session(token(request, secure))) return reply({ error: "session_changed" }, 409)
      const session = await auth.verify(purpose, input.challengeId, input.code, ip)
      if (!session) return reply({ error: "invalid_code" }, 401)
      if (purpose === "register") {
        // A failed wake-up must not lose a committed session. The queued event
        // remains available to the protected maintenance pass.
        const { memberId } = session
        try { schedule(background(() => welcome(memberId))) }
        catch { console.error("Membership welcome scheduling unavailable.") }
      }
      return reply({ authenticated: true }, 200, { "Set-Cookie": memberCookie(secure, session) })
    } catch (error) {
      if (error instanceof MemberInputError) return reply({ error: "invalid_input", field: error.field }, 400)
      if (error instanceof ApiError && errors[error.status]) {
        const headers: Record<string, string> = {}
        if (error.status === 429) headers["Retry-After"] = String(Math.max(1, error.retryAfterSeconds ?? 1))
        return reply({ error: errors[error.status] }, error.status, headers)
      }
      return reply({ error: "unavailable" }, 503)
    }
  }
}
