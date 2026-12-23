import "server-only"
import { sql } from "drizzle-orm"
import type { DatabaseTransaction } from "../../../db/transaction"
import { ApiError } from "../../../lib/api-error"
import { checkedMillimes, visitLedger } from "../../orders/session"
import { pagination } from "./pagination"

type Summary = {
  tableId: string; label: string; qrStatus: string; qrVersion: string; generation: string
  visitId: string | null; revision: string | null; billRevision: string | null
  startedAt: string | null; requested: boolean; valid: boolean | null
  accepted: string | null; pending: string | null; count: number | null; unfinished: number | null
}

export async function tableOverview(tx: DatabaseTransaction, params: URLSearchParams) {
  const filters = new URLSearchParams(params)
  const service = filters.getAll("service").length === 1 && filters.get("service") === "1"
  if (service) filters.delete("service")
  const page = pagination(filters, service ? "service" : "tables")
  const { rows } = await tx.execute<Summary>(sql`
    WITH seats AS (
      SELECT t.id, t.label, t.qr_status, t.qr_version, t.occupancy_generation, a.visit_id, a.generation
      FROM restaurant_tables t
      LEFT JOIN visit_tables a ON a.table_id=t.id AND a.released_at IS NULL
      WHERE ${service ? sql`(t.qr_status = 'active' OR a.visit_id IS NOT NULL)` : sql`TRUE`}
      ${page.id ? sql`AND t.id > ${page.id}` : sql``}
      ORDER BY t.id LIMIT ${page.limit + 1}
    ), totals AS (${visitLedger(sql`o.visit_id IN (SELECT visit_id FROM seats)`)})
    SELECT s.id AS "tableId", s.label, s.qr_status AS "qrStatus", s.qr_version::text AS "qrVersion",
      s.occupancy_generation::text AS generation, s.visit_id AS "visitId",
      v.revision::text AS revision, v.bill_revision::text AS "billRevision",
      v.created_at::text AS "startedAt", v.requested_at IS NOT NULL AS requested,
      (b.valid AND v.closed_at IS NULL AND s.generation=s.occupancy_generation) AS valid,
      b.accepted, b.pending, b.count, b.unfinished
    FROM seats s LEFT JOIN table_visits v ON v.id=s.visit_id
    LEFT JOIN totals b ON b.visit_id=s.visit_id ORDER BY s.id
  `)
  const tables = rows.slice(0, page.limit).map(({ valid, ...row }) => {
    const occupied = row.visitId !== null
    if (occupied && !valid) throw new ApiError("unavailable", 503)
    return {
      ...row, occupied, startedAt: row.startedAt === null ? null : Number(row.startedAt),
      accepted: checkedMillimes(row.accepted ?? "0"), pending: checkedMillimes(row.pending ?? "0"),
      count: row.count ?? 0, unfinished: row.unfinished ?? 0,
    }
  })
  return { tables, serverTime: Date.now(),
    nextCursor: rows.length > page.limit ? page.encode(tables[page.limit - 1].tableId) : null }
}
