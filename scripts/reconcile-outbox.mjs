import { createHash } from "node:crypto"
import { parseArgs } from "node:util"
import pg from "pg"

// Only this retired, reviewed route. New audiences require a separate review.
const historical = "clickmenu:production:clickmenu-production:staff"

export async function reconcileOutbox(client, { audience, before, retire }) {
  const cutoff = Date.parse(before)
  if (audience !== historical || !Number.isSafeInteger(cutoff) || cutoff > Date.now() ||
      new Date(cutoff).toISOString() !== before)
    throw Error("Use the reviewed legacy audience and a past UTC ISO cutoff")
  if (retire !== undefined && !/^[a-f0-9]{64}$/.test(retire)) throw Error("Invalid batch digest")
  const apply = retire !== undefined
  await client.query(apply ? "BEGIN ISOLATION LEVEL REPEATABLE READ" : "BEGIN READ ONLY")
  try {
    await client.query("SET LOCAL statement_timeout = '10s'")
    const { rows } = await client.query(`
      SELECT id, created_at, event_type, aggregate_id, version, attempts, next_attempt_at, lease_until
      FROM public.realtime_outbox
      WHERE audience = $1 AND delivered_at IS NULL AND created_at < $2
        AND next_attempt_at <= extract(epoch FROM now()) * 1000
        AND (lease_until IS NULL OR lease_until <= extract(epoch FROM now()) * 1000)
        AND ((event_type = 'sessions.changed' AND aggregate_id = 'sessions')
          OR (event_type = 'operations.changed' AND (aggregate_id IN ('catalog','ordering')
            OR EXISTS (SELECT 1 FROM public.table_visits v WHERE v.id = aggregate_id))))
      ORDER BY id LIMIT 501 ${apply ? "FOR UPDATE NOWAIT" : ""}
    `, [audience, cutoff])
    if (rows.length > 500) throw Error("Narrow the cutoff")
    const digest = createHash("sha256").update(JSON.stringify([audience,before,rows])).digest("hex")
    const summary = { audience, before, eligible: rows.length, sessions: rows.filter(r =>
      r.event_type === "sessions.changed").length, digest, retired: 0 }
    if (apply && rows.length) {
      if (retire !== digest) throw Error("Batch changed")
      const result = await client.query(`
        DELETE FROM public.realtime_outbox
        WHERE audience = $1 AND delivered_at IS NULL AND id = ANY($2::text[])
      `, [audience, rows.map(r => r.id)])
      if (result.rowCount !== rows.length) throw Error("Retirement mismatch")
      summary.retired = result.rowCount
    }
    await client.query("COMMIT")
    return summary
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  }
}

if (import.meta.main) {
  const { values } = parseArgs({ options: {
    audience: { type: "string" }, before: { type: "string" }, retire: { type: "string" },
  } })
  await import("./load-env.mjs")
  if (!process.env.DATABASE_URL) throw Error("Direct database URL required")
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
  try {
    await client.connect()
    console.log(await reconcileOutbox(client, values))
  } catch {
    console.error("Reconciliation incomplete. Check the target, cutoff, locks and batch with a new dry run.")
    process.exitCode = 1
  } finally {
    await client.end()
  }
}
