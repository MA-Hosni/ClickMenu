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
// Match prepare_birthday's ascending three-year scan first. Outside that
// horizon, the first fixed-window occurrence is illustrative only.
export function previewBirthday(birth: string, today: string, rule: WindowDraft) {
  const year = Number(today.slice(0, 4))
  for (const y of [year - 1, year, year + 1]) {
    const day = anniversary(birth, y)
    const range = birthdayRange(day, rule)
    if (!range) return null
    if (day >= range.first && day <= range.last &&
        today >= range.first && today <= range.last) return day
  }
  if (rule.mode !== "dates") return null
  const range = birthdayRange(today, rule)
  if (!range) return null
  const start = Number(range.first.slice(0, 4))
  // There is exactly one anniversary per civil year, including leap fallback.
  const first = anniversary(birth, start)
  if (first >= range.first) return first <= range.last ? first : null
  if (range.first.slice(0, 4) === range.last.slice(0, 4)) return null
  const next = anniversary(birth, start + 1)
  return next <= range.last ? next : null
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
