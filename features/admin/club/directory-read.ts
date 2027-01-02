import type { ClubData, Cursor } from "./read"
import { createClubReads } from "./reads"

type Selection = {
  section: "customers"
  q?: string
  page?: string
  cursor?: Cursor
  previous?: (Cursor | undefined)[]
  [field: string]: unknown
}
const initial: Selection = { section: "customers" }
const policy = { fresh: 15_000, retain: 60_000, limit: 4 }

// The body is also the key. Never send the Back stack or profile fields.
function selectionFor(q: { q?: string; page?: string; cursor?: Cursor; [field: string]: unknown }) {
  const body: Selection = { section: "customers" }
  if (q.q?.trim()) body.q = q.q.trim()
  for (const k of ["level", "joined", "last", "month", "rank", "stamps"])
    if (q[k] || q[k] === 0) body[k] = q[k]
  if (q.spend) body.spend = String(q.spend)
  if (q.available === true) body.available = true
  if (q.sort === "name" || q.sort === "spend") body.sort = q.sort
  if (q.page && q.page !== "0") body.page = q.page
  if (q.cursor) {
    const { id, value, scope } = q.cursor
    body.cursor = { id, value, scope }
  }
  return body
}

export function directoryKey(q: Parameters<typeof selectionFor>[0]) {
  const body = selectionFor(q)
  if (body.spend) {
    const value = String(body.spend).replace(",", ".")
    if (/^0+(\.0{1,3})?$/.test(value)) delete body.spend
    else body.spend = value
  }
  return JSON.stringify({ action: "read", ...body })
}

export async function readDirectory(body: string, signal: AbortSignal) {
  const start = Date.now()
  const response = await fetch("/api/admin/club", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
    signal,
    cache: "no-store",
  })
  if (response.status === 401 || response.status === 403) return { denied: true } as const
  if (response.status === 429) {
    const seconds = Number(response.headers.get("Retry-After"))
    return { retry: Number.isSafeInteger(seconds) && seconds > 0 ? seconds : 1 }
  }
  if (!response.ok) throw Error()
  const { config, people, tiers, next, expiresAt }: ClubData = await response.json()
  const remaining = Number(config.directoryDayMs)
  if (
    !Number.isSafeInteger(expiresAt) ||
    !Number.isSafeInteger(remaining) ||
    remaining < 0 ||
    remaining > 26 * 3600000 ||
    typeof config.zone !== "string" ||
    !/^\d+$/.test(config.total) ||
    !Array.isArray(people) ||
    people.length > 20 ||
    !Array.isArray(tiers) ||
    !tiers.length ||
    (next !== null &&
      (people.length !== 20 ||
        next.id !== people[19].id ||
        typeof next.scope !== "string" ||
        typeof next.value !== "string"))
  )
    throw Error()
  new Intl.DateTimeFormat("en", { timeZone: config.zone })
  const data = {
    config: { total: config.total, zone: config.zone },
    next: next && { id: next.id, value: next.value, scope: next.scope },
    tiers: tiers.map(({ level, rank, presentation, archived }) => {
      if (
        typeof level !== "string" ||
        !Number.isInteger(rank) ||
        typeof archived !== "boolean" ||
        (presentation &&
          !(["en", "fr", "ar"] as const).every((l) => typeof presentation.names[l] === "string"))
      )
        throw Error()
      return { level, rank, presentation, archived }
    }),
    people: people.map(({ id, full_name, email, code, rank, spend, visits, latest }) => {
      if (
        ![id, full_name, email, code, spend].every((v) => typeof v === "string") ||
        !Number.isSafeInteger(rank) ||
        !Number.isSafeInteger(visits) ||
        !Number.isSafeInteger(Number(spend)) ||
        (latest !== null && !Number.isFinite(new Date(Number(latest)).getTime()))
      )
        throw Error()
      return { id, full_name, email, code, rank, spend, visits, latest }
    }),
  }
  return { data, until: expiresAt, rollover: start + remaining }
}

export type DirectoryData = Extract<
  Awaited<ReturnType<typeof readDirectory>>,
  { data: unknown }
>["data"]

export function createDirectory(expire: () => void) {
  const resets = new Set<() => void>()
  const cursors = new Set<() => void>()
  const pages = createClubReads(
    readDirectory,
    () => {
      reset()
      expire()
    },
    policy
  )
  let selection = initial
  let deadline = Infinity
  let timer: ReturnType<typeof setTimeout> | undefined
  function forget() {
    clearTimeout(timer)
    selection = initial
    deadline = Infinity
  }
  function reset() {
    forget()
    resets.forEach((fn) => fn())
  }
  function current() {
    return Date.now() < deadline ? selection : initial
  }
  function apply(query: Selection) {
    forget()
    selection = { ...selectionFor(query), previous: query.previous?.slice(-32) }
    deadline = Date.now() + policy.retain
    timer = setTimeout(forget, policy.retain)
  }
  return {
    ...pages,
    subscribe(key: string, notify: () => void, restart?: () => void) {
      const leave = pages.subscribe(key, notify)
      if (!restart) return leave
      // Detach synchronously. React may commit the first page after purge's microtask.
      function detach() {
        if (cursors.delete(rewind)) leave()
      }
      const rewind = () => {
        detach()
        restart()
      }
      cursors.add(rewind)
      return detach
    },
    current,
    apply,
    onReset(fn: () => void) {
      resets.add(fn)
      return () => {
        resets.delete(fn)
      }
    },
    invalidate() {
      selection = { ...current(), page: undefined, cursor: undefined, previous: undefined }
      cursors.forEach(rewind => rewind())
      pages.purge()
    },
    pause() {
      pages.pause()
      reset()
    },
    stop() {
      pages.stop()
      reset()
    },
  }
}
