export type Area = "browser" | "render" | "server" | "api" | "staff" | "checkout" |
  "settlement" | "database" | "catalog" | "image" | "tracking" | "realtime"

type Reporter = (error: Error, area: Area, path?: string) => void

// Next's instrumentation and route bundles can have distinct module caches.
export const runtime = globalThis as typeof globalThis & { clickMenuReport?: Reporter; monitoringReady?: Promise<void> }

export function report(error: unknown, area: Area, path?: string) {
  try {
    if (!runtime.clickMenuReport) {
      void runtime.monitoringReady?.then(() => {
        if (runtime.clickMenuReport) report(error, area, path)
      })
      return
    }
    if (error instanceof Error) {
      if ("digest" in error && typeof error.digest === "string" &&
        /^(NEXT_REDIRECT|NEXT_HTTP_ERROR_FALLBACK|DYNAMIC_SERVER_USAGE)(;|$)/.test(error.digest)) return
      if (typeof window !== "undefined" && (error.name === "AbortError" || error.name === "TimeoutError" ||
        /^(Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.?|The operation was aborted\.)$/.test(error.message))) return
      runtime.clickMenuReport(error, area, path)
    } else {
      runtime.clickMenuReport(new Error(), area, path)
    }
  } catch {
    // Observability must never participate in the outcome of a command.
  }
}
