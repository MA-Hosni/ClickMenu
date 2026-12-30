import { parseMajorUnits } from "../../../lib/money"
import { ApiError } from "../../../lib/api-error"
import type { LocalizedText } from "../../../lib/types"

// Tier publication sends the entire multilingual schedule in one command.
export const clubBodyLimit = (action: unknown) =>
  action === "tiers" ? 128 * 1024 : 8192

export function invalid(): never {
  throw new ApiError("invalid_request", 400)
}
export function stale(): never {
  throw new ApiError("bill_changed", 409)
}
export function field(v: unknown, max = 120, optional = false) {
  if (
    typeof v !== "string" ||
    v.length > max ||
    (!optional && !v.trim()) ||
    /[\u0000-\u001f]/.test(v)
  )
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
  const n =
    digits === 3
      ? parseMajorUnits(s)
      : Number(whole + fraction.padEnd(digits, "0"))
  if (n === null || !Number.isSafeInteger(n)) invalid()
  return n
}
export function positive(v: unknown) {
  const n = amount(v, 0)
  if (!n || n > 2147483647) invalid()
  return n
}
export function schedule(input: unknown, existing: string[]) {
  if (
    !Array.isArray(input) ||
    !existing.length ||
    input.length < existing.length ||
    input.length > Math.max(32, existing.length)
  )
    invalid()
  const remaining = new Set(existing),
    used = new Set<number>()
  const rows = input.map((r, index) => {
    if (
      !r ||
      typeof r.archived !== "boolean" ||
      (r.level === null ? r.archived : !remaining.delete(r.level))
    )
      invalid()
    const threshold = amount(r.threshold),
      bps = amount(r.rate, 2)
    if (
      bps > 10000 ||
      (threshold === 0) !== (r.level === existing[0]) ||
      (!threshold && r.archived) ||
      (!r.archived && used.has(threshold))
    )
      invalid()
    if (!r.archived) used.add(threshold)
    return {
      level: r.level as string | null,
      archived: r.archived as boolean,
      threshold,
      bps,
      index,
    }
  })
  if (remaining.size) invalid()
  return rows
    .sort(
      (a, b) =>
        a.threshold - b.threshold ||
        Number(a.archived) - Number(b.archived) ||
        // An edit appends the draft to the input. Preserve the published
        // order of archived cards sharing the same threshold.
        existing.indexOf(a.level ?? "") - existing.indexOf(b.level ?? "")
    )
    .map((r, rank) => ({ ...r, rank }))
}
export const metals = {
  ivory: "#f4edde",
  silver: "#c5cbd1",
  graphite: "#383c42",
  champagne: "#dfc494",
  rose: "#e4b5a4",
  obsidian: "#191a1f",
  emerald: "#104c40",
  sapphire: "#143660",
  burgundy: "#661c34",
  custom: "#43316d",
}
export function inkFor(color: string) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
    .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4))
  return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.179 ? "#000000" : "#ffffff"
}
export type Presentation = {
  names: LocalizedText
  benefits: LocalizedText
  material: keyof typeof metals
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
  if (
    !v ||
    typeof v.material !== "string" ||
    !Object.hasOwn(metals, v.material)
  )
    invalid()
  const color = field(v.color, 7, true)
  if (v.color !== color || (color && !/^#[0-9a-f]{6}$/i.test(color))) invalid()
  if (v.material === "custom" && !color) invalid()
  return {
    names: translated(v.names),
    benefits: translated(v.benefits, true),
    material: v.material,
    ...(color ? { color, ink: inkFor(color) } : {}),
  }
}
