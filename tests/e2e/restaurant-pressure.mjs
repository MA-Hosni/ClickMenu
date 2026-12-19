import { randomBytes, randomUUID } from "node:crypto"
import { createRequire } from "node:module"
import { setTimeout as pause } from "node:timers/promises"
import assert from "node:assert/strict"

// Fixed offered load deliberately ignores Retry-After to measure rejection.
// Never use the archive-shaped synthetic rows as authority for writes.
export async function pressureRun({ baseURL, pool, table, signal }) {
  assert.equal(new URL(baseURL).hostname, "127.0.0.1")
  const require = createRequire(import.meta.url)
  const period = process.argv.includes("--original-cadence") ? 30000 : 15000
  const {
    generateTrackingToken,
    hashTrackingToken,
  } = require("../../features/orders/crypto.ts")
  const clients = Array.from({ length: 80 }, () => ({
    id: randomUUID(),
    token: generateTrackingToken(),
  }))
  for (const { id, token } of clients) {
    signal.throwIfAborted()
    await pool.query(
      "INSERT INTO dine_in_orders (id,tracking_token_hash, request_hash,idempotency_key_hash,table_id,table_label_snapshot,status,subtotal_millimes,total_millimes,created_at,updated_at) SELECT $1,$2,$3,$4,id,label,'pending',7100,7100,$5,$5 FROM restaurant_tables LIMIT 1",
      [
        id,
        hashTrackingToken(token),
        randomBytes(32).toString("hex"),
        randomBytes(32).toString("hex"),
        Date.now(),
      ]
    )
  }
  const startTime = Date.now()
  const batch = (n, track, ip, offset) =>
    pressureWave({
      baseURL,
      clients,
      table,
      signal,
      startTime,
      n,
      track,
      ip,
      offset,
    })
  await Promise.all([
    ...[1, 10, 20, 40, 80].flatMap((n, i) =>
      [true, false].map((track) =>
        batch(n, track, "192.0.2." + n, i * 2000 + (track ? 0 : 1000))
      )
    ),
    (async () => {
      for (let i = 0; i < 600000 / period; i++)
        await batch(80, true, "192.0.2.99", 12000 + i * period)
    })(),
    (async () => {
      for (let i = 0; i < 8; i++)
        await batch(80, false, "192.0.2.99", 14000 + i * 15000)
    })(),
  ])
  console.log(
    (await pool.query("select count(*),max(count) from rate_limits")).rows
  )
}

export async function pressureWave({
  baseURL,
  clients,
  table,
  signal,
  startTime,
  n,
  track,
  ip,
  offset,
}) {
  assert.equal(new URL(baseURL).hostname, "127.0.0.1")
  const wait = (ms) => pause(Math.max(0, ms), undefined, { signal })

  await wait(startTime + offset - Date.now())
  const stats = {}
  await Promise.all(
    clients.slice(0, n).map(async ({ id, token }) => {
      signal.throwIfAborted()
      const t = performance.now()
      const headers = {
        "x-real-ip": ip,
        "x-forwarded-proto": "https",
        origin: "https://127.0.0.1",
        "content-type": "application/json",
      }
      const response = await fetch(
        baseURL +
          "/api/dine-in/" +
          (track ? "orders/" + id + "/tracking" : "context"),
        track
          ? {
              signal,
              headers: { ...headers, authorization: "Bearer " + token },
            }
          : {
              signal,
              method: "POST",
              headers,
              body: JSON.stringify({ tableToken: table }),
            }
      )
      await response.arrayBuffer()
      ;(stats[response.status + "-" + response.headers.get("retry-after")] ??=
        []).push(Math.round(performance.now() - t))
    })
  )
  console.log(
    Date.now() - startTime,
    track ? "T" : "C",
    n,
    JSON.stringify(
      Object.fromEntries(
        Object.entries(stats).map(([k, v]) => {
          const first = v[0]
          v.sort((a, b) => a - b)
          return [
            k,
            {
              n: v.length,
              first,
              p50: v[Math.ceil(v.length * 0.5) - 1],
              p95: v[Math.ceil(v.length * 0.95) - 1],
              max: v.at(-1),
            },
          ]
        })
      )
    )
  )
}
