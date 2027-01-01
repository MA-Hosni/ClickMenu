"use client"

import { useCallback, useState, useRef, useEffect } from "react"
import { Button } from "@/components/ui/button"
import type { Account } from "@/features/members/contracts"
import { club } from "@/features/storefront/i18n/club"
import { formatTndPrice } from "@/lib/money"
import type { Language } from "@/lib/types"
import { request } from "./api"

import { useMemberReads, usePrivateRead } from "./MemberReads"
import { workspace } from "@/features/storefront/i18n/workspace"
type Props = { language: Language; generation: string; sync: () => void }
export function Purchases({
  language,
  generation,
  sync,
  compact = false,
}: Props & { compact?: boolean }) {
  const t = club[language]
  const [page, setPage] = useState(0)
  const reads = useMemberReads()
  const load = useCallback(
    (signal: AbortSignal) => request("account", { generation, page }, signal),
    [generation, page]
  )
  const { data, failed, refresh } = usePrivateRead(
    reads.history,
    generation + ":" + page,
    load,
    sync
  )
  return (
    <div>
      {failed && <Button onClick={refresh}>{t.retry}</Button>}
      {data ? (
        <section className="grid gap-3 [overflow-wrap:anywhere]">
          <h3>{t.visits}</h3>
          {!data.visits.length && <p>{t.emptyVisits}</p>}
          {data.visits.slice(0, compact ? 1 : undefined).map((visit, i) => (
            <article
              key={i}
              data-club-purchase=""
              className="rounded-2xl border p-4"
            >
              <strong>
                {new Date(Number(visit.closed)).toLocaleString(language, {
                  timeZone: visit.zone,
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </strong>
              {visit.items.map((item, j) => (
                <p key={j}>
                  {item.quantity} × <bdi>{item.name}</bdi>
                </p>
              ))}
              <p>
                {t.paid}{" "}
                <bdi>{formatTndPrice(Number(visit.tender), language)}</bdi>
              </p>
              {Number(visit.reversed) > 0 && (
                <p>
                  {t.reversed}{" "}
                  <bdi>{formatTndPrice(Number(visit.reversed), language)}</bdi>
                </p>
              )}
              {Number(visit.unresolved) > 0 && (
                <p>
                  {t.unpaid}{" "}
                  <bdi>
                    {formatTndPrice(Number(visit.unresolved), language)}
                  </bdi>
                </p>
              )}
            </article>
          ))}
          {page > 0 && (
            <Button onClick={() => setPage(page - 1)}>{t.previous}</Button>
          )}
          {!compact && data.more && (
            <Button onClick={() => setPage(page + 1)}>{t.forward}</Button>
          )}
        </section>
      ) : (
        !failed && (
          <div role="status" className="grid gap-3 motion-safe:animate-pulse">
            {[1, 2, 3].map((i) => (
              <span className="h-6 rounded bg-muted" key={i} />
            ))}
          </div>
        )
      )}
    </div>
  )
}

export function AccountPanel({
  language,
  generation,
  sync,
  dirty,
  saved,
}: Props & { dirty: (changed: boolean) => void; saved: () => void }) {
  const t = club[language]
  const [panel, setPanel] = useState<{ data: Account }>()
  const reads = useMemberReads()
  const alive = useRef(false)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  function fail(status?: number) {
    if (status === 401 || status === 403) return sync()
    setError(
      status === 409
        ? t.stale
        : status === 400
          ? t.errors.fullName + " " + t.errors.phone
          : t.unavailable
    )
  }

  async function open() {
    setError("")
    setBusy(true)
    const result = await reads.history.get(
      generation + ":0",
      (signal) => request("account", { generation, page: 0 }, signal),
      true
    )
    setBusy(false)
    if (!result) return
    if (!result.ok) return fail(result.status)
    setPanel({ data: result.data })
  }
  return (
    <div className="mt-3 grid min-w-0 gap-3">
      {!panel ? (
        <Button data-club-edit="" disabled={busy} onClick={open}>
          {t.edit}
        </Button>
      ) : (
        <form
          key={panel.data.revision}
          data-club-contact=""
          onChange={() => dirty(true)}
          data-revision={panel.data.revision}
          className="grid min-w-0 gap-3"
          onSubmit={async (e) => {
            e.preventDefault()
            if (busy) return
            const form = new FormData(e.currentTarget)
            setBusy(true)
            setError("")
            const change = {
              generation,
              revision: panel.data.revision,
              fullName: String(form.get("fullName")),
              phone: String(form.get("phone")),
            }
            let result = await request("account", change)
            if (!alive.current) return
            if (!result.ok && (!result.status || result.status >= 500)) {
              // Reconcile a lost acknowledgement without issuing a second write.
              const check = await request("account", { generation, page: 0 })
              if (!alive.current) return
              if (
                !check.ok ||
                (check.data.revision === change.revision + 1 &&
                  check.data.fullName ===
                    change.fullName.trim().normalize("NFC") &&
                  check.data.phone === change.phone.trim())
              )
                result = check
            }
            setBusy(false)
            if (!result.ok) return fail(result.status)
            dirty(false)
            setPanel(undefined)
            saved()
          }}
        >
          {(["fullName", "phone"] as const).map((field) => (
            <label key={field}>
              {t[field]}
              <input
                className="mt-1 block min-h-11 w-full rounded-xl border px-3"
                required
                disabled={busy}
                name={field}
                defaultValue={panel.data[field]}
                type={field === "phone" ? "tel" : "text"}
                dir={field === "phone" ? "ltr" : "auto"}
                autoComplete={field === "phone" ? "tel" : "name"}
              />
            </label>
          ))}
          <Button type="submit" disabled={busy}>
            {t.save}
          </Button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">{t.wait}…</p>}
      {panel && (
        <Button
          variant="unstyled"
          className="min-h-11 underline"
          disabled={busy}
          onClick={() => {
            dirty(false)
            setPanel(undefined)
            setError("")
          }}
        >
          {workspace[language].cancel}
        </Button>
      )}
    </div>
  )
}
