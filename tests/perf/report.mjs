import { readFile } from "node:fs/promises"
import { report } from "./metrics.mjs"

const files = process.argv.slice(2)
if (!files.length) throw Error("Pass one or more baseline.json paths")
for (const [i, file] of files.entries()) {
  const data = JSON.parse(await readFile(file, "utf8"))
  const { groups, ...status } = report(data)
  console.log("Run", i + 1, data.config, status)
  console.table(groups)
  if (!status.valid) process.exitCode = 1
}
