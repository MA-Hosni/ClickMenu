// Opt-in walkthroughs for the disposable Club workspace fixture. No customer credentials.
import { expect } from "@playwright/test"
import { mkdir } from "node:fs/promises"
import { sale } from "../integration/loyalty.mjs"

export async function review(browser, base, pool, staff, dir) {
  await mkdir(dir, { recursive: true })
  const rehearsal = process.env.CLUB_REHEARSAL === "1"
  let p
  const report = () => p.locator("[data-report]")
  const ready = () => report().waitFor()
  const button = (name) => p.getByRole("button", { name, exact: true })
  const period = () => p.locator("label select").filter({ has: p.locator("option[value=month]") })
  const url = base + "/admin/club"
  const wait = () => p.waitForTimeout(rehearsal ? 80 : 2200) // Reading time only.
  async function start(width = 1440, height = 960, section = "overview") {
    const viewport = { width, height }
    const context = await browser.newContext({
      viewport,
      locale: "en",
      hasTouch: width < 600,
      recordVideo: rehearsal ? undefined : { dir, size: viewport },
    })
    await context.addCookies(staff)
    p = await context.newPage()
    await p.goto(url + "?section=" + section)
    if (section === "overview") await ready()
    else await p.locator("[data-club-qr] svg").waitFor()
  }
  async function end(name) {
    const video = p.video()
    await p.context().close()
    if (video) {
      await video.saveAs(dir + "/" + name + ".webm")
      await video.delete()
    }
  }
  async function shot(name, target) {
    if (target)
      await target.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }))
    await p.evaluate(() => document.fonts.ready)
    await expect
      .poll(() => p.evaluate(() => document.documentElement.scrollWidth - innerWidth))
      .toBeLessThanOrEqual(1)
    await p.screenshot({ path: dir + "/" + name + ".png", animations: "disabled" })
    console.log(name)
    await wait()
  }
  const section = async (name, target) => {
    await p.locator("main nav").first().getByRole("button", { name, exact: true }).click()
    await p.locator(target).first().waitFor()
    await p.evaluate(() => scrollTo({ top: 0, behavior: "instant" }))
  }
  await start()
  await shot("05-empty")
  await button("Get membership QR code").click()
  await p.locator("[data-club-qr] svg").waitFor()
  await wait()
  await section("Overview", "[data-report]")
  await button("Configure loyalty").click()
  await p.locator("[name=goal]").first().waitFor()
  await wait()
  await end("02-first-actions")

  const now = Date.now()
  await pool.query(
    `insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
    select 'sample'||i,$1::bigint-((i*i+i/5)%72)*86400000::bigint,'sample'||i||'@example.org','sample'||i||'@example.org',
    'Guest '||i,'123456','2000-02-29','en','QQQ'||translate(lpad(i::text,5,'0'),'01','AB'),$1 from generate_series(1,240)i`,
    [now]
  )
  await start()
  await shot("06-before-payments")
  await pool.query(`insert into reward_versions(id,definition,version,kind,value,days) values('credit','credit',1,'fixed',15000,30);
    insert into loyalty_policies(id,goal,reward) values('spring',4,'credit');
    insert into tier_versions(id,policy,rank,threshold,bps) select 'spring'||rank,'spring',rank,threshold,bps from tier_versions where policy='initial';
    insert into tier_versions(id,policy,rank,threshold,bps,presentation) values('spring3','spring',3,9000000,0,'{"names":{"en":"Olive Reserve","fr":"Réserve Olive","ar":"نخبة الزيتون"},"benefits":{"en":"","fr":"","ar":""},"material":"silver"}');
    update club_settings set policy='spring',revision=revision+1`)
  for (let i = 0; i < 66; i++) {
    await pool.query(
      sale("bill" + i, 13200 + ((i * 5431) % 65000), new Date(now - (i % 45) * 86400000).toISOString(), {
        member: "sample" + (70 + (i % 21)),
      })
    )
  }
  await pool.query(
    `insert into campaigns(id,created_at,revision,name,content,state,zone,due,cutoff)
    select 'campaign'||i,$1::bigint-i*86400000,1,'Lunch invitation '||i,
      jsonb_build_object('name','Lunch invitation '||i,'segment','all','amount',0,
        'subject',caption,'message',caption,'alt',caption,'artwork',null,'reward',null),'published','Africa/Tunis',$1::bigint-i*86400000,$1::bigint-i*86400000 from generate_series(1,9)i
      cross join (select '{"en":"Lunch","fr":"Déjeuner","ar":"الغداء"}'::jsonb caption) labels`,
    [now]
  )
  await pool.query(
    `insert into mail_jobs(id,created_at,member_id,purpose,campaign,due,language,status,attempts,updated_at)
    select 'mail'||i,$1,'sample'||i,'campaign','campaign1',$1,'en','sent',1,$1 from generate_series(1,15)i`,
    [now]
  )
  await button("Refresh").click()
  await expect(report().getByText("Lunch invitation 1", { exact: true })).toBeAttached()
  await shot("02-workspace")
  await p.locator('[aria-controls="admin-nav"]').first().click()
  await expect(p.locator("[data-admin-root]")).toHaveAttribute("data-sidebar", "rail")
  await shot("03-collapsed")
  await p.locator('[aria-controls="admin-nav"]').first().click()
  for (const [name, label, target] of [
    ["Loyalty", "37-loyalty", "[name=goal]"],
    ["Rewards", "38-rewards", "main fieldset"],
    ["Customers", "39-customers", "[name=q]"],
    ["Campaigns", "40-campaigns", "main article h3 bdi"],
  ]) {
    await section(name, target)
    if (name === "Campaigns")
      await expect(p.locator("main article").first()).toContainText("Lunch invitation")
    await shot(label)
  }
  await section("Settings", "[data-club-qr] svg")
  await wait()
  await end("01-desktop")
  await start()
  await shot("07-overview")
  await shot("08-kpis", report().locator("dl").first())
  const heading = (name) => report().getByRole("heading", { name }).first()
  await shot("09-revenue", heading("Over time"))
  await p.locator("[data-selected]").nth(9).hover()
  await shot("11-tooltip")
  await button("New members").click()
  await p.locator("input[type=range]").press("ArrowLeft")
  await shot("10-growth")
  await period().selectOption("week")
  await ready()
  await period().focus()
  await shot("12-period", period())
  await period().selectOption("custom")
  await shot("13-custom", period())
  await period().selectOption("month")
  await ready()
  for (const [name, target] of [
    ["14-distribution", "Tiers today"],
    ["15-activity", "Member activity"],
    ["16-loyalty", "Stamp cards"],
    ["17-rewards", "Rewards"],
    ["18-campaigns", "Campaign results"],
    ["19-finances", "Restaurant finances"],
  ])
    await shot(name, heading(target))
  await button("Next").click()
  await expect(
    report().locator("details summary").filter({ hasText: "Lunch invitation 9" })
  ).toHaveCount(1)
  await shot("18b-campaign-page", heading("Campaign results"))
  await button("Previous").click()
  await expect(
    report().locator("details summary").filter({ hasText: "Lunch invitation 1" })
  ).toHaveCount(1)
  await end("03-trends")
  await start(1440, 1000, "settings")
  await p.locator("[name=brand]").waitFor()
  const openClub = p.locator('main a[target="_blank"][href="https://olive.example/club"]')
  await expect(openClub).toBeVisible()
  await shot("20-settings")
  await shot("21-membership-link", p.locator("#membership-url"))
  await shot("22-qr", p.locator("[data-club-qr] svg"))
  await p.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          window.copied = text
        },
      },
    })
  )
  await button("Copy link").click()
  await expect(p.getByText("Link copied.")).toBeVisible()
  expect(await p.evaluate(() => window.copied)).toBe("https://olive.example/club")
  const download = p.waitForEvent("download")
  await button("Download SVG").click()
  expect((await download).suggestedFilename()).toBe("membership-qr.svg")
  await button("Copy link").click()
  await expect(p.getByText("Link copied.")).toBeVisible()
  await shot("24-copied")
  await p.evaluate(() => {
    window.print = () => (window.printRequested = true)
  })
  await button("Print invitation").click()
  await p.waitForFunction(() => window.printRequested)
  await p.emulateMedia({ media: "print" })
  await shot("23-print-preview")
  await p.emulateMedia({ media: "screen" })
  await p.route("**/api/admin/catalog", async (route) => {
    const response = await route.fetch()
    const json = await response.json()
    json.settings.publicUrl = ""
    await route.fulfill({ json })
  })
  await p.reload()
  await p.locator('main a[href*="profile-publicUrl"]').waitFor()
  await p.locator("[name=brand]").waitFor()
  await expect(openClub).toHaveCount(0)
  await shot("25-missing-url")
  await end("04-invitation")
  await start(390, 844)
  await shot("04-mobile")
  await section("Settings", "[data-club-qr] svg")
  await shot("33-phone", p.locator("#membership-url"))
  await shot("33b-invitation", p.locator("[data-club-qr] svg"))
  await section("Overview", "[data-report]")
  await shot("33c-chart", heading("Over time"))
  await end("05-mobile")
  await start(1440, 960)
  await shot("30-light")
  await p.locator("header select").selectOption("fr")
  await expect(report()).toContainText("Encaissements membres")
  await shot("28-french")
  await p.locator("header select").selectOption("ar")
  await expect(p.locator("html")).toHaveAttribute("dir", "rtl")
  await shot("29-arabic")
  await p.emulateMedia({ colorScheme: "dark" })
  await expect(p.locator("html")).toHaveClass(/dark/)
  await shot("31-dark")
  await shot("31b-dark-chart", p.locator("input[type=range]"))
  await end("06-arabic-dark")
  await start()
  let release
  const hold = new Promise((resolve) => {
    release = resolve
  })
  await p.route(
    "**/api/admin/club/analytics?*",
    async (route) => {
      await hold
      await route.fulfill({ status: 503, json: {} })
    },
    { times: 1 }
  )
  await button("Refresh").click()
  await p.getByText("Preparing report…").waitFor()
  await shot("26-loading")
  release()
  await p.getByText(/Report unavailable/).waitFor()
  await shot("27-unavailable")
  await button("Refresh").click()
  await ready()
  await shot("27b-retry")
  await period().focus()
  await p.keyboard.press("Tab")
  await shot("36-keyboard")
  for (const width of [320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920]) {
    await p.setViewportSize({ width, height: width < 600 ? 840 : 980 })
    await shot({ 320: "34-small", 768: "32-tablet", 1920: "35-wide" }[width] || "width-" + width)
  }
  await end("07-recovery")
}
