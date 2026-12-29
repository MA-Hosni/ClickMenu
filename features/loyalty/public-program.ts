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
}

export function publicProgram(terms: PublishedTerms) {
  const { brand, levels, goal, enabled, kind, value, names, daily, minimum, days } = terms
  const maxBps = levels.reduce((max, level) => Math.max(max, level.bps), 0)
  const stamps = goal && enabled
    ? { goal, kind, names, value: Number(value), daily, minimum: Number(minimum), days }
    : null
  return { brand, levels, maxBps, stamps }
}
export type PublicProgram = ReturnType<typeof publicProgram>
