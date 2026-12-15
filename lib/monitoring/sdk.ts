import { captureException, flush, createTransport, init, type ErrorEvent } from "@sentry/nextjs"
import { safeEvent, routeTemplate } from "./privacy"
import { runtime } from "./report"

export function start(dsn: string, release: string, afterResponse?: (task: () => Promise<void>) => void) {
  if (!dsn || !release || runtime.clickMenuReport) return
  const seen = new WeakSet<Error>()
  // Bound repeated outages per runtime. Keys only contain finite labels.
  const lastSent = new Map<string, number>()
  const privacy = {
    // SDK 11 replaces sendDefaultPii with per-category collection controls.
    sendDefaultPii: false,
    dataCollection: {
      userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false,
      databaseQueryData: false, queues: false, stackFrameVariables: false, frameContextLines: 0,
    },
  }
  init({
    dsn, release, environment: "production", ...privacy,
    defaultIntegrations: false, enableOpenTelemetrySetup: false,
    sendClientReports: false, includeServerName: false, maxBreadcrumbs: 0,
    beforeSendLog: () => null, beforeSendMetric: () => null,
    tracePropagationTargets: [], beforeBreadcrumb: () => null,
    transport(options: Parameters<typeof createTransport>[0] & { url: string }): ReturnType<typeof createTransport> {
      const base = createTransport(options, async ({ body }) => {
        const response = await fetch(options.url, {
          method: "POST", body: body as BodyInit, credentials: "omit",
          redirect: "error", referrerPolicy: "no-referrer", cache: "no-store",
          signal: AbortSignal.timeout(3000), keepalive: true,
        })
        return {
          statusCode: response.status,
          headers: {
            "retry-after": response.headers.get("retry-after"),
            "x-sentry-rate-limits": response.headers.get("x-sentry-rate-limits"),
          },
        }
      })
      return {
        flush: base.flush,
        async send([, items]) {
          // Last boundary before SDK serialization. Drop trace headers, attachments,
          // sessions and all non-error envelopes, even if a plugin adds them.
          try {
            const item = items[0]
            if (items.length !== 1 || item[0].type !== "event") return {}
            const event = safeEvent(item[1] as ErrorEvent, release)
            if (!event) return {}
            const key = JSON.stringify([event.tags, event.exception?.values?.[0]?.type])
            const now = Date.now()
            if (now - (lastSent.get(key) ?? -Infinity) < 60_000) return {}
            lastSent.set(key, now)
            const id = crypto.randomUUID().replaceAll("-", "")
            return await base.send([{ event_id: id, sent_at: new Date().toISOString() }, [[{ type: "event" }, { ...event, event_id: id }]]])
          } catch {
            return {}
          }
        },
      }
    },
  })
  runtime.clickMenuReport = (error, area, path) => {
    if (seen.has(error)) return
    seen.add(error)
    captureException(error, { tags: { area, route: routeTemplate(path) } })
    afterResponse?.(async () => { await flush(1500).catch(() => false) })
  }
}
