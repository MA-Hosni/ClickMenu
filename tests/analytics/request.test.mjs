import test from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import "tsx/cjs"

const { GET } = createRequire(import.meta.url)("../../app/api/admin/club/analytics/route.ts")
test("report intent and trusted ingress precede session lookup", async () => {
  const previous = { ...process.env }
  const base = "https://menu.example"
  const marker = { "x-clickmenu-report": "1" }
  async function check(expected, headers, url = base) {
    const response = await GET(
      new Request(url + "/api/admin/club/analytics?period=all", { headers })
    )
    assert.equal(response.status, expected)
    assert.match(response.headers.get("cache-control"), /private.*no-store/)
    if (expected === 403) assert.deepEqual(await response.json(), { error: "forbidden" })
  }
  try {
    Object.assign(process.env, {
      NODE_ENV: "production",
      TRUSTED_INGRESS_MODE: "vercel",
      TRUSTED_CLIENT_IP_HEADER: "x-real-ip",
      SITE_URL: base,
      TRUSTED_ADDITIONAL_ORIGINS: "",
    })
    await check(403, {
      "sec-fetch-site": "cross-site",
      "sec-fetch-mode": "navigate",
    })
    await check(403, {
      ...marker,
      origin: "https://outside.invalid",
      "x-forwarded-host": "outside.invalid",
    })
    await check(403, { ...marker, "sec-fetch-site": "same-site" })
    await check(403, { ...marker, "sec-fetch-dest": "document" })
    await check(403, { ...marker, origin: "null" })
    await check(403, marker, "http://menu.example")
    await check(503, marker)
    const staffFetch = { ...marker, "x-real-ip": "192.0.2.1" }
    await check(401, staffFetch)
    await check(401, {
      ...staffFetch,
      "sec-fetch-site": "same-origin",
      "sec-fetch-mode": "cors",
      "sec-fetch-dest": "empty",
      origin: base,
    })
    await check(401, { ...staffFetch, "x-forwarded-proto": "https" }, "http://internal.invalid")
    process.env.NODE_ENV = "development"
    await check(401, marker, "http://127.0.0.1:3202")
    await check(401, { ...marker, origin: "http://127.0.0.1:3202" }, "http://127.0.0.1:3202")
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]
    Object.assign(process.env, previous)
  }
})
