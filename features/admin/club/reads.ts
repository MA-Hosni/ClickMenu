// One instance per mounted authenticated Club workspace and read domain.
const FRESH = 30_000
const RETAIN = 300_000
const LIMIT = 12
const TIMEOUT = 18_000

type Result<T> =
  | { data: T; until: number; rollover: number }
  | { denied: true }
  | { forbidden: true }
  | { retry: number }
type Snapshot<T> = Readonly<{ data?: T; pending?: boolean; failed?: boolean; retry?: number }>
type Entry<T> = {
  snapshot: Snapshot<T>
  fresh: number
  discard: number
  controller?: AbortController
  timeout?: ReturnType<typeof setTimeout>
}
const empty = Object.freeze({})

export function createClubReads<T>(
  read: (key: string, signal: AbortSignal) => Promise<Result<T>>,
  expired: () => void
) {
  const entries = new Map<string, Entry<T>>()
  const listeners = new Map<string, Set<() => void>>()
  let paused = false,
    stopped = false
  let session = Infinity,
    midnight = Infinity,
    cooldown = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  function get(key: string): Snapshot<T> {
    const entry = entries.get(key)
    const now = Date.now()
    if (!entry || now >= session || now >= midnight || now >= entry.discard) return empty
    return entry.snapshot
  }
  function notify(key: string) {
    listeners.get(key)?.forEach((fn) => fn())
  }
  function cancel(e: Entry<T>) {
    const current = e.controller
    e.controller = undefined
    clearTimeout(e.timeout)
    current?.abort()
  }
  function clear() {
    clearTimeout(timer)
    entries.forEach(cancel)
    entries.clear()
    midnight = Infinity
    listeners.forEach((_, key) => notify(key))
  }
  function stop() {
    stopped = true
    clear()
  }
  function end() {
    if (stopped) return
    stop()
    expired()
  }
  function schedule() {
    clearTimeout(timer)
    if (stopped || paused) return
    let at = Math.min(session, midnight, cooldown || Infinity)
    entries.forEach((e) => {
      at = Math.min(at, e.discard)
    })
    if (Number.isFinite(at))
      timer = setTimeout(sweep, Math.min(2147483647, Math.max(0, at - Date.now())))
  }
  function sweep() {
    const now = Date.now()
    if (now >= session) return end()
    if (now >= midnight) {
      clear()
      listeners.forEach((_, k) => load(k))
    }
    if (now >= cooldown && cooldown) {
      cooldown = 0
      entries.forEach((e, k) => {
        if (e.snapshot.retry) {
          e.snapshot = { ...e.snapshot, retry: undefined }
          notify(k)
        }
      })
    }
    for (const [k, e] of entries) {
      if (e.discard > now) continue
      if (!listeners.has(k)) {
        cancel(e)
        entries.delete(k)
        continue
      }
      e.discard = Infinity
      e.snapshot = { ...e.snapshot, data: undefined }
      notify(k)
      if (!e.snapshot.failed) load(k)
    }
    schedule()
  }
  function trim() {
    for (const [k, e] of entries) {
      if (entries.size <= LIMIT) break
      if (!listeners.has(k)) {
        cancel(e)
        entries.delete(k)
      }
    }
  }
  function load(key: string, force = false) {
    if (stopped || paused || !listeners.has(key)) return
    const now = Date.now()
    if (now >= session) return end()
    if (now >= midnight) return sweep()
    const e: Entry<T> = entries.get(key) ?? { snapshot: empty, fresh: 0, discard: Infinity }
    entries.delete(key)
    entries.set(key, e)
    trim()
    if (e.controller || (!force && now < e.fresh)) return
    if (now < cooldown) {
      e.snapshot = { data: get(key).data, failed: true, retry: Math.ceil((cooldown - now) / 1000) }
      notify(key)
      schedule()
      return
    }
    const controller = new AbortController()
    e.controller = controller
    e.snapshot = { data: get(key).data, pending: true }
    notify(key)
    function failure(retry?: number, forbidden = false) {
      if (e.controller !== controller) return
      cancel(e)
      e.fresh = 0
      if (retry) cooldown = Math.max(cooldown, Date.now() + retry * 1000)
      e.snapshot = { data: forbidden ? undefined : get(key).data, failed: true, retry }
      notify(key)
      schedule()
    }
    e.timeout = setTimeout(() => failure(), TIMEOUT)
    void read(key, controller.signal)
      .then((result) => {
        if (e.controller !== controller) return
        if ("denied" in result) return end()
        if ("forbidden" in result) return failure(undefined, true)
        if ("retry" in result) return failure(result.retry)
        const received = Date.now()
        session = Math.min(session, result.until)
        if (received >= session) return end()
        if (result.rollover <= received) return failure(undefined, true)
        midnight = Math.min(midnight, result.rollover)
        clearTimeout(e.timeout)
        e.controller = undefined
        e.fresh = received + FRESH
        e.discard = received + RETAIN
        e.snapshot = { data: result.data }
        notify(key)
        schedule()
      })
      .catch(() => failure())
  }
  function subscribe(key: string, listener: () => void) {
    const set = listeners.get(key) ?? new Set()
    const notifyOne = () => listener()
    set.add(notifyOne)
    listeners.set(key, set)
    load(key)
    return () => {
      set.delete(notifyOne)
      if (set.size) return
      listeners.delete(key)
      // Allow the same React commit (including Strict Mode) to reattach.
      queueMicrotask(() => {
        const e = entries.get(key)
        if (!e || listeners.has(key)) return
        cancel(e)
        if (e.snapshot.data === undefined) entries.delete(key)
        else if (e.snapshot.pending) e.snapshot = { data: e.snapshot.data }
        trim()
        schedule()
      })
    }
  }
  let queued = false
  function invalidate() {
    for (const e of entries.values()) {
      e.fresh = 0
      cancel(e)
      if (e.snapshot.pending) e.snapshot = { data: e.snapshot.data }
    }
    if (queued) return
    queued = true
    queueMicrotask(() => {
      queued = false
      listeners.forEach((_, key) => load(key))
    })
  }
  return {
    get,
    subscribe,
    invalidate,
    stop,
    size: () => entries.size,
    refresh: (key: string) => load(key, true),
    recheck: () => listeners.forEach((_, key) => load(key)),
    pause() {
      paused = true
      clear()
    },

    resume() {
      if (!paused || stopped) return
      paused = false
      sweep()
      listeners.forEach((_, k) => load(k))
    },
  }
}
