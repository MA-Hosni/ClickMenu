import assert from "node:assert/strict"
import { createRequire } from "node:module"
const load = createRequire(import.meta.url)

export async function checkMemberRaces({
  query,
  post,
  staff,
  counter,
  key,
  checkout,
  reset,
  info,
  tableId,
  token,
  coffee,
  current,
  observe,
  sendRound,
  complete,
  close,
  intent,
  race,
}) {
  const { POST } = load("../../app/api/admin/settlement/member/route.ts")
  const { sessionDigest } = load("../../features/members/security.ts")
  const bearer = key()
  await query(`INSERT INTO members(id,created_at,email,email_key,full_name,phone,birthday,language,code,updated_at)
    VALUES ('a',1,'a@example.test','a@example.test','A Guest','123456','2000-01-01','en','ABCDEFGH',1),
           ('b',1,'b@example.test','b@example.test','B Guest','123789','2000-01-01','en','ABCDEFGJ',1)`)
  await query(
    "INSERT INTO member_sessions(token_digest,member_id,created_at,expires_at) VALUES ($1,'a',$2,$3)",
    [sessionDigest(bearer), Date.now(), Date.now() + 600000]
  )
  const old = process.env.MEMBER_OTP_KEY
  process.env.MEMBER_OTP_KEY = Buffer.from(key(), "base64url").toString(
    "base64"
  )
  process.env.CLICKMENU_TEST_ASSOCIATION = "1"
  try {
    for (const rival of [
      "same",
      "other",
      "automatic",
      "automatic-other",
      "payment",
      "reset",
      "round",
    ]) {
      const qr = await observe()
      await complete(await sendRound(coffee, qr, key()))
      const view = await current()
      const { visitId, generation, expectedRevision, billRevision } = view
      assert.equal(view.membership, null)
      const payment = { ...intent(view), tableId }
      if (rival === "same") {
        const body = {
          tableId,
          visitId,
          generation,
          expectedRevision,
          billRevision,
          code: "ABCDEFGH",
        }
        assert.equal((await post(POST, body)).status, 401)
        assert.equal(
          (await post(POST, { ...body, memberId: "b" }, staff)).status,
          400
        )
        assert.equal(
          (await post(POST, { ...body, code: "ABCDEFGK" }, staff)).status,
          404
        )
      }
      const prepare = async (cookie, code) => {
        const body = {
          tableId,
          visitId,
          generation,
          expectedRevision,
          billRevision,
          code,
        }
        const response = await post(POST, body, cookie)
        assert.equal(response.status, 200)
        assert.match(response.headers.get("cache-control"), /private, no-store/)
        const { match } = await response.json()
        return (id = key()) =>
          post(POST, { ...body, match, confirmed: true }, cookie, id)
      }
      const first = await prepare(
        staff,
        rival === "automatic-other" ? "ABCDEFGJ" : "ABCDEFGH"
      )
      const auth = "__Host-cm-member=" + bearer
      const browser = await observe(
        qr.cookie + (rival.startsWith("automatic") ? "; " + auth : "")
      )
      const observer = await observe(auth)
      assert.equal(observer.state, "other")
      assert.equal(observer.account, undefined)
      assert.equal(observer.session.membership, undefined)
      const round = () =>
        post(
          checkout,
          {
            tableToken: token,
            claim: browser.claim,
            account: browser.account,
            items: [{ productId: coffee.id, quantity: 1, optionIds: [] }],
          },
          browser.cookie
        )
      const command = await (await info()).json()
      const other =
        rival === "payment"
          ? () => close(payment)
          : rival === "reset"
            ? () => post(reset, { ...command, confirmed: true }, counter)
            : ["same", "other"].includes(rival)
              ? await prepare(
                  counter,
                  rival === "same" ? "ABCDEFGH" : "ABCDEFGJ"
                )
              : round
      const [a, b] = await race(first, other, tableId)
      const isRound = other === round
      if (isRound) {
        assert.ok([200, 409].includes(a.status))
        assert.equal(b.status, 201)
        await complete((await b.json()).orderId)
      } else assert.deepEqual([a.status, b.status].sort(), [200, 409])
      const recipient = async () =>
        (
          await query("SELECT member_id FROM visit_members WHERE visit_id=$1", [
            visitId,
          ])
        ).rows
      const expected = a.ok
        ? rival === "automatic-other"
          ? "b"
          : "a"
        : rival === "other"
          ? "b"
          : rival === "same" || rival.startsWith("automatic")
            ? "a"
            : null
      assert.deepEqual(
        await recipient(),
        expected ? [{ member_id: expected }] : []
      )
      if (a.ok) assert.equal((await close(payment)).status, 409)
      const bill = await current()
      if (bill)
        assert.equal((await close({ ...intent(bill), tableId })).status, 200)
      assert.equal((await first()).status, 409)
      assert.deepEqual(
        await recipient(),
        expected ? [{ member_id: expected }] : []
      )
      assert.equal(
        (await query("SELECT id FROM payments WHERE visit_id=$1", [visitId]))
          .rowCount,
        1
      )
      console.log("PASS locked association versus", rival)
    }
    // Invalid attempts share the persistent budget with successful lookups.
    let limited = false
    for (let i = 0; i < 65; i++) {
      const result = await post(POST, {}, staff)
      if (result.status === 429) {
        limited = true
        assert.match(result.headers.get("cache-control"), /no-store/)
        break
      }
      assert.equal(result.status, 400)
    }
    assert.ok(limited)
  } finally {
    delete process.env.CLICKMENU_TEST_ASSOCIATION
    if (old === undefined) delete process.env.MEMBER_OTP_KEY
    else process.env.MEMBER_OTP_KEY = old
  }
}
