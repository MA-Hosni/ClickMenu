import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { mkdir } from "node:fs/promises"

const session = "**/api/club/session"
const logout = "**/api/club/logout"
const once = { times: 1 }
const alert = "main > [role=alert]"
const signOut = (p) => p.getByText("Sign out", { exact: true })
const landing = (p) => p.locator('a[href="#join"]').first()
const nextRead = (p) => p.waitForResponse((r) => r.url().endsWith("/api/club/session"))
const resume = (p) =>
  p.evaluate(() => dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })))

async function hidden(p) {
  await expect(p.locator("dialog[open], main h1, main dl, main [data-material]")).toHaveCount(0)
  await expect(p.getByText("Copy code")).toHaveCount(0)
  await expect(landing(p)).toHaveCount(0)
}

async function overlap(browser, url, cookie, current, mode, bFirst) {
  const ctx = await browser.newContext()
  await ctx.addCookies([cookie])
  // This race fabricates multiple session generations on a single cookie.
  // Keep subordinate reads consistent with the synthetic session fixture.
  await ctx.route("**/api/club/account",r=>r.fulfill({json:{visits:[],more:false}}))
  await ctx.route("**/api/club/wallet",r=>r.fulfill({json:{awards:[],serverTime:Date.now(),deadline:Number.MAX_SAFE_INTEGER}}))
  const a = "A".repeat(43)
  const b = current.generation
  const peer = await ctx.newPage()
  const release = Promise.withResolvers()
  const guarded = (generation) =>
    peer.evaluate((value) => localStorage.getItem("cm-club-pending-logout:" + value) !== null, generation)

  try {
    await peer.addInitScript((mode) => {
      window.notices = 0
      if (mode === "storage") {
        delete window.BroadcastChannel
        addEventListener("storage", (e) => {
          if (e.key?.startsWith("cm-club-pending-logout") && e.newValue) window.notices++
        })
      } else {
        if (mode === "memory")
          Object.defineProperty(window, "localStorage", {
            get() {
              throw new Error()
            },
          })
        window.monitor = new BroadcastChannel("cm-club")
        window.monitor.onmessage = (e) => {
          if (e.data?.logout) window.notices++
        }
      }
    }, mode)
    await peer.goto(url)
    await peer.getByText("Show at the till").click()
    await expect(peer.getByRole("dialog")).toBeVisible()

    // Each originator still has its old view. Delay both mutations independently
    // of the observer's real, authenticated B read.
    for (const [index, generation] of (bFirst ? [b, a] : [a, b]).entries()) {
      const sender = await ctx.newPage()
      await sender.route(session, (route) => route.fulfill({ json: { ...current, generation } }))
      await sender.route(logout, async (route) => {
        await release.promise
        await route.abort()
      })
      await sender.goto(url)
      const start = sender.waitForRequest((r) => r.url().endsWith("/logout"))
      await sender.locator("[data-account]").click()
      await signOut(sender).click()
      assert.ok((await start).postDataJSON().generation === generation)
      await peer.waitForFunction((n) => window.notices === n, index + 1)
      await hidden(peer)
    }
    const read = nextRead(peer)
    await resume(peer)
    assert.ok((await (await read).json()).generation === b)
    await expect(peer.locator(alert)).toContainText("still unconfirmed")
    await hidden(peer)
    if (mode !== "memory") {
      assert.ok(await guarded(a))
      assert.ok(await guarded(b))
      await peer.reload()
      await expect(peer.locator(alert)).toContainText("still unconfirmed")
      await hidden(peer)
    }
    const [resolved, remaining] = bFirst ? [a, b] : [b, a]
    await peer.route(
      session,
      (route) =>
        route.fulfill({
          headers: { "X-Club-Inactive": resolved },
          json: { member: null },
        }),
      once
    )
    await resume(peer)
    await expect(landing(peer)).toBeVisible()
    if (mode !== "memory") {
      assert.equal(await guarded(resolved), false)
      assert.ok(await guarded(remaining))
      await peer.evaluate(() => {
        localStorage.setItem("cm-club-pending-logout:" + "D".repeat(43), "1")
      })
    }
    await peer.route(session, (route) => route.fulfill({ json: { ...current, generation: remaining } }), once)
    if (mode !== "memory") await peer.reload()
    else await resume(peer)
    await expect(peer.locator(alert)).toContainText("still unconfirmed")
    await hidden(peer)
    await peer.route(
      session,
      (route) => route.fulfill({ json: { ...current, generation: "C".repeat(43) } }),
      once
    )
    await resume(peer)
    await expect(peer.locator("main dl").first()).toBeVisible()
    if (mode !== "memory") {
      assert.equal(await guarded("D".repeat(43)), false)
      assert.ok(await guarded(remaining))
    }
    console.log("PASS independent logout guards", mode, bFirst ? "BA" : "AB")
  } finally {
    release.resolve()
    await ctx.close()
  }
}

export async function logoutRaces(browser, base, pool, cookie, current) {
  const url = base + "/club"
  await overlap(browser, url, cookie, current, "channel", true)
  await overlap(browser, url, cookie, current, "storage", false)
  await overlap(browser, url, cookie, current, "memory", true)
  const dir = process.env.CLUB_CORRECTION_DIR
  if (dir) await mkdir(dir, { recursive: true })
  async function evidence(p, name, words) {
    for (const [index, lang] of ["en", "fr", "ar"].entries()) {
      await p.locator("header select").selectOption(lang)
      await expect(p.locator(alert)).toContainText(words[index])
      await expect(p.locator("html")).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr")
      await hidden(p)
      if (dir) await p.screenshot({ path: dir + "/" + name + "-" + lang + ".png" })
    }
    await p.locator("header select").selectOption("en")
  }
  async function open(context) {
    const p = await context.newPage()
    p.setDefaultTimeout(10000)
    await p.goto(url)
    await expect(p.locator("[data-account]")).toBeVisible()
    return p
  }
  // Reproduce the M01-B request validator and its untagged-only reader.
  const legacy = await browser.newContext({ viewport: { width: 390, height: 740 } })
  await legacy.addCookies([cookie])
  const old = await open(legacy)
  await old.route(
    logout,
    (route) => route.fulfill({ status: 400, json: { error: "invalid_input", field: "request" } }),
    once
  )
  await old.route(session, (route) => route.fulfill({ json: { member: null } }), once)
  const legacyRead = nextRead(old)
  if(await old.locator("[data-account]").isVisible())await old.locator("[data-account]").click()
  await signOut(old).click()
  await legacyRead
  await expect(old.locator(alert)).toBeVisible()
  await hidden(old)
  await evidence(old, "check", ["confirm sign-out", "Déconnexion", "تأكيد تسجيل الخروج"])
  await old.locator(alert + " button").click()
  await expect(signOut(old)).toBeVisible()
  await hidden(old)
  await evidence(old, "pending", ["still unconfirmed", "Déconnexion", "تسجيل الخروج"])
  await old.reload()
  await expect(old.locator(alert)).toContainText("still unconfirmed")
  for (const event of ["pageshow", "visibilitychange"]) {
    const read = nextRead(old)
    if (event === "pageshow") await resume(old)
    else await old.evaluate(() => document.dispatchEvent(new Event("visibilitychange")))
    assert.ok((await (await read).json()).member)
    await hidden(old)
  }
  await old.clock.install()
  await old.route(
    logout,
    (route) =>
      route.fulfill({
        status: 429,
        headers: { "Retry-After": "60" },
        json: { error: "rate_limited" },
      }),
    once
  )
  if(await old.locator("[data-account]").isVisible())await old.locator("[data-account]").click()
  await signOut(old).click()
  await expect(signOut(old)).toBeDisabled()
  await evidence(old, "limited", ["Too many attempts", "Trop de tentatives", "محاولات كثيرة"])
  await old.clock.fastForward(61000)
  await expect(signOut(old)).toBeEnabled()
  await legacy.close()
  console.log("PASS incompatible anonymous read, service recovery and logout Retry-After")

  const context = await browser.newContext({ viewport: { width: 390, height: 740 } })
  await context.addCookies([cookie])
  const page = await open(context)
  const peer = await open(context)
  let mutations = 0
  context.on("request", (r) => {
    if (r.url().endsWith("/api/club/logout")) mutations++
  })
  await peer.getByText("Show at the till").click()
  await expect(peer.getByRole("dialog")).toBeVisible()
  // Delay COMMIT, not the response. The real HTTP request continues while
  // the caller receives a controlled timeout and both tabs read pre-commit state.
  const lock = await pool.connect()
  try {
    await lock.query("BEGIN")
    await lock.query("SELECT 1 FROM member_sessions FOR UPDATE")
    await page.evaluate(() => {
      const original = window.fetch
      window.fetch = (...args) => {
        if (args[0] !== "/api/club/logout") return original(...args)
        window.fetch = original
        window.finished = original(...args).then((r) => r.status)
        return new Promise((_, reject) => {
          window.timeoutLogout = () => reject(new DOMException("Timeout", "TimeoutError"))
        })
      }
    })
    if(await page.locator("[data-account]").isVisible())await page.locator("[data-account]").click()
    await signOut(page).click()
    await expect
      .poll(
        async () =>
          (
            await pool.query(
              "SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))) AS blocked",
              [lock.processID]
            )
          ).rows[0].blocked
      )
      .toBe(true)
    for (const tab of [page, peer]) await hidden(tab)
    const reads = Promise.all([nextRead(page), nextRead(peer)])
    await page.evaluate(() => window.timeoutLogout())
    for (const response of await reads) assert.ok((await response.json()).member)
    await expect(page.locator(alert)).toBeVisible()
    await expect(peer.locator(alert)).toContainText("still unconfirmed")
    await lock.query("COMMIT")
    const status = await page.evaluate(() => window.finished)
    assert.equal(status, 200)
    for (const tab of [page, peer]) await hidden(tab)
    assert.equal(mutations, 1)
    await resume(peer)
    await expect(landing(peer)).toBeVisible()
    if(await page.locator("[data-account]").isVisible())await page.locator("[data-account]").click()
    await signOut(page).click()
    await expect(landing(page)).toBeVisible()
    assert.equal(mutations, 2)
    console.log(
      "PASS pre-commit timeout, pending privacy across tabs and reload, late revocation and deliberate retry"
    )
  } finally {
    await lock.query("ROLLBACK")
    lock.release()
    await context.close()
  }
}
