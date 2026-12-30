export type Step = { id: string; threshold: number; reward: string; active: boolean }
export type Program = { active: boolean; welcome: number; rate: number; steps: Step[] }

// Only an untouched active reference can survive withdrawal without revalidation.
export function needsSelectionCheck(old: Program, enabled: boolean, step: Step) {
  const previous = old.steps.find((s) => s.id === step.id)
  return (
    step.active &&
    ((enabled && !old.active) ||
      !previous?.active ||
      previous.reward !== step.reward ||
      previous.threshold !== step.threshold)
  )
}

export function validateProgram(p: Program) {
  const integer = (n: number, min: number) => Number.isInteger(n) && n >= min && n <= 2147483647
  const key = (v: string) => typeof v === "string" && v.length > 0 && v.length <= 128
  return (
    !!p &&
    typeof p.active === "boolean" &&
    integer(p.welcome, 0) &&
    integer(p.rate, 1) &&
    p.rate <= 1000 &&
    Array.isArray(p.steps) &&
    p.steps.every(
      (s) => !!s && key(s.id) && key(s.reward) && integer(s.threshold, 1) && typeof s.active === "boolean"
    ) &&
    new Set(p.steps.map((s) => s.id)).size === p.steps.length &&
    new Set(p.steps.filter((s) => s.active).map((s) => s.threshold)).size ===
      p.steps.filter((s) => s.active).length
  )
}

// A new member, no earlier fractional remainder. PostgreSQL owns actual accrual.
export function simulate(p: Program, millimes: number) {
  const earned = p.active ? Number((BigInt(millimes) * BigInt(p.rate)) / BigInt(1000)) : 0
  const total = earned + (p.active ? p.welcome : 0)
  const steps = p.steps.filter((s) => p.active && s.active).sort((a, b) => a.threshold - b.threshold)
  return {
    earned,
    total,
    unlocked: steps.filter((s) => s.threshold <= total),
    next: steps.find((s) => s.threshold > total),
  }
}
