import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { writeFile } from "node:fs/promises"

// Dedicated profiling only. Keep GC and rate-window waits out of navigation timing.
export async function directoryMemory(page, pool, client, output) {
  assert.ok(client)
  const input = page.locator("[name=q]")
  const rows = page.locator("[data-customer]")
  const measures = []
  let calls = 0
  page.on("request", (r) => {
    if (r.url().endsWith("/api/admin/club") && r.postDataJSON().section === "customers") calls++
  })
  async function sample(stage) {
    await client.send("HeapProfiler.collectGarbage")
    const { usedSize } = await client.send("Runtime.getHeapUsage")
    measures.push({ stage, usedSize, calls })
  }
  async function submit(index) {
    const value = "page+" + index + "@test"
    await input.fill(value)
    await input.press("Enter")
    await expect(rows).toHaveCount(1)
    await expect(rows.first().locator("small")).toHaveText(value)
  }
  await sample("initial")
  for (let i = 1; i <= 300; i++) {
    if (i % 25 === 1) {
      const {
        rows: [budget],
      } = await pool.query(
        "select count,window_start from rate_limits where key like 'clubAdmin:%' order by window_start desc,count desc limit 1"
      )
      const remaining = Number(budget.window_start) + 60000 - Date.now()
      if (budget.count + 30 > 180 && remaining > 0)
        await new Promise((resolve) => setTimeout(resolve, remaining))
    }
    await submit(i)
    if (i % 100 === 0) {
      await sample(String(i))
      console.log("queries", i)
    }
  }
  assert.equal(calls, 300)
  for (const i of [299, 298, 297, 300]) await submit(i)
  assert.equal(calls, 300)
  await submit(296)
  assert.equal(calls, 301)
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }))
  )
  await expect(rows).toHaveCount(0)
  await expect(input).toHaveValue("")
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }))
  )
  await expect(rows).toHaveCount(20)
  assert.equal(calls, 302)
  await page.evaluate(() => window.dispatchEvent(new Event("clickmenu:admin-session-change")))
  await expect(rows).toHaveCount(0)
  await expect(input).toHaveCount(0)
  await sample("loss")
  await writeFile(output + "/memory.json", JSON.stringify(measures))
}
