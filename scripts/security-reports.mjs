import { createHash } from "node:crypto"
import reviewed from "./reviewed-requests.json" with { type: "json" }
import { readFileSync } from "node:fs"

const fingerprint = (text) => createHash("sha256").update(text).digest("hex")

// Only read a checked-in path from our review, never a path supplied by a report.
function reviewedRequest({ severity, id, location, identifiers }) {
  if (
    severity !== "High" ||
    identifiers?.[0]?.type !== "semgrep_id" ||
    identifiers[0].value !== "nodejs_scan.javascript-ssrf-rule-node_ssrf"
  )
    return false
  const entry = reviewed.find(
    (row) =>
      row.file === location?.file &&
      row.line === location.start_line &&
      row.id === id
  )
  return (
    !!entry &&
    entry.digest ===
      fingerprint(
        readFileSync(
          new URL("../" + entry.file, import.meta.url),
          "utf8"
        ).replaceAll("\r\n", "\n")
      )
  )
}

// The first MR scan includes these two immutable synthetic build URLs.
// Keep them in the counts. No exception applies to a later edit or another rule.
function reviewedPlaceholder({
  id,
  severity,
  location,
  identifiers,
  raw_source_code_extract,
}) {
  return (
    severity === "Critical" &&
    ((location?.commit?.sha === "b3672461514518177e93049746a885a60561ba5b" &&
      location.file === ".gitlab-ci.yml" &&
      [50, 51].includes(location.start_line)) ||
      // Same synthetic extract, retained in the incremental merge-base range.
      (location?.commit?.sha === "6d0f0319b4aa4d6004b07e637973442ef75e9e25" &&
        location.file === "docs/v3/OPERATIONAL_READINESS.md" &&
        location.start_line === 215 &&
        id ===
          "ca62ff12f7a54ffb9752d27493c5f018633f514969b3af4038a84c69e94c7452")) &&
    identifiers?.[0]?.type === "gitleaks_rule_id" &&
    identifiers[0].value === "Password in URL" &&
    typeof raw_source_code_extract === "string" &&
    fingerprint(raw_source_code_extract) ===
      "bd8470d76c53501de93a14d9edfdd2590cff63d16cd7c513ab546f1dda60384b"
  )
}

export function summarize(type, report) {
  if (
    report?.scan?.type !== type ||
    report.scan.status !== "success" ||
    !Array.isArray(report.vulnerabilities)
  )
    throw new Error("Incomplete scan")
  let blocked = 0
  for (const finding of report.vulnerabilities) {
    if (
      !["Critical", "High", "Medium", "Low", "Info", "Unknown"].includes(
        finding?.severity
      )
    )
      throw new Error("Invalid finding")
    if (
      type === "secret_detection"
        ? !reviewedPlaceholder(finding)
        : ["Critical", "High"].includes(finding.severity) &&
          !(report.scan.analyzer?.id === "semgrep" && reviewedRequest(finding))
    )
      blocked++
  }
  return { total: report.vulnerabilities.length, blocked }
}

const reports = [
  ["gl-sast-report.json", "sast", "semgrep"],
  ["gl-secret-detection-report.json", "secret_detection", "secrets"],
  ["gl-advanced-sast-report.json", "sast", "gitlab-advanced-sast"],
]

const nonblank = (value) => typeof value === "string" && value.trim() !== ""

export function verify(read, log = console.log) {
  let passed = true
  for (const [file, type, analyzer] of reports) {
    let phase = "missing or unreadable"
    try {
      const content = read(file)
      if (content === undefined && analyzer === "gitlab-advanced-sast") {
        log(
          analyzer,
          "optional report absent, inspect inherited job separately"
        )
        continue
      }
      phase = "missing or corrupt JSON"
      const report = JSON.parse(content)
      phase = "unsupported version or wrong analyzer"
      if (
        typeof report?.version !== "string" ||
        !/^15\.\d+\.\d+$/.test(report.version) ||
        report.scan?.analyzer?.id !== analyzer
      )
        throw new Error()
      phase = "invalid or unsuccessful scan"
      const { total, blocked } = summarize(type, report)
      for (const item of report.vulnerabilities) {
        if (
          !nonblank(item.id) ||
          !nonblank(item.location?.file) ||
          !Array.isArray(item.identifiers) ||
          !nonblank(item.identifiers[0]?.type) ||
          !nonblank(item.identifiers[0]?.value)
        )
          throw new Error()
      }
      const { messages = [] } = report.scan
      if (
        !Array.isArray(messages) ||
        messages.some((m) => !nonblank(m?.level) || !nonblank(m?.value))
      )
        throw new Error()
      const warnings = messages.filter((m) => /warn|error/i.test(m.level))
      const timeouts = messages.filter((m) =>
        /timeout|timed out/i.test(m.value)
      )
      log(
        analyzer,
        "completed. Findings",
        total,
        "blocking",
        blocked,
        "warnings",
        warnings.length,
        "timeouts",
        timeouts.length
      )
      if (analyzer === "semgrep")
        log("Check analyzer trace for rule timeouts omitted from JSON.")
      if (blocked) passed = false
    } catch {
      log(file, phase)
      passed = false
    }
  }
  return passed
}

if (
  import.meta.main &&
  !verify((file) => {
    try {
      return readFileSync(file, "utf8")
    } catch (error) {
      if (error.code === "ENOENT") return undefined
      throw error
    }
  })
)
  process.exitCode = 1
