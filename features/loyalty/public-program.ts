import type { LocalizedText } from "../../lib/types"
import type { Presentation } from "../admin/club/terms"

type Level = { rank: number; threshold: number; bps: number; presentation: Presentation | null }
export type PublicPoints={welcome:number;rate:number;steps:{
  threshold:number;kind:string;name:LocalizedText;item:LocalizedText|null;days:number;value:number;minimum:number;maximum:number;extras:boolean
}[]}
export type PublishedTerms = {
  points:PublicPoints|null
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
  return { brand, levels, maxBps, stamps,points:terms.points }
}
export type PublicProgram = ReturnType<typeof publicProgram>
