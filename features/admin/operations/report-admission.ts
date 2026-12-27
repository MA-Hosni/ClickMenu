import "server-only"
import { sql } from "drizzle-orm"
import { withDatabaseTransaction, type DatabaseTransaction } from "../../../db/transaction"
import { ApiError } from "../../../lib/api-error"
import { authorizeStaff } from "../auth/staff"
import { sha256, readSessionToken } from "../auth/session"
import { analytics } from "./analytics"

const busy = (seconds = 1) => new ApiError("rate_limited", 429, seconds)
const runtime = globalThis as typeof globalThis & { __clickMenuReportBusy?: boolean }

// Use the existing counter table and fixed minute windows. Commit the charge
// before aggregation so a canceled or failed query cannot refund its admission.
async function charge(tx: DatabaseTransaction, key: string, limit: number) {
  const {
    rows: [row],
  } = await tx.execute<{ count: number; retry: number }>(sql`
 insert into rate_limits(key,window_start,count)
 values (${key},floor(extract(epoch from statement_timestamp())/60)::bigint*60000,1)
 on conflict(key) do update set
 count=case when rate_limits.window_start<excluded.window_start then 1 else least(rate_limits.count+1,1000) end,
 window_start=greatest(rate_limits.window_start,excluded.window_start)
 returning count,greatest(1,ceil((window_start+60000)/1000.0-extract(epoch from clock_timestamp())))::int retry`)
  return row.count > limit ? row.retry : 0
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
  if (runtime.__clickMenuReportBusy) throw busy()
  runtime.__clickMenuReportBusy = true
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
          const wait = await charge(tx, "report-invalid:" + address, 90)
          return wait ? { wait } : { error }
        }
        const ipWait = await charge(tx, "report-ip:" + address, 90)
        if (ipWait) return { wait: ipWait }
        const wait = await charge(tx, "report-device:" + (await sha256(staff.deviceId)), 30)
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
      runtime.__clickMenuReportBusy = false
    }
    if (pending.run) void pending.run.then(release, release)
    else release()
  }
}
