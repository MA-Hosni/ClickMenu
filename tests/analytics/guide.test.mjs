import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

test("reporting guide reproduces each separate visit branch and the isolated campaign workflow", () => {
  const lines = readFileSync(new URL("../../docs/v3/REPORTING.md", import.meta.url), "utf8").split(
    /\r?\n/
  )
  const visit = "npm run test:e2e:visit"
  const rewards = visit + " -- --member=automatic --rewards"
  for (const command of [
    visit,
    visit + " -- --member=automatic",
    visit + " -- --member=cashier",
    visit + " -- --accounting",
    rewards,
    rewards + " --direct",
    rewards + " --later",
    rewards + " --remove",
    rewards + " --voucher --admin-issued --campaign-issued --lost-order",
    "npm run test:integration:schema",
    "npm run test:e2e:club -- --administration --campaigns --analytics",
  ])
    assert.ok(lines.includes(command), command)
})
