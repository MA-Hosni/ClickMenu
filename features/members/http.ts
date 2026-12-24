import "server-only"
import { setTimeout as delay } from "node:timers/promises"
import { eq } from "drizzle-orm"
import { getDb } from "../../db"
import { members } from "../../db/schema"
import { ApiError, assertSameOrigin, jsonResponse, readBoundedJson, requestIsSecure, requireSecureTransport } from "../../lib/api-security"
import { enforceLimit } from "../../lib/rate-limit"
import { clientIp, postgresRateLimitStore } from "../../lib/rate-limit-store"
import { background, deliverOtp, welcome } from "../communications/member-mail"
import { mailConfig } from "../communications/smtp"
import { createMemberAuth, type MemberSession, validHandle } from "./auth"
import type { ClubError, ClubResponses } from "./contracts"
import { MemberInputError } from "./identity"

type Action = keyof ClubResponses
type Schedule = (work: () => Promise<void>) => void
const cookieName = (secure: boolean) => secure ? "__Host-cm-member" : "cm-member"

export function memberCookie(secure: boolean, session?: MemberSession) {
  const lifetime = session ? "Expires=" + new Date(session.expiresAt).toUTCString() : "Max-Age=0"
  return cookieName(secure) + "=" + (session?.token ?? "") +
    "; Path=/; HttpOnly; SameSite=Lax; " + lifetime + (secure ? "; Secure" : "")
}

function token(request: Request, secure: boolean) {
  const prefix = cookieName(secure) + "="
  const matches = request.headers.get("cookie")?.split(";").map(s => s.trim()).filter(s => s.startsWith(prefix))
  return matches?.length === 1 ? matches[0].slice(prefix.length) : null
}

function reply(body: ClubResponses[Action] | ClubError, status = 200, headers: Record<string, string> = {}) {
  return jsonResponse(body, status, { "Cache-Control": "private, no-store", ...headers })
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
        if (!validHandle(bearer)) return reply({ member: null })
        const ip = clientIp(request)
        await enforceLimit(postgresRateLimitStore(), "clubSession", ip)
        const id = await auth.session(bearer)
        if (!id) return reply({ member: null })
        const [member] = await getDb().select({
          fullName: members.fullName, email: members.email, phone: members.phone,
          birthday: members.birthday, language: members.language, code: members.code, createdAt: members.createdAt,
        }).from(members).where(eq(members.id, id))
        return reply({ member: member ?? null })
      }

      assertSameOrigin(request)
      if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
        return reply({ error: "media_type" }, 415)
      const ip = clientIp(request)
      if (action !== "logout") await enforceLimit(postgresRateLimitStore(), "clubIngress", ip)
      const body = await readBoundedJson(request, 4096)
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new MemberInputError("request")
      if (action === "logout") {
        if (Object.keys(body).length) throw new MemberInputError("request")
        const bearer = token(request, secure)
        if (validHandle(bearer)) {
          await enforceLimit(postgresRateLimitStore(), "clubLogout", ip)
          await auth.revoke(bearer)
        }
        return reply({ authenticated: false }, 200, { "Set-Cookie": memberCookie(secure) })
      }
      const { purpose, ...input } = body as Record<string, unknown>
      if (purpose !== "register" && purpose !== "login") throw new MemberInputError("request")
      if (action === "challenge") {
        // Preflight for every identity, even missing accounts. Never await SMTP here.
        mailConfig()
        const start = performance.now()
        const challengeId = await auth.request(purpose, input, ip, deliverOtp)
        await delay(Math.max(0, 250 - (performance.now() - start)))
        return reply({ challengeId }, 202)
      }
      if (Object.keys(input).some(k => k !== "code" && k !== "challengeId")) throw new MemberInputError("request")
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
