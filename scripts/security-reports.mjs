import { readFileSync } from "node:fs"

// The first MR scan includes these two immutable synthetic build URLs.
// Keep them in the counts. No exception applies to a later edit or another rule.
function reviewedPlaceholder({ location, identifiers }) {
  return (
    location?.commit?.sha === "b3672461514518177e93049746a885a60561ba5b" &&
    location.file === ".gitlab-ci.yml" &&
    [50, 51].includes(location.start_line) &&
    identifiers?.[0]?.type === "gitleaks_rule_id" &&
    identifiers[0].value === "Password in URL"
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
    if (typeof finding?.severity !== "string")
      throw new Error("Invalid finding")
    if (
      type === "secret_detection"
        ? !reviewedPlaceholder(finding)
        : ["Critical", "High"].includes(finding.severity) &&
          ["High", "Confirmed"].includes(finding.confidence)
    )
      blocked++
  }
  return { total: report.vulnerabilities.length, blocked }
}

if (import.meta.main) {
  for (const type of ["sast", "secret_detection"]) {
    const file = "gl-" + type.replace("_", "-") + "-report.json"
    try {
      const { total, blocked } = summarize(
        type,
        JSON.parse(readFileSync(file, "utf8"))
      )
      console.log(type, "completed. Findings", total, "blocking", blocked)
      if (blocked) process.exitCode = 1
    } catch {
      // Parser errors may contain fragments of a secret.
      console.error(file, "missing, invalid or unsuccessful")
      process.exitCode = 1
    }
  }
}
