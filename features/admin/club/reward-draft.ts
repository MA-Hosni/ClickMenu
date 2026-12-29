import { formatMajorUnitsInput } from "../../../lib/money"
import type { Reward } from "../../loyalty/quote"
import type { ClubData } from "./read"
import { amount, invalid, positive } from "./terms"

export type Offer = ClubData["offers"][number]
export type Kind = Reward["kind"]
export const kinds = ["percent", "fixed", "dish", "category", "choice"] as const
export const languages = ["en", "fr", "ar"] as const
const blank = { en: "", fr: "", ar: "" }
export function draft(o?: Offer, copy = false) {
  const kind = (o?.kind ?? "percent") as Kind
  const names = { ...blank, en: o?.labels?.en ?? "", fr: o?.labels?.fr ?? "", ar: o?.labels?.ar ?? "" }
  if (copy)
    for (const l of languages)
      if (names[l]) {
        const suffix = { en: " · Copy", fr: " · Copie", ar: " · نسخة" }[l]
        names[l] = names[l].slice(0, 64 - suffix.length).replace(/[\uD800-\uDBFF]$/, "") + suffix
      }
  return {
    kind,
    names,
    description: { ...blank, ...o?.labels?.description },
    days: String(o?.days ?? 30),
    target: o?.retired ? "" : (o?.target ?? ""),
    extras: o?.extras ?? false,
    value: o?.value
      ? kind === "fixed"
        ? formatMajorUnitsInput(Number(o.value))
        : String(Number(o.value) / 100)
      : "",
    minimum: Number(o?.minimum) ? formatMajorUnitsInput(Number(o?.minimum)) : "",
    maximum: o?.maximum ? formatMajorUnitsInput(Number(o.maximum)) : "",
  }
}
export type Draft = ReturnType<typeof draft>
export function changeType(d: Draft, kind: Kind): Draft {
  return d.kind === kind
    ? d
    : { ...d, kind, value: "", target: "", maximum: "", minimum: "", extras: false }
}
export function terms(d: Draft): Reward {
  const { kind } = d
  const value = kind === "fixed" ? amount(d.value) : kind === "percent" ? amount(d.value, 2) : null
  const target = kind === "dish" || kind === "category" ? d.target : null
  const max = d.maximum ? amount(d.maximum) : undefined
  if (
    !kinds.includes(kind) ||
    target === "" ||
    max === 0 ||
    value === 0 ||
    (kind === "percent" && Number(value) > 10000) ||
    positive(d.days) > 365000
  )
    invalid()
  return { kind, value, target, min: amount(d.minimum || "0"), max, extras: value === null && d.extras }
}
