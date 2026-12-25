import { useEffect, useState } from "react"

export function useDeadline(until: number, expire?: () => void) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!until) return
    let timer: ReturnType<typeof setTimeout>
    function tick() {
      clearTimeout(timer)
      const time = Date.now()
      const left = until - time
      if (left <= 0) {
        setNow(time)
        document.removeEventListener("visibilitychange", resume)
        window.removeEventListener("pageshow", resume)
        expire?.()
        return
      }
      // Session and challenge expiry need a single alarm, not a countdown.
      if (!expire) setNow(time)
      timer = setTimeout(tick, expire ? Math.min(left, 2147483647) : (left - 1) % 1000 + 1)
    }
    function resume() {
      if (!document.hidden) tick()
    }
    timer = setTimeout(tick, 0)
    document.addEventListener("visibilitychange", resume)
    window.addEventListener("pageshow", resume)
    return () => {
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", resume)
      window.removeEventListener("pageshow", resume)
    }
  }, [until, expire])
  return Math.max(0, Math.ceil((until - now) / 1000))
}
