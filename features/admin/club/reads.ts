// One instance per authenticated administration lifetime and read domain.
const FRESH = 30_000
const RETAIN = 300_000
const LIMIT = 12
const TIMEOUT = 18_000
const ROLLOVER_DELAYS = [500, 1000]

type Result<T> =
  | { data: T; until: number; rollover: number }
  | { denied: true }
  | { forbidden: true }
  | { retry: number }
type Snapshot<T> = Readonly<{ data?: T; pending?: boolean; failed?: boolean; retry?: number }>
type Entry<T> = {
  snapshot: Snapshot<T>
  published?: number
  fresh: number
  discard: number
  recovery?: { at: number; attempts: number }
  controller?: AbortController
  timeout?: ReturnType<typeof setTimeout>
}
const empty = Object.freeze({})

export function createClubReads<T>(
  read: (key: string, signal: AbortSignal) => Promise<Result<T>>,
  expired: () => void,
  policy: {
    fresh: number | ((key: string) => number)
    retain: number
    limit: number
    evict?: (keys: string[], active: Set<string>) => Set<string>
    deadline?: (data: T) => number
    conflicts?: (previous: T, next: T) => boolean
  } = { fresh: FRESH, retain: RETAIN, limit: LIMIT }
) {
  const entries = new Map<string, Entry<T>>()
  const listeners = new Map<string, Set<() => void>>()
  let publication = 0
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
    // Profile consumers also select identity from sibling pages.
    if (policy.conflicts) listeners.forEach((set) => set.forEach((fn) => fn()))
    else listeners.get(key)?.forEach((fn) => fn())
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
    listeners.clear()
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
      if (e.recovery) at = Math.min(at, Math.max(cooldown, e.recovery.at))
    })
    if (Number.isFinite(at))
      timer = setTimeout(sweep, Math.min(2147483647, Math.max(0, at - Date.now())))
  }
  function sweep() {
    const now = Date.now()
    if (now >= session) return end()
    if (now >= midnight) {
      clear()
      listeners.forEach((_, k) => load(k, "rollover"))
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
      if (e.recovery && now >= e.recovery.at && now >= cooldown && listeners.has(k)) {
        load(k, "rollover")
      }
      if (e.discard > now) continue
      if (!listeners.has(k)) {
        cancel(e)
        entries.delete(k)
        notify(k)
        continue
      }
      e.discard = Infinity
      e.fresh = 0
      e.snapshot = { ...e.snapshot, data: undefined }
      notify(k)
      if (!e.snapshot.failed) load(k)
    }
    schedule()
  }
  function trim() {
    const remove = policy.evict?.([...entries.keys()], new Set(listeners.keys()))
    if (remove) {
      for (const k of remove) {
        const e = entries.get(k)
        if (e && !listeners.has(k)) {
          cancel(e)
          entries.delete(k)
        }
      }
    }
    for (const [k, e] of entries) {
      if (entries.size <= policy.limit) break
      if (!listeners.has(k)) {
        cancel(e)
        entries.delete(k)
      }
    }
  }
  function load(key: string, reason: "normal" | "manual" | "rollover" = "normal") {
    if (stopped || paused || !listeners.has(key)) return
    const now = Date.now()
    if (now >= session) return end()
    if (now >= midnight) return sweep()
    const e: Entry<T> = entries.get(key) ?? { snapshot: empty, fresh: 0, discard: Infinity }
    entries.delete(key)
    entries.set(key, e)
    trim()
    if (e.controller || (reason === "normal" && (e.recovery || now < e.fresh))) return
    // A scheduled midnight read blocked by another key has spent no attempts.
    if (now < cooldown && reason === "rollover") {
      e.recovery ??= { at: cooldown, attempts: 0 }
      e.snapshot = { pending: true }
      notify(key)
      schedule()
      return
    }
    if (now < cooldown) {
      if (e.recovery && !e.snapshot.failed) return
      e.snapshot = { data: get(key).data, failed: true, retry: Math.ceil((cooldown - now) / 1000) }
      notify(key)
      schedule()
      return
    }
    const attempts = reason === "rollover" ? e.recovery?.attempts ?? 0 : 0
    e.recovery = undefined
    const controller = new AbortController()
    e.controller = controller
    e.snapshot = { data: get(key).data, pending: true }
    notify(key)
    function recover() {
      cancel(e)
      e.fresh = 0
      e.discard = Infinity
      const delay = ROLLOVER_DELAYS[attempts]
      // Exhaustion stays manual even on focus or a same-commit resubscription.
      e.recovery = { at: delay ? Date.now() + delay : Infinity, attempts: attempts + 1 }
      e.snapshot = delay ? { pending: true } : { failed: true }
      notify(key)
      schedule()
    }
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
        const deadline = policy.deadline?.(result.data) ?? Infinity
        if (Math.min(result.rollover, deadline) <= received) return recover()
        midnight = Math.min(midnight, result.rollover)
        clearTimeout(e.timeout)
        e.controller = undefined
        if (policy.conflicts) {
          for (const [otherKey, other] of entries) {
            const previous = other.snapshot.data
            if (other !== e && previous && policy.conflicts(previous, result.data)) {
              cancel(other)
              entries.delete(otherKey)
              queueMicrotask(() => load(otherKey))
            }
          }
        }
        e.published = ++publication
        e.fresh = received + (typeof policy.fresh === "function" ? policy.fresh(key) : policy.fresh)
        e.discard = Math.min(received + policy.retain, deadline)
        e.snapshot = { data: result.data }
        notify(key)
        schedule()
      })
      .catch(() => failure())
  }
  function subscribe(key: string, listener: () => void) {
    if (stopped) return () => {}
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
      e.recovery = undefined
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
    fresh(key: string) {
      return !!get(key).data && Date.now() < (entries.get(key)?.fresh ?? 0)
    },
    latest(matches: (key: string) => boolean) {
      let latest: T | undefined
      let order = 0
      for (const [key, entry] of entries) {
        if (entry.published && entry.published > order && matches(key)) {
          const data = get(key).data
          if (data !== undefined) {
            latest = data
            order = entry.published
          }
        }
      }
      return latest
    },
    purge(matches?: (key: string) => boolean) {
      if (!matches) {
        clear()
        invalidate()
      } else {
        for (const [key, entry] of entries) {
          if (!matches(key)) continue
          cancel(entry)
          entries.delete(key)
          notify(key)
          queueMicrotask(() => load(key))
        }
      }
      schedule()
    },
    stop,
    active: () => !stopped && Date.now() < session,
    size: () => entries.size,
    refresh: (key: string) => load(key, "manual"),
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
