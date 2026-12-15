import type { ErrorEvent, StackFrame } from "@sentry/nextjs"

const routes = [
  "/t/[token]", "/track/[orderId]", "/api/images/[id]", "/api/dine-in/orders/[id]/tracking",
  "/api/admin/tables/[id]", "/api/admin/tables/[id]/recover", "/api/admin/tables/[id]/rotate",
  "/api/admin/dine-in/orders/[id]", "/api/admin/settlement", "/api/dine-in/orders",
  "/menu", "/admin", "/admin/orders", "/admin/tables", "/admin/menu", "/admin/login",
]

export function routeTemplate(path = "") {
  const parts = path.split(/[?#]/, 1)[0].split("/")
  return routes.find(route => {
    const pattern = route.split("/")
    return parts.length === pattern.length &&
      pattern.every((part, i) => part.startsWith("[") ? !!parts[i] : part === parts[i])
  }) ?? "other"
}

function knownDebugId(id: string) {
  const registry = globalThis as typeof globalThis & {
    _debugIds?: Record<string, string>
    _sentryDebugIds?: Record<string, string>
  }
  return /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) &&
    [registry._debugIds, registry._sentryDebugIds].some(ids => ids && Object.values(ids).includes(id))
}

function chunk(filename = "") {
  const asset = /\/(_next\/static\/chunks\/[a-z0-9_~-]{13}|\.next\/server\/chunks\/(?:ssr\/)?(?:\[root-of-the-server\]_)?_?[a-z0-9_~-]{13}\._)\.js$/.exec(filename)
  return asset ? "app://" + asset[0] : undefined
}

function frame({ filename, lineno, colno }: StackFrame) {
  const file = chunk(filename)
  return file && Number.isSafeInteger(lineno) && Number.isSafeInteger(colno)
    ? [{ filename: file, lineno, colno, in_app: true }] : []
}

// Reconstruct rather than redact. Never forward arbitrary SDK extensions,
// message text, function names, source context, request or scope data.
export function safeEvent(event: ErrorEvent, release: string): ErrorEvent | null {
  const area = event.tags?.area
  if (typeof area !== "string" ||
    !/^(browser|render|server|api|staff|checkout|settlement|database|catalog|image|tracking|realtime)$/.test(area)) return null
  const exception = event.exception?.values?.[0]
  if (!exception) return null
  const type = ["Error", "TypeError", "RangeError", "ReferenceError", "SyntaxError"].find(t => t === exception.type) ?? "Error"
  const frames = exception.stacktrace?.frames?.flatMap(frame).slice(-20) ?? []
  const images = event.debug_meta?.images?.flatMap(image => {
    const file = chunk(image.code_file)
    return file && frames.some(f => f.filename === file) && knownDebugId(image.debug_id)
      ? [{ type: "sourcemap" as const, code_file: file, debug_id: image.debug_id }] : []
  })
  const route = routeTemplate(String(event.tags?.route ?? ""))
  return {
    type: undefined, level: "error", environment: "production", release, platform: "javascript",
    tags: { area, route },
    fingerprint: ["{{ default }}", area, route],
    exception: { values: [{ type, value: "ClickMenu " + area + " failure", stacktrace: { frames } }] },
    ...(images?.length ? { debug_meta: { images } } : {}),
  }
}
