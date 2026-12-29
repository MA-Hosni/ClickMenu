import assert from "node:assert/strict"
import test from "node:test"
import { browserLanguage, localeDirection, parseLanguage } from "../../lib/locale.ts"

test("first visit uses the preferred supported browser language", () => {
  for (const [header, expected] of [
    ["fr-TN,fr;q=0.9,en;q=0.8", "fr"],
    ["ar-TN,fr;q=0.5", "ar"],
    ["de-DE, FR-ca;q=0.9, en;q=0.9", "fr"],
    ["fr;q=0.3,ar;q=0.8", "ar"],
    ["en-GB,ar;q=0.7", "en"],
    ["fr;q=0,ar;q=1", "ar"],
    ["es,*;q=0.4,fr;q=0.2", "fr"],
    ["fr;q=broken,ar;q=1.1", "en"],
    ["french,arbitrary", "en"],
    ["de,es", "en"], [null, "en"], ["", "en"],
  ]) assert.equal(browserLanguage(header), expected, header ?? "missing")
  assert.equal(localeDirection(browserLanguage("ar-TN")), "rtl")
})

test("explicit choices take precedence independently on the two surfaces", () => {
  const fallback = browserLanguage("ar-TN")
  const choice = saved => parseLanguage(saved) ?? fallback
  assert.equal(choice("fr"), "fr")
  assert.equal(choice("en"), "en")
  assert.equal(choice("unsupported"), "ar")
  assert.equal(choice(null), "ar")
})
