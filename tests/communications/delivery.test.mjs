import "../support/register-types.mjs"
import { test } from "node:test"
import assert from "node:assert/strict"
import { once } from "node:events"
import { createServer } from "node:http"
import { createRequire } from "node:module"

const load = createRequire(import.meta.url)
const listen = async server => {
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  return String(server.address().port)
}

test("authorized maintenance sweeps artwork with mail disabled", async t => {
  const media = load("../../features/communications/artwork.ts")
  const cleanup = t.mock.method(media, "cleanupArtwork", async () => {})
  const { maintenance } = load("../../features/communications/worker.ts")
  delete process.env.CLUB_SMTP_CAPTURE_PORT
  delete process.env.CLUB_NOTIFICATIONS
  assert.deepEqual(await maintenance(), { enabled: false })
  assert.equal(cleanup.mock.callCount(), 1)
})

test("refused SMTP connection is safe to retry", async () => {
  const server = createServer()
  const port = await listen(server)
  server.close()
  await once(server, "close")
  Object.assign(process.env, { NODE_ENV: "test", CLUB_SMTP_CAPTURE_PORT: port })
  const { sender } = load("../../features/communications/smtp.ts")
  assert.equal(await sender()("staff@example.org", { text: "test", subject: "test" }), "offline")
})

test("campaign artwork falls back when storage stalls before or after headers", async () => {
  const requests = new Set()
  const server = createServer((req, res) => {
    requests.add(req.url.split("?")[0])
    if (req.url.includes("bbbbbbbb")) res.write("partial")
  })
  Object.assign(process.env, {
    AWS_ENDPOINT_URL_S3: "http://127.0.0.1:" + await listen(server),
    AWS_MAX_ATTEMPTS: "1", AWS_ACCESS_KEY_ID: "local", AWS_SECRET_ACCESS_KEY: "local", S3_BUCKET: "uploads",
    DATABASE_DRIVER: "postgres", DATABASE_URL: "postgresql://test:test@127.0.0.1:1/unused",
  })
  delete process.env.DATABASE_URL_POOLED
  const { artwork } = load("../../features/communications/artwork.ts")
  const timer = setInterval(() => server.closeAllConnections(), 6000)
  try {
    const start = Date.now()
    assert.deepEqual(await Promise.all(["a","b"].map(c => artwork(c.repeat(36)))), [undefined, undefined])
    assert.equal(requests.size, 2)
    assert.ok(Date.now() - start < 5500)
  } finally {
    clearInterval(timer)
    server.closeAllConnections()
    server.close()
  }
})
