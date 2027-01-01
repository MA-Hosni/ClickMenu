import assert from "node:assert/strict"
import { expect } from "@playwright/test"

const section = (page, id) => page.locator("[data-section=" + id + "]")
const edit = (page) => page.locator("[data-club-edit]").click()

// A real pre-commit response, held independently in the writer and a peer.
// Hide both pages so neither has a completed session cache on delivery.
export async function pendingProfile(page, peer, name = "Mira Olive") {
  const pages = [page, peer]
  await page.goto("/club?section=profile")
  await edit(page)
  const field = page.locator("input[name=fullName]")
  const before = await field.inputValue()
  assert.notEqual(before, name)
  await peer.goto("/club")
  await expect(peer.locator("h1")).toContainText(before)
  const write = Promise.withResolvers()
  const started = Promise.withResolvers()
  const release = Promise.withResolvers()
  let writes = 0
  const reads = [0, 0]
  await page.route("**/api/club/account", async (route) => {
    const change = route.request().postDataJSON()
    if (!("revision" in change)) return route.continue()
    writes++
    started.resolve(change)
    await write.promise
    const response = await route.fetch()
    assert.equal(response.status(), 200)
    const saved = await response.json()
    assert.equal(saved.fullName, name)
    assert.equal(saved.revision, change.revision + 1)
    await route.fulfill({ response })
  })
  try {
    await field.fill(name)
    await page.locator("form [type=submit]").click()
    const change = await started.promise
    await Promise.all(
      pages.map(async (target, i) => {
        const captured = Promise.withResolvers()
        await target.route("**/api/club/session", async (route) => {
          if (++reads[i] > 1) return route.continue()
          const response = await route.fetch()
          captured.resolve(await response.json())
          await release.promise
          await route.fulfill({ response })
        })
        await target.evaluate(() => {
          const listener = new BroadcastChannel("cm-club")
          window.profileNotice = new Promise((resolve) => {
            listener.onmessage = ({ data }) => {
              if (data?.profile) {
                listener.close()
                resolve(data.profile)
              }
            }
          })
          Object.defineProperty(document, "hidden", {
            configurable: true,
            value: true,
          })
          document.dispatchEvent(new Event("visibilitychange"))
        })
        await expect(target.locator("[data-account]")).toHaveCount(0)
        await target.evaluate(() => {
          delete document.hidden
          document.dispatchEvent(new Event("visibilitychange"))
        })
        const old = await captured.promise
        assert.equal(old.member.fullName, before)
        assert.equal(old.generation, change.generation)
      })
    )
    write.resolve()
    for (const target of pages)
      assert.equal(
        await target.evaluate(() => window.profileNotice),
        change.generation
      )
    release.resolve()
    await expect.poll(() => reads.slice()).toEqual([2, 2])
    await expect(page.locator("[data-club-profile]")).toContainText(name)
    await expect(peer.locator("h1")).toContainText(name)
    await section(page, "card").click()
    await expect(page.locator("h1")).toContainText(name)
    await section(page, "overview").click()
    await expect(page.locator("h1")).toContainText(name)
    assert.equal(writes, 1)
    assert.deepEqual(reads, [2, 2])
  } finally {
    write.resolve()
    release.resolve()
  }
}

export async function outsideClub(page, fallback = false, forward = false, tracking = false) {
  if (fallback)
    await page.addInitScript(() =>
      Object.defineProperty(window, "navigation", { value: undefined })
    )
  if (tracking) {
    await page.goto("/track/guest-review")
    await page.locator('a[href="/menu"]').first().click()
  } else await page.goto("/menu?source=guest#menu")
  const entry = page.locator("[data-club-entry]").first()
  await entry.locator("svg").waitFor()
  const menu = page.url()
  const length = () => page.evaluate(() => history.length)
  const first = await length()
  await entry.click()
  await section(page, "profile").press("Enter")
  await expect(page).toHaveURL(/section=profile/)
  const profile = page.url()
  assert.equal(await length(), first + 2)
  if (forward) {
    await page.locator('a[href="/menu"]').first().click()
    await entry.waitFor()
    await page.goBack()
    await expect(page).toHaveURL(profile)
  }
  await edit(page)
  const size = await length()
  const field = page.locator("input[name=fullName]")
  const phone = page.locator("input[name=phone]")
  const original = await field.inputValue()
  await phone.fill("98765432")
  await field.fill("Private draft")
  let dialogs = 0
  let discard = false
  page.on("dialog", async (d) => {
    dialogs++
    if (discard) await d.accept()
    else await d.dismiss()
  })
  const delta = forward ? 1 : tracking ? -3 : -2
  async function leave() {
    await page.evaluate((distance) => history.go(distance), delta)
  }
  await page.evaluate(() => {
    const origin = location.href
    window.returnedToDraft = false
    function restored() {
      if (location.href !== origin) return
      window.removeEventListener("popstate", restored)
      window.returnedToDraft = true
    }
    window.addEventListener("popstate", restored)
  })
  await leave()
  await expect
    .poll(() => page.evaluate(() => window.returnedToDraft))
    .toBe(true)
  await expect.poll(() => dialogs).toBe(1)
  await expect(page).toHaveURL(profile)
  await expect(field).toHaveValue("Private draft")
  await expect(phone).toHaveValue("98765432")
  await expect(field).toBeFocused()
  assert.equal(await length(), size)
  discard = true
  await leave()
  if (tracking) {
    await expect(page).toHaveURL(/\/track\/guest-review$/)
    await expect(field).toHaveCount(0)
  } else {
    await entry.waitFor()
    if (!forward) assert.equal(page.url(), menu)
  }
  assert.equal(dialogs, 2)
  assert.equal(await length(), size)
  await page.evaluate((distance) => history.go(-distance), delta)
  await expect(page).toHaveURL(profile)
  await edit(page)
  await expect(field).toHaveValue(original)
  assert.equal(dialogs, 2)
}
