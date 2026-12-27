export function change(current: number, previous: number | null) {
  if (previous === null) return null
  const difference = current - previous
  if (![current, previous, difference].every(Number.isSafeInteger))
    throw new RangeError("Unsafe report value")
  return difference || 0
}

// UTC is a calendar coordinate for these date-only strings, never the browser zone.
export function interval(first: string, step: number, to: string) {
  const start = Date.parse(first)
  const end = Math.min(Date.parse(to), start + (step - 1) * 86400000)
  return { end: new Date(end).toISOString().slice(0, 10), days: 1 + (end - start) / 86400000 }
}
