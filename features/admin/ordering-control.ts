type Preference = {
  revision: string | null
  savedEnabled: boolean
  deploymentEnabled: boolean
  effectiveEnabled: boolean
}
type Command = { enabled: boolean; expectedRevision: string; key: string }
type Feedback =
  | "saving"
  | "uncertain"
  | "changed"
  | "confirmed"
  | "failed"
  | "keyConflict"
  | "checking"
  | "limited"
  | "reconciled"
type State = {
  preference?: Preference
  prices?: { revision: number; approved: boolean }
  loaded: boolean
  blocked: boolean
  feedback?: Feedback
  retry?: Command
}
const endpoint = "/api/admin/settings/ordering"
function revision(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d{0,15}$/.test(value) && Number.isSafeInteger(Number(value))
}
export function preference(data: Preference) {
  if (
    !data ||
    typeof data.savedEnabled !== "boolean" ||
    typeof data.deploymentEnabled !== "boolean" ||
    data.effectiveEnabled !== (data.deploymentEnabled && data.savedEnabled) ||
    (data.revision === null ? data.savedEnabled : !revision(data.revision))
  )
    throw new Error()
  return data
}
export function approval(data: {
  revision: number
  reviewedRevision: number | null
  reviewedAt: number | null
}) {
  if (
    !data ||
    !Number.isSafeInteger(data.revision) ||
    data.revision < 0 ||
    !(data.reviewedRevision === null || Number.isSafeInteger(data.reviewedRevision)) ||
    !(data.reviewedAt === null || Number.isSafeInteger(data.reviewedAt))
  )
    throw new Error()
  return {
    revision: data.revision,
    approved:
      data.revision > 0 &&
      data.revision === data.reviewedRevision &&
      data.reviewedAt !== null &&
      data.reviewedAt > 0,
  }
}

// One controller for the authenticated provider lifetime. Route changes stop reads,
// but a submitted command still owns its key until the result is reconciled.
export function createOrderingControl(createKey: () => string) {
  const initial: State = { loaded: false, blocked: false }
  let state = initial
  const listeners = new Set<() => void>()
  function update(patch: Partial<State>) {
    state = { ...state, ...patch }
    listeners.forEach((listener) => listener())
  }
  let sequence = 0
  let pending: AbortController | undefined
  let writing = false
  let again = false
  let deferred = false
  let until = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let acknowledged: string | undefined
  function stop() {
    pending?.abort()
    pending = undefined
    again = false
    deferred = false
  }
  function clear() {
    sequence++
    stop()
    clearTimeout(timer)
    until = 0
    writing = false
    acknowledged = undefined
    state = initial
    update({})
  }
  function protect(response: Response) {
    if (response.status === 401 || response.status === 403) {
      clear()
      window.location.replace("/admin/login")
      throw new Error()
    }
    const delay = Number(response.headers.get("Retry-After")) || (response.status === 429 ? 5 : 0)
    if (delay > 0 && Date.now() + delay * 1000 > until) {
      until = Date.now() + delay * 1000
      update({ blocked: true })
      clearTimeout(timer)
      timer = setTimeout(() => {
        until = 0
        update({ blocked: false, feedback: state.feedback === "limited" ? undefined : state.feedback })
        if (deferred && !pending) void readStatus(false)
      }, delay * 1000)
    }
  }
  function refresh() {
    return readStatus(true)
  }
  async function readStatus(allowRecovery: boolean): Promise<number> {
    // Every write ends with a refresh, including rejected commands.
    if (!listeners.size || writing) return 0
    if (state.blocked) {
      deferred = true
      return Math.max(0, until - Date.now())
    }
    if (pending) {
      again = true
      return 0
    }
    deferred = false
    const controller = new AbortController()
    pending = controller
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])
    async function read(url: string) {
      const response = await fetch(url, { cache: "no-store", signal })
      controller.signal.throwIfAborted()
      protect(response)
      // A throttle earns one recovery read. Repeated throttling must not start a polling loop.
      if (allowRecovery && state.blocked) deferred = true
      if (!response.ok) throw new Error()
      return response.json()
    }
    const [ordering, review] = await Promise.allSettled([
      read(endpoint).then(preference),
      read("/api/admin/catalog/review").then(approval),
    ])
    if (pending !== controller) return 0
    pending = undefined
    const current = ordering.status === "fulfilled" ? ordering.value : undefined
    const prices = review.status === "fulfilled" ? review.value : undefined
    let { feedback, retry } = state
    if (current) {
      if (acknowledged) {
        feedback = current.revision === acknowledged ? "confirmed" : "changed"
        acknowledged = undefined
      } else if (retry && retry.expectedRevision !== current.revision) {
        feedback = "reconciled"
        retry = undefined
      } else if (
        !retry &&
        state.preference &&
        (state.preference.revision !== current.revision ||
          state.preference.deploymentEnabled !== current.deploymentEnabled)
      )
        feedback = "changed"
    } else if (feedback === "confirmed") feedback = undefined
    update({ preference: current, prices, loaded: true, feedback, retry })
    // The cooldown can expire while the other half of the read is still in flight.
    if (deferred && !state.blocked) {
      again = false
      return readStatus(false)
    }
    if (again) {
      again = false
      if (current && prices) return refresh()
    }
    return Math.max(until - Date.now(), current && prices ? 0 : 5000)
  }
  async function submit(command: Command) {
    if (
      writing ||
      state.blocked ||
      (state.retry && state.retry !== command) ||
      acknowledged ||
      state.preference?.revision !== command.expectedRevision ||
      state.preference.savedEnabled === command.enabled
    )
      return
    writing = true
    stop()
    const version = sequence
    const retrying = !!state.retry
    update({ feedback: "saving", retry: undefined })
    try {
      const { enabled, expectedRevision, key } = command
      const result = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": key },
        body: JSON.stringify({ enabled, expectedRevision }),
        signal: AbortSignal.timeout(12000),
      })
      if (version !== sequence) return
      protect(result)
      if (result.status === 429) {
        update(retrying ? { feedback: "uncertain", retry: command } : { feedback: "limited" })
        return
      }
      if (result.status === 400 && !retrying) {
        update({ feedback: "failed" })
        return
      }
      const receipt = await result.json()
      if (version !== sequence) return
      if (result.status === 409) {
        update({
          feedback: receipt.error === "idempotency_conflict" ? "keyConflict" : "changed",
          preference: undefined,
        })
      } else if (
        result.ok &&
        receipt.status === 200 &&
        receipt.resourceId === "1" &&
        receipt.revision === String(Number(expectedRevision) + 1)
      ) {
        acknowledged = receipt.revision
        update({ feedback: "checking" })
      } else throw new Error()
    } catch {
      if (version !== sequence) return
      update({ feedback: "uncertain", retry: command })
    } finally {
      if (version === sequence) {
        writing = false
        await refresh()
      }
    }
  }
  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        if (!listeners.size) {
          stop()
          state = {
            ...state,
            feedback: state.feedback === "confirmed" ? undefined : state.feedback,
            loaded: false,
            preference: undefined,
            prices: undefined,
          }
        }
      }
    },
    snapshot: () => state,
    clear,
    refresh,
    submit,
    intent() {
      const saved = state.preference
      if (!saved?.revision || writing || acknowledged || state.blocked) return
      return (
        state.retry ?? { enabled: !saved.savedEnabled, expectedRevision: saved.revision, key: createKey() }
      )
    },
  }
}
