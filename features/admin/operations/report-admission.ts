import "server-only"
import { sql } from "drizzle-orm"
import { withDatabaseTransaction, type DatabaseTransaction } from "../../../db/transaction"
import { ApiError } from "../../../lib/api-error"
import { authorizeStaff } from "../auth/staff"
import { sha256, readSessionToken } from "../auth/session"
import { analytics } from "./analytics"

const busy = (seconds = 1) => new ApiError("rate_limited", 429, seconds)
const runtime = globalThis as typeof globalThis & {
  __clickMenuReportBusy?: boolean
  __clickMenuReportChecks?: number
}

// Use the existing counter table and fixed minute windows. Commit the charge
// before aggregation so a canceled or failed query cannot refund its admission.
async function chargeFailure(tx: DatabaseTransaction, key: string) {
  const {
    rows: [row],
  } = await tx.execute<{ count: number; retry: number }>(sql`
 insert into rate_limits(key,window_start,count)
 values (${key},floor(extract(epoch from statement_timestamp())/60)::bigint*60000,1)
 on conflict(key) do update set
 count=case when rate_limits.window_start<excluded.window_start then 1 else least(rate_limits.count+1,1000) end,
 window_start=greatest(rate_limits.window_start,excluded.window_start)
 returning count,greatest(1,ceil((window_start+60000)/1000.0-extract(epoch from clock_timestamp())))::int retry`)
  return row.count > 90 ? row.retry : 0
}

// One statement clock and a consistent device-before-IP lock order. Upserts
// serialize first use and rollover too. Undo both tentative hits on refusal
// without throwing out the pooled connection for a normal throttle.
export async function chargeReportBudgets(
  tx: DatabaseTransaction,
  address: string,
  device: string
) {
  const deviceKey = "report-device:" + device
  await tx.execute(sql`savepoint report_budget`)
  const { rows } = await tx.execute<{ blocked: boolean; retry: number }>(sql`
    insert into rate_limits(key,window_start,count)
    select key, floor(extract(epoch from statement_timestamp())/60)::bigint*60000, 1
    from (values (1,${deviceKey}::text),(2,${"report-ip:" + address}::text)) as keys(position,key)
    order by position
    on conflict(key) do update set
      count=case when rate_limits.window_start<excluded.window_start then 1 else rate_limits.count+1 end,
      window_start=greatest(rate_limits.window_start,excluded.window_start)
    returning count > case when key=${deviceKey} then 30 else 90 end as blocked,
      greatest(1,ceil((window_start+60000)/1000.0-extract(epoch from clock_timestamp())))::int retry`)
  if (rows.length !== 2) throw new ApiError("unavailable", 503)
  const wait = Math.max(...rows.map((row) => (row.blocked ? row.retry : 0)))
  if (wait) await tx.execute(sql`rollback to savepoint report_budget`)
  return wait
}

// A late pool checkout must never start work after its caller timed out.
// Keep the process slot until the runner actually releases its client.
async function transaction<T>(
  signal: AbortSignal,
  work: (tx: DatabaseTransaction) => Promise<T>,
  pending: { run?: Promise<unknown> }
) {
  signal.throwIfAborted()
  const deadline = AbortSignal.timeout(2000)
  let started = false
  const run = withDatabaseTransaction(async (tx) => {
    if (deadline.aborted) throw new ApiError("unavailable", 503)
    started = true
    signal.throwIfAborted()
    await tx.execute(
      sql`select set_config('lock_timeout','750ms',true),set_config('statement_timeout','2s',true)`
    )
    return work(tx)
  })
  pending.run = run
  return Promise.race([
    run,
    new Promise<never>((_, reject) => {
      deadline.addEventListener(
        "abort",
        () => {
          if (!started) reject(new ApiError("unavailable", 503))
        },
        { once: true }
      )
    }),
  ])
}

export async function readReport(
  cookie: string | null,
  ip: string,
  params: URLSearchParams,
  signal: AbortSignal
) {
  if (!readSessionToken(cookie)) throw new ApiError("authentication_required", 401)
  const checks = runtime.__clickMenuReportChecks ?? 0
  if (runtime.__clickMenuReportBusy || checks >= 2) throw busy()
  runtime.__clickMenuReportChecks = checks + 1
  let owner = false
  const pending: { run?: Promise<unknown> } = {}
  try {
    const admission = await transaction(
      signal,
      async (tx) => {
        const address = await sha256(ip)
        let staff
        try {
          staff = await authorizeStaff(tx, cookie)
        } catch (error) {
          if (!(error instanceof ApiError && error.status === 401)) throw error
          // Failed sessions must not spend the restaurant's authenticated allowance.
          const wait = await chargeFailure(tx, "report-invalid:" + address)
          return wait ? { wait } : { error }
        }
        signal.throwIfAborted()
        if (runtime.__clickMenuReportBusy) return { wait: 1 }
        runtime.__clickMenuReportBusy = true
        owner = true
        const wait = await chargeReportBudgets(tx, address, await sha256(staff.deviceId))
        return { wait, staff }
      },
      pending
    )
    if (admission.error) throw admission.error
    if (!admission.staff || admission.wait) throw busy(admission.wait)
    const original = admission.staff
    return await transaction(
      signal,
      async (tx) => {
        const {
          rows: [slot],
        } = await tx.execute<{ ok: boolean }>(sql`select pg_try_advisory_xact_lock(808,14) ok`)
        if (!slot.ok) return null
        signal.throwIfAborted()
        const data = await analytics(tx, params)
        signal.throwIfAborted()
        // READ COMMITTED sees revocations committed during the report. Hold the
        // existing authorization locks only through this final decision and commit.
        await tx.execute(sql`set local statement_timeout='2s'`)
        const staff = await authorizeStaff(tx, cookie)
        if (
          staff.deviceId !== original.deviceId ||
          staff.version !== original.version ||
          staff.expiresAt <= Date.now()
        )
          throw new ApiError("authentication_required", 401)
        return { data, expiresAt: staff.expiresAt }
      },
      pending
    ).then((result) => {
      if (!result) throw busy()
      signal.throwIfAborted()
      if (result.expiresAt <= Date.now()) throw new ApiError("authentication_required", 401)
      return result
    })
  } finally {
    const release = () => {
      runtime.__clickMenuReportChecks = runtime.__clickMenuReportChecks! - 1
      if (owner) runtime.__clickMenuReportBusy = false
    }
    if (pending.run) void pending.run.then(release, release)
    else release()
  }
}
