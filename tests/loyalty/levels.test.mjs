import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { test } from "node:test"
import "../support/register-types.mjs"
const { schedule, appearance } = createRequire(import.meta.url)(
  "../../features/admin/club/terms.ts"
)
const ids = ["join", "silver", "gold"]
const rows = ids.map((level, i) => ({
  level,
  threshold: ["0", "150", "500"][i],
  rate: ["0", "7,25", "10"][i],
  archived: false,
}))
test("stable identities survive reordering, multiple insertions and fractional rate edits", () => {
  const next = schedule(
    [
      ...rows,
      { level: null, threshold: "75", rate: "2.5", archived: false },
      { level: null, threshold: "900", rate: "15", archived: false },
    ],
    ids
  )
  assert.deepEqual(
    next.map((t) => t.threshold),
    [0, 75000, 150000, 500000, 900000]
  )
  assert.equal(next[2].level, "silver")
  assert.equal(next[2].bps, 725)
})
test("editing a tied archived card does not reorder the schedule", () => {
  const archived = { threshold: "150", archived: true }
  const proposed = [rows[0], { ...rows[2], ...archived }, { ...rows[1], ...archived }]
  assert.deepEqual(schedule(proposed, ids).map(t=>t.level), ids)
})
test("closed identity set, mandatory starting level and active threshold uniqueness", () => {
  for (const patch of [
    { level: "fake" },
    { level: "gold" },
    { threshold: "0" },
    { threshold: "-1" },
    { threshold: "500" },
    { rate: "100.01" },
    { rate: "1.111" },
  ])
    assert.throws(() =>
      schedule(
        rows.map((r, i) => (i === 1 ? { ...r, ...patch } : r)),
        ids
      )
    )
  assert.throws(() => schedule(rows.slice(0, 2), ids))
  assert.throws(() =>
    schedule([{ ...rows[0], archived: true }, ...rows.slice(1)], ids)
  )
  assert.equal(
    schedule(
      rows.map((r, i) => (i ? { ...r, archived: true } : r)),
      ids
    ).filter((r) => !r.archived).length,
    1
  )
})
test("server derives custom ink and rejects CSS", () => {
  const names = { en: "Club", ar: "نادي", fr: "Club" }
  const style = { names, benefits: names, material: "custom", ink: "red" }
  for (const color of ["#ffffff", "#ffff00", "#eeeeee", "#777777"])
    assert.equal(appearance({ ...style, color }).ink, "#000000")
  for (const color of ["#010101", "#830000", "#0000ff"])
    assert.equal(appearance({ ...style, color }).ink, "#ffffff")
  for (const color of ["", "red", "#fff", "url(x)", "#abcdef00"])
    assert.throws(() => appearance({ ...style, color }))
})
test("32 full multilingual levels and compact impact fit the independent request limits", () => {
  const labels = (n) => ({
    en: "W".repeat(n),
    fr: "é".repeat(n),
    ar: "ن".repeat(n),
  })
  const tiers = Array.from({ length: 32 }, (_, i) => ({
    level: i === 0 ? "join" : null,
    archived: false,
    rate: "12.50",
    threshold: String(i),
    material: "custom",
    color: "#343434",
    names: labels(64),
    benefits: labels(240),
  }))
  assert.equal(schedule(tiers, ["join"]).length, 32)
  assert.throws(() =>
    schedule([...tiers, { ...tiers.at(-1), threshold: "32" }], ["join"])
  )
  const levelPreview = tiers.map(({ level, threshold, rate, archived }) => ({
    level,
    threshold,
    rate,
    archived,
  }))
  assert.ok(
    Buffer.byteLength(
      JSON.stringify({ action: "read", section: "loyalty", levelPreview })
    ) < 8192
  )
  assert.ok(
    Buffer.byteLength(
      JSON.stringify({ action: "tiers", tiers, impact: "a".repeat(64) })
    ) < 131072
  )
})
test("archive, replace and restore preserve identity and reject active conflicts", () => {
  const saved = rows.map((r) => ({ ...r, archived: r.level === "silver" }))
  const replacement = { ...rows[1], level: null }
  assert.equal(
    schedule([...saved, replacement], ids).filter((r) => !r.archived).length,
    3
  )
  assert.throws(() => schedule([...rows, replacement], ids))
  assert.equal(
    schedule([...rows, { ...replacement, threshold: "75" }], ids)[2].level,
    "silver"
  )
})
test("fully eligible settlement examples use integer millimes and shared quote", () => {
  const { quote } = createRequire(import.meta.url)(
    "../../features/loyalty/quote.ts"
  )
  for (const [bps, discount, net] of [
    [0, 0, 23200],
    [300, 696, 22504],
    [500, 1160, 22040],
    [800, 1856, 21344],
    [1000, 2320, 20880],
    [1250, 2900, 20300],
    [1500, 3480, 19720],
  ]) {
    const actual = quote(
      [
        { id: "one", unit: 6800, quantity: 1 },
        { id: "two", unit: 4200, quantity: 1 },
        { id: "three", unit: 12200, quantity: 1 },
      ],
      { kind: "percent", bps }
    )
    assert.deepEqual(
      [actual.gross, actual.discount, actual.net],
      [23200, discount, net]
    )
    assert.equal(
      actual.lines.reduce((sum, l) => sum + l.discount, 0),
      discount
    )
  }
})
