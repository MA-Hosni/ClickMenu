"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import type { Account } from "@/features/members/contracts"
import { club } from "@/features/storefront/i18n/club"
import { formatTndPrice } from "@/lib/money"
import type { Language } from "@/lib/types"
import { request } from "./api"

export function AccountPanel({
  language,
  generation,
  sync,
}: {
  language: Language
  generation: string
  sync: () => void
}) {
  const t = club[language]
  const [panel, setPanel] = useState<{
    data: Account
    page: number
    edit: boolean
  }>()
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
  async function open(edit: boolean, page = 0) {
    setError("")
    setBusy(true)
    const result = await request("account", { generation, page })
    setBusy(false)
    if (!result.ok) return fail(result.status)
    setPanel({ data: result.data, page, edit })
  }
  const style = "min-h-11 underline"
  return (
    <div className="mt-3 grid min-w-0 gap-3">
      <div className="flex flex-wrap gap-x-5">
        <Button
          variant="unstyled"
          className={style}
          data-club-edit=""
          disabled={busy}
          onClick={() => open(true)}
        >
          {t.edit}
        </Button>
        <Button
          variant="unstyled"
          className={style}
          data-club-visits=""
          disabled={busy}
          onClick={() => open(false)}
        >
          {t.visits}
        </Button>
      </div>
      {panel &&
        (panel.edit ? (
          <form
            key={panel.data.revision}
            data-club-contact=""
            data-revision={panel.data.revision}
            className="grid min-w-0 gap-3"
            onSubmit={async (e) => {
              e.preventDefault()
              if (busy) return
              const form = new FormData(e.currentTarget)
              setBusy(true)
              setError("")
              const result = await request("account", {
                generation,
                revision: panel.data.revision,
                fullName: String(form.get("fullName")),
                phone: String(form.get("phone")),
              })
              setBusy(false)
              if (!result.ok) return fail(result.status)
              sync()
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
        ) : (
          <section className="grid gap-3 [overflow-wrap:anywhere]">
            <h3>{t.visits}</h3>
            {!panel.data.visits.length && <p>{t.emptyVisits}</p>}
            {panel.data.visits.map((visit, i) => (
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
                    <bdi>
                      {formatTndPrice(Number(visit.reversed), language)}
                    </bdi>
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
            {panel.page > 0 && (
              <Button
                disabled={busy}
                onClick={() => open(false, panel.page - 1)}
              >
                {t.previous}
              </Button>
            )}
            {panel.data.more && (
              <Button
                disabled={busy}
                onClick={() => open(false, panel.page + 1)}
              >
                {t.forward}
              </Button>
            )}
          </section>
        ))}
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">{t.wait}…</p>}
      {panel && (
        <Button
          variant="unstyled"
          className={style}
          disabled={busy}
          onClick={() => {
            setPanel(undefined)
            setError("")
          }}
        >
          {t.close}
        </Button>
      )}
    </div>
  )
}
