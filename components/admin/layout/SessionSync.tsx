"use client"

import { Button } from "@/components/ui/button"
import { useEffect, useRef, useState } from "react"
import { useAdmin } from "../../../features/admin/AdminProvider"
import { reconcile } from "../../../features/realtime/reconcile"
import { connectStaff } from "../../../features/realtime/staff-client"

export default function SessionSync({ realtime }: { realtime: boolean }) {
  const { user, t, uiLanguage, reload, operationalReads } = useAdmin()
  const [status, setStatus] = useState({ live: false, last: 0 })
  const refresh = useRef<() => void>(() => {})

  useEffect(() => {
    if (!user) return
    let disposed = false
    const view = reconcile(
      async () => {
        const response = await fetch("/api/me", { cache: "no-store", signal: AbortSignal.timeout(5000) })
        if (!response.ok) return Number(response.headers.get("Retry-After")) * 1000 || 5000
        if (!(await response.json()).user) {
          if (!disposed) await reload()
          return 0
        }
        if (disposed || !operationalReads || document.hidden) return 0
        return Math.max(0, ...await Promise.all([...operationalReads].map(read => read())))
      },
      (live, last) => setStatus({ live, last })
    )
    refresh.current = view.refresh
    let close: (() => void) | undefined
    let timer: ReturnType<typeof setTimeout>
    function pause() {
      view.pause(true)
      view.connection(false)
      close?.()
      close = undefined
    }
    function active() {
      clearTimeout(timer)
      if (document.hidden) return pause()
      view.pause(false)
      if (realtime) close ??= connectStaff(view)
      timer = setTimeout(pause, 5 * 60000)
    }
    const events = ["visibilitychange", "pointerdown", "keydown", "scroll"]
    events.forEach((name) => document.addEventListener(name, active))
    window.addEventListener("online", view.refresh)
    active()
    void view.refresh()
    return () => {
      window.removeEventListener("online", view.refresh)
      disposed = true
      view.stop()
      close?.()
      clearTimeout(timer)
      events.forEach((name) => document.removeEventListener(name, active))
    }
  }, [user, realtime, reload, operationalReads])

  if (!user) return null
  return (
    <div className="flex items-center gap-3 px-4 py-1 text-xs">
      <span>{status.live ? t.sessionLive : t.sessionFallback}</span>
      {status.last > 0 && (
        <span>
          {t.sessionSync} {new Date(status.last).toLocaleTimeString(uiLanguage)}
        </span>
      )}
      <Button variant="unstyled" type="button" className="underline" onClick={() => refresh.current()}>
        {t.dineInOrdersRefresh}
      </Button>
    </div>
  )
}
