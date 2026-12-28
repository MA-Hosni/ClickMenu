import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { createRequire } from "node:module"
import test from "node:test"
import "tsx/cjs"
import "../support/register-types.mjs"

const load = createRequire(import.meta.url)
const worker = load("../../features/communications/worker.ts")
const { GET } = load("../../app/api/maintenance/communications/route.ts")

test("only configured maintenance outside Preview dispatches work", async (t) => {
  const previous = process.env
  t.after(() => { process.env = previous })
  const key = randomUUID()
  process.env = { VERCEL_ENV: "development" }
  const run = t.mock.method(worker, "maintenance", async () => ({ enabled: false }))

  async function call(authorization, status) {
    const request = new Request("https://menu.invalid/api/maintenance/communications", {
      headers: { authorization },
    })
    const response = await GET(request)
    assert.equal(response.status, status)
    assert.match(response.headers.get("cache-control"), /private.*no-store/)
    if (status !== 200) assert.equal(await response.text(), "")
    return response
  }

  const authorized = "Bearer " + key
  await call(authorized, 404)
  process.env.CRON_SECRET = key
  process.env.VERCEL_ENV = "preview"
  await call(authorized, 404)
  process.env.VERCEL_ENV = "development"
  await call("Bearer " + randomUUID(), 404)
  assert.equal(run.mock.callCount(), 0)

  assert.deepEqual(await (await call(authorized, 200)).json(), { enabled: false })
  assert.equal(run.mock.callCount(), 1)
  run.mock.mockImplementation(async () => { throw new Error("synthetic worker detail") })
  await call(authorized, 503)
  assert.equal(run.mock.callCount(), 2)
})
