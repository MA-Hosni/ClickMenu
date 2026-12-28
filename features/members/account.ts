import "server-only"
import { and, eq, sql } from "drizzle-orm"
import { members } from "../../db/schema"
import { withDatabaseTransaction } from "../../db/transaction"
import {
  ApiError,
  assertSameOrigin,
  jsonResponse,
  readBoundedJson,
  requestIsSecure,
  requireSecureTransport,
} from "../../lib/api-security"
import { enforceLimit } from "../../lib/rate-limit"
import { clientIp, postgresRateLimitStore } from "../../lib/rate-limit-store"
import { currentAccount } from "../orders/visit-member"
import type { Account, Purchase } from "./contracts"
import { contact, MemberInputError } from "./identity"
import { memberToken, sessionGeneration, validSessionToken } from "./security"

function reply(data: Account | null, status: number, retry?: number) {
  return jsonResponse(data, status, {
    "Cache-Control": "private, no-store",
    ...(status === 429 ? { "Retry-After": String(retry ?? 1) } : {}),
  })
}

export async function account(request: Request) {
  try {
    requireSecureTransport(request)
    assertSameOrigin(request)
    const secure = requestIsSecure(request)
    const cookie = request.headers.get("cookie") ?? ""
    const token = memberToken(cookie, secure)
    if (!validSessionToken(token)) return reply(null, 401)
    await enforceLimit(
      postgresRateLimitStore(),
      "clubIngress",
      clientIp(request)
    )
    const input = await readBoundedJson(request, 4096)
    if (!input || typeof input !== "object" || Array.isArray(input))
      return reply(null, 400)
    const body = input as Record<string, unknown>
    if (body.generation !== sessionGeneration(token)) return reply(null, 403)
    const edit = Object.hasOwn(body, "revision")
    const fields = edit
      ? ["generation", "revision", "fullName", "phone"]
      : ["generation", "page"]
    if (Object.keys(body).some((k) => !fields.includes(k)))
      return reply(null, 400)
    const page = body.page === undefined ? 0 : body.page
    if (
      typeof page !== "number" ||
      !Number.isSafeInteger(page) ||
      page < 0 ||
      page > 100000
    )
      return reply(null, 400)
    return await withDatabaseTransaction(async (tx) => {
      const active = await currentAccount(
        tx,
        { cookie, secure, claim: "" },
        true
      )
      if (!active) return reply(null, 401)
      const own = eq(members.id, active.memberId)
      const projection = {
        revision: members.revision,
        fullName: members.fullName,
        phone: members.phone,
      }
      if (edit) {
        const revision = body.revision
        if (
          typeof revision !== "number" ||
          !Number.isSafeInteger(revision) ||
          revision < 1
        )
          return reply(null, 400)
        const [saved] = await tx
          .update(members)
          .set({
            ...contact(body),
            revision: revision + 1,
            updatedAt: Date.now(),
          })
          .where(and(own, eq(members.revision, revision)))
          .returning(projection)
        return saved
          ? reply({ ...saved, visits: [], more: false }, 200)
          : reply(null, 409)
      }
      const [profile] = await tx.select(projection).from(members).where(own)
      if (!profile) return reply(null, 401)
      // Closed purchases only. Keep IDs, table details, notes and staff evidence private.
      const { rows } = await tx.execute<Purchase>(sql`
        select s.created_at::text as closed, s.zone, s.tender::text, s.unresolved::text,
          coalesce(r.amount_millimes, 0)::text as reversed,
          coalesce((select jsonb_agg(jsonb_build_object('name', i.product_name_snapshot,
            'quantity', l.quantity) order by l.line_id)
            from settlement_lines l join dine_in_order_items i on i.id=l.line_id
            where l.visit_id=s.visit_id), '[]') as items
        from visit_settlements s left join payment_reversals r on r.payment_id=s.payment_id
        where s.member_id=${active.memberId}
        order by s.created_at desc, s.visit_id limit 11 offset ${page * 10}`)
      return reply(
        { ...profile, visits: rows.slice(0, 10), more: rows.length > 10 },
        200
      )
    })
  } catch (error) {
    if (error instanceof MemberInputError) return reply(null, 400)
    if (error instanceof ApiError)
      return reply(null, error.status, error.retryAfterSeconds)
    return reply(null, 503)
  }
}
