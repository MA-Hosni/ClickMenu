import { readdir } from "node:fs/promises"

// Fail deployment even if the upload plugin silently skipped deletion.
const assets = await readdir(".next/static", { recursive: true })
if (assets.some(asset => asset.endsWith(".map"))) {
  throw new Error("Public source maps detected. Stop deployment and check private source-map upload.")
}
