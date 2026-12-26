import type { closedHistory } from "./operations/history"
import type { settlementHistory } from "../orders/settlement"
import type { Language } from "../../lib/types"

export type HistoryPage = Awaited<ReturnType<typeof closedHistory>>
export type Session = HistoryPage["sessions"][number]
export type Receipt = Awaited<ReturnType<typeof settlementHistory>>
export type Filters = {
  period: "today" | "yesterday" | "custom"
  from: string
  to: string
  tableId: string
  outcome: string
}
export const today: Filters = { period: "today", from: "", to: "", tableId: "", outcome: "" }
const zone = "Africa/Tunis"
const calendar = new Intl.DateTimeFormat("sv-SE", {
  timeZone: zone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})
export const localDay = (ms: number, timeZone = zone) => timeZone === zone ? calendar.format(ms) :
  new Intl.DateTimeFormat("sv-SE", {timeZone}).format(ms)
export const tunisDay = (ms: number) => localDay(ms)

export function nextDayDelay(ms: number, timeZone = zone) {
  // Find the next local calendar boundary without assuming a fixed UTC offset.
  const day = localDay(ms,timeZone)
  let low = ms,
    high = ms + 26 * 3600000
  while (high - low > 1000) {
    const mid = Math.floor((low + high) / 2)
    if (localDay(mid,timeZone) === day) low = mid
    else high = mid
  }
  return high - ms
}

export function validDay(day: string) {
  return (
    /^[1-9]\d{3}-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0, 10) === day
  )
}
export function historyQuery(filters: Filters) {
  const { period, from, to, tableId, outcome } = filters
  const q = new URLSearchParams()
  if (period === "custom") {
    if (!validDay(from) || !validDay(to) || from > to) return null
    q.set("from", from)
    q.set("to", to)
  } else q.set("period", period)
  if (tableId) q.set("tableId", tableId)
  if (outcome) q.set("outcome", outcome)
  return q.toString()
}

export function dates(language: Language, timeZone = zone) {
  const locale = language + "-TN"
  const stamp = new Intl.DateTimeFormat(locale, {
    timeZone,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
  const date = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  })
  return { stamp: stamp.format, day: (value: string) => date.format(Date.parse(value)) }
}

function amount(n: number) {
  return Number.isSafeInteger(n) && n >= 0
}
function timestamp(n: number) {
  return Number.isSafeInteger(n) && Number.isFinite(new Date(n).getTime())
}
export function method(value: string | null) {
  if (value === "cash" || value === "card" || value === "other") return value
  return null
}
function validSession(s: Session) {
  return (
    typeof s.visitId === "string" &&
    !!s.visitId &&
    typeof s.tableId === "string" &&
    !!s.tableId &&
    typeof s.label === "string" &&
    timestamp(s.closedAt) &&
    [s.finalAmount, s.collected, s.outstanding].every(amount) &&
    (s.outcome === "paid"
      ? !!method(s.method) && s.paidAt !== null && timestamp(s.paidAt)
      : (s.outcome === "zero" || s.outcome === "unpaid") && s.method === null && s.paidAt === null)
  )
}

export function appendHistory(data: HistoryPage, prior?: HistoryPage): HistoryPage {
  if (
    !validDay(data.from) ||
    !validDay(data.to) ||
    data.to < data.from ||
    !Array.isArray(data.sessions) ||
    !data.sessions.every(validSession) ||
    !(data.nextCursor === null || typeof data.nextCursor === "string") ||
    (prior && (prior.from !== data.from || prior.to !== data.to || prior.nextCursor === data.nextCursor))
  )
    throw new Error("Invalid history page")
  const sessions = new Map(prior?.sessions.map((row) => [row.visitId, row]))
  for (const row of data.sessions) sessions.set(row.visitId, row)
  return { ...data, sessions: [...sessions.values()] }
}

export function receiptPage(data: Receipt, visitId: string, page: number) {
  if (
    !validSession(data) ||
    data.visitId !== visitId ||
    data.page !== page ||
    !Number.isSafeInteger(data.count) ||
    data.count <= page * 10 ||
    !Array.isArray(data.rounds) ||
    data.rounds.length !== Math.min(10, data.count - page * 10) ||
    (data.reason !== null && typeof data.reason !== "string") ||
    !data.rounds.every(
      (round) =>
        timestamp(round.time) &&
        amount(round.total) &&
        ["completed", "cancelled", "rejected"].includes(round.status) &&
        amount(round.number) &&
        round.number > 0 &&
        round.items.length > 0 &&
        round.items.every(
          (item) =>
            typeof item.name === "string" &&
            amount(item.quantity) &&
            item.quantity > 0 &&
            amount(item.unit) &&
            amount(item.total) &&
            item.options.every((option) => typeof option.name === "string" && amount(option.price)),
        ),
    )
  )
    throw new Error("Invalid historical receipt")
  return data
}
