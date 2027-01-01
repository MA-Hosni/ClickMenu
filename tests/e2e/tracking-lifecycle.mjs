import assert from "node:assert/strict"
import { expect } from "@playwright/test"

const entry = (p) => p.locator("[data-club-entry]").first()
const menu = (p) => p.locator('a[href="/menu"]').first().click()
const forget = (p) =>
  p.getByRole("button", { name: "Forget this order on this browser" })

export async function trackingSync(page, peer, url, name, pending = false) {
  await peer.goto("/club?section=profile")
  await page.goto(url)
  await forget(page).waitFor()
  let captured
  const release = Promise.withResolvers()
  let reads = 0,
    writes = 0
  await page.route("**/api/club/session", async (route) => {
    if (++reads > 1) return route.continue()
    const response = await route.fetch()
    captured = await response.json()
    if (pending) await release.promise
    await route.fulfill({ response })
  })
  peer.on("request", (r) => {
    if (r.url().endsWith("/api/club/account") && "revision" in r.postDataJSON())
      writes++
  })
  try {
    const began = Date.now()
    await menu(page)
    await entry(page).waitFor()
    await expect.poll(() => captured !== undefined).toBe(true)
    const old = captured
    if (!pending) await entry(page).locator("svg").waitFor()
    await page.evaluate(() => {
      window.sameTrackingDocument = true
    })
    await page.goBack()
    await forget(page).waitFor()
    await expect(entry(page)).toHaveCount(0)
    assert.ok(
      await page.evaluate(() => window.sameTrackingDocument && !document.hidden)
    )
    await page.evaluate(() => {
      const channel = new BroadcastChannel("cm-club")
      channel.onmessage = ({ data }) => {
        if (data?.profile) {
          channel.close()
          window.delivered = data
        }
      }
    })
    // Edit only after the receiver is back on Tracking. Starting a new
    // route in the development server can remount the peer during compilation.
    await peer.locator("[data-club-edit]").click()
    const field = peer.locator("input[name=fullName]")
    const previous = await field.inputValue()
    assert.notEqual(previous, name)
    await field.fill(name)
    assert.equal(old.member.fullName, previous)
    const [response] = await Promise.all([
      peer.waitForResponse((r) => r.url().endsWith("/api/club/account")),
      peer.locator("form [type=submit]").click(),
    ])
    assert.equal(response.status(), 200)
    const saved = await response.json()
    assert.equal(saved.fullName, name)
    assert.equal(saved.revision, response.request().postDataJSON().revision + 1)
    await page.waitForFunction(() => !!window.delivered)
    const change = await page.evaluate(() => window.delivered)
    assert.deepEqual(Object.keys(change).sort(), ["profile", "revision"])
    assert.ok(
      change.profile === old.generation && change.revision === saved.revision
    )
    assert.equal(reads, 1, "Tracking must not eagerly fetch the session")
    release.resolve()
    await menu(page)
    await entry(page).locator("svg").waitFor()
    await entry(page).click()
    await expect(page.locator("h1")).toContainText(name)
    assert.ok(
      Date.now() - began < 15000,
      "return while the initial identity was fresh"
    )
    assert.equal(reads, 2)
    assert.equal(writes, 1)
  } finally {
    release.resolve()
  }
}

export async function trackingHistory(page, url, fallback = true) {
  if (fallback)
    await page.addInitScript(() =>
      Object.defineProperty(window, "navigation", { value: undefined })
    )
  await page.goto(url)
  await forget(page).waitFor()
  const initial = await page.evaluate(() => {
    history.replaceState({ ...history.state, marker: "retained" }, "")
    return {
      position: history.state.memberPosition,
      length: history.length,
      path: location.pathname + location.search,
      keys: Object.keys(history.state).sort(),
      hasFragment: !!location.hash,
    }
  })
  assert.ok(initial.hasFragment)
  if (fallback) assert.ok(Number.isInteger(initial.position))
  await forget(page).click()
  await expect(
    page.getByText("Saved tracking access was removed from this browser.")
  ).toBeVisible()
  const after = await page.evaluate(() => ({
    position: history.state?.memberPosition,
    length: history.length,
    path: location.pathname + location.search,
    keys: Object.keys(history.state ?? {}).sort(),
    hasFragment: !!location.hash,
    stored: !!localStorage.getItem(
      "tabletap:order-tracking:v1:" + location.pathname.split("/").pop()
    ),
  }))
  assert.ok(!after.hasFragment && !after.stored)
  await menu(page)
  await entry(page).locator("svg").waitFor()
  await entry(page).click()
  await page.locator("[data-section=profile]").press("Enter")
  await page.locator("[data-club-edit]").click()
  const name = page.locator("input[name=fullName]")
  const phone = page.locator("input[name=phone]")
  await phone.fill("87654321")
  await name.fill("Edited Name")
  const length = await page.evaluate(() => history.length)
  const distance = length - initial.length
  assert.ok(distance > 0)
  let prompts = 0
  page.on("dialog", async (dialog) => {
    if (++prompts === 3) await dialog.accept()
    else await dialog.dismiss()
  })
  for (let attempt = 1; attempt <= 2; attempt++) {
    await page.evaluate((delta) => {
      const origin = location.href
      window.returned = false
      function restored() {
        if (location.href !== origin) return
        removeEventListener("popstate", restored)
        window.returned = true
      }
      addEventListener("popstate", restored)
      history.go(-delta)
    }, distance)
    await expect.poll(() => page.evaluate(() => window.returned)).toBe(true)
    await expect(name).toHaveValue("Edited Name")
    await expect(phone).toHaveValue("87654321")
    assert.equal(prompts, attempt)
    assert.equal(await page.evaluate(() => history.length), length)
  }
  await page.evaluate((delta) => history.go(-delta), distance)
  await expect(page.getByText(/This tracking link is incomplete/)).toBeVisible()
  assert.ok(
    await page.evaluate(
      (path) => location.pathname + location.search === path && !location.hash,
      initial.path
    )
  )
  assert.deepEqual(after, { ...initial, hasFragment: false, stored: false })
  await page.evaluate((delta) => history.go(delta), distance)
  await page.locator("[data-club-edit]").waitFor()
  await expect(name).toHaveCount(0)
  assert.equal(prompts, 3)
  assert.equal(await page.evaluate(() => history.length), length)
}

export async function trackingLogout(page, peer, url) {
  // Isolate the channel path from pending-logout storage events.
  await peer.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("denied", "SecurityError")
      },
    })
  })
  await page.goto(url)
  await forget(page).waitFor()
  await menu(page)
  await entry(page).locator("svg").waitFor()
  await page.goBack()
  await forget(page).waitFor()
  await peer.goto("/club")
  await peer.locator("[data-account]").click()
  const done = peer.waitForResponse((r) => r.url().endsWith("/api/club/logout"))
  await peer.getByRole("menuitem").last().click()
  assert.ok((await done).ok())
  await peer.locator('a[href="#join"]').first().waitFor()
  await page.goForward()
  await expect(entry(page)).toHaveText("Join the club")
  await entry(page).click()
  await page.locator('a[href="#join"]').first().waitFor()
  await expect(page.locator("[data-account]")).toHaveCount(0)
}

export async function trackingJourneys(browser, baseURL, member, link) {
  const cookie = (await member.context().cookies(baseURL)).find(
    (c) => c.name === "cm-member" || c.name === "__Host-cm-member"
  )
  assert.ok(cookie)
  const url = link.replace("#", "?from=receipt#")
  for (const check of [
    (p, peer) => trackingSync(p, peer, url, "Nora Olive"),
    (p, peer) => trackingSync(p, peer, url, "Mira Olive", true),
    (p) => trackingHistory(p, url),
    (p) => trackingHistory(p, url, false),
    (p, peer) => trackingLogout(p, peer, url),
  ]) {
    const ctx = await browser.newContext({ baseURL })
    try {
      await ctx.addCookies([cookie])
      await check(await ctx.newPage(), await ctx.newPage())
    } finally {
      await ctx.close()
    }
  }
  console.log("PASS retained Tracking sessions, peer logout and Forget history")
}
