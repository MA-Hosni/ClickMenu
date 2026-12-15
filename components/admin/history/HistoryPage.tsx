"use client"

import { useCallback, useState } from "react"
import { useAdmin } from "@/features/admin/AdminProvider"
import { NormalizedOrders, PreservedOrders } from "../orders/HistoricalOrders"
import Sessions from "./Sessions"
import { useStaffRead } from "./reads"

export default function HistoryPage() {
  const { user, loading, operationalReads, t } = useAdmin()
  const [expired, setExpired] = useState(false)
  const [source, setSource] = useState("sessions")
  const expire = useCallback(() => {
    setExpired(true)
    // A soft navigation can reuse a stale staff provider and bounce login back to Menu.
    window.location.replace("/admin/login")
  }, [])
  const read = useStaffRead(expire)
  const archiveRead = useCallback<typeof fetch>(
    (url, init) => read(String(url), init?.signal ?? new AbortController().signal),
    [read],
  )
  const h = t.history
  if (!user || loading || expired) return null
  if (!operationalReads) return <p role="status">{h.unavailable}</p>
  return (
    <div className="mx-auto max-w-[78rem] pb-[env(safe-area-inset-bottom)] [overflow-wrap:anywhere] max-sm:-mt-4">
      <header className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-sans text-xl font-semibold sm:text-2xl">{h.title}</h1>
        <select
          className="min-h-11 max-w-full rounded-md border border-admin-control bg-admin-surface px-2 font-medium"
          aria-label={h.source}
          value={source}
          onChange={(e) => setSource(e.target.value)}
        >
          <option value="sessions">{h.sessions}</option>
          <option value="tickets">{h.tickets}</option>
          <option value="legacy">{h.legacy}</option>
        </select>
      </header>
      {source === "sessions" ? (
        <Sessions read={read} />
      ) : source === "tickets" ? (
        <NormalizedOrders standalone fetcher={archiveRead} />
      ) : (
        <PreservedOrders fetcher={archiveRead} standalone />
      )}
    </div>
  )
}
