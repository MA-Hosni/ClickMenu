export const destinations = [
  "overview",
  "card",
  "rewards",
  "stamps",
  "history",
  "profile",
] as const
export function sectionName(value: string | null) {
  return destinations.find((item) => item === value) ?? "overview"
}

export type Result<T> =
  | {
      ok: true
      data: T
      until?: number
      inactive?: string | null
      started?: number
    }
  | { ok: false; status?: number; retry?: number }

// One slot per domain. Neither a previous generation nor another history page
// can satisfy a miss. Always charge transport time against the server lifetime.
export function createRead<T>(fresh: number, now = Date.now) {
  let key: string | undefined
  let saved: Extract<Result<T>, { ok: true }> | undefined
  let controller: AbortController | undefined
  let pending: Promise<Result<T> | undefined> | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let retryAt = 0
  function invalidate() {
    controller?.abort()
    controller = undefined
    pending = undefined
    saved = undefined
    clearTimeout(timer)
  }
  function clear() {
    invalidate()
    key = undefined
    retryAt = 0
  }
  function peek(id: string) {
    if (id === key && saved && now() < saved.until!) return saved
  }
  function get(
    id: string,
    load: (signal: AbortSignal, started: number) => Promise<Result<T>>,
    force = false
  ) {
    if (key !== id) clear()
    key = id
    if (pending) return pending
    const started = now()
    if (retryAt > started)
      return Promise.resolve<Result<T>>({
        ok: false,
        retry: Math.ceil((retryAt - started) / 1000),
      })
    const match = peek(id)
    if (!force && match && started - match.started! < fresh)
      return Promise.resolve(match)
    const current = (controller = new AbortController())
    pending = load(current.signal, started)
      .then((result) => {
        if (current.signal.aborted) return
        if (!result.ok) {
          if (result.retry) retryAt = now() + result.retry * 1000
          if (
            result.status === 401 ||
            result.status === 403 ||
            result.status === 409
          )
            clear()
          return result
        }
        const until = Math.min(started + 300000, result.until ?? Infinity)
        if (until <= now()) {
          clear()
          return { ok: false } as const
        }
        saved = { ...result, started, until }
        clearTimeout(timer)
        timer = setTimeout(() => {
          saved = undefined
        }, until - now())
        return saved
      })
      .finally(() => {
        if (controller === current) pending = undefined
      })
    return pending
  }
  return { get, peek, clear, invalidate }
}
