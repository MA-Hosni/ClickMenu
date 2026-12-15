import { after } from "next/server"
import type { Instrumentation } from "next"
import { report } from "./lib/monitoring/report"

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.CLICKMENU_ERROR_DSN) {
    try {
      const { start } = await import("./lib/monitoring/sdk")
      start(process.env.CLICKMENU_ERROR_DSN, process.env.CLICKMENU_ERROR_RELEASE ?? "", after)
    } catch {
      // A monitoring outage must not prevent server startup.
    }
  }
}

export const onRequestError: Instrumentation.onRequestError = (error, _request, context) => {
  report(error, "server", context.routePath)
}
