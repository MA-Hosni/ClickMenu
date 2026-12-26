import { useCallback, useEffect, useRef, useState } from "react"
import { RefreshCw, SlidersHorizontal, ChevronRight } from "lucide-react"
import { useAdminCopy } from "@/features/admin/i18n/admin-copy"
import {
  appendHistory,
  dates,
  historyQuery,
  nextDayDelay,
  today,
  localDay,
  type HistoryPage,
  type Session,
} from "@/features/admin/financial-history"
import { Button } from "@/components/ui/button"
import { type Read, usePage } from "./reads"
import { Financials, Outcome, ReadStatus } from "./Summary"
import Detail from "./Detail"

type Tables = { tables: { id: string; label: string }[] }
function directory(data: Tables) {
  if (
    !Array.isArray(data.tables) ||
    !data.tables.every((t) => t.id && typeof t.id === "string" && typeof t.label === "string")
  )
    throw new Error()
  return data
}
const field =
  "min-h-11 w-full min-w-0 max-w-full rounded-md border border-admin-control bg-admin-surface px-2 text-base text-admin-ink sm:text-sm"
const group = "grid min-w-0 gap-1 text-sm text-admin-muted"

function useDayChange(query: string, data: HistoryPage | undefined, refresh: (day: string) => void) {
  const { zone, from } = data ?? {}
  useEffect(() => {
    if (!from || !query.startsWith("period=")) return
    // Convert Yesterday's calendar label to the server's day, even across DST.
    let day = query.startsWith("period=yesterday")
      ? new Date(Date.parse(from) + 86400000).toISOString().slice(0,10)
      : from
    let timer: number
    function check() {
      clearTimeout(timer)
      if (document.hidden) return
      const now = Date.now(),
        next = localDay(now,zone)
      if (next !== day) {
        day = next
        refresh(JSON.stringify([query, zone, next]))
      }
      timer = window.setTimeout(check, nextDayDelay(now,zone))
    }
    check()
    document.addEventListener("visibilitychange", check)
    window.addEventListener("pageshow", check)
    window.addEventListener("focus", check)
    return () => {
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", check)
      window.removeEventListener("pageshow", check)
      window.removeEventListener("focus", check)
    }
  }, [query,from,zone,refresh])
}

export default function Sessions({ read }: { read: Read }) {
  const { t } = useAdminCopy()
  const h = t.history
  const [filters, set] = useState(today)
  const [range, setRange] = useState({ from: "", to: "" })
  const [invalid, setInvalid] = useState(false)
  const [version, refresh] = useState<number | string>(0)
  const [expanded, expand] = useState(false)
  // One automatic remount per target day, even if a server keeps returning a stale range.
  const reload = useCallback((dayKey?: string) => {
    refresh(previous => dayKey ?? (typeof previous === "number" ? previous + 1 : 0))
  }, [])
  const tables = usePage(read, "/api/admin/tables", directory)
  const query = historyQuery(filters)
  const table = tables.data?.tables.find((row) => row.id === filters.tableId)
  const outcome = filters.outcome as "paid" | "zero" | "unpaid" | ""
  const active = !!(table || outcome || filters.period !== "today")
  const first = useRef<HTMLButtonElement>(null)
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 border-b border-admin-line">
        {(["today", "yesterday", "custom"] as const).map((period) => (
          <Button
            variant="unstyled"
            type="button"
            key={period}
            ref={period === "today" ? first : undefined}
            className="min-h-11 border-b-2 border-transparent text-sm font-medium text-admin-muted aria-pressed:border-admin-accent aria-pressed:font-semibold aria-pressed:text-admin-ink"
            aria-pressed={filters.period === period}
            onClick={() => {
              setInvalid(false)
              set({ ...filters, period, from: "", to: "" })
              if (period === "custom") setRange({ from: "", to: "" })
            }}
          >
            {h[period]}
          </Button>
        ))}
        <Button
          variant="unstyled"
          type="button"
          className="ms-auto inline-flex min-h-11 items-center gap-1 font-medium"
          aria-expanded={expanded}
          aria-controls="history-filters"
          onClick={() => expand(!expanded)}
        >
          <SlidersHorizontal size={16} aria-hidden />
          {h.filters}
        </Button>
      </div>
      {filters.period === "custom" && (
        <form
          noValidate
          className="flex flex-wrap items-end gap-2 pt-3"
          onSubmit={(e) => {
            e.preventDefault()
            const next = { ...filters, ...range }
            if (!historyQuery(next)) {
              setInvalid(true)
              return
            }
            setInvalid(false)
            set(next)
          }}
        >
          {(["from", "to"] as const).map((key) => (
            <label key={key} className={group + " flex-[1_1_9rem] sm:max-w-52"}>
              {key === "from" ? t.historicalOrdersFrom : t.historicalOrdersTo}
              <input
                type="date"
                required
                aria-invalid={invalid}
                className={field}
                value={range[key]}
                onChange={(e) => {
                  setRange({ ...range, [key]: e.target.value })
                  setInvalid(false)
                  if (filters.from) set({ ...filters, from: "", to: "" })
                }}
              />
            </label>
          ))}
          <Button className="min-h-11 bg-admin-ink text-admin-on-ink" type="submit">
            {h.apply}
          </Button>
          {invalid && (
            <p role="alert" className="w-full text-admin-error">
              {h.invalid}
            </p>
          )}
        </form>
      )}
      <div id="history-filters" hidden={!expanded}>
        <div className="grid gap-3 pt-3 sm:grid-cols-2 sm:max-w-xl">
          <label className={group}>
            {h.table}
            <select
              aria-label={h.table}
              className={field}
              value={filters.tableId}
              disabled={!tables.data}
              onChange={(e) => set({ ...filters, tableId: e.target.value })}
            >
              <option value="">{h.tables}</option>
              {tables.data?.tables.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.label}
                </option>
              ))}
            </select>
          </label>
          <label className={group}>
            {h.outcome}
            <select
              aria-label={h.outcome}
              className={field}
              value={outcome}
              onChange={(e) => set({ ...filters, outcome: e.target.value })}
            >
              <option value="">{h.all}</option>
              {(["paid", "zero", "unpaid"] as const).map((o) => (
                <option key={o} value={o}>
                  {h[o]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <ReadStatus state={tables} message={h.tableError} />
      </div>
      {active && (
        <div className="flex flex-wrap items-center gap-x-3 text-sm font-medium">
          {table && <bdi>{t.dineInTable(table.label)}</bdi>}
          {outcome && <span>{h[outcome]}</span>}
          <Button
            variant="unstyled"
            type="button"
            className="ms-auto min-h-11 underline"
            onClick={() => {
              set(today)
              setInvalid(false)
              first.current?.focus()
            }}
          >
            {t.historicalOrdersClearFilters}
          </Button>
        </div>
      )}
      {query && (
        <Ledger
          key={JSON.stringify([query, version])}
          read={read}
          query={query}
          filtered={active}
          refresh={reload}
        />
      )}
    </>
  )
}

function Ledger({
  query,
  read,
  filtered,
  refresh,
}: {
  query: string
  read: Read
  filtered: boolean
  refresh: (day?: string) => void
}) {
  const { t, language } = useAdminCopy()
  const h = t.history
  const time = dates(language)
  const url = "/api/admin/history?" + query
  const state = usePage<HistoryPage>(read, url, appendHistory)
  const { data } = state
  useDayChange(query,data,refresh)
  const [selected, select] = useState<Session>()
  const opener = useRef<HTMLButtonElement>(null)
  return (
    <>
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm text-admin-muted">
          <span>
            <bdi>
              {time.day(data.from)}
              {data.to !== data.from && " – " + time.day(data.to)}
            </bdi>{" "}
            · {data.zone && data.zone !== "Africa/Tunis" ? data.zone : h.zone}
          </span>
          <Button
            variant="unstyled"
            type="button"
            className="grid size-11 place-items-center"
            disabled={state.loading || state.waiting}
            aria-label={h.refresh}
            onClick={() => refresh()}
          >
            <RefreshCw aria-hidden size={17} />
          </Button>
        </div>
      )}
      {!!data?.sessions.length && (
        <ol
          aria-label={h.sessions}
          className="@container divide-y divide-admin-row-line border-y border-admin-line"
        >
          {data.sessions.map((s) => (
            <li key={s.visitId}>
              <Button
                variant="unstyled"
                type="button"
                data-visit={s.visitId}
                aria-haspopup="dialog"
                onClick={(event) => {
                  opener.current = event.currentTarget
                  select(s)
                }}
                className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 py-3 text-start hover:bg-admin-paper focus-visible:-outline-offset-2 @min-[42rem]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] @min-[42rem]:px-3"
              >
                <span className="min-w-0">
                  <span className="block text-base font-semibold">
                    <bdi>{s.label}</bdi>
                  </span>
                  <span className="block text-[0.8125rem] tabular-nums text-admin-muted">
                    <bdi>{dates(language,s.zone).stamp(s.closedAt)}</bdi>
                  </span>
                </span>
                <Outcome record={s} />
                <Financials record={s} />
                <ChevronRight
                  size={18}
                  className="hidden text-admin-muted rtl:rotate-180 @min-[42rem]:block"
                  aria-hidden
                />
                <span className="sr-only">
                  {h.details} {s.visitId}
                </span>
              </Button>
            </li>
          ))}
        </ol>
      )}
      {data && !data.sessions.length && (
        <p className="border-t border-admin-line py-6 text-admin-muted" role="status">
          {filtered ? h.noMatch : h.empty}
        </p>
      )}
      <ReadStatus state={state} message={data ? h.moreError : h.error} />
      {data?.nextCursor && !state.error && (
        <Button
          variant="outline"
          className="mt-3 min-h-11"
          disabled={state.loading}
          onClick={() => void state.load(url + "&cursor=" + encodeURIComponent(data.nextCursor!))}
        >
          {t.dineInOrdersLoadMore}
        </Button>
      )}
      <Detail record={selected} read={read} opener={opener} close={() => select(undefined)} />
    </>
  )
}
