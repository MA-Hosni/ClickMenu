type Line = { id: string; unit: number; quantity: number; extras?: number }
type Benefit = { min?: number; max?: number } & (
  | { kind: "percent"; bps: number }
  | { kind: "fixed"; value: number }
  | { kind: "dish"; id: string; unit: number; extras: boolean }
)

function integer(n: number, minimum = 0) {
  if (!Number.isSafeInteger(n) || n < minimum) throw new RangeError("Invalid settlement value")
  return n
}

// Floor once, then distribute residual millimes by largest remainder and stable line ID.
export function quote(items: Line[], benefit?: Benefit) {
  if (new Set(items.map(i => i.id)).size !== items.length) throw new Error("Duplicate line")
  const lines = items.map(({ id, unit, quantity, extras = 0 }) => {
    const gross = integer(integer(unit) * integer(quantity, 1))
    const base = integer(unit - integer(extras))
    const selected = benefit?.kind === "dish" && benefit.id === id
    if (selected && integer(benefit.unit, 1) > quantity) throw new RangeError("Invalid unit")
    const eligible = benefit?.kind !== "dish" ? gross : selected ? benefit.extras ? unit : base : 0
    return { id, gross, eligible, discount: 0, net: gross, selectedUnit: selected ? benefit.unit : null }
  })
  if (benefit?.kind === "dish" && !lines.some(l => l.selectedUnit)) throw new Error("Missing line")
  const gross = lines.reduce((n, l) => integer(n + l.gross), 0)
  const eligible = lines.reduce((n, l) => n + l.eligible, 0)
  let discount = 0
  if (benefit && eligible >= integer(benefit.min ?? 0) && eligible) {
    let value = eligible
    if (benefit.kind === "percent") {
      if (integer(benefit.bps) > 10000) throw new RangeError("Invalid percentage")
      value = Number(BigInt(eligible) * BigInt(benefit.bps) / BigInt(10000))
    } else if (benefit.kind === "fixed") value = integer(benefit.value, 1)
    discount = Math.min(value, eligible, integer(benefit.max ?? eligible))
    let residual = discount
    const shares = lines.map(line => {
      const product = BigInt(line.eligible) * BigInt(discount)
      line.discount = Number(product / BigInt(eligible))
      residual -= line.discount
      return { line, remainder: product % BigInt(eligible) }
    })
    shares.sort((a,b) => Number(b.remainder - a.remainder) || (a.line.id < b.line.id ? -1 : 1))
    for (const { line } of shares) {
      if (residual > 0) { line.discount++; residual-- }
      line.net -= line.discount
    }
  }
  return { gross, eligible, discount, net: gross - discount, lines }
}

// One selected dish receives the actual reduction against its base first.
// A base-only quote cannot exceed that base, even without a cap.
export function payableExtras(line: { gross: number; discount: number; selectedUnit: number | null },
  base: number, quantity: number) {
  const covered = line.selectedUnit === null ? 0 : Math.max(0, line.discount - base)
  return line.gross - base * quantity - covered
}

export type Reward = {
  kind: "fixed" | "percent" | "dish" | "category" | "choice"
  value: number | null
  target: string | null
  extras: boolean
  min?: number
  max?: number
}

export function matches(item: { product: string | null; category: string | null }, reward: Reward) {
  return !!item.product && (reward.kind === "choice" ||
    reward.kind === "dish" && item.product === reward.target ||
    reward.kind === "category" && item.category === reward.target)
}

// One unit of a line is interchangeable only within its immutable option snapshot.
export function rewardQuote(items: (Line & { product: string | null; category: string | null })[],
  reward: Reward, line?: string) {
  const { kind, min, max, value, extras } = reward
  let benefit: Benefit
  if (kind === "fixed" || kind === "percent") {
    if (line || !value) return null
    benefit = kind === "fixed" ? { kind, value, min, max } : { kind, bps:value, min, max }
  } else {
    const item = items.find(i => i.id === line)
    if (!item || !matches(item, reward)) return null
    benefit = { kind:"dish", id:item.id, unit:1, extras, min, max }
  }
  const result = quote(items, benefit)
  return result.discount ? result : null
}

// Both sides independently construct these lines. Ordering does not change the agreement.
export function cartEvidence(lines: (Line & {
  product: string; category: string; options: [string, number][]
})[]) {
  return JSON.stringify(lines.map(({ id, product, category, quantity, unit, extras, options }) =>
    JSON.stringify([id, product, category, quantity, unit, extras, [...options].sort()])
  ).sort())
}

export function menuEligibility(item: {
  id: string; category: string; available: boolean; price: number; options: { price: number }[]
}, reward: Reward) {
  if (!item.available || !matches({ product: item.id, category: item.category }, reward)) return
  const qualifies = (extras: number) => rewardQuote([{
    id: item.id, product: item.id, category: item.category, quantity: 1, unit: item.price + extras, extras
  }], reward, item.id)
  if (qualifies(0)) return "eligible"
  if (reward.extras && qualifies(item.options.reduce((sum, o) => sum + o.price, 0))) return "conditional"
  if (reward.min && item.price < reward.min) return "minimum"
}
