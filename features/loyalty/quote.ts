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
