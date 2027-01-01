import { useLayoutEffect, useRef, useState } from "react"
import { onSessionChange } from "@/features/admin/auth/session-change"
import { createClubReads } from "@/features/admin/club/reads"
import { readOverview } from "@/features/admin/club/overview-read"

// The authenticated workspace stays mounted between Club sections. A new
// workspace owns a new generation even when the singleton name is identical.
export function useOverviewReads(expire: (value: boolean) => void, expired: boolean) {
  const [reads] = useState(() => createClubReads(readOverview, () => expire(true)))
  const mounted = useRef(false)
  useLayoutEffect(() => {
    mounted.current = true
    if (expired) {
      reads.stop()
      return
    }
    function lose() {
      reads.stop()
      expire(true)
    }
    const remove = onSessionChange(lose)
    function pause() {
      reads.pause()
    }
    function visible() {
      if (document.hidden) pause()
      else reads.resume()
    }
    function restore(e: PageTransitionEvent) {
      if (e.persisted) pause()
      visible()
    }
    function recheck() {
      if (!document.hidden) reads.recheck()
    }
    visible()
    window.addEventListener("pagehide", pause)
    window.addEventListener("pageshow", restore)
    document.addEventListener("visibilitychange", visible)
    window.addEventListener("online", recheck)
    window.addEventListener("focus", recheck)
    return () => {
      remove()
      window.removeEventListener("pagehide", pause)
      window.removeEventListener("pageshow", restore)
      document.removeEventListener("visibilitychange", visible)
      window.removeEventListener("online", recheck)
      window.removeEventListener("focus", recheck)
      mounted.current = false
      // Strict Mode reattaches synchronously. Only dispose a real unmount.
      queueMicrotask(() => {
        if (!mounted.current) reads.stop()
      })
    }
  }, [reads, expire, expired])
  return reads
}
