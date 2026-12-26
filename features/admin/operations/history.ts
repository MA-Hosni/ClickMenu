import "server-only"
import { sql } from "drizzle-orm"
import type { DatabaseTransaction } from "../../../db/transaction"
import { closedSessions, closedSummary, type ClosedRow } from "../../orders/settlement"
import { isRestaurantTableId } from "../../tables/table-operations"
import { invalid, pagination } from "./pagination"

function date(value: string | null) {
  if (!value || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) invalid()
  const parsed = Date.parse(value)
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== value) invalid()
  return value
}

export async function closedHistory(tx: DatabaseTransaction, params: URLSearchParams) {
  const table = params.get("tableId"), outcome = params.get("outcome")
  if (table !== null && !isRestaurantTableId(table)) invalid()
  if (outcome !== null && !["paid", "zero", "unpaid"].includes(outcome)) invalid()
  const custom = params.has("from") || params.has("to")
  const period = params.get("period") ?? "today"
  if ((custom && params.has("period")) || !["today", "yesterday"].includes(period)) invalid()
  const { rows: [clock] } = await tx.execute<{ today: string; zone: string }>(sql`
    SELECT zone,(to_timestamp(${Date.now()}::numeric/1000) AT TIME ZONE zone)::date::text AS today
    FROM (SELECT coalesce((SELECT timezone FROM restaurant_settings WHERE id=1),'Africa/Tunis') AS zone) z`)
  const today = clock.today
  // Subtract a calendar day from the local date, not 24 hours from the instant.
  const day = period === "today" ? today : new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10)
  const from = custom ? date(params.get("from")) : day
  const to = custom ? date(params.get("to")) : day
  if (to < from) invalid()
  const scope = JSON.stringify(["history", custom ? "custom" : period, from, to, table, outcome])
  const page = pagination(params, scope, true)
  const visits = closedSessions(sql`
    coalesce(s.local_date,(to_timestamp(v.closed_at/1000.0) AT TIME ZONE 'Africa/Tunis')::date)
      BETWEEN ${from}::date AND ${to}::date
    ${page.id ? sql`AND (v.closed_at,v.id) < (${page.time}::bigint,${page.id})` : sql``}
    ${table ? sql`AND o.table_id=${table}` : sql``}
  `)
  const { rows } = await tx.execute<ClosedRow>(sql`
    SELECT * FROM (${visits}) AS visits
    ${outcome ? sql`WHERE outcome=${outcome}` : sql``}
    ORDER BY "closedAt" DESC, "visitId" DESC LIMIT ${page.limit + 1}
  `)
  const sessions = rows.slice(0, page.limit).map(closedSummary)
  const last = sessions.at(-1)
  return { from, to, zone:clock.zone, sessions, nextCursor: last && rows.length > page.limit ? page.encode(last.visitId, last.closedAt) : null }
}
