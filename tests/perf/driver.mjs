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
    // Freeze the response boundary. Never charge later work to this response.
    for (const sample of [...trace.pool, ...trace.queries])
      if (sample.ms === undefined) sample.pending = true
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
    const callback = typeof args.at(-1) === "function" ? args.pop() : null
    // pg-pool can hand off a client synchronously inside another request's
    // release(). A reused pg socket can also dispatch the query callback.
    // Restore even an absent owner before the callback starts nested work.
    function invoke(...result) {
      return scope.run(trace, () => callback.apply(this, result))
    }
    if (!trace || trace.ms !== undefined) {
      if (callback) args.push(invoke)
      return original.apply(this, args)
    }
    const start = performance.now()
    const query = key === "query"
    const sql = query
      ? String(args[0]?.text ?? args[0])
          .trim()
          .toLowerCase()
      : ""
    const sample = { at: start - trace.start }
    if (!query)
      sample.saturated =
        this.idleCount === 0 && this.totalCount >= this.options.max
    if (query) {
      sample.op =
        sql.match(
          /^(begin|commit|rollback|select|update|insert|delete|with)\b/
        )?.[0] ?? "other"
      sample.relation =
        sql.match(/\b(?:from|into|update|join)\s+"?([a-z_]+)\b/)?.[1] ?? "-"
    }
    trace[query ? "queries" : "pool"].push(sample)
    const done = (error, value, finish) => {
      sample.native = performance.now() - start
      if (error) sample.failed = true
      const end = () => {
        sample.ms = performance.now() - start
        if (query) sample.rows = value?.rowCount
        finish()
      }
      if (query && trace.delay) setTimeout(end, trace.delay)
      else end()
    }
    try {
      if (callback)
        return original.call(this, ...args, function (...result) {
          done(result[0], result[1], () => invoke.apply(this, result))
        })
      return original.apply(this, args).then(
        (value) =>
          new Promise((resolve) => done(null, value, () => resolve(value))),
        (error) =>
          new Promise((_, reject) => done(error, null, () => reject(error)))
      )
    } catch (error) {
      sample.failed = true
      sample.ms = sample.native = performance.now() - start
      throw error
    }
  }
}
observe(pg.Client.prototype, "query")
observe(pg.Pool.prototype, "connect")
