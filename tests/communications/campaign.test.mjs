import test from "node:test"
import "../support/register-types.mjs"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
const { parseDraft, schedule, render, nextState, terms } = createRequire(
  import.meta.url
)("../../features/communications/campaign.ts")
const copy = { en: "Lunch", fr: "Déjeuner", ar: "الغداء" }
test("campaign reward amounts use the same precision as checkout", () => {
  const offer = {
    kind: "fixed",
    labels: copy,
    value: "10000",
    minimum: "10500",
    maximum: "10000",
    days: 7,
  }
  for (const language of ["en", "fr", "ar"]) {
    const lines = terms(language, offer, "Africa/Tunis").split("\n")
    assert.equal(lines[1], "10 TND")
    assert.ok(
      lines[2].endsWith(language === "en" ? "10.500 TND" : "10,500 TND")
    )
    assert.ok(lines[3].endsWith(" 10 TND"))
  }
})
test("campaigns and tests explain when the shared allowance resets", () => {
  const { campaignLabel } = createRequire(import.meta.url)(
    "../../features/admin/i18n/campaigns.ts"
  )
  assert.match(
    campaignLabel("en")("timing"),
    /25 attempts.*24 hours after the first slot is reserved/
  )
  assert.match(
    campaignLabel("fr")("timing"),
    /25 tentatives.*24 heures après la réservation du premier envoi/
  )
  assert.match(
    campaignLabel("ar")("timing"),
    /25 محاولة.*بعد 24 ساعة من حجز أول إرسال/
  )
})
test("campaign targeting uses the Club stamp terminology", () => {
  const { campaignLabel } = createRequire(import.meta.url)(
    "../../features/admin/i18n/campaigns.ts"
  )
  assert.deepEqual(
    ["fr", "ar"].map((l) => campaignLabel(l)("stamps")),
    ["Tampons restants", "الأختام المتبقية"]
  )
})
const base = {
  name: "Lunch",
  subject: copy,
  message: copy,
  segment: "all",
  amount: 0,
}
test("campaign controls validate content, never trust recipient overrides", () => {
  assert.throws(() =>
    parseDraft({ ...base, subject: { ...copy, en: "Hello\r\nBcc: x" } }, true)
  )
  assert.throws(() => parseDraft({ ...base, segment: "new", amount: -1 }, true))
  assert.equal(
    parseDraft({ ...base, segment: "tier", amount: 0 }, true).amount,
    0
  )
  assert.throws(() => parseDraft({ ...base, message: {} }, true))
  assert.throws(() =>
    parseDraft({ ...base, message: { ...copy, en: "a".repeat(4001) } }, true)
  )
  assert.equal(
    parseDraft({ ...base, recipients: ["other"] }, true).recipients,
    undefined
  )
})
test("restaurant wall time rejects gaps, overlaps and invalid dates", () => {
  assert.equal(
    schedule("2028-02-29T12:00", "Africa/Tunis"),
    Date.parse("2028-02-29T11:00Z")
  )
  for (const s of ["2027-02-29T12:00", "2027-03-28T02:30", "2027-10-31T02:30"])
    assert.throws(() => schedule(s, "Europe/Paris"))
})
test("escaped bilingual-safe offer contains no active markup", () => {
  const letter = render(
    "ar",
    "<b>Club",
    "<Name>",
    "Lunch",
    "<script>",
    "https://example.org/club"
  )
  assert.match(letter.html, /dir="rtl"/)
  assert.doesNotMatch(letter.html, /<script>|<Name>/)
  assert.match(letter.text, /https:\/\/example.org\/club/)
})
test("only confirmed non-acceptance can retry", () => {
  assert.equal(nextState("uncertain", 1), "failed")
  assert.equal(nextState("rejected", 1), "failed")
  assert.equal(nextState("transient", 1), "queued")
  assert.equal(nextState("transient", 3), "failed")
  assert.equal(nextState("sent", 1), "sent")
})

test("starters supply complete translations without changing audience or gifts", () => {
  const { starters } = createRequire(import.meta.url)(
    "../../features/admin/i18n/campaigns.ts"
  )
  assert.equal(starters.length, 6)
  for (const item of starters) {
    assert.deepEqual(Object.keys(item).sort(), ["message", "subject"])
    parseDraft({ ...base, ...item }, true)
  }
})
test("campaign plain text includes the image description and reward", () => {
  const letter = render(
    "en",
    "Olive",
    "Alex",
    "Dinner",
    "Tonight",
    "https://example.org",
    "Tea",
    { src: "cid:campaign@club", alt: "Dinner for two" }
  )
  assert.match(letter.text, /Dinner for two/)
  assert.match(letter.text, /Tea/)
})

for (const language of ["en", "fr", "ar"]) {
  test(
    "campaign reward facts survive HTML and plain text in " + language,
    () => {
      const { rewardDetails } = createRequire(import.meta.url)(
        "../../features/communications/campaign.ts"
      )
      for (const [kind, expected] of [
        ["fixed", "5 TND"],
        ["percent", "15%"],
        ["dish", "Tea"],
        ["category", "Desserts"],
        [
          "choice",
          ["Any one dish", "Un plat au choix", "طبق من اختيارك"][
            ["en", "fr", "ar"].indexOf(language)
          ],
        ],
      ]) {
        const offer = {
          kind,
          value: kind === "percent" ? "1500" : "5000",
          minimum: "10500",
          maximum: kind === "percent" ? "12000" : null,
          days: 14,
          extras: kind === "category",
          labels: { ...copy, description: { [language]: "Olive & <mint>" } },
        }
        const target =
          kind === "dish" || kind === "category" ? expected : undefined
        const facts = rewardDetails(
          language,
          offer,
          "Africa/Tunis",
          Date.parse("2027-12-30"),
          Date.parse("2028-02-29T23:00Z"),
          target
        )
        const letter = render(
          language,
          "A & B",
          "<Noor>",
          "Olive 2028",
          "🍋" + "x".repeat(3998),
          "https://olive.example/admin?private=1",
          facts,
          { src: "cid:campaign@club", alt: '"<img>' }
        )
        for (const source of [letter.html, letter.text]) {
          for (const value of [
            expected,
            copy[language],
            "2027",
            "2028",
            "29",
            language === "en" ? "10.500 TND" : "10,500 TND",
            "https://olive.example/club",
            ...(kind === "percent" ? ["12 TND"] : []),
          ])
            assert.ok(source.includes(value), value)
          assert.doesNotMatch(source, /private=1/)
        }
        assert.match(letter.html, /Olive &amp; &lt;mint&gt;/)
        assert.doesNotMatch(letter.html, /<Noor>|<img>/)
        assert.ok(letter.html.includes('lang="' + language + '"'))
        assert.ok(letter.text.includes(facts.text))
        assert.ok(letter.html.includes(facts.conditions.at(-1).label))
        assert.equal(letter.subject, "Olive 2028")
      }
    }
  )
}
test("preview duration, missing identity, no trusted link and no remote image", () => {
  const { rewardDetails } = createRequire(import.meta.url)(
    "../../features/communications/campaign.ts"
  )
  const facts = rewardDetails(
    "en",
    { kind: "choice", minimum: "0", days: 7, extras: false },
    "Africa/Tunis"
  )
  const letter = render(
    "en",
    "",
    "",
    "An invitation",
    "A\nB",
    "http://example.org",
    facts,
    { src: "https://example.org/pixel", alt: "fallback" }
  )
  for (const source of [letter.html, letter.text]) {
    assert.match(source, /Validity in days · 7/)
    assert.match(source, /Extras charged separately/)
    assert.doesNotMatch(source, /undefined|Minimum|https?:|<img|href=|Hello ,/)
  }
})

test("a blocked image leaves the full invitation and historical benefit readable", () => {
  const brand = "Café Olive ".repeat(9).trim()
  const name = "نور Lina ".repeat(12).trim()
  const subject = "Invitation ".repeat(14).slice(0, 150)
  const body = "A\n" + "B".repeat(3998)
  const legacy = "Original 10 TND\nExtras charged separately"
  const { html, text } = render("fr", brand, name, subject, body, "", legacy, {
    src: "cid:campaign@club",
    alt: "Terrasse & jardin",
  })
  const visible = html.replace(/<img[^>]*>/g, "").replaceAll("<br>", "\n")
  for (const value of [brand, name, subject, body, legacy]) {
    assert.ok(visible.includes(value))
    assert.ok(text.includes(value))
  }
  assert.match(html, /Terrasse &amp; jardin/)
  assert.match(text, /Terrasse & jardin/)
  assert.doesNotMatch(html, /<a |<script|<form/)
})
