import test from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import "../support/register-types.mjs"
const { birthdayRange, shiftDay, anniversary, correctionValid } = createRequire(
  import.meta.url
)("../../features/admin/club/birthday-window.ts")
test("birthday windows count civil dates including both boundaries", () => {
  for (const [prior, following, first, last, count] of [
    [0, 0, "2028-01-01", "2028-01-01", 1],
    [3, 3, "2027-12-29", "2028-01-04", 7],
    [0, 1, "2028-01-01", "2028-01-02", 2],
    [1, 0, "2027-12-31", "2028-01-01", 2],
    [365, 0, "2027-01-01", "2028-01-01", 366],
  ])
    assert.deepEqual(
      birthdayRange("2028-01-01", {
        mode: "relative",
        prior: String(prior),
        following: String(following),
      }),
      { first, last, count }
    )
  for (const prior of ["365", "", "-1", "1.5"])
    assert.equal(
      birthdayRange("2028-01-01", { mode: "relative", prior, following: "1" }),
      null
    )
  assert.equal(shiftDay("2028-02-28", 1), "2028-02-29")
  assert.equal(shiftDay("2027-03-14", 1), "2027-03-15")
  assert.equal(anniversary("2000-02-29", 2027), "2027-02-28")
  assert.equal(anniversary("2000-02-29", 2028), "2028-02-29")
})
test("fixed dates never recur or normalize invalid days", () => {
  const fixed = (first, last) =>
    birthdayRange("2030-01-01", { mode: "dates", first, last })
  assert.equal(fixed("2027-02-29", "2027-03-01"), null)
  assert.equal(fixed("2027-12-31", "2027-01-01"), null)
  assert.deepEqual(fixed("2027-12-31", "2028-01-01"), {
    first: "2027-12-31",
    last: "2028-01-01",
    count: 2,
  })
})
test("correction requires a changed valid birthday and a bounded reason", () => {
  const check = (date, reason) =>
    correctionValid(date, reason, "2000-01-01", "2026-12-31")
  for (const d of ["2000-01-01", "2001-02-29", "2027-01-01"])
    assert.equal(check(d, "Verified"), false)
  for (const reason of ["", "  ", "x".repeat(501)])
    assert.equal(check("2000-02-29", reason), false)
  assert.equal(check("2000-02-29", "x".repeat(500)), true)
})
