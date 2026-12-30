import assert from "node:assert/strict"
import { createRequire } from "node:module"
import test from "node:test"
import "../support/register-types.mjs"
const { simulate, validateProgram } = createRequire(import.meta.url)("../../features/loyalty/program.ts")
const program = {
  active: true,
  welcome: 250,
  rate: 5,
  steps: [500, 1000].map((n) => ({ id: "points:" + n, threshold: n, reward: "points:" + n, active: true })),
}
test("cumulative milestones never consume points", () => {
  for (const [bill, total, count] of [
    [0, 250, 0],
    [20, 350, 0],
    [50, 500, 1],
    [100, 750, 1],
    [150, 1000, 2],
    [500, 2750, 2],
  ]) {
    const result = simulate(program, bill * 1000)
    assert.equal(result.total, total)
    assert.equal(result.unlocked.length, count)
  }
  assert.equal(simulate({ ...program, active: false }, 200000).total, 0)
  assert.equal(simulate({ ...program, welcome: 1000 }, 0).unlocked.length, 2)
  assert.equal(simulate(program, 199).earned, 0)
  assert.equal(simulate(program, 200).earned, 1)
})
test("validate rates, unique thresholds and stable identities", () => {
  assert.ok(validateProgram(program))
  for (const rate of [0, 0.1, Infinity, 2147483648])
    assert.equal(validateProgram({ ...program, rate }), false)
  for (const threshold of [500, 0, -1])
    assert.equal(
      validateProgram({
        ...program,
        steps: [...program.steps, { ...program.steps[0], id: "new", threshold }],
      }),
      false
    )
  assert.equal(
    validateProgram({ ...program, steps: [...program.steps, { ...program.steps[0], threshold: 1500 }] }),
    false
  )
})
