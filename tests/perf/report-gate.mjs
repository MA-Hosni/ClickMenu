import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { join } from "node:path"

const endpoint = "**/api/admin/club/analytics?*"
const report = "[data-report]"
export const amountOf = (page) => page.locator(report + " dd bdi").first()

// Fetch the real result, but keep it out of the document until inspect finishes.
// Await the handler even on assertion failure. An aborted consumer can reject delivery.
export async function holdReport(
  page,
  start,
  inspect,
  { cancelled = false, delay = 0, status } = {}
) {
  const gate = Promise.withResolvers()
  let response, failure, delivery
  const intercept = (route) => {
    delivery = (async () => {
      try {
        const latency = delay ? new Promise((resolve) => setTimeout(resolve, delay)) : null
        response = status ? { status: () => status } : await route.fetch()
        await Promise.all([gate.promise, latency])
        await route.fulfill(status ? { status } : { response })
      } catch (error) {
        if (!response || !cancelled) failure = error
        await route.abort().catch(() => {})
      }
    })()
    return delivery
  }
  const replies = []
  const collect = (r) => {
    if (r.url().includes("/club/analytics?")) replies.push(r)
  }
  await page.route(endpoint, intercept, { times: 1 })
  page.on("response", collect)
  try {
    await start()
    await expect.poll(() => !!(response || failure)).toBe(true)
    if (failure) throw failure
    assert.equal(response.status(), status ?? 200)
    if (status) await inspect()
    else await inspect(await response.json(), new URL(response.url()).search)
    assert.equal(replies.length, 0, "response reached the page before release")
  } finally {
    gate.resolve()
    await delivery
    try {
      await page.unroute(endpoint, intercept)
      if (failure) throw failure
      if (!cancelled && response) {
        await expect.poll(() => replies.length).toBe(1)
        assert.equal(replies[0].status(), status ?? 200)
        // Synthetic error responses have no body. The caller checks the resulting error UI.
        if (!status) assert.equal(await replies[0].finished(), null)
      }
    } finally {
      page.off("response", collect)
    }
  }
}

export async function visibleLogout(observer, signer, record, dir, engine) {
  const data = observer.locator(report)
  const amount = await amountOf(observer).innerText()
  await expect(amountOf(signer)).toHaveText(amount)
  const button = (p, name) => p.getByRole("button", { name, exact: true }).first()
  await observer.evaluate(() => {
    const channel = new BroadcastChannel("clickmenu:admin-session-change")
    const state = (window.logoutProof = {
      events: [],
      hidden: document.hidden,
      signals: 0,
      restored: false,
    })
    const visibility = () => {
      state.hidden ||= document.hidden
      state.events.push(document.visibilityState)
    }
    document.addEventListener("visibilitychange", visibility)
    channel.onmessage = () => {
      state.signals++
      state.events.push("broadcast")
    }
    const watcher = new MutationObserver(() => {
      if (!document.querySelector("[data-report]")) {
        if (!state.removed) state.events.push("removed")
        state.removed = true
      } else if (state.removed) state.restored = true
    })
    watcher.observe(document.body, { childList: true, subtree: true })
    window.endProof = () => {
      channel.close()
      watcher.disconnect()
      document.removeEventListener("visibilitychange", visibility)
    }
  })
  const original = observer.url()
  try {
    await holdReport(
      observer,
      () => button(observer, "Refresh").click(),
      async ({ expiresAt }) => {
        assert.ok(expiresAt > Date.now() + 30000)
        await button(signer, "Account").click()
        await expect(data).toBeVisible()
        await expect(amountOf(observer)).toHaveText(amount)
        await expect(observer.locator('[aria-busy="true"]').filter({ has: data })).toBeVisible()
        if (engine === "chromium")
          await observer.screenshot({ path: join(dir, "before-logout.png") })
        const before = await observer.evaluate(() => {
          const s = window.logoutProof
          s.events.push("visible before sign-out")
          return [document.visibilityState, s.hidden, !!s.removed, s.signals]
        })
        assert.deepEqual(before, ["visible", false, false, 0])
        const [result] = await Promise.all([
          signer.waitForResponse((r) => r.url().endsWith("/api/auth/signout")),
          button(signer, "Sign out").click(),
        ])
        assert.ok(result.ok())
        await observer.waitForFunction(() => window.logoutProof?.signals > 0)
        await expect(data).toHaveCount(0)
        await expect(observer.locator("#admin-content [role=alert]")).toBeVisible()
        await expect(signer.locator(report)).toHaveCount(0)
        if (engine === "chromium")
          await observer.screenshot({ path: join(dir, "after-logout.png") })
      },
      { cancelled: true }
    )
    await observer.bringToFront()
    await observer.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())))
    )
    assert.equal(observer.url(), original)
    await expect(data).toHaveCount(0)
    const proof = await observer.evaluate(() => window.logoutProof)
    assert.equal(proof.hidden, false)
    assert.equal(proof.restored, false)
    assert.ok(proof.removed && proof.signals > 0)
    record.push({ action: "visible-logout", engine, amount, ...proof })
  } finally {
    await observer.evaluate(() => window.endProof())
  }
}
