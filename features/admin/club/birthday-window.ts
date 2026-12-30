import { civil, field } from "./terms"

// UTC is a neutral coordinate for calendar arithmetic. Inputs are restaurant dates.
export function shiftDay(day: string, offset: number) {
  const d = new Date(civil(day) + "T00:00:00Z")
  d.setUTCDate(d.getUTCDate() + offset)
  return d.toISOString().slice(0, 10)
}
export function anniversary(birth: string, year: number) {
  const day = String(year).padStart(4, "0") + birth.slice(4)
  return day.endsWith("-02-29") && shiftDay(day.slice(0, -2) + "28", 1) !== day
    ? day.slice(0, -2) + "28"
    : day
}
export type WindowDraft = {
  mode: "relative" | "dates"
  first?: string
  last?: string
  prior?: string
  following?: string
}
export function birthdayRange(day: string, d: WindowDraft) {
  try {
    if (d.mode === "dates") {
      const first = civil(d.first),
        last = civil(d.last)
      if (first > last) return null
      return {
        first,
        last,
        count: 1 + (Date.parse(last) - Date.parse(first)) / 86400000,
      }
    }
    if (
      !/^\d{1,20}$/.test(d.prior ?? "") ||
      !/^\d{1,20}$/.test(d.following ?? "")
    )
      return null
    const a = Number(d.prior),
      b = Number(d.following)
    if (a + b > 365) return null
    return {
      first: shiftDay(day, -a),
      last: shiftDay(day, b),
      count: 1 + a + b,
    }
  } catch {
    return null
  }
}
export function correctionValid(
  date: string,
  reason: string,
  current: string,
  today: string
) {
  try {
    return !!field(reason, 500) && civil(date) <= today && date !== current
  } catch {
    return false
  }
}
