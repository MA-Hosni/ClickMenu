import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { mkdir } from "node:fs/promises"
import { digits } from "../support/smtp.mjs"

const session = "**/api/club/session"
const logout = "**/api/club/logout"
const alert = "main > [role=alert]"
const once = { times: 1 }
const resume = page => page.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })))
const read = page => page.evaluate(async () => (await (await fetch("/api/club/session")).json()).member?.email)
const throttle = seconds => route => route.fulfill({
  status: 429, headers: { "Retry-After": String(seconds) }, json: { error: "rate_limited" },
})

export async function races(open, base, pool, sink, details) {
  const url = base + "/club"
  const join = p => p.locator('a[href="#join"]').first()
  const send = p => p.locator("form button").click()
  const code = p => p.locator('[name="code"]')
  async function prepare(p, email) {
    await pool.query("UPDATE rate_limits SET window_start=0 WHERE key LIKE 'club:resend:%' OR key LIKE 'club:sends:%'")
    await p.goto(url + "#login")
    await p.locator('[name="email"]').fill(email)
    const n = sink.messages.length
    await send(p)
    await expect.poll(() => sink.messages.length).toBeGreaterThan(n)
    await code(p).fill(digits(sink.messages[n]))
  }
  const p = await open(390)
  const context = p.context()
  await p.clock.install()
  await p.goto(url + "#login")
  await p.locator('[name="email"]').fill("unregistered@example.org")
  await send(p)
  await expect(code(p)).toBeVisible()
  await p.keyboard.press("Escape")
  await join(p).click()
  await expect(p.locator('[name="fullName"]')).toBeVisible()
  await p.keyboard.press("Escape")
  await p.locator('a[href="#login"]').first().click()
  await p.getByText("Change email").click()
  await expect(p.locator('[name="email"]')).toBeVisible()
  await expect(p.locator("form button")).toBeDisabled()
  await p.locator('[name="email"]').fill("another@example.org")
  await send(p)
  await expect(code(p)).toBeVisible()
  // Expire the caller's deadline while another verifier holds the browser lock.
  let submitted = 0
  p.on("request", r => { if (r.url().endsWith("/challenges/verify")) submitted++ })
  await p.evaluate(() => new Promise(ready => {
    navigator.locks.request("cm-club-verify", () => new Promise(release => {
      window.unlockVerify = release
      const original = AbortSignal.timeout
      AbortSignal.timeout = () => {
        AbortSignal.timeout = original
        const controller = new AbortController()
        window.expireVerify = () => controller.abort()
        return controller.signal
      }
      ready()
    }))
  }))
  await code(p).fill("123456")
  await send(p)
  await p.evaluate(() => window.expireVerify())
  await expect(p.locator("form [role=alert]")).toContainText("Try again")
  await p.evaluate(() => window.unlockVerify())
  assert.equal(submitted, 0)
  await p.clock.fastForward(601000)
  await expect(p.locator('[name="email"]')).toBeVisible()

  await p.route(session, throttle(60), once)
  await resume(p)
  await expect(p.locator(alert)).toContainText("60")
  await p.clock.fastForward(2000)
  await expect(p.locator(alert)).toContainText("58")
  await p.route(session, throttle(30), once)
  await resume(p)
  await expect(p.locator(alert)).toContainText("30")
  await p.clock.setSystemTime(await p.evaluate(() => Date.now() + 31000))
  await p.route(session, route => route.abort(), once)
  await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")))
  await expect(p.locator(alert + " button")).toBeEnabled()
  await p.locator(alert + " button").click()
  await expect(join(p)).toBeVisible()
  await context.close()
  console.log("PASS Club purpose isolation, restart, challenge expiry and absolute retry replacement")

  const a = await open(390)
  const ctx = a.context()
  const peer = await ctx.newPage()
  peer.setDefaultTimeout(10000)
  const second = "club@example.org"
  // Simulate an independent sign-in without delivering its notification to the old view.
  async function replace(email) {
    const other = await open(390)
    await prepare(other, email)
    await send(other)
    await other.locator("[data-account]").click()
    await expect(other.getByText("Sign out")).toBeVisible()
    await ctx.addCookies((await other.context().cookies()).filter(c => c.name === "cm-member"))
    await other.context().close()
  }
  await prepare(a, details.email)
  const checking = Promise.withResolvers()
  const allow = Promise.withResolvers()
  await a.route(session, async route => {
    checking.resolve()
    await allow.promise
    await route.continue()
  }, once)
  await send(a)
  await checking.promise
  await peer.goto(base + "/api/health/live")
  assert.equal(await read(peer), details.email)
  await replace(second)
  allow.resolve()
  await expect(a.locator(alert)).toContainText("session changed")
  await expect(a.locator("main")).not.toContainText("Élise")
  const dir = process.env.CLUB_CORRECTION_DIR
  if (dir) {
    await mkdir(dir, { recursive: true })
    for (const lang of ["en", "fr", "ar"]) {
      await a.locator("header select").selectOption(lang)
      await expect(a.locator("html")).toHaveAttribute("lang", lang)
      await a.screenshot({ path: dir + "/changed-" + lang + ".png" })
    }
    await a.locator("header select").selectOption("en")
  }
  await a.locator(alert + " button").click()
  await expect(a.locator("h1")).toContainText("Élise")
  await peer.goto(url)
  await expect(peer.locator("h1")).toContainText("Élise")
  await peer.getByText("Show at the till").click()
  await expect(peer.getByRole("dialog")).toBeVisible()
  await a.route(logout, route => route.abort(), once)
  if(await a.locator("[data-account]").isVisible())await a.locator("[data-account]").click()
  await a.getByText("Sign out").click()
  for (const tab of [a, peer]) {
    await expect(tab.locator(alert)).toContainText("still unconfirmed")
    await expect(tab.locator("main dl, dialog[open]")).toHaveCount(0)
  }
  await replace(details.email)
  const stale = a.waitForResponse(r => r.url().endsWith("/logout"))
  if(await a.locator("[data-account]").isVisible())await a.locator("[data-account]").click()
  await a.getByText("Sign out").click()
  assert.equal((await stale).status(), 409)
  await expect(peer.getByRole("dialog")).toHaveCount(0)
  await expect(peer.locator(alert)).toContainText("session changed")
  await expect(a.locator(alert)).toContainText("session changed")
  assert.equal(await read(a), details.email)
  await a.locator(alert + " button").click()
  await expect(a.locator("h1")).toContainText(details.fullName)
  console.log("PASS overlapping authentication and stale logout preserve the successor")

  const revoked = Promise.withResolvers()
  const release = Promise.withResolvers()
  await a.route(logout, async route => {
    const response = await route.fetch()
    revoked.resolve(response.status())
    await release.promise
    await route.fulfill({ response })
  }, once)
  if(await a.locator("[data-account]").isVisible())await a.locator("[data-account]").click()
  await a.getByText("Sign out").click()
  assert.equal(await revoked.promise, 200)
  await resume(peer)
  await expect(join(peer)).toBeVisible()
  await prepare(peer, second)
  await send(peer)
  await expect(peer.locator("h1")).toContainText("Élise")
  const delayed = a.waitForResponse(r => r.url().endsWith("/logout"))
  release.resolve()
  await delayed
  await expect(a.locator(alert)).toContainText("session changed")
  await a.locator(alert + " button").click()
  await expect(a.locator("h1")).toContainText("Élise")
  assert.equal(await read(a), second)

  // Pause consumption of a real, already received profile. The subsequent
  // invalidation read must fail independently of that old response.
  await peer.evaluate(() => {
    const original = window.fetch
    window.fetch = async (...args) => {
      if (args[0] !== "/api/club/session") return original(...args)
      window.fetch = original
      const response = await original(...args)
      const profile = await response.json()
      if (!profile.member) throw new Error("Expected an active fixture session")
      const gate = Promise.withResolvers()
      window.releaseProfile = gate.resolve
      await gate.promise
      return Response.json(profile)
    }
  })
  await resume(peer)
  await peer.waitForFunction(() => !!window.releaseProfile)
  await peer.route(session, route => route.abort(), once)
  await a.route(logout, async route => {
    await route.fetch()
    await route.abort()
  }, once)
  await a.route(session, route => route.abort(), once)
  if(await a.locator("[data-account]").isVisible())await a.locator("[data-account]").click()
  await a.getByText("Sign out").click()
  await expect(a.locator(alert)).toContainText("confirm sign-out")
  await expect(peer.locator(alert)).toBeVisible()
  if (dir) await a.screenshot({ path: dir + "/uncertain-en.png" })
  await peer.evaluate(() => {
    window.releaseProfile()
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  })
  for (const tab of [peer, a]) {
    await expect(tab.locator("main")).not.toContainText("Élise")
    await tab.locator(alert + " button").click()
    await expect(join(tab)).toBeVisible()
  }
  await ctx.close()
  console.log("PASS delayed logout, uncertain logout, sibling invalidation and stale read suppression")

  const expiring = await open(390)
  await prepare(expiring, second)
  await expiring.clock.install()
  await expiring.route(session, async route => {
    const response = await route.fetch()
    const data = await response.json()
    await route.fulfill({ response, json: { ...data, expiresAt: data.serverTime + 30000 } })
  }, once)
  await send(expiring)
  await expect(expiring.locator("h1")).toContainText("Élise")
  await expiring.getByText("Show at the till").click()
  await expect(expiring.getByRole("dialog")).toBeVisible()
  await expiring.context().clearCookies({ name: "cm-member" })
  await expiring.clock.fastForward(31000)
  await expect(join(expiring)).toBeVisible()
  await expect(expiring.locator("dialog")).toHaveCount(0)
  await expiring.context().close()
  console.log("PASS visible session expiry revalidates with the server")
}
