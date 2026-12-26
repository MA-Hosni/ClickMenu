import assert from "node:assert/strict"
import test from "node:test"
import { summarize } from "../scripts/security-reports.mjs"

test("only the two reviewed historical build placeholders are nonblocking", () => {
  const location = {
    file: ".gitlab-ci.yml",
    commit: { sha: "b3672461514518177e93049746a885a60561ba5b" },
    start_line: 50,
  }
  const finding = {
    severity: "Critical",
    identifiers: [{ type: "gitleaks_rule_id", value: "Password in URL" }],
    location,
  }
  const check = (changes) =>
    summarize("secret_detection", {
      scan: { type: "secret_detection", status: "success" },
      vulnerabilities: [{ ...finding, ...changes }],
    }).blocked
  assert.equal(check({}), 0)
  assert.equal(check({ location: { ...location, start_line: 51 } }), 0)
  for (const change of [
    { file: "app.ts" },
    { start_line: 52 },
    { commit: { sha: "new" } },
  ])
    assert.equal(check({ location: { ...location, ...change } }), 1)
  assert.equal(check({ identifiers: [] }), 1)
})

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
