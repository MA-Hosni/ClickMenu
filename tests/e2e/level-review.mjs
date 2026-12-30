import { expect } from "@playwright/test"

// Hold the continuation after the HTTP response, even if the editor aborts.
export async function reviewOwnership(p, shot = async () => {}) {
  await p.evaluate(() => {
    const fetch = window.fetch
    window.restoreFetch = () => {
      window.fetch = fetch
    }
    window.reviews = []
    window.fetch = async (url, init) => {
      if (url !== "/api/admin/club" || !JSON.parse(init.body).levelPreview)
        return fetch(url, init)
      const response = await fetch(url, init)
      const body = await response.json()
      return new Promise((resolve, reject) => {
        window.reviews.push((status) => {
          if (status === 0)
            reject(new DOMException("Timed out", "TimeoutError"))
          else resolve(Response.json(body, { status }))
        })
      })
    }
  })
  const button = (name) => p.getByRole("button", { name, exact: true })
  const start = async (rank, count) => {
    await button("Edit").nth(rank).click()
    await p
      .getByLabel("Lifetime spending · TND")
      .fill(rank === 1 ? "201" : "601")
    await button("Review changes").click()
    await p.waitForFunction((n) => window.reviews.length === n, count)
  }
  const release = (n, status = 200) =>
    p.evaluate(
      async ([n, status]) => {
        window.reviews[n - 1](status)
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r))
        )
      },
      [n, status]
    )
  const back = () => p.locator("#level-start").click()
  const publish = button("Publish changes")
  await start(1, 1)
  await shot("03-silver-pending")
  await back()
  await release(1)
  await button("Edit").nth(2).click()
  console.log(
    "Abandoned Silver review opened over Gold:",
    await publish.isVisible()
  )
  await expect(publish).toHaveCount(0)
  await shot("04-gold-clear")
  await back()
  await start(1, 2)
  await back()
  await start(1, 3)
  await back()
  await start(2, 4)
  await release(4)
  await expect(publish).toBeVisible()
  const current = await p.getByRole("dialog").innerText()
  await release(2, 500)
  await release(3)
  expect(await p.getByRole("dialog").innerText()).toBe(current)
  await shot("05-newer-review")
  await p.keyboard.press("Escape")
  await expect(publish).toBeHidden()
  await back()
  await start(1, 5)
  await back()
  await start(2, 6)
  await release(5, 401)
  await expect(p.getByLabel("Lifetime spending · TND")).toBeDisabled()
  await release(6, 0)
  await expect(button("Review changes")).toBeEnabled()
  await button("Review changes").click()
  await p.waitForFunction(() => window.reviews.length === 7)
  await release(7)
  await expect(publish).toBeVisible()
  await p.keyboard.press("Escape")
  await p
    .locator("form[data-edit=program]")
    .getByRole("button", { name: "Cancel", exact: true })
    .click()
  await expect(button("Add level")).toBeVisible()
  await start(1, 8)
  await p
    .locator("form[data-edit=program]")
    .evaluate((form) => form.requestSubmit())
  await p.goBack()
  await expect(p.locator("[name=goal]").first()).toBeVisible()
  await release(8, 401)
  await p.goForward()
  await expect(button("Add level")).toBeVisible()
  await start(1, 9)
  await release(9, 401)
  await expect(p.getByText(/Session expired/)).toBeVisible()
  await p.evaluate(() => window.restoreFetch())
  await p.reload()
  await expect(button("Add level")).toBeVisible()
}
