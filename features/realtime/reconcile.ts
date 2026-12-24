// One controller per active view. A burst during a read schedules one trailing read.
export function reconcile(read: () => Promise<number>, update: (live: boolean, last: number) => void) {
  let timer: ReturnType<typeof setTimeout>
  let busy = false,
    again = false,
    stopped = false,
    paused = false,
    connected = false
  let failures = 0,
    last = 0,
    retryAt = 0
  const versions = new Map<string, bigint>()
  const seen = new Set<string>()

  function schedule(delay: number) {
    clearTimeout(timer)
    if (!stopped && !paused) timer = setTimeout(refresh, delay)
  }

  async function refresh() {
    if (paused || stopped) return
    if (busy) {
      again = true
      return
    }
    if (retryAt > Date.now()) return schedule(retryAt - Date.now())
    clearTimeout(timer)
    busy = true
    try {
      const retry = await read()
      if (retry) {
        retryAt = Date.now() + retry
        failures++
      } else {
        last = Date.now()
        failures = 0
      }
    } catch {
      failures++
    }
    busy = false
    if (stopped) return
    update(connected && !failures, last)
    const delay = failures
      ? Math.min(60000, 5000 * 2 ** Math.min(failures - 1, 4)) + Math.random() * 1000
      // A subscribed socket does not prove that the server can publish.
      : connected
        ? 10000
        : 5000
    // Invalidation bursts must not bypass failure backoff or a longer Retry-After.
    if (failures) retryAt = Math.max(retryAt, Date.now() + delay)
    schedule(failures ? retryAt - Date.now() : again ? 0 : delay)
    again = false
  }

  return {
    refresh,
    pause(value: boolean) {
      if (paused === value) return
      paused = value
      if (paused) clearTimeout(timer)
      else void refresh()
    },
    connection(live: boolean) {
      if (stopped || connected === live) return
      connected = live
      update(live && !failures, last)
      void refresh()
    },
    invalidate(data: unknown) {
      if (!data || typeof data !== "object") return
      const { type, aggregateId, version: next, id } = data as Record<string, unknown>
      if (
        typeof aggregateId !== "string" ||
        !(type === "sessions.changed" && aggregateId === "sessions" ||
          type === "operations.changed" && (aggregateId === "catalog" || aggregateId === "ordering" || /^[a-f0-9-]{36}$/.test(aggregateId))) ||
        typeof id !== "string" ||
        typeof next !== "string" ||
        !/^\d{1,19}$/.test(next) ||
        seen.has(id) ||
        BigInt(next) <= (versions.get(aggregateId) ?? BigInt(0))
      )
        return
      if (seen.size >= 100) seen.clear()
      seen.add(id)
      if (versions.size >= 500) versions.clear()
      versions.set(aggregateId, BigInt(next))
      void refresh()
    },
    stop() {
      stopped = true
      clearTimeout(timer)
    },
  }
}
