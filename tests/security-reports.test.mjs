import assert from "node:assert/strict"
import { qrSvg } from "../lib/qr-svg.ts"
import test from "node:test"
import reviewed from "../scripts/reviewed-requests.json" with { type: "json" }
import { summarize } from "../scripts/security-reports.mjs"
import { readFileSync } from "node:fs"

test("M09-B build example is credential-free and confined to local pg", () => {
  const doc = readFileSync(
    new URL("../docs/v3/OPERATIONAL_READINESS.md", import.meta.url),
    "utf8"
  )
  const urls = doc.match(/postgres(?:ql)?:\/\/[^\s'"`]+/gi)
  assert.ok(urls?.length)
  for (const value of urls) {
    const url = new URL(value)
    assert.ok(
      url.hostname === "127.0.0.1" &&
        !url.username &&
        !url.password &&
        !url.search
    )
  }
  assert.ok(doc.includes("$env:DATABASE_DRIVER='postgres'"))
  assert.ok(doc.includes("$env:DATABASE_URL_POOLED=$null"))
})

test("only the original synthetic M09-B report entry is reviewed", () => {
  const location = {
    commit: { sha: "6d0f0319b4aa4d6004b07e637973442ef75e9e25" },
    file: "docs/v3/OPERATIONAL_READINESS.md",
    start_line: 215,
  }
  const finding = {
    id: "ca62ff12f7a54ffb9752d27493c5f018633f514969b3af4038a84c69e94c7452",
    location,
    severity: "Critical",
    identifiers: [{ type: "gitleaks_rule_id", value: "Password in URL" }],
    raw_source_code_extract: [
      "postgres:",
      "//placeholder",
      ":",
      "placeholder",
      "@127.0.0.1",
    ].join(""),
  }
  const check = (changes) =>
    summarize("secret_detection", {
      scan: {
        type: "secret_detection",
        status: "success",
        analyzer: { id: "secrets" },
      },
      vulnerabilities: [{ ...finding, ...changes }],
    })
  assert.deepEqual(check({}), { total: 1, blocked: 0 })
  for (const change of [
    { id: "different" },
    { severity: "High" },
    { raw_source_code_extract: "changed" },
    { identifiers: [{ type: "other", value: "Password in URL" }] },
    { identifiers: [{ type: "gitleaks_rule_id", value: "other" }] },
    ...[
      { start_line: 214 },
      { start_line: 216 },
      { file: "docs/v3/HANDOFF.md" },
      { commit: { sha: "later" } },
    ].map((patch) => ({ location: { ...location, ...patch } })),
  ])
    assert.equal(check(change).blocked, 1)
})

test("only the two reviewed historical build placeholders are nonblocking", () => {
  const location = {
    file: ".gitlab-ci.yml",
    commit: { sha: "b3672461514518177e93049746a885a60561ba5b" },
    start_line: 50,
  }
  const finding = {
    severity: "Critical",
    raw_source_code_extract: [
      "postgres:",
      "//placeholder",
      ":",
      "placeholder",
      "@127.0.0.1",
    ].join(""),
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
  assert.equal(check({ severity: "High" }), 1)
  assert.equal(check({ identifiers: [] }), 1)
  assert.equal(check({ raw_source_code_extract: "different" }), 1)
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

test("Club and table QR renderers encode URL data only as fixed SVG geometry", async () => {
  const svg = await qrSvg("https://example.invalid/club?label=Olive&lang=fr")
  assert.doesNotMatch(svg, /Olive|example\.invalid|href=/)
  assert.deepEqual(
    [...new Set(Array.from(svg.matchAll(/<([a-z]+)/g), (match) => match[1]))],
    ["svg", "path"]
  )
})

const source = (vulnerabilities = []) => ({
  version: "15.2.4",
  scan: { type: "sast", status: "success", analyzer: { id: "semgrep" } },
  vulnerabilities,
})

test("all unresolved High and Critical results block independent of confidence", () => {
  for (const severity of ["High", "Critical"])
    for (const confidence of [undefined, "Low", "Confirmed"])
      assert.equal(
        summarize("sast", source([{ severity, confidence }])).blocked,
        1
      )
})

test("each reviewed request still matches its source before CI", () => {
  for (const { file, line, id } of reviewed) {
    const finding = {
      id,
      severity: "High",
      location: { file, start_line: line },
      identifiers: [
        {
          type: "semgrep_id",
          value: "nodejs_scan.javascript-ssrf-rule-node_ssrf",
        },
      ],
    }
    assert.equal(
      summarize("sast", source([finding])).blocked,
      0,
      `Review the changed request boundary in ${file}:${line} before publication`
    )
  }
})

test("review is tied to the exact file, line, severity, finding and rule", () => {
  const finding = {
    id: "c70ff5c3dfbaef39a3d66bdfa8dcd5a4d6f3af92286038ff45417f6f6838b4be",
    severity: "High",
    location: { file: "components/admin/history/reads.ts", start_line: 14 },
    identifiers: [
      {
        type: "semgrep_id",
        value: "nodejs_scan.javascript-ssrf-rule-node_ssrf",
      },
    ],
  }
  const check = (changes) =>
    summarize("sast", source([{ ...finding, ...changes }])).blocked
  assert.equal(check({}), 0)
  for (const change of [
    { id: "another" },
    { severity: "Critical" },
    { identifiers: [] },
    { location: { ...finding.location, start_line: 15 } },
    { location: { ...finding.location, file: "other.ts" } },
  ])
    assert.equal(check(change), 1)
})

test("required files, optional reports, duplicate analyzers and safe error output", async () => {
  const { verify } = await import("../scripts/security-reports.mjs")
  const files = new Map()
  const run = () => {
    let output = []
    const ok = verify(
      (name) => files.get(name),
      (...args) => output.push(args.join(" "))
    )
    return [ok, output.join(" ")]
  }
  assert.equal(run()[0], false)
  files.set("gl-sast-report.json", JSON.stringify(source()))
  files.set(
    "gl-secret-detection-report.json",
    JSON.stringify({
      ...source(),
      scan: {
        type: "secret_detection",
        status: "success",
        analyzer: { id: "secrets" },
      },
    })
  )
  assert.equal(run()[0], true)
  const mandatory = "gl-sast-report.json"
  const valid = files.get(mandatory)
  const medium = {
    id: "fixture",
    severity: "Medium",
    location: { file: "example.ts" },
    identifiers: [{ type: "semgrep_id", value: "example" }],
  }
  files.set(mandatory, JSON.stringify(source([medium])))
  assert.equal(run()[0], true)
  for (const invalid of [
    { id: " " },
    { location: { file: "" } },
    { identifiers: [{ type: "semgrep_id", value: true }] },
    { identifiers: [{ value: "example" }] },
  ]) {
    files.set(mandatory, JSON.stringify(source([{ ...medium, ...invalid }])))
    assert.equal(run()[0], false)
  }
  files.set(mandatory, JSON.stringify({ ...source(), version: ["15.2.4"] }))
  assert.equal(run()[0], false)
  files.set(mandatory, valid)
  const optional = "gl-advanced-sast-report.json"
  files.set(optional, JSON.stringify(source()))
  assert.equal(run()[0], false)
  const advanced = source()
  advanced.scan.analyzer.id = "gitlab-advanced-sast"
  advanced.scan.messages = [{ level: "warn", value: "timeout private fixture" }]
  files.set(optional, JSON.stringify(advanced))
  assert.equal(run()[0], true)
  assert.match(run()[1], /warnings 1.*timeouts 1/)
  assert.doesNotMatch(run()[1], /private fixture/)
  for (const messages of [
    null,
    [{}],
    [{ level: "warn", value: ["private fixture"] }],
    [{ level: false, value: "private fixture" }],
  ]) {
    files.set(
      optional,
      JSON.stringify({ ...advanced, scan: { ...advanced.scan, messages } })
    )
    const [passed, output] = run()
    assert.equal(passed, false)
    assert.doesNotMatch(output, /private fixture/)
  }
  for (const invalid of [
    "private fixture",
    JSON.stringify({ ...advanced, vulnerabilities: [{ severity: "Medium" }] }),
    JSON.stringify({ ...advanced, version: "99.0.0" }),
    JSON.stringify({
      ...advanced,
      scan: { ...advanced.scan, status: "failure" },
    }),
  ]) {
    files.set(optional, invalid)
    assert.equal(run()[0], false)
    assert.doesNotMatch(run()[1], /private fixture/)
  }
})
