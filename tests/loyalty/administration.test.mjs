import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { test } from "node:test"
import "../support/register-types.mjs"
const { amount, positive, civil, schedule } = createRequire(import.meta.url)(
  "../../features/admin/club/terms.ts"
)
test("Club accepts variable goals and exact millimes", () => {
  for (const n of [1, 3, 5, 8, 10, 12, 100]) assert.equal(positive(String(n)), n)
  assert.equal(amount("0.001"), 1)
  assert.equal(amount("15,25", 2), 1525)
  for (const bad of ["-1", "0.0001", "1e3", "1.", "", "9007199254740992"])
    assert.throws(() => amount(bad))
  for (const bad of ["0", "1.2", "-3"]) assert.throws(() => positive(bad))
})
test("civil dates and permanent rates", () => {
  assert.equal(civil("2000-02-29"), "2000-02-29")
  assert.throws(() => civil("2001-02-29"))
  const ids=["member","silver","gold"]
  const rows=["0","150","500","700"].map((threshold,i)=>({level:ids[i]??null,archived:false,threshold,rate:String(i*5)}))
  assert.equal(schedule(rows,ids)[3].bps,1500)
  for(const patch of [{level:"gold"},{threshold:"500"},{rate:"100.01"}])
    assert.throws(()=>schedule(rows.map((r,i)=>i===1?{...r,...patch}:r),ids))
  assert.equal(schedule(rows.map((r,i)=>i===1?{...r,rate:"4"}:r),ids)[1].bps,400)
})
