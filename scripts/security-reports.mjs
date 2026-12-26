import { readFileSync } from "node:fs"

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
      type === "secret_detection" ||
      (["Critical", "High"].includes(finding.severity) &&
        ["High", "Confirmed"].includes(finding.confidence))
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
