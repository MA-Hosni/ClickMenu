import { parseMajorUnits } from "../../../lib/money"
import { ApiError } from "../../../lib/api-error"
import type { LocalizedText } from "../../../lib/types"

// Tier publication sends the entire multilingual schedule in one command.
export const clubBodyLimit = (action: unknown) => action === "tiers" ? 128 * 1024 : 8192

export function invalid(): never {
  throw new ApiError("invalid_request", 400)
}
export function stale(): never {
  throw new ApiError("bill_changed", 409)
}
export function field(v: unknown, max = 120, optional = false) {
  if (typeof v !== "string" || v.length > max || (!optional && !v.trim()) || /[\u0000-\u001f]/.test(v))
    invalid()
  return v.trim()
}
export function civil(v: unknown) {
  const s = field(v, 10)
  if (
    !/^\d{4}-\d\d-\d\d$/.test(s) ||
    s < "0001-01-01" ||
    !Number.isFinite(Date.parse(s)) ||
    new Date(s).toISOString().slice(0, 10) !== s
  )
    invalid()
  return s
}
export function amount(v: unknown, digits = 3) {
  const s = field(v, 20).replace(",", ".")
  const [whole, fraction = ""] = s.split(".")
  if (!/^\d+(\.\d+)?$/.test(s) || fraction.length > digits) invalid()
  const n = digits === 3 ? parseMajorUnits(s) : Number(whole + fraction.padEnd(digits, "0"))
  if (n === null || !Number.isSafeInteger(n)) invalid()
  return n
}
export function positive(v: unknown) {
  const n = amount(v, 0)
  if (!n || n > 2147483647) invalid()
  return n
}
export function schedule(rows: unknown, old: number[]) {
  if (!Array.isArray(rows) || rows.length < old.length || rows.length > old.length + 1) invalid()
  let last = -1
  return rows.map((r, i) => {
    if (!r || r.rank !== i) invalid()
    const threshold = amount(r.threshold),
      bps = amount(r.rate, 2)
    if (
      threshold <= last ||
      (!i && threshold !== 0) ||
      bps > 10000 ||
      (i < old.length && bps !== old[i])
    )
      invalid()
    last = threshold
    return { rank: i, threshold, bps }
  })
}
export type Presentation = {
  names: LocalizedText
  benefits: LocalizedText
  material: "ivory" | "silver" | "obsidian"
  color?: string
  ink?: string
}
export function translated(v: unknown, optional = false): LocalizedText {
  if (!v || typeof v !== "object") invalid()
  const obj = v as Record<string, unknown>
  const read = (k: string) => field(obj[k], optional ? 240 : 64, optional)
  return { en: read("en"), fr: read("fr"), ar: read("ar") }
}
export function appearance(v: Presentation): Presentation {
  if (!v || !["ivory", "silver", "obsidian"].includes(v.material)) invalid()
  const color = field(v.color, 7, true)
  if (color && !/^#[0-9a-f]{6}$/i.test(color)) invalid()
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
    .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4))
  return {
    names: translated(v.names),
    benefits: translated(v.benefits, true),
    material: v.material,
    ...(color
      ? { color, ink: r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.179 ? "#000000" : "#ffffff" }
      : {}),
  }
}
