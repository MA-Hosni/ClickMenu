// Preload only in the disposable Next child. Never export SQL, arguments or URLs.
import assert from "node:assert/strict"
import { AsyncLocalStorage } from "node:async_hooks"
import { Server } from "node:http"
import { appendFileSync, readFileSync } from "node:fs"
import { join } from "node:path"
import pg from "pg"
import { endpoint } from "./metrics.mjs"

const dir = process.env.CM_PERF_DIR
assert.ok(
  dir &&
    process.env.DATABASE_DRIVER === "postgres" &&
    new URL(process.env.DATABASE_URL).hostname === "127.0.0.1" &&
    !process.env.DATABASE_URL_POOLED
)
const scope = new AsyncLocalStorage()
const emit = Server.prototype.emit
Server.prototype.emit = function (event, ...args) {
  const [req, res] = args
  if (event !== "request" || !req.url.startsWith("/api/"))
    return emit.call(this, event, ...args)
  const start = performance.now()
  const delay = Number(readFileSync(join(dir, "delay"), "utf8"))
  assert.ok([0, 5, 15, 30, 50, 100].includes(delay))
  const trace = { path: endpoint(req.url), start, delay, queries: [], pool: [] }
  res.once("close", () => {
    trace.ms = performance.now() - start
    trace.status = res.writableFinished ? res.statusCode : "aborted"
    trace.rss = process.memoryUsage.rss()
    appendFileSync(join(dir, "server.ndjson"), JSON.stringify(trace) + "\n")
  })
  return scope.run(trace, () => emit.call(this, event, ...args))
}

// Delay completion once per driver call, including callback-based pool queries.
function observe(proto, key) {
  const original = proto[key]
  proto[key] = function (...args) {
    const trace = scope.getStore()
    if (!trace) return original.apply(this, args)
    const start = performance.now()
    const query = key === "query"
    const sql = query
      ? String(args[0]?.text ?? args[0])
          .trim()
          .toLowerCase()
      : ""
    const sample = { at: start - trace.start }
    if (query) {
      sample.op =
        sql.match(
          /^(begin|commit|rollback|select|update|insert|delete|with)\b/
        )?.[0] ?? "other"
      sample.relation =
        sql.match(/\b(?:from|into|update|join)\s+"?([a-z_]+)\b/)?.[1] ?? "-"
    }
    trace[query ? "queries" : "pool"].push(sample)
    const done = (value, finish) => {
      sample.native = performance.now() - start
      const end = () => {
        sample.ms = performance.now() - start
        if (query) sample.rows = value?.rowCount
        finish()
      }
      if (query && trace.delay) setTimeout(end, trace.delay)
      else end()
    }
    if (typeof args.at(-1) === "function") {
      const callback = args.pop()
      return original.call(this, ...args, (...result) =>
        done(result[1], () => callback(...result))
      )
    }
    return original
      .apply(this, args)
      .then(
        (value) => new Promise((resolve) => done(value, () => resolve(value)))
      )
  }
}
observe(pg.Client.prototype, "query")
observe(pg.Pool.prototype, "connect")
