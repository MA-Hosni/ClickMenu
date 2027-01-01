import "server-only"
import { sql } from "drizzle-orm"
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
import { memberToken, sessionGeneration, validSessionToken } from "../members/security"
import { associationEnabled, currentAccount } from "../orders/visit-member"
import { postgresDineInOrderPersistence } from "../orders/order-persistence"
import { createTrustedCatalogReadiness, DineInOrderDomainError, prepareDineInOrder } from "../orders/order-domain"
import { generateTrackingToken } from "../orders/crypto"
import { hashTableToken } from "../tables/table-operations"
import { upgradeStoredCatalog } from "../catalog/catalog-validation"
import { lockSeat, observeSeat, stale } from "../orders/ownership"
import { publicAward, reserve, wallet } from "./wallet"

// Checkout allows 20,000 bytes. Evidence repeats the ASCII identifiers twice,
// plus <58 KB of escaped structure, categories and prices at 100 × 12 options.
const WALLET_BODY_BYTES = 128 * 1024

const reply = (body: unknown, status = 200, retry?: number) =>
  jsonResponse(body, status, {
    "Cache-Control": "private, no-store",
    ...(status === 429 ? { "Retry-After": String(Math.max(1, Math.ceil(retry ?? 1))) } : {}),
  })

export async function readWallet(request: Request) {
  try {
    requireSecureTransport(request)
    assertSameOrigin(request)
    const secure = requestIsSecure(request),
      cookie = request.headers.get("cookie") ?? ""
    const token = memberToken(cookie, secure)
    if (!validSessionToken(token)) return reply(null, 401)
    await enforceLimit(postgresRateLimitStore(), "clubWallet", clientIp(request))
    const input = await readBoundedJson(request, WALLET_BODY_BYTES)
    if (!input || typeof input !== "object") return reply(null, 400)
    const { generation, claim, account, previous, award, key, gross, discount, tableToken, items, evidence } =
      input as Record<string, unknown>
    const checkout = typeof claim === "string" && /^[a-f0-9]{64}$/.test(claim)
    if (!checkout && generation !== sessionGeneration(token)) return reply(null, 403)
    return await withDatabaseTransaction(async (tx) => {
      // Take the same catalog and seat locks, in the same order, as checkout.
      const catalog = award ? await postgresDineInOrderPersistence.lockCatalog(tx) : null
      const qrHash = typeof tableToken === "string" && hashTableToken(tableToken)
      const seat = checkout && qrHash ? await lockSeat(tx, { qrHash }) : null
      if (checkout && (!seat || (await observeSeat(tx, seat, cookie, secure)).claim !== claim)) stale()
      const active = await currentAccount(tx, { cookie, secure, claim: checkout ? claim : "" }, true)
      if (!active || (checkout && (active.account !== account || !(await associationEnabled(tx))))) stale()
      const identity = checkout ? { fullName: active.fullName, remaining: active.expiresAt - Date.now() } : undefined
      const member = active.memberId
      const { rows: [clock] } = await tx.execute<{midnight:string}>(sql`
        SELECT prepare_birthday(${member},clock_timestamp(),zone),
          (extract(epoch FROM (((clock_timestamp() AT TIME ZONE zone)::date+1)::timestamp AT TIME ZONE zone))*1000)::bigint AS midnight
        FROM (SELECT coalesce((SELECT timezone FROM restaurant_settings WHERE id=1),'Africa/Tunis') AS zone) settings`)
      const visit = seat?.active?.visit.id ?? null
      if (
        visit &&
        (
          await tx.execute<{ member_id: string }>(sql`SELECT member_id FROM visit_members
        WHERE visit_id=${visit} AND member_id<>${member}`)
        ).rows.length
      )
        return reply({ awards: [], identity })
      if (award !== undefined) {
        if (
          !checkout ||
          typeof key !== "string" ||
          typeof gross !== "number" ||
          typeof discount !== "number" ||
          !Number.isSafeInteger(gross) ||
          !Number.isSafeInteger(discount) ||
          (award !== null && (discount <= 0 || discount > gross))
        )
          stale()
        if (award === null) {
          await reserve(tx, member, previous, null, { key, gross, discount, account: active.account })
        } else {
          if (
            typeof evidence !== "string" ||
            !catalog ||
            !seat ||
            !qrHash ||
            catalog.revision !== catalog.priceReviewedRevision ||
            !catalog.priceReviewedAt
          )
            stale()
          const menu = upgradeStoredCatalog(JSON.parse(catalog.payload)) as {
            items: { id: string; category: string; price: number }[]
          }
          const prepared = prepareDineInOrder(
            { tableToken, items },
            generateTrackingToken(),
            { ...menu, revision: catalog.revision },
            createTrustedCatalogReadiness(catalog.revision),
            { id: seat.table.id, label: seat.table.label, qrTokenHash: qrHash, isActive: true }
          )
          await reserve(
            tx,
            member,
            previous,
            award,
            { key, gross, discount, account: active.account, fingerprint: evidence },
            prepared.snapshot.items,
            menu,
            visit
          )
        }
      }
      const rows = await wallet(tx, member, visit)
      const held = rows.find((r) => r.token && !r.visit)
      const submitted = visit && rows.some((r) => r.visit === visit)
      return reply({
        ...(!checkout && {serverTime:Date.now(),deadline:rows.reduce((end,row)=>row.lease && !row.visit ? Math.min(end,Number(row.lease)):end,Math.min(active.expiresAt,Number(clock.midnight)))}),
        identity,
        awards: submitted ? [] : rows.map(publicAward),
        draft: checkout &&
          held && {
            id: held.id,
            token: held.token,
            key: held.draft?.key,
            gross: held.draft?.gross,
            discount: held.draft?.discount,
            evidence: held.draft?.account === active.account ? held.draft.fingerprint : undefined,
            current: held.draft?.account === active.account,
          },
      })
    })
  } catch (error) {
    if (error instanceof DineInOrderDomainError) {
      if (error.code === "invalid_table_context") return reply(null, 404)
      return reply(null, error.code === "invalid_request" || error.code === "invalid_idempotency_key" ? 400 : 409)
    }
    return error instanceof ApiError ? reply(null, error.status, error.retryAfterSeconds) : reply(null, 503)
  }
}
