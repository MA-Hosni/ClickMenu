import { sale } from "../integration/loyalty.mjs"
import { expect } from "@playwright/test"
import assert from "node:assert/strict"
import { writeFile } from "node:fs/promises"

const correctiveScenario = /^(profiles|continuity|filter|cursor|pending|lost|overview|recover|recover-lock|recover-catch|missing-history|session|session-loss|late-denial|replacement|conflict|deny-(review|lookup|link|reset|precheck|submit|history)(401|403))$/

export function directoryMode(args) {
  const flags = ["--directory", "--capacity", "--baseline", "--render-count", "--record"]
  const options = args.filter(a => !flags.includes(a))
  if (new Set(args).size === args.length && args.includes("--directory") && options.length <= 1) {
    if (!options.length) return "benchmark"
    const [option] = options
    if (["--review-directory", "--directory-faults", "--directory-memory"].includes(option)) return option
    if (option.startsWith("--corrective=") && correctiveScenario.test(option.slice(13)) &&
        !args.includes("--baseline") && !args.includes("--render-count")) return option.slice(13)
  }
  throw Error("Invalid directory mode. Specify --directory and one known --corrective=<scenario> or delegated mode.")
}

export async function checkedDirectory(context, mode, run) {
  let errors = 0
  const count = () => { errors++ }
  const check = () => assert.equal(errors, 0, "Unexpected directory page error")
  context.on("weberror", count)
  let completed = false
  try {
    const result = await run(mode, () => errors)
    check()
    completed = true
    return result
  } finally {
    try {
      await context.close()
      if (completed) check()
    } catch (error) {
      if (completed) throw error
      console.error("Directory context cleanup also failed")
    } finally {
      context.off("weberror", count)
    }
  }
}

export async function directoryRun(browser, base, pool, password, mode) {
  const output = process.env.DIRECTORY_OUTPUT
  const video = process.argv.includes("--record")
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 1440, height: 960 },
    ...(video && { recordVideo: { dir: output, size: { width: 1440, height: 960 } } }),
  })
  const metrics = await checkedDirectory(context, mode, (selected, errors) =>
    exercise(browser, context, base, pool, password, selected, errors, output, video))
  if (metrics) {
    await writeFile(output + "/scenario.json", JSON.stringify({ scenario: mode, ...metrics }))
    console.log("PASS", mode, metrics)
  }
}

async function exercise(browser, context, base, pool, password, mode, errors, output, video) {
  const p = await context.newPage()
  const client = browser.browserType().name() === "chromium" ? await context.newCDPSession(p) : null
  const heap = async () => (client ? (await client.send("Runtime.getHeapUsage")).usedSize : null)
  const btn = (name) => p.getByRole("button", { name, exact: true }).first()
  const rows = p.locator("[data-customer]")
  const shot = async (name) => {
    if (video) await p.screenshot({ path: output + "/" + name + ".png" })
  }
  const profile = { commits: 0 }
  if (process.argv.includes("--render-count")) {
    await p.addInitScript(() => {
      window.renderCounts = { commits: 0 }
      window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
        supportsFiber: true,
        inject: () => 1,
        onCommitFiberRoot() {
          window.renderCounts.commits++
        },
        onCommitFiberUnmount() {},
        onPostCommitFiberRoot() {},
      }
    })
  }
  let reads = 0,
    reports = 0
  p.on("request", (r) => {
    if (r.url().endsWith("/api/admin/club") && r.postDataJSON()?.section === "customers") reads++
    if (r.url().includes("/api/admin/club/analytics?")) reports++
  })
  await p.goto(base + "/admin/login")
  await p.locator("input[type=password]").fill(password)
  await btn("Sign in").click()
  await expect(p.locator("#admin-nav")).toBeVisible()
  if (mode === "continuity" || mode === "profiles") await expect(p.locator("[data-service-table]").first()).toBeVisible()
  await p.goto(base + "/admin/club")
  await expect(p.locator("[name=brand]")).toBeVisible()
  console.log("authorized")
  const samples = [],
    overview = []
  let total = 0
  if (mode === "profiles") {
    await seed(26)
    const { profiles } = await import("./profiles.mjs")
    return profiles(p, shot, base, pool, password)
  }
  if (mode === "continuity") {
    await seed(26)
    const { continuity } = await import("./directory-continuity.mjs")
    return continuity(p, shot, base, password)
  }
  async function seed(n) {
    await pool.query(
      `insert into members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
    select 'page'||i,i,'page+'||i||'@test','page+'||i||'@test','Amal '||i,'123456','2000-02-29','ar','ZZZ'||translate(lpad(i::text,5,'0'),'01','AB'),i from generate_series($1::int,$2::int)i`,
      [total + 1, n]
    )
    if (!total)
      await pool.query(`
     insert into reward_definitions values ('fixture',true);
     insert into reward_versions(id,definition,version,kind,value,days,labels) values
       ('fixture','fixture',1,'fixed',5000,30,'{"en":"Olive credit","fr":"Crédit Olive","ar":"رصيد"}');
     insert into loyalty_policies(id,reward,goal) values ('fixture','fixture',3);
     insert into tier_versions(id,policy,rank,threshold,bps) values
       ('regular','fixture',0,0,0),('silver-test','fixture',1,150000,500),('gold-test','fixture',2,250000,1000);
     update club_settings set policy='fixture',revision=revision+1;
     insert into points_programs values (1,true,0,10)`)
    // Use the commercial settlement fixture, including all deferred checks.
    for (let i = n - 1; i >= n - 24; i--) {
      const purchases = Array.from({ length: 1 + (i % 3) }, (_, day) =>
        sale(
          "b" + i + "z" + day,
          [5000, 80000, 113000, 160000][i % 4],
          "2026-12-2" + day + "T12:00:00Z",
          { member: "page" + i }
        )
      )
      await pool.query(purchases.join("\n"))
    }
    total = n
  }
  async function measure(name, button = "Customers") {
    const before = reads
    const sample = await btn(button).evaluate(
      (el, n) =>
        new Promise((resolve, reject) => {
          const start = performance.now()
          let controls,
            gaps = 0,
            loading = false
          el.click()
          function frame() {
            const ms = performance.now() - start
            const row = document.querySelector("[data-customer]")
            const input = document.querySelector("[name=q]")
            if (input?.getBoundingClientRect().width && !input.disabled) controls ??= ms
            if (document.querySelector(".motion-safe\\:animate-pulse")) loading = true
            if (
              controls &&
              row?.getBoundingClientRect().width &&
              row.innerText.includes("Amal " + n) &&
              !row.disabled
            )
              return resolve({ ms, controls, gaps, loading })
            if (ms > 8000) return reject(Error("directory readiness"))
            gaps++
            requestAnimationFrame(frame)
          }
          requestAnimationFrame(frame)
        }),
      total
    )
    samples.push({ name, total, ...sample, reads: reads - before })
  }
  await btn("Customers").click()
  await expect(p.getByText(/Members will appear/).first()).toBeVisible()
  await shot("empty")
  if (correctiveScenario.test(mode)) {
    // Functional fixtures need three search prefixes and two pages, not scale runs.
    await seed(350)
    await p.goto(base + "/admin/club")
    await expect(p.locator("[name=brand]")).toBeVisible()
    await btn("Customers").click()
    await expect(rows).toHaveCount(20)
    const { corrective } = await import("./directory-corrective.mjs")
    return corrective(p, pool, mode, shot, base, password)
  }
  for (const n of [100, 1000, 10000]) {
    await seed(n)
    await p.goto(base + "/admin/club")
    await expect(p.locator("[name=brand]")).toBeVisible()
    if (video && n === 10000 && !process.argv.includes("--review-directory")) {
      const gate = Promise.withResolvers()
      await p.route(
        "**/api/admin/club",
        async (r) => {
          await gate.promise
          await r.continue()
        },
        { times: 1 }
      )
      await Promise.all([
        measure("scale"),
        p.locator(".motion-safe\\:animate-pulse").first().waitFor()
          .then(() => shot("loading")).finally(gate.resolve),
      ])
    } else await measure("scale")
    console.log("scale", n)
  }
  if (mode === "--directory-faults") {
    const { directoryFaults } = await import("./directory-faults.mjs")
    await directoryFaults(p)
    return
  }
  if (mode === "--directory-memory") {
    const { directoryMemory } = await import("./directory-memory.mjs")
    await directoryMemory(p, pool, client, output)
    return
  }
  if (mode === "--review-directory") {
    const { reviewDirectory } = await import("./directory-review.mjs")
    await reviewDirectory(p, base, password, shot, output, process.argv.includes("--baseline"))
    return
  }
  const initial = await heap()
  if (process.argv.includes("--render-count"))
    profile.start = await p.evaluate(() => window.renderCounts.commits)
  await shot("desktop")
  for (let i = 0; i < (video ? 1 : 5); i++) {
    for (const tab of [
      "Overview",
      "Loyalty",
      "Rewards",
      "Campaigns",
      "Settings",
      "tables",
      "orders",
      "menu",
      "history",
      "restaurant",
      "profile",
    ]) {
      const trip = performance.now()
      if (tab === "profile") {
        await rows.first().click()
        await expect(p.locator("[data-profile]")).toBeVisible()
        await measure(tab, "Back to customers")
      } else {
        if (tab === tab.toLowerCase()) {
          await p
            .locator('#admin-nav a[href$="/' + tab + '"]')
            .first()
            .click()
          await p.waitForURL(base + "/admin/" + tab)
          await p.locator('#admin-nav a[href$="/club"]').first().click()
          await expect(p.locator("[name=brand]")).toBeVisible()
        } else {
          if (tab === "Overview") {
            const startReads = reports
            const ms = await btn(tab).evaluate(
              (el) =>
                new Promise((resolve, reject) => {
                  const start = performance.now()
                  el.click()
                  function frame() {
                    const elapsed = performance.now() - start
                    if (document.querySelector("[data-report] dd")?.getBoundingClientRect().width)
                      return resolve(elapsed)
                    if (elapsed > 8000) return reject(Error("report readiness"))
                    requestAnimationFrame(frame)
                  }
                  requestAnimationFrame(frame)
                })
            )
            overview.push({ ms, reads: reports - startReads })
          } else await btn(tab).click()
          await expect(rows).toHaveCount(0)
        }
        await measure(tab)
      }
      samples.at(-1).trip = performance.now() - trip
      if (["profile", "tables", "orders"].includes(tab)) await shot(tab)
    }
    console.log("round", i + 1, reads)
  }
  if (process.argv.includes("--render-count"))
    profile.commits = (await p.evaluate(() => window.renderCounts.commits)) - profile.start
  const result = {
    profile,
    overview,
    samples,
    initial,
    final: await heap(),
    errors: errors(),
    reports,
    version: browser.version(),
  }
  if (output) await writeFile(output + "/samples.json", JSON.stringify(result))
  if (!process.argv.includes("--baseline"))
    assert.equal(
      samples.filter((s) => s.name !== "scale").reduce((a, s) => a + s.reads, 0),
      0
    )
  if (!process.argv.includes("--baseline")) {
    assert.ok(samples.filter((s) => s.name !== "scale").every((s) => !s.loading && !s.gaps))
    assert.equal(reports, 1)
  }
}
