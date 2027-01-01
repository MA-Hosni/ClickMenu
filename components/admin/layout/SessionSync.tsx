"use client"

import { Button } from "@/components/ui/button"
import { sessionChanged } from "@/features/admin/auth/session-change"
import { useEffect, useRef, useState } from "react"
import { useAdmin } from "../../../features/admin/AdminProvider"
import { reconcile } from "../../../features/realtime/reconcile"
import { connectStaff } from "../../../features/realtime/staff-client"

export default function SessionSync({ realtime, orders, hideRefresh }: { realtime: boolean; orders: boolean; hideRefresh?: boolean }) {
  const { user, t, uiLanguage, reload, operationalReads } = useAdmin()
  const [status, setStatus] = useState({ live: false, last: 0 })
  const [paused, setPaused] = useState(false)
  const monitor = useRef<(visible: boolean) => void>(() => {})
  const refresh = useRef<() => void>(() => {})

  useEffect(() => {
    if (!user) return
    let disposed = false
    const view = reconcile(
      async () => {
        const response = await fetch("/api/me", { cache: "no-store", signal: AbortSignal.timeout(5000) })
        if (!response.ok && response.status !== 401) return Number(response.headers.get("Retry-After")) * 1000 || 5000
        if (response.status === 401 || (await response.json()).user?.name !== user?.name) {
          if (!disposed) {
            sessionChanged()
            await reload()
          }
          return 0
        }
        if (disposed || document.hidden) return 0
        return Math.max(0, ...await Promise.all([...operationalReads].map(read => read())))
      },
      (live, last) => setStatus({ live, last })
    )
    refresh.current = view.refresh
    let close: (() => void) | undefined
    monitor.current = (visible) => {
      setPaused(!visible)
      view.pause(!visible)
      if (!visible) {
        view.connection(false)
        close?.()
        close = undefined
      } else if (realtime) close ??= connectStaff(view)
    }
    window.addEventListener("online", view.refresh)
    monitor.current(!document.hidden)
    if (!document.hidden) void view.refresh()
    return () => {
      window.removeEventListener("online", view.refresh)
      disposed = true
      view.stop()
      close?.()
      monitor.current = () => {}
    }
  }, [user, realtime, reload, operationalReads])

  // Navigation changes the idle policy without rebuilding the staff connection.
  useEffect(() => {
    if (!user) return
    let timer: ReturnType<typeof setTimeout>
    function active() {
      clearTimeout(timer)
      monitor.current(!document.hidden)
      if (!orders && !document.hidden) timer = setTimeout(() => monitor.current(false), 300000)
    }
    const events = orders ? ["visibilitychange"] : ["visibilitychange", "pointerdown", "keydown", "scroll"]
    events.forEach(name => document.addEventListener(name, active))
    active()
    return () => {
      clearTimeout(timer)
      events.forEach(name => document.removeEventListener(name, active))
    }
  }, [user, orders])

  if (!user) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2 px-4 pb-1 text-[0.8125rem] text-admin-muted [overflow-wrap:anywhere] lg:px-6">
      <span className={orders && !status.live ? "text-admin-attention-ink font-medium" : undefined}>{paused ? t.sessionPaused : status.live ? t.sessionLive : t.sessionFallback}</span>
      {status.last > 0 && (
        <span>
          <span className="max-sm:sr-only">{t.sessionSync}</span> {new Date(status.last).toLocaleTimeString(uiLanguage, { timeZone: "Africa/Tunis", hour: "2-digit", minute: "2-digit" })}
        </span>
      )}
      {!orders && !hideRefresh && <Button variant="unstyled" type="button" className="min-h-9 min-w-11 underline underline-offset-4" onClick={() => refresh.current()}>
        {t.dineInOrdersRefresh}
      </Button>}
    </div>
  )
}
