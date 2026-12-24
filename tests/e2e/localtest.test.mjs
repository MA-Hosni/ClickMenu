import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { test } from "node:test"
import { isolate, localEndpoint } from "../../scripts/localtest.mjs"

test("localtest keeps OS discovery paths and drops workload credentials", () => {
  const env = { Path: "bin", TEMP: "scratch", DATABASE_URL: "private", DATABASE_URL_POOLED: "private",
    AWS_SECRET_ACCESS_KEY: "private", ABLY_API_KEY: "private", ABLY_CHANNEL_NAMESPACE: "main",
    REALTIME_ENABLED: "true", SITE_URL: "private", NODE_PATH: "private" }
  isolate(env)
  assert.deepEqual(env, { Path: "bin", TEMP: "scratch" })
})

test("disposable runners mask inherited staff publishing configuration", () => {
  const entry = new URL("../support/disable-realtime.mjs", import.meta.url)
  execFileSync(process.execPath, ["--import",entry.href,"-e",`
    const env = process.env
    if (env.REALTIME_ENABLED !== "false" || env.ABLY_API_KEY !== "" || env.ABLY_CHANNEL_NAMESPACE !== "")
      process.exit(1)
  `], { env: { REALTIME_ENABLED:"true", ABLY_CHANNEL_NAMESPACE:"main", ABLY_API_KEY:"fixture" } })
})

test("localtest rejects remote Docker destinations before provisioning", () => {
  for (const endpoint of ["npipe:////./pipe/dockerDesktopLinuxEngine", "unix:///var/run/docker.sock"])
    assert.equal(localEndpoint(endpoint), true)
  for (const endpoint of ["tcp://host:2376", "ssh://host", "npipe:////host/pipe/docker", "unix://host/path", ""])
    assert.equal(localEndpoint(endpoint), false)
})
