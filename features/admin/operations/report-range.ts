import { invalid } from "./pagination"

export function range(params: URLSearchParams, today: string) {
  const period = params.get("period")
  const keys = period === "custom" ? ["period", "from", "to"] : ["period"]
  if (params.size !== keys.length || keys.some((k) => params.getAll(k).length !== 1)) invalid()
  const shift = (day: string, n: number) =>
    new Date(Date.parse(day) + 86400000 * n).toISOString().slice(0, 10)
  const first = today.slice(0, 8) + "01"
  switch (period) {
    case "all":
      return [null, today] as const
    case "today":
      return [today, today] as const
    case "yesterday":
      return [shift(today, -1), shift(today, -1)] as const
    case "week":
      return [shift(today, -6), today] as const
    case "month":
      return [shift(today, -29), today] as const
    case "current":
      return [first, today] as const
    case "lastMonth": {
      const end = shift(first, -1)
      return [end.slice(0, 8) + "01", end] as const
    }
    case "custom": {
      const from = params.get("from")!,
        to = params.get("to")!
      for (const day of [from, to]) {
        if (
          !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(day) ||
          !Number.isFinite(Date.parse(day)) ||
          shift(day, 0) !== day
        )
          invalid()
      }
      if (to < from || to > today) invalid()
      return [from, to] as const
    }
    default:
      return invalid()
  }
}

export function checked(value: unknown): void {
  if (typeof value === "number" && !Number.isSafeInteger(value)) throw Error("Unsafe report total")
  if (value && typeof value === "object") Object.values(value).forEach(checked)
}
