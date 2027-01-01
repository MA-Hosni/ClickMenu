import type { Report } from "../operations/analytics"

export const periods = [
  "today",
  "yesterday",
  "week",
  "month",
  "current",
  "lastMonth",
  "all",
  "custom",
] as const
export function civilDay(value: string) {
  return (
    /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  )
}

// Locale and comparison are presentation only. The server defines the business
// day for this whole domain. Crossing its next midnight drops even custom reports
// because they also include current membership.
export function reportQuery(input: string) {
  const params = new URLSearchParams(input)
  const period = params.get("period")
  const page = params.get("page") ?? "0"
  const from = params.get("from") ?? "",
    to = params.get("to") ?? ""
  const canonical = new URLSearchParams()
  if (!periods.some((p) => p === period) || !/^(0|[1-9]\d{0,5})$/.test(page)) throw Error()
  canonical.set("period", period!)
  if (period === "custom") {
    if (!civilDay(from) || !civilDay(to) || from > to) throw Error()
    canonical.set("from", from)
    canonical.set("to", to)
  }
  if (params.size !== canonical.size + Number(params.has("page"))) throw Error()
  if (page !== "0") canonical.set("page", page)
  return canonical.toString()
}

export async function readOverview(key: string, signal: AbortSignal) {
  const start = Date.now()
  const response = await fetch("/api/admin/club/analytics?" + key, {
    headers: { "X-ClickMenu-Report": "1" },
    cache: "no-store",
    signal,
  })
  if (response.status === 401) return { denied: true } as const
  if (response.status === 403) return { forbidden: true } as const
  if (response.status === 429)
    return { retry: Math.max(1, Number(response.headers.get("Retry-After")) || 1) }
  if (!response.ok) throw Error()
  const { data, expiresAt }: { data: Report; expiresAt: number } = await response.json()
  if (
    !Number.isSafeInteger(expiresAt) ||
    !Number.isSafeInteger(data.at) ||
    !Number.isSafeInteger(data.midnight) ||
    !civilDay(data.today) ||
    !civilDay(data.to) ||
    (data.from !== null && !civilDay(data.from)) ||
    typeof data.zone !== "string" ||
    !Number.isSafeInteger(data.money.linked) ||
    !Number.isSafeInteger(data.people.registered) ||
    !Number.isSafeInteger(data.stamps.earned) ||
    !Number.isSafeInteger(data.step) ||
    !Array.isArray(data.tiers) ||
    !Array.isArray(data.awards) ||
    !Array.isArray(data.campaigns) ||
    !Array.isArray(data.series) ||
    !data.series.length ||
    !data.series.every(
      (row) =>
        civilDay(row.day) && Number.isSafeInteger(row.joined) && Number.isSafeInteger(row.revenue)
    ) ||
    !data.tiers.every(
      (row) =>
        Number.isSafeInteger(row.members) &&
        Object.values(row.names ?? {}).every((name) => typeof name === "string")
    ) ||
    !data.campaigns.every(
      (row) => typeof row.name === "string" && Number.isSafeInteger(row.total)
    ) ||
    !data.awards.every((row) => Number.isSafeInteger(row.issued))
  )
    throw Error()
  new Intl.DateTimeFormat("en", { timeZone: data.zone }).format(data.at)
  return { data, until: expiresAt, rollover: start + (data.midnight - data.at) }
}
