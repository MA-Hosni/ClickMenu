import assert from "node:assert/strict"
import test from "node:test"
import { summarize } from "../scripts/security-reports.mjs"

test("require successful reports of the correct type and fail closed on missing results", () => {
  const ok = { scan: { status: "success", type: "sast" }, vulnerabilities: [] }
  assert.equal(summarize("sast", ok).blocked, 0)
  for (const value of [
    null,
    {},
    { scan: ok.scan },
    { ...ok, scan: { type: "sast", status: "failure" } },
  ])
    assert.throws(() => summarize("sast", value))
  assert.throws(() => summarize("secret_detection", ok))
})

test("redacted counts distinguish SAST triage, high confidence findings and possible secrets", () => {
  const report = (type) => ({
    scan: { type, status: "success" },
    vulnerabilities: [
      { severity: "Low", description: "private fixture" },
      { severity: "High", confidence: "High", message: "private fixture" },
    ],
  })
  assert.deepEqual(summarize("sast", report("sast")), { total: 2, blocked: 1 })
  assert.deepEqual(summarize("secret_detection", report("secret_detection")), {
    total: 2,
    blocked: 2,
  })
})
