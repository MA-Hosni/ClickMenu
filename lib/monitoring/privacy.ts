import type { ErrorEvent, StackFrame } from "@sentry/nextjs"

// Exact routes win over a sibling [id] (notably overview and summary).
const staticRoutes = new Set([
  "/", "/menu", "/club", "/admin", "/admin/categories", "/admin/club", "/admin/history", "/admin/login", "/admin/menu",
  "/admin/orders", "/admin/qr", "/admin/restaurant", "/admin/tables",
  "/api/admin/activity", "/api/admin/auth/change-password", "/api/admin/catalog",
  "/api/admin/catalog/review", "/api/admin/club", "/api/admin/club/analytics", "/api/admin/club/campaigns", "/api/maintenance/communications", "/api/admin/dine-in/orders", "/api/admin/dine-in/orders/summary",
  "/api/admin/history", "/api/admin/images", "/api/admin/images/cleanup", "/api/admin/operations",
  "/api/admin/ownership/reset", "/api/admin/sessions",
  "/api/admin/sessions/revoke-all", "/api/admin/settings/ordering", "/api/admin/settlement", "/api/admin/settlement/member",
  "/api/admin/tables", "/api/admin/tables/overview", "/api/auth/login", "/api/auth/signout",
  "/api/club/account", "/api/club/challenges", "/api/club/challenges/verify", "/api/club/wallet", "/api/club/session", "/api/club/logout",
  "/api/catalog", "/api/catalog/name", "/api/dine-in/context", "/api/dine-in/orders", "/api/dine-in/session",
  "/api/health/db", "/api/health/live", "/api/me", "/api/orders", "/api/realtime/auth",
])
const dynamicRoutes = [
  "/t/[token]", "/track/[orderId]", "/api/images/[id]", "/api/dine-in/orders/[id]/tracking",
  "/api/admin/tables/[id]", "/api/admin/tables/[id]/recover", "/api/admin/tables/[id]/rotate",
  "/api/admin/dine-in/orders/[id]",
]

export function routeTemplate(path = "") {
  const pathname = path.split(/[?#]/, 1)[0]
  if (staticRoutes.has(pathname)) return pathname
  const parts = pathname.split("/")
  return dynamicRoutes.find(route => {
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

// Turbopack emits named modules as well as anonymous hashes. Keep the
// reviewed stems finite so no user-controlled module or path can pass through.
const serverModules = new Set([
  "app_api_staff-delivery_ts", "app_global-error_tsx", "db_index_ts", "lib",
  "features", "features_admin", "features_admin_auth_auth-store_ts", "features_admin_auth_management_ts",
  "features_catalog", "features_catalog_admin-catalog-handlers_ts", "features_catalog_catalog-validation_ts",
  "features_orders_crypto_ts", "features_orders_session_ts", "features_orders_settlement_ts",
  "features_realtime", "features_storefront", "features_tables", "features_tables_table-operations_ts",
  "components_admin_auth_AdminLoginPage_tsx", "components_admin_categories_CategoriesPage_tsx",
  "components_admin_layout_AdminShell_tsx", "components_admin_menu_AdminMenuPage_tsx",
  "components_admin_orders_OrdersPage_tsx", "components_admin_restaurant_RestaurantPage_tsx",
  "components_customer_ordering_CustomerOrderTracking_tsx", "components_customer_restaurant_RestaurantPage_tsx",
  "components_ui_button_tsx", "components_ui_dialog_tsx", "components_ui_tabs_tsx", "components_ui_textarea_tsx",
])
const actionModules = new Set([...staticRoutes, ...dynamicRoutes].map(route =>
  "server_app" + (route === "/" ? "" : route.replaceAll("/", "_")) +
    (route.startsWith("/api/") ? "_route_actions" : "_page_actions")
))

function chunk(filename = "") {
  if (/[?#\r\n]/.test(filename)) return
  const path = filename.replaceAll("\\", "/")
  const browser = /\/_next\/static\/chunks\/(?:turbopack-)?[a-z0-9_~-]{13}\.js$/.exec(path)
  if (browser) return "app://" + browser[0]
  const server = /\/\.next\/server\/chunks\/(?:ssr\/)?([^/]+)$/.exec(path)
  if (!server) return
  const name = server[1]
  const namedChunk = /^(.+)_[a-z0-9_~-]{13}\._\.js$/.exec(name)
  // The standalone build shortens _next-internal to 1oeh on long route names.
  const action = /^(?:_next-internal|1oeh)_(server_app.+)_[a-z0-9_~-]{13}\.js$/.exec(name)
  if (name === "[turbopack]_runtime.js" || /^(?:\[root-of-the-server\]_)?_?[a-z0-9_~-]{13}\._\.js$/.test(name) ||
    (namedChunk && serverModules.has(namedChunk[1])) || (action && actionModules.has(action[1]))) {
    return "app://" + server[0]
  }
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
    exception: { values: [{
      type, value: "ClickMenu " + area + " failure",
      ...(frames.length ? { stacktrace: { frames } } : {}),
    }] },
    ...(images?.length ? { debug_meta: { images } } : {}),
  }
}
