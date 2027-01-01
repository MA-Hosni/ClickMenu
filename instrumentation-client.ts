import { report, runtime } from "./lib/monitoring/report"

import { clubTraversal } from "./lib/club-traversal"

window.addEventListener("popstate", (event) => clubTraversal.handle?.(event), true)

if (process.env.CLICKMENU_ERROR_DSN) {
  runtime.monitoringReady = import("./lib/monitoring/sdk")
    .then(({ start }) => start(process.env.CLICKMENU_ERROR_DSN!, process.env.CLICKMENU_ERROR_RELEASE ?? ""))
    .catch(() => undefined)
  function capture(error: unknown) {
    report(error, "browser", location.pathname)
  }
  window.addEventListener("error", event => { if (event.error) capture(event.error) })
  window.addEventListener("unhandledrejection", event => capture(event.reason))
}
