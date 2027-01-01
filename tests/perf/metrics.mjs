import assert from "node:assert/strict"

export function summarize(values) {
  const a = values.toSorted((x, y) => x - y)
  const n = a.length
  assert.ok(n && a.every((x) => Number.isFinite(x) && x >= 0))
  const mean = a.reduce((s, x) => s + x, 0) / n
  const rank = (p) => a[Math.ceil(p * n) - 1]
  return {
    n,
    min: a[0],
    median: (rank(0.5) + a[Math.floor(n / 2)]) / 2,
    mean,
    max: a.at(-1),
    sd: Math.sqrt(a.reduce((s, x) => s + (x - mean) ** 2, 0) / n),
    ...(n >= 20 && { p75: rank(0.75) }),
    ...(n >= 100 && { p95: rank(0.95) }),
    ...(n >= 500 && { p99: rank(0.99) }),
  }
}

const routes = new Set([
  "/api/me",
  "/api/admin/catalog",
  "/api/catalog/name",
  "/api/admin/club",
  "/api/admin/club/analytics",
  "/api/auth/login",
  "/api/admin/tables/overview",
  "/api/admin/history",
  "/api/dine-in/orders",
  "/api/dine-in/context",
  "/api/admin/dine-in/orders",
  "/api/admin/dine-in/orders/summary",
  "/api/club/session",
  "/api/club/wallet",
  "/api/admin/settlement",
  "/api/admin/operations",
  "/api/realtime/auth",
  "/api/dine-in/session",
])

export function endpoint(url) {
  const path = new URL(url, "http://localhost").pathname
  return routes.has(path) ? path : "other"
}

export function ledger() {
  const identities = new WeakMap()
  const rows = [],
    seen = new WeakMap()
  return {
    rows,
    start(req, phase) {
      assert.ok(!seen.has(req), "duplicate admission")
      const row = {
        phase,
        path: endpoint(req.url()),
        method: req.method(),
        at: performance.now(),
      }
      rows.push(row)
      identities.set(row, req.url())
      seen.set(req, row)
    },
    end(req, status) {
      const row = seen.get(req)
      assert.ok(row && !row.status, "unknown or duplicate completion")
      row.status = status
      row.ms = performance.now() - row.at
    },
    check(required) {
      for (const [i, row] of rows.entries()) {
        // ServiceGrid supersedes its initial read if SessionSync wins the race.
        // Preserve the cancelled attempt in the error totals even after replacement.
        if (
          row.phase === "setup" &&
          row.method === "GET" &&
          row.path === "/api/admin/tables/overview" &&
          row.status === "cancel" &&
          rows
            .slice(i + 1)
            .some(
              (next) =>
                next.phase === "setup" &&
                next.method === "GET" &&
                next.status === 200 &&
                identities.get(next) === identities.get(row)
            )
        ) {
          row.superseded = true
          continue
        }
        const expected =
          row.path === "/api/dine-in/orders" && row.method === "POST"
            ? 201
            : 200
        assert.equal(row.status, expected, row.phase + " " + row.path)
      }
      for (const path of required)
        assert.ok(
          rows.some((r) => r.path === path),
          "missing " + path
        )
    },
  }
}

export async function runStep(signal, work, close) {
  try {
    signal.throwIfAborted()
    const result = await work()
    signal.throwIfAborted()
    return result
  } finally {
    await close()
  }
}

export function report({ passed, requests, record }) {
  const errors = requests.filter(
    (r) =>
      r.status !==
      (r.path === "/api/dine-in/orders" && r.method === "POST" ? 201 : 200)
  ).length
  const samples = Object.groupBy(
    record.filter((r) => Number.isFinite(r.visible)),
    (r) => r.phase ?? r.action
  )
  const superseded = requests.filter(
    (r) => r.superseded && r.status === "cancel"
  ).length
  return {
    valid: passed && errors === superseded,
    superseded,
    requests: requests.length,
    errors,
    timeouts: requests.filter((r) => r.status === "timeout").length,
    errorRate: requests.length ? errors / requests.length : null,
    groups: Object.fromEntries(
      Object.entries(samples).map(([k, v]) => [
        k,
        summarize(v.map((r) => r.visible)),
      ])
    ),
  }
}
