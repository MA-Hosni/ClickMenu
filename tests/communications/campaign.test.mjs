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
