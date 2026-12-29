import assert from "node:assert/strict"
import { createRequire } from "node:module"
import test from "node:test"
import "../support/register-types.mjs"
const { draft, terms, changeType } = createRequire(import.meta.url)(
  "../../features/admin/club/reward-draft.ts"
)
const labels = { en: "Tea", fr: "Thé", ar: "شاي" }
const source = {
  id: "old",
  definition: "original",
  kind: "dish",
  labels: { ...labels, description: labels },
  minimum: "23200",
  maximum: "6800",
  extras: true,
  target: "tea",
  days: 10,
}
test("a copy preserves terms and translations without identity", () => {
  const copy = draft(source, true)
  assert.equal(copy.definition, undefined)
  assert.notEqual(copy.names.fr, labels.fr)
  assert.deepEqual(copy.description, labels)
  assert.deepEqual(terms(copy), {
    kind: "dish",
    value: null,
    target: "tea",
    min: 23200,
    max: 6800,
    extras: true,
  })
})
test("switching type drops incompatible fields and validates exact precision", () => {
  const v = changeType(draft(source), "percent")
  assert.equal(v.target, "")
  assert.equal(v.extras, false)
  assert.equal(v.maximum, "")
  assert.equal(terms({ ...v, value: "12,35" }).value, 1235)
  for (const value of ["100.01", "1.111", "0", ""]) assert.throws(() => terms({ ...v, value }))
  for (const kind of ["dish", "category"]) assert.throws(() => terms(changeType(v, kind)))
  assert.equal(terms(changeType(v, "choice")).value, null)
  const fixed = { ...changeType(v, "fixed"), value: "23.200" }
  assert.equal(terms(fixed).value, 23200)
  for (const patch of [
    { days: "0" },
    { days: "365001" },
    { minimum: "-1" },
    { maximum: "0" },
    { value: "1.2345" },
  ])
    assert.throws(() => terms({ ...fixed, ...patch }))
})
