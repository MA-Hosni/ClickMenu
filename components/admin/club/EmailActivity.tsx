import { Fragment, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { dictionary, type Word } from "@/features/admin/i18n/administration"
import { campaignLabel } from "@/features/admin/i18n/campaigns"
import type { Language } from "@/lib/types"
import s from "./workspace.module.css"
import c from "./campaigns.module.css"

type Message = {
  member: string
  recipient: string
  campaign: string | null
  purpose: Word
  status: Word
  language: string
  created_at: string
  updated_at: string
  attempts: number
}
const initial = {
  q: "",
  campaign: "",
  purpose: "",
  status: "",
  days: "",
  page: 0,
}
export function EmailActivity({
  l,
  zone,
  expire,
  back,
  profile,
  endpoint,
}: {
  l: Language
  zone: string
  expire: () => void
  back: () => void
  profile: (member: string) => void
  endpoint: string
}) {
  const w = campaignLabel(l),
    a = dictionary(l)
  const [filter, set] = useState(initial)
  const [result, show] = useState<{ rows: Message[]; more: boolean } | null>()
  function load(next: typeof initial) {
    show(undefined)
    set({ ...next })
  }
  useEffect(() => {
    const controller = new AbortController()
    async function read() {
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "activity", ...filter }),
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000),
          ]),
        })
        if (controller.signal.aborted) return
        if (response.status === 401) return expire()
        if (!response.ok) throw Error()
        const value = await response.json()
        if (!controller.signal.aborted) show(value)
      } catch {
        if (!controller.signal.aborted) show(null)
      }
    }
    void read()
    return () => controller.abort()
  }, [filter, expire, endpoint])
  const date = (n: string) =>
    new Date(Number(n)).toLocaleString(l, {
      timeZone: zone,
      dateStyle: "medium",
      timeStyle: "short",
    })
  const type = (k: Word) => a(k === "gift" ? "giftNotice" : k)
  return (
    <>
      <div className={c.bar}>
        <h2>{w("activity")}</h2>
        <Button variant="outline" onClick={back}>
          {w("back")}
        </Button>
      </div>
      <p>{w("scope")}</p>
      <form
        className={c.filters}
        onReset={() => {
          if (
            filter.page ||
            filter.q ||
            filter.campaign ||
            filter.purpose ||
            filter.status ||
            filter.days
          )
            load(initial)
        }}
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const get = (k: string) => String(f.get(k))
          load({
            q: get("q"),
            campaign: get("campaign"),
            purpose: get("purpose"),
            status: get("status"),
            days: get("days"),
            page: 0,
          })
        }}
      >
        <Fragment key={JSON.stringify(filter)}>
          <label>
            {w("person")}
            <input
              type="search"
              maxLength={120}
              name="q"
              defaultValue={filter.q}
            />
          </label>
          <label>
            {a("campaign")}
            <input
              type="search"
              maxLength={120}
              name="campaign"
              defaultValue={filter.campaign}
            />
          </label>
          {(["purpose", "status"] as const).map((key) => (
            <label key={key}>
              {w(key === "purpose" ? "category" : "status")}
              <select name={key} defaultValue={filter[key]}>
                <option value="">{a("all")}</option>
                {(key === "purpose"
                  ? ["welcome", "tier", "stamp", "gift", "birthday", "campaign"]
                  : [
                      "queued",
                      "sending",
                      "sent",
                      "failed",
                      "uncertain",
                      "skipped",
                      "canceled",
                    ]
                ).map((k) => (
                  <option key={k} value={k}>
                    {type(k as Word)}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label>
            {w("created")}
            <select name="days" defaultValue={filter.days}>
              <option value="">{w("period")}</option>
              {[1, 7, 30].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? w("day") : n + " " + w("days")}
                </option>
              ))}
            </select>
          </label>
        </Fragment>
        <Button type="submit">{w("refresh")}</Button>
        <Button variant="ghost" type="reset">
          {a("clear")}
        </Button>
      </form>
      <div role="status">
        {result === undefined
          ? a("loading")
          : !result
            ? a("error")
            : !result.rows.length
              ? w("noMail")
              : ""}
      </div>
      {result?.rows.map((m, i) => (
        <details key={JSON.stringify(filter) + i}>
          <summary>
            <span className={c.line}>
              <bdi>{m.recipient}</bdi>
              <span>
                {type(m.purpose)}{" "}
                {m.campaign && (
                  <>
                    {" "}
                    · <bdi>{m.campaign}</bdi>
                  </>
                )}
              </span>
              <strong>{a(m.status)}</strong>
              <span>{date(m.created_at)}</span>
            </span>
          </summary>
          <p>
            {w("attempts")} · {m.attempts} · {m.language.toUpperCase()} ·{" "}
            {w("updated")} · {date(m.updated_at)} · {zone}
          </p>
          {m.status === "uncertain" && <p>{w("outcome")}</p>}
          <Button variant="outline" onClick={() => profile(m.member)}>
            {w("profile")}
          </Button>
        </details>
      ))}
      <div className={s.actions}>
        {filter.page > 0 && (
          <Button
            variant="outline"
            onClick={() => load({ ...filter, page: filter.page - 1 })}
          >
            {a("previous")}
          </Button>
        )}
        {result?.more && (
          <Button onClick={() => load({ ...filter, page: filter.page + 1 })}>
            {a("next")}
          </Button>
        )}
      </div>
    </>
  )
}
