"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import type { Language } from "@/lib/types"
import { change as difference, interval } from "@/features/admin/operations/report-figures"
import { formatTndPrice } from "@/lib/money"
import type { Report } from "@/features/admin/operations/analytics"
import { reporting, type Label } from "@/features/admin/i18n/analytics"
import { Button } from "@/components/ui/button"
import s from "./overview.module.css"

const periods = [
  "today",
  "yesterday",
  "week",
  "month",
  "current",
  "lastMonth",
  "all",
  "custom",
] as const
const origins = ["stamp", "birthday", "manual", "campaign", "points"] as const
const kinds = ["percent", "fixed", "dish", "category", "choice"] as const
const storage = "club-report-period"
type Props = { language: Language; expire: (value: boolean) => void }
function saved() {
  try {
    const value = sessionStorage.getItem(storage)
    if (value && value.length < 140) return value
  } catch {}
  return "period=month"
}

export default function Overview({ language, expire }: Props) {
  const t = reporting(language)
  const [query, setQuery] = useState(saved)
  const params = new URLSearchParams(query)
  const [period, select] = useState(params.get("period") || "month")
  const [from, start] = useState(params.get("from") || "")
  const [to, end] = useState(params.get("to") || "")
  const [version, refresh] = useState(0)
  const [response, receive] = useState<{
    query: string
    version: number
    report?: Report
    retry?: number
  }>()
  const [limitedVersion, cool] = useState<number>()
  const cooling = limitedVersion === version
  const ready = response?.query === query && response.version === version
  const data = ready ? response.report : undefined
  const page = Number(params.get("page") || 0)
  const custom = period === "custom"
  const invalid =
    custom && (!from || !to || from > to || !!(response?.report && to > response.report.today))
  const pending =
    custom &&
    (params.get("period") !== period || from !== params.get("from") || to !== params.get("to"))
  function apply(value: string) {
    setQuery(value)
    refresh((i) => i + 1)
    try {
      sessionStorage.setItem(storage, value.split("&page=")[0])
    } catch {}
  }
  useEffect(() => {
    const c = new AbortController()
    const started = performance.now()
    let timer: ReturnType<typeof setTimeout>
    let cooldown: ReturnType<typeof setTimeout>
    let limited = false
    let midnight: ReturnType<typeof setTimeout>
    const update = () => {
      if (!document.hidden && !limited) refresh((i) => i + 1)
    }
    document.addEventListener("visibilitychange", update)
    window.addEventListener("pageshow", update)
    const debounce = setTimeout(
      () =>
        void fetch("/api/admin/club/analytics?" + query, {
          headers: { "X-ClickMenu-Report": "1" },
          signal: AbortSignal.any([c.signal, AbortSignal.timeout(18000)]),
          cache: "no-store",
        })
          .then(async (r) => {
            if (c.signal.aborted) return
            if (r.status === 401) return expire(true)
            if (r.status === 429) {
              const retry = Math.max(1, Number(r.headers.get("Retry-After")) || 1)
              limited = true
              cool(version)
              receive({ query, version, retry })
              cooldown = setTimeout(() => cool(undefined), retry * 1000)
              return
            }
            if (!r.ok) throw Error()
            const { data, expiresAt }: { data: Report; expiresAt: number } = await r.json()
            if (c.signal.aborted) return
            const left = expiresAt - Date.now()
            if (left <= 0) return expire(true)
            receive({ query, version, report: data })
            timer = setTimeout(() => expire(true), Math.min(2147483647, left))
            midnight = setTimeout(
              update,
              Math.max(1000, data.midnight - data.at - (performance.now() - started) + 250)
            )
          })
          .catch(() => {
            if (!c.signal.aborted) receive({ query, version })
          }),
      150
    )
    return () => {
      clearTimeout(debounce)
      clearTimeout(cooldown)
      c.abort()
      clearTimeout(timer)
      clearTimeout(midnight)
      document.removeEventListener("visibilitychange", update)
      window.removeEventListener("pageshow", update)
    }
  }, [expire, query, version])
  return (
    <div className={s.report}>
      <div className={s.controls}>
        <label>
          {t("period")}
          <select
            disabled={cooling}
            value={period}
            onChange={(e) => {
              const p = e.target.value
              select(p)
              if (p !== "custom") apply("period=" + p)
              else if (data) {
                start(data.from ?? data.today)
                end(data.to)
              }
            }}
          >
            {periods.map((k) => (
              <option key={k} value={k}>
                {t(k)}
              </option>
            ))}
          </select>
        </label>
        {custom && (
          <>
            <label>
              {t("from")}
              <input
                type="date"
                value={from}
                max={to || data?.today}
                onChange={(e) => start(e.target.value)}
              />
            </label>
            <label>
              {t("to")}
              <input
                type="date"
                value={to}
                min={from}
                max={data?.today}
                onChange={(e) => end(e.target.value)}
              />
            </label>
          </>
        )}
        <Button
          disabled={invalid || cooling || !ready}
          onClick={() => apply(custom ? "period=custom&from=" + from + "&to=" + to : query)}
        >
          {t(pending ? "apply" : "retry")}
        </Button>
      </div>
      {invalid && <p role="alert">{t("invalid")}</p>}
      {!ready ? (
        <p role="status">{t("loading")}</p>
      ) : !data ? (
        <p role="alert">
          {response.retry ? (
            <>
              {t("limited")} <bdi>{response.retry} s</bdi>
            </>
          ) : (
            t("error")
          )}
        </p>
      ) : (
        <Results
          key={query}
          data={data}
          language={language}
          page={page}
          change={(n) => apply(query.split("&page=")[0] + "&page=" + n)}
        />
      )}
    </div>
  )
}

function Results({
  data: d,
  language: l,
  page,
  change,
}: {
  data: Report
  language: Language
  page: number
  change: (n: number) => void
}) {
  const t = reporting(l)
  const locale = l + "-TN"
  const num = (n: number) => n.toLocaleString(locale)
  const cash = (n: number) => formatTndPrice(n, l)
  const pct = (n: number | null) =>
    n === null
      ? t("unavailable")
      : (n / 10000).toLocaleString(locale, { style: "percent", maximumFractionDigits: 2 })
  const date = (v: string) =>
    new Date(v).toLocaleDateString(locale, { dateStyle: "medium", timeZone: "UTC" })
  const span = (a: string | null, b: string) =>
    a === null ? t("all") : a === b ? date(b) : date(a) + " – " + date(b)
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" })
  const bucket = (first: string) => {
    const { end } = interval(first, d.step, d.to)
    return first === end ? date(first) : dates.formatRange(new Date(first), new Date(end))
  }
  const m = d.money,
    p = d.people,
    a = d.stamps
  const [metric, pick] = useState<"revenue" | "joined">("revenue")
  const [index, inspect] = useState(d.series.length - 1)
  const point = d.series[Math.min(index, d.series.length - 1)]
  const peak = Math.max(0, ...d.series.map((x) => x[metric]))
  const value = metric === "revenue" ? cash : num
  const row = (key: Label, v: string | number) => (
    <div key={key}>
      <dt>{t(key)}</dt>
      <dd>
        <bdi>{typeof v === "number" ? num(v) : v}</bdi>
      </dd>
    </div>
  )
  const figure = (key: Label, v: string, prior?: string, delta?: string) => (
    <div key={key}>
      <dt>{t(key)}</dt>
      <dd>
        <bdi>{v}</bdi>
      </dd>
      {delta && (
        <dd className={s.delta}>
          <small>
            {t("delta")} · <bdi dir="ltr">{delta}</bdi>
          </small>
        </dd>
      )}
      {prior && (
        <dd>
          <small>
            {t("previous")} · <bdi>{prior}</bdi>
          </small>
        </dd>
      )}
    </div>
  )
  const compared = (
    key: Label,
    current: number,
    previous: number | null,
    format: (n: number) => string
  ) => {
    const delta = difference(current, previous)
    return figure(
      key,
      format(current),
      previous === null ? undefined : format(previous),
      delta === null
        ? undefined
        : (delta > 0 ? "+" : delta < 0 ? "−" : "") + format(Math.abs(delta))
    )
  }
  const awards = (key: Label) => {
    const group = d.awards.find(
      (v) => v.origin === key || v.kind === key || (key === "total" && !v.kind && !v.origin)
    )
    return (
      <details key={key}>
        <summary>
          {t(key)} ·{" "}
          <bdi>
            {num(group?.redeemed ?? 0)} / {num(group?.issued ?? 0)}
          </bdi>
        </summary>
        <dl className={s.rows}>
          {(
            ["issued", "redeemed", "expired", "available", "revoked", "restored", "uses"] as const
          ).map((k) => row(k, group?.[k] ?? 0))}
          {row("rate", pct(group?.rate ?? null))}
          {row("cost", cash(group?.cost ?? 0))}
        </dl>
      </details>
    )
  }
  return (
    <section data-report="" aria-live="polite">
      <div className={s.meta}>
        <bdi>
          {span(d.from, d.to)} · {d.zone}
        </bdi>
        <span>
          {t("asof")}{" "}
          <bdi>
            {new Date(d.at).toLocaleString(locale, {
              dateStyle: "short",
              timeStyle: "short",
              timeZone: d.zone,
            })}
          </bdi>
        </span>
      </div>
      {d.to < d.today && <small className={s.scope}>{t("scope")}</small>}
      <dl className={s.head}>
        {compared("linked", m.linked, m.previous, cash)}
        {compared("joined", p.joined, p.previous, num)}
        {figure("average", m.average === null ? t("unavailable") : cash(m.average))}
        {figure("registered", num(p.registered))}
      </dl>
      {d.previousTo && (
        <small>
          {t("previous")} · <bdi>{span(d.previousFrom, d.previousTo)}</bdi>
        </small>
      )}
      <nav className={s.jump} aria-label={t("jump")}>
        {(["finance", "tiers", "rewards", "campaigns"] as const).map((k) => (
          <Button
            variant="unstyled"
            key={k}
            onClick={() => {
              const el = document.getElementById("report-" + k)
              el?.focus({ preventScroll: true })
              el?.scrollIntoView({ block: "start" })
            }}
          >
            <span>{t(k)}</span>
            <span aria-hidden="true">↓</span>
          </Button>
        ))}
      </nav>
      <div className={s.split}>
        <section className={s.chart}>
          <h2>{t("trend")}</h2>
          <div className={s.switcher}>
            {(["revenue", "joined"] as const).map((k) => (
              <Button
                variant="unstyled"
                key={k}
                aria-pressed={metric === k}
                onClick={() => pick(k)}
              >
                {t(k === "revenue" ? "linked" : k)}
              </Button>
            ))}
          </div>
          {peak === 0 ? (
            <p>{t("empty")}</p>
          ) : (
            <>
              <div className={s.meta}>
                <bdi>{value(peak)}</bdi>
                <span>
                  {t("days")} · {num(interval(point.day, d.step, d.to).days)}
                </span>
              </div>
              <div className={s.plot} aria-hidden="true">
                {d.series.map((b, i) => (
                  <div
                    key={b.day}
                    data-selected={i === index}
                    onPointerDown={() => inspect(i)}
                    onPointerEnter={() => inspect(i)}
                  >
                    <i style={{ height: (b[metric] / peak) * 100 + "%" }} />
                  </div>
                ))}
              </div>
              <div className={s.meta}>
                <bdi>{value(0)}</bdi>
                <bdi>{span(d.series[0].day, d.to)}</bdi>
              </div>
              {d.series.length > 1 && (
                <input
                  aria-label={t("trend")}
                  type="range"
                  min={0}
                  max={d.series.length - 1}
                  value={index}
                  onChange={(e) => inspect(e.target.valueAsNumber)}
                  aria-valuetext={bucket(point.day) + " · " + value(point[metric])}
                />
              )}
              <output>
                {t("day")}{" "}
                <bdi>
                  {bucket(point.day)} · {value(point[metric])}
                </bdi>
              </output>
            </>
          )}
          <details>
            <summary>{t("data")}</summary>
            <table>
              <thead>
                <tr>
                  <th>{t("day")}</th>
                  <th>{t("linked")}</th>
                  <th>{t("joined")}</th>
                </tr>
              </thead>
              <tbody>
                {d.series.map((b) => (
                  <tr key={b.day}>
                    <th scope="row">
                      <bdi>{bucket(b.day)}</bdi>
                    </th>
                    <td>
                      <bdi>{cash(b.revenue)}</bdi>
                    </td>
                    <td>{num(b.joined)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </section>
        <section>
          <h2>{t("people")}</h2>
          <small>{t("periodActivity")}</small>
          <dl className={s.rows}>
            {row("payers", p.payers)}
            {row("repeat", p.repeat)}
            {row("paid", m.paid)}
            {row("frequency", m.frequency === null ? t("unavailable") : num(m.frequency / 100))}
          </dl>
          <h3>{t("now")}</h3>
          <dl className={s.rows}>
            {row("active", p.active)}
            {row("inactive", p.inactive)}
            {row("lapsed", p.inactive - p.never)}
            {row("never", p.never)}
          </dl>
        </section>
      </div>
      <small>
        {t("outcome")} {t("note")}
      </small>
      <div className={s.split}>
        <section>
          <h2 id="report-finance" tabIndex={-1}>
            {t("finance")}
          </h2>
          <dl className={s.rows}>
            {(
              [
                "gross",
                "originalDiscount",
                "tender",
                "outstanding",
                "reversed",
                "reversedDiscount",
                "collected",
                "qualifying",
                "lifetime",
              ] as const
            ).map((k) => row(k, cash(m[k])))}
            {(["free", "zero", "unpaid", "rejected", "reversals"] as const).map((k) =>
              row(k, m[k])
            )}
          </dl>
          <Link href="/admin/history">{t("history")} ↗</Link>
        </section>
        <section>
          <h2 id="report-tiers" tabIndex={-1}>
            {t("tiers")}
          </h2>
          {!d.tiers.length && <p>{t("empty")}</p>}
          {d.tiers.map((r) => {
            const rank = t("rank") + " " + num(r.rank)
            const name = r.names?.[l]?.trim()
            return (
              <div className={s.rank} key={r.rank}>
                <div className={s.meta}>
                  <span>
                    <bdi>{name || rank}</bdi> · {num(r.members)}
                  </span>
                  <span>
                    {name && <><bdi>{rank}</bdi> · </>}{t("promotions")} · {num(r.promotions)}
                  </span>
                </div>
                <meter
                  min="0"
                  max={p.registered || 1}
                  value={r.members}
                  aria-label={name || rank}
                />
              </div>
            )
          })}
          <h2>{t("stamps")}</h2>
          <dl className={s.rows}>
            {row("goal", a.goal ?? t("off"))}
            {(["earned", "removed", "effective", "cycles", "deficits"] as const).map((k) =>
              row(k, a[k])
            )}
          </dl>
        </section>
      </div>
      <h2>{t("discount")}</h2>
      <dl className={s.costs}>
        {figure("tier", cash(m.tier))}
        {origins.map((o) => figure(o, cash(d.awards.find((r) => r.origin === o)?.cost ?? 0)))}
        {figure("total", cash(m.discount))}
      </dl>
      <h2 id="report-rewards" tabIndex={-1}>
        {t("rewards")} · {t("rate")}
      </h2>
      <small>{t("cohort")}</small>
      <div className={s.split}>
        <section>
          <h3>{t("origin")}</h3>
          {origins.map(awards)}
          {awards("total")}
        </section>
        <section>
          <h3>{t("kind")}</h3>
          {kinds.map(awards)}
        </section>
      </div>
      <h2 id="report-campaigns" tabIndex={-1}>
        {t("campaigns")}
      </h2>
      <small>{t("attribution")}</small>
      {!d.campaigns.length && <p>{t("empty")}</p>}
      {d.campaigns.map((c, i) => (
        <details key={i}>
          <summary>
            <bdi>{c.name}</bdi> · {t(c.state as Label)} · {t("accepted")}{" "}
            <bdi>
              {num(c.accepted)} / {num(c.audience)}
            </bdi>
          </summary>
          <dl className={s.delivery}>
            {(
              [
                "audience",
                "attempts",
                "pending",
                "sending",
                "accepted",
                "failed",
                "skipped",
                "uncertain",
                "issued",
                "redeemed",
              ] as const
            ).map((k) => row(k, c[k]))}
            {row("rate", pct(c.rate))}
            {row("cost", cash(c.cost))}
          </dl>
        </details>
      ))}
      {page > 0 && <Button onClick={() => change(page - 1)}>{t("back")}</Button>}
      {(d.campaigns[0]?.total ?? 0) > (page + 1) * 8 && (
        <Button onClick={() => change(page + 1)}>{t("next")}</Button>
      )}
    </section>
  )
}
