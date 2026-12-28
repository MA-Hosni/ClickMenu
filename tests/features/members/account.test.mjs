import assert from "node:assert/strict"
import { createRequire } from "node:module"
import test from "node:test"
import "../../support/register-types.mjs"

const load = createRequire(import.meta.url)
const { contact, MemberInputError } = load(
  "../../../features/members/identity.ts"
)

test("contact edits preserve the registration name and phone rules", () => {
  const input = { fullName: "  سلمى ", phone: " +216 12 345 678 " }
  assert.deepEqual(contact(input), {
    fullName: "سلمى",
    phone: "+216 12 345 678",
  })
  for (const change of [
    { fullName: "123" },
    { phone: "12" },
    { phone: "12345ext" },
  ])
    assert.throws(() => contact({ ...input, ...change }), MemberInputError)
})

test("private purchases require same origin and a member before database work", async (t) => {
  const previous = process.env
  t.after(() => {
    process.env = previous
  })
  process.env = { NODE_ENV: "test", DATABASE_DRIVER: "postgres", DATABASE_URL: "postgres://127.0.0.1:5432/clickmenu" }
  const { account } = load("../../../features/members/account.ts")
  const base = "https://menu.invalid"
  for (const [origin, status] of [
    [base, 401],
    ["https://other.invalid", 403],
  ]) {
    const response = await account(
      new Request(base + "/api/club/account", {
        method: "POST",
        headers: { origin },
      })
    )
    assert.equal(response.status, status)
    assert.match(response.headers.get("cache-control"), /private.*no-store/)
    assert.equal(await response.json(), null)
  }
})
