import type { LocalizedText } from "../../lib/types"
import type { Presentation } from "../admin/club/terms"

type Level = { rank: number; threshold: number; bps: number; presentation: Presentation | null }
export type PublishedTerms = {
  brand: string | null
  levels: Level[]
  goal: number | null
  daily: number
  minimum: string
  enabled: boolean
  names: LocalizedText | null
  kind: string | null
  value: string | null
  days: number | null
  maximum: string | null
  redemption: string | null
  extras: boolean | null
}

export function publicProgram(terms: PublishedTerms) {
  const { brand, levels, goal, enabled, kind, value, names, daily, minimum, days } = terms
  const maxBps = levels.reduce((max, level) => Math.max(max, level.bps), 0)
  // Only an unassigned prize may use the starter headline.
  const identified =
    (kind !== "dish" && kind !== "category") || (names?.en?.trim() && names.fr?.trim() && names.ar?.trim())
  const stamps =
    goal && enabled && identified
      ? {
          goal,
          kind,
          names,
          value: Number(value),
          daily,
          minimum: Number(minimum),
          days,
          maximum: Number(terms.maximum || 0),
          redemption: Number(terms.redemption || 0),
          extras: terms.extras,
        }
      : null
  return { brand, levels, maxBps, stamps }
}
export type PublicProgram = ReturnType<typeof publicProgram>
