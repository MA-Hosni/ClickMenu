import assert from "node:assert/strict"
import { test } from "node:test"
import { isolate, localEndpoint } from "../../scripts/localtest.mjs"

test("localtest keeps OS discovery paths and drops workload credentials", () => {
  const env = { Path: "bin", TEMP: "scratch", DATABASE_URL: "private", DATABASE_URL_POOLED: "private",
    AWS_SECRET_ACCESS_KEY: "private", ABLY_API_KEY: "private", SITE_URL: "private", NODE_PATH: "private" }
  isolate(env)
  assert.deepEqual(env, { Path: "bin", TEMP: "scratch" })
})

test("localtest rejects remote Docker destinations before provisioning", () => {
  for (const endpoint of ["npipe:////./pipe/dockerDesktopLinuxEngine", "unix:///var/run/docker.sock"])
    assert.equal(localEndpoint(endpoint), true)
  for (const endpoint of ["tcp://host:2376", "ssh://host", "npipe:////host/pipe/docker", "unix://host/path", ""])
    assert.equal(localEndpoint(endpoint), false)
})
