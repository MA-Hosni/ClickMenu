import assert from "node:assert/strict"
import { expect } from "@playwright/test"

export async function progress(page, language, shot) {
  const demo = page.locator('main [role="status"]')
  async function check(value, text) {
    await expect(value).toHaveText(text)
    const positions = await value.evaluate((el) => {
      const range = document.createRange()
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      const xs = []
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (let i = 0; i < node.length; i++) {
          range.setStart(node, i)
          range.setEnd(node, i + 1)
          xs.push(range.getBoundingClientRect().x)
        }
      }
      return xs
    })
    assert.ok(positions.every((x, i) => !i || x > positions[i - 1]))
  }
  const member = page.locator("section p:not([role]) bdi")
  for (const text of ["7 / 10", "10 / 10", "12 / 24"]) await check(member.filter({ hasText: text }), text)
  for (const goal of [3, 5, 8, 12, 100]) {
    const text = (goal - 1) + " / " + goal
    await check(member.filter({ hasText: text }), text)
  }
  const large = page.locator('progress[max="100"]')
  await expect(large).toHaveAttribute("value", "99")
  await large.scrollIntoViewIfNeeded()
  await shot(page, "large-goal-" + language)
  await member.first().evaluate((el) => el.closest("section").scrollIntoView({ behavior: "instant" }))
  await shot(page, "member-progress-" + language)
  const stamps = page.locator("section:has(button) [aria-hidden] > span")
  const x = (index) => stamps.nth(index).evaluate((el) => el.getBoundingClientRect().x)
  assert.equal((await x(0)) > (await x(1)), language === "ar")
  await demo.evaluate((el) => el.closest("section").scrollIntoView({ behavior: "instant" }))
  await shot(page, "progress-" + language)
  for (let i = 0; i <= 3; i++) {
    await check(demo.locator("bdi"), i + " / 3")
    await expect(demo.locator("span")).toContainText({ ar: "من", fr: "sur", en: "out of" }[language])
    if (i === 1 || i === 3) await shot(page, "progress-" + language + "-" + i)
    if (i < 3) await page.locator("main button").click()
  }
}

export async function shortForm(page, modal, field, shot, label) {
  await page.setViewportSize({ width: 320, height: 310 })
  await modal.locator("form button").click()
  const input = modal.locator('[name="' + field + '"]')
  await expect(input).toBeFocused()
  await expect(input).toHaveAttribute("aria-invalid", "true")
  await expect(input).toHaveAttribute("aria-describedby", "club-error")
  const error = modal.getByRole("alert")
  await expect(error).toBeVisible()
  await expect(input).toBeInViewport({ ratio: 0.99 })
  await expect(error).toBeInViewport({ ratio: 0.99 })
  await expect(modal.locator("button").first()).toBeInViewport({ ratio: 0.99 })
  await shot(page, label)
  assert.ok(
    await input.evaluate(
      (el) =>
        el.getBoundingClientRect().bottom <=
        document.querySelector("#club-error").getBoundingClientRect().top + 1
    )
  )
  for (const target of [input, error, modal.locator("form button"), modal.locator("button").first()]) {
    await target.scrollIntoViewIfNeeded()
    await expect(target).toBeInViewport({ ratio: 0.99 })
  }
  await shot(page, label + "-actions")
}

export async function privateView(page, code, shot, label, bottom = false) {
  const trigger = page.locator("[data-present]").first()
  await trigger.evaluate(
    (el, end) => el.scrollIntoView({ block: end ? "start" : "end", behavior: "instant" }),
    bottom
  )
  await trigger.focus()
  await page.keyboard.press("Enter")
  const modal = page.getByRole("dialog")
  await expect(modal).toBeVisible()
  const close = modal.getByRole("button")
  await expect(close).toBeFocused()
  await expect(close).toBeInViewport({ ratio: 1 })
  const value = modal.locator('[dir="ltr"]')
  await expect(value).toHaveText(code)
  await expect(value).toHaveCSS("direction", "ltr")
  await expect(value).toBeInViewport({ ratio: 1 })
  assert.ok(
    await value.evaluate((el) => el.scrollWidth <= el.clientWidth && el.getClientRects().length === 1)
  )
  assert.ok(
    await modal.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const opaque = (color) => color.startsWith("rgb(")
      return (
        el.matches(":modal") &&
        r.top === 0 &&
        r.left === 0 &&
        r.width === innerWidth &&
        r.height === innerHeight &&
        opaque(getComputedStyle(el).backgroundColor) &&
        opaque(getComputedStyle(el, "::backdrop").backgroundColor) &&
        getComputedStyle(document.documentElement).overflow === "hidden" &&
        !el.getAnimations({ subtree: true }).length &&
        !document.querySelector("[data-club-profile]") &&
        !el.querySelector("dl,input") &&
        !el.innerText.includes("@") &&
        !el.innerText.includes("12 345 678") &&
        !el.innerText.includes("1992")
      )
    })
  )
  const y = await page.evaluate(() => scrollY)
  await page.mouse.wheel(0, bottom ? -450 : 450)
  await page.locator("header select").evaluate((el) => el.focus())
  await expect(close).toBeFocused()
  await shot(page, label)
  assert.equal(await page.evaluate(() => scrollY), y)
  if (bottom) await close.click()
  else await page.keyboard.press("Escape")
  await expect(trigger).toBeFocused()
  return y
}
