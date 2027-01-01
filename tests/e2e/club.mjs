import assert from "node:assert/strict"
import { expect } from "@playwright/test"
import { capture, digits, content } from "../support/smtp.mjs"
import { verifyClubUI } from "./club-ui.mjs"
import { logoutRaces } from "./club-logout.mjs"
import { membershipQr } from "./club-qr.mjs"

export async function clubFixture(key) {
  const sink = await capture()
  const cron = key()
  return {
    env: { CLUB_SMTP_CAPTURE_PORT: sink.port, MEMBER_OTP_KEY: key(), CRON_SECRET: cron },
    close: sink.close,
    async verify(browser, baseURL, pool, table, password) {
      const page = await browser.newPage()
      await page.goto(baseURL + "/api/health/live")
      const call = (route, body) => page.evaluate(async ([route, body]) => {
        const response = await fetch("/api/club/" + route, body ? { method: "POST",
          headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {})
        return { status: response.status, data: await response.json(), cache: response.headers.get("cache-control") }
      }, [route, body])
      const response = await fetch(baseURL + "/api/club/challenges")
      assert.equal(response.status, 405)
      const profile = { purpose: "register", email: "club@example.org", fullName: "Élise",
        phone: "+216 12 345 678", language: "fr", birthday: "1996-02-29" }
      const challenge = await call("challenges", profile)
      assert.equal(challenge.status, 202)
      await expect.poll(() => sink.messages.length, { timeout: 15000 }).toBe(1)
      assert.ok(content(sink.messages[0], "plain").includes("Café Olive"))
      const verified = await call("challenges/verify", { purpose: profile.purpose,
        challengeId: challenge.data.challengeId, code: digits(sink.messages[0]) })
      assert.deepEqual(verified.data, { authenticated: true })
      await expect.poll(() => sink.messages.length, { timeout: 15000 }).toBe(2)
      assert.ok(content(sink.messages[1], "plain").includes("Élise"))
      const cookie = (await page.context().cookies()).find(c => c.name === "cm-member")
      assert.ok(cookie?.httpOnly && !cookie.secure && cookie.sameSite === "Lax" && cookie.path === "/")
      await page.reload()
      const current = await call("session")
      assert.match(current.cache, /no-store/)
      assert.equal(current.data.member.email, profile.email)
      assert.equal(current.data.generation, challenge.data.generation)
      if(process.argv.includes("--administration")){
        const {administration}=await import("./club-admin.mjs")
        return administration(browser,baseURL,pool,password,cookie)
      }
      const {clubNavigation}=await import("./club-navigation.mjs")
      await clubNavigation(browser,baseURL,cookie)
      await page.goto(baseURL + "/club")
      await page.locator("[data-account]").waitFor()
      const errors=[]
      page.on("pageerror", error=>errors.push(error.name))
      const initialTheme=await page.locator("html").getAttribute("class")
      for(const key of ["d","D"]) {
        await page.keyboard.press(key)
        await expect(page.locator("html")).toHaveAttribute("class",initialTheme)
      }
      await page.evaluate(()=>window.dispatchEvent(new Event("keydown")))
      assert.deepEqual(errors,[])
      await page.locator("[data-account]").click()
      await page.getByRole("menuitemradio",{name:"Dark"}).click()
      await expect(page.locator("html")).toHaveClass(/dark/)
      await page.reload()
      await expect(page.locator("html")).toHaveClass(/dark/)
      await page.locator("[data-account]").click()
      await page.getByRole("menuitem",{name:"Profile",exact:true}).click()
      const edit = page.locator("[data-club-edit]")
      await edit.click({ timeout: 10000 })
      const form = page.locator("[data-club-contact]")
      await form.locator("input[name=fullName]").fill("Dalia")
      await form.locator("input[name=fullName]").press("d")
      await expect(page.locator("html")).toHaveClass(/dark/)
      page.once("dialog",dialog=>dialog.dismiss())
      await page.locator("[data-section=card]").click()
      await expect(form.locator("input[name=fullName]")).toHaveValue("Daliad")
      const update = { generation: current.data.generation, revision: Number(await form.getAttribute("data-revision")), fullName: "Alice", phone: "12345678" }
      for (const extra of [{ email: profile.email }, { birthday: profile.birthday }, { memberId: "other" }])
        assert.equal((await call("account", { ...update, ...extra })).status, 400)
      await form.locator("input[name=fullName]").fill(update.fullName)
      await form.locator("input[name=phone]").fill(update.phone)
      await form.locator("button[type=submit]").click()
      await expect(page.locator("[data-club-profile]")).toContainText(update.fullName)
      assert.equal((await call("account", { ...update, fullName: "Stale" })).status, 409)
      assert.equal((await call("account", { generation: "other" })).status, 403)
      const saved = await call("session")
      assert.equal(saved.data.member.phone, update.phone)
      assert.equal(saved.data.member.fullName, update.fullName)
      assert.equal(saved.data.member.email, profile.email)
      assert.equal(saved.data.member.birthday, profile.birthday)
      const account = await call("account", { generation: current.data.generation })
      assert.match(account.cache, /private.*no-store/)
      assert.deepEqual(account.data.visits, [])
      assert.equal((await call("account", { ...update, revision: account.data.revision, fullName: profile.fullName, phone: profile.phone })).status, 200)
      await page.goto(baseURL + "/api/health/live")
      await membershipQr(browser, baseURL, pool, password, cookie)
      await logoutRaces(browser, baseURL, pool, cookie, current.data)
      await call("logout", { generation: current.data.generation })
      assert.equal((await call("session")).data.member, null)
      console.log("PASS Next routes, localhost cookie, after-response OTP and welcome via loopback SMTP")

      await pool.query(`INSERT INTO member_sessions(token_digest,member_id,created_at,expires_at)
        SELECT lpad(i::text,64,'0'),m.id,1,2 FROM members m CROSS JOIN generate_series(1,101) i`)
      const count = async () => (await pool.query("SELECT count(*)::int n FROM member_sessions WHERE expires_at=2")).rows[0].n
      const url = baseURL + "/api/admin/images/cleanup"
      assert.equal((await fetch(url)).status, 404)
      assert.equal(await count(), 101)
      assert.equal((await fetch(url, { headers: { authorization: "Bearer " + cron } })).status, 200)
      await expect.poll(count, { timeout: 10000 }).toBe(1)
      console.log("PASS protected daily maintenance removes at most 100 expired sessions")
      await verifyClubUI(browser, baseURL, pool, table, sink)
    },
  }
}
