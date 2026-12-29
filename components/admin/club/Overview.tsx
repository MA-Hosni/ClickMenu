"use client"
import { useEffect, useState } from "react"
import {
  CalendarDays,
  ChevronDown,
  RefreshCw,
  QrCode,
  Award,
  Users,
  UserPlus,
  ReceiptText,
  Wallet,
} from "lucide-react"
import Link from "next/link"
import type { Language } from "@/lib/types"
import { change as difference, interval } from "@/features/admin/operations/report-figures"
import { formatTndPrice } from "@/lib/money"
import type { Report } from "@/features/admin/operations/analytics"
import { reporting, type Label } from "@/features/admin/i18n/analytics"
import { Button } from "@/components/ui/button"
import s from "./overview.module.css"

const metricIcons: Partial<Record<Label, typeof Wallet>> = {
  linked: Wallet,
  joined: UserPlus,
  payers: Users,
  average: ReceiptText,
}

type Amount = { label: string; value: string }
function Metric({
  label,
  value,
  icon: Icon,
  hint,
  change,
  previous,
}: Amount & {
  icon?: typeof Wallet
  hint?: string
  change?: Amount
  previous?: Amount
}) {
  return (
    <div>
      <dt>
        {label}
        {Icon && <Icon aria-hidden />}
      </dt>
      <dd>
        <bdi dir="ltr">{value}</bdi>
      </dd>
      {hint && (
        <dd>
          <small>{hint}</small>
        </dd>
      )}
      {change && (
        <dd className={s.delta}>
          <small>
            {change.label} · <bdi dir="ltr">{change.value}</bdi>
          </small>
        </dd>
      )}
      {previous && (
        <dd>
          <small>
            {previous.label} · <bdi dir="ltr">{previous.value}</bdi>
          </small>
        </dd>
      )}
    </div>
  )
}

const periods = ["today", "yesterday", "week", "month", "current", "lastMonth", "all", "custom"] as const
const origins = ["stamp", "birthday", "manual", "campaign", "points"] as const
const kinds = ["percent", "fixed", "dish", "category", "choice"] as const
const storage = "club-report-period"
type Props = {
  open: (section: "settings" | "loyalty" | "campaigns" | "rewards") => void
  language: Language
  expire: (value: boolean) => void
}
function saved() {
  try {
    const value = sessionStorage.getItem(storage)
    if (value && value.length < 140) return value
  } catch {}
  return "period=month"
}

export default function Overview({ language, expire, open }: Props) {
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
    custom &&
    (from < "1000-01-01" ||
      to < "1000-01-01" ||
      from.length !== 10 ||
      to.length !== 10 ||
      from > to ||
      !!(response?.report && to > response.report.today))
  const pending =
    custom && (params.get("period") !== period || from !== params.get("from") || to !== params.get("to"))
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
        <h2>{t("overview")}</h2>
        <label>
          <span>
            <CalendarDays size={15} aria-hidden /> {t("period")}
          </span>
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
                min="1000-01-01"
                aria-invalid={invalid}
                aria-describedby={invalid ? "report-invalid" : undefined}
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
                aria-invalid={invalid}
                aria-describedby={invalid ? "report-invalid" : undefined}
                min={from || "1000-01-01"}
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
          {!pending && <RefreshCw size={16} aria-hidden />}
          {t(pending ? "apply" : "retry")}
        </Button>
      </div>
      {invalid && (
        <p id="report-invalid" role="alert">
          {t("invalid")}
        </p>
      )}
      {pending && !invalid && <p role="status">{t("pendingDates")}</p>}
      {!ready ? (
        <div role="status">
          {t("loading")}
          <div aria-hidden className={s.skeleton} />
        </div>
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
          open={open}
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
  open,
  data: d,
  language: l,
  page,
  change,
}: {
  open: Props["open"]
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
  const [expanded, expand] = useState(false)
  const empty = p.registered === 0
  const total = d.awards.find((v) => !v.kind && !v.origin)
  const [metric, pick] = useState<"revenue" | "joined">(
    m.linked === 0 && p.joined > 0 ? "joined" : "revenue"
  )
  const [showTip, setTip] = useState(false)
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
  const figure = (key: Label, value: string, prior?: string, delta?: string, hint?: Label) => (
    <Metric
      key={key}
      label={t(key)}
      value={value}
      icon={metricIcons[key]}
      hint={hint && t(hint)}
      change={delta ? { label: t("delta"), value: delta } : undefined}
      previous={prior ? { label: t("previous"), value: prior } : undefined}
    />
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
      delta === null ? undefined : (delta > 0 ? "+" : delta < 0 ? "−" : "") + format(Math.abs(delta))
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
          {(["issued", "redeemed", "expired", "available", "revoked", "restored", "uses"] as const).map(
            (k) => row(k, group?.[k] ?? 0)
          )}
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
      {empty ? (
        <>
          <section className={s.welcome}>
            <h2>{t("welcome")}</h2>
            <p>{t("start")}</p>
            <div>
              <Button onClick={() => open("settings")}>
                <QrCode aria-hidden />
                {t("invite")}
              </Button>
              <Button variant="outline" onClick={() => open("loyalty")}>
                <Award aria-hidden />
                {t("configure")}
              </Button>
            </div>
          </section>
          <dl className={s.rewardSummary}>
            {figure("registered", num(p.registered))}
            {figure("linked", cash(m.linked))}
            {figure("collected", cash(m.collected))}
            {figure("outstanding", cash(m.outstanding))}
          </dl>
          <Button
            variant="outline"
            aria-controls="report-details"
            aria-expanded={expanded}
            onClick={() => expand(!expanded)}
          >
            {t(expanded ? "summary" : "details")}
          </Button>
        </>
      ) : (
        p.never === p.registered && <p className={s.scope}>{t("noPayments")}</p>
      )}
      <div id="report-details" hidden={empty && !expanded}>
        <dl className={s.head}>
          {compared("linked", m.linked, m.previous, cash)}
          {compared("joined", p.joined, p.previous, num)}
          {figure("payers", num(p.payers), undefined, undefined, "payerHint")}
          {figure(
            "average",
            m.average === null ? t("unavailable") : cash(m.average),
            undefined,
            undefined,
            "billHint"
          )}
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
                  onClick={() => {
                    pick(k)
                    setTip(false)
                  }}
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
                  <bdi dir="ltr">{value(peak)}</bdi>
                  <span>
                    {t("days")} · {num(interval(point.day, d.step, d.to).days)}
                  </span>
                </div>
                <div className={s.plot} aria-hidden="true" onPointerLeave={() => setTip(false)}>
                  {d.series.map((b, i) => (
                    <div
                      key={b.day}
                      data-selected={i === index}
                      onPointerDown={() => {
                        inspect(i)
                        setTip(true)
                      }}
                      onPointerEnter={() => {
                        inspect(i)
                        setTip(true)
                      }}
                    >
                      <i style={{ height: (b[metric] / peak) * 100 + "%" }} />
                    </div>
                  ))}
                  {showTip && (
                    <div
                      className={s.tip}
                      style={{
                        insetInlineStart: ((index + 0.5) / d.series.length) * 100 + "%",
                        transform: `translateX(${(((l === "ar" ? 1 : -1) * (index + 0.5)) / d.series.length) * 100}%)`,
                      }}
                    >
                      <bdi>{bucket(point.day)}</bdi>
                      <strong dir="ltr">{value(point[metric])}</strong>
                    </div>
                  )}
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
                    onFocus={() => setTip(true)}
                    onBlur={() => setTip(false)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setTip(false)
                    }}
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
            <small>{t("activityHelp")}</small>
            <dl className={s.rows}>
              {row("registered", p.registered)}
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
              {(["free", "zero", "unpaid", "rejected", "reversals"] as const).map((k) => row(k, m[k]))}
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
                      <bdi>{name || rank}</bdi> · {num(r.members)}{" "}
                      {p.registered > 0 && <bdi>({pct((10000 * r.members) / p.registered)})</bdi>}
                    </span>
                    <span>
                      {name && (
                        <>
                          <bdi>{rank}</bdi> ·{" "}
                        </>
                      )}
                      {t("promotions")} · {num(r.promotions)}
                    </span>
                  </div>
                  <meter min="0" max={p.registered || 1} value={r.members} aria-label={name || rank} />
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
        <section className={s.panel}>
          <h2>{t("discount")}</h2>
          <small>{t("discountsHelp")}</small>
          <dl className={s.costs}>
            {figure("tier", cash(m.tier))}
            {origins.map((o) => figure(o, cash(d.awards.find((r) => r.origin === o)?.cost ?? 0)))}
            {figure("total", cash(m.discount))}
          </dl>
        </section>
        <h2 id="report-rewards" tabIndex={-1}>
          {t("rewards")} · {t("rate")}
        </h2>
        <small>{t("cohort")}</small>
        <div className={s.rewardSummary}>
          {(["issued", "redeemed", "rate", "cost"] as const).map((key) => {
            return (
              <dl key={key}>
                {figure(
                  key,
                  key === "rate"
                    ? pct(total?.rate ?? null)
                    : key === "cost"
                      ? cash(total?.cost ?? 0)
                      : num(total?.[key] ?? 0)
                )}
              </dl>
            )
          })}
        </div>
        {!total?.issued && (
          <p>
            {t("noIssues")}{" "}
            <Button variant="outline" onClick={() => open("rewards")}>
              {t("rewardsAction")}
            </Button>
          </p>
        )}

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
        {!d.campaigns.length && (
          <p className={s.scope}>
            {t("noCampaign")}{" "}
            <Button variant="outline" onClick={() => open("campaigns")}>
              {t("campaignsAction")}
            </Button>
          </p>
        )}
        {d.campaigns.map((c, i) => (
          <details className={s.campaign} key={i}>
            <summary>
              <span>
                <bdi>{c.name}</bdi>
                <small>
                  {t(c.state as Label)}
                  {c.publishedOn && (
                    <>
                      {" "}
                      · <bdi>{date(c.publishedOn)}</bdi>
                    </>
                  )}
                </small>
              </span>
              <span>
                <small>
                  {t("accepted")} / {t("audience")}
                </small>
                <bdi>
                  {num(c.accepted)} / {num(c.audience)}
                </bdi>
              </span>
              <span>
                <small>{t("rate")}</small>
                <bdi>
                  {num(c.redeemed)} / {num(c.issued)}
                </bdi>
              </span>
              <span>
                <small>{t("cost")}</small>
                <bdi dir="ltr">{cash(c.cost)}</bdi>
              </span>
              <ChevronDown aria-hidden size={17} />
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
      </div>
    </section>
  )
}
