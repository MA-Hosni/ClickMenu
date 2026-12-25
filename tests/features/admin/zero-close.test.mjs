import assert from "node:assert/strict"
import test from "node:test"
import { verifiedZeroClose } from "../../../features/admin/settlement-recovery.ts"

test("a verified zero close retires only the prior visit, without another write", async t => {
  const saved = {tableId:"table",visitId:"old",amount:0,outcome:"zero"}
  const attempt = {body:JSON.stringify(saved),key:"key"}
  let result = {...saved,closedAt:123,finalAmount:0}
  const request = t.mock.method(globalThis,"fetch",async (url,options) => {
    assert.equal(url,"/api/admin/settlement?visitId=old")
    assert.equal(options.method,undefined)
    return Response.json(result)
  })
  assert.equal(await verifiedZeroClose(attempt,"table","old"),false)
  assert.equal(request.mock.callCount(),0)
  assert.equal(await verifiedZeroClose(attempt,"table","new"),true)
  for (const change of [{kind:"discounted"},{gross:100},{visitId:"new"},{tableId:"other"},{outcome:"paid"},{finalAmount:1},{closedAt:null}]) {
    result = {...saved,closedAt:123,finalAmount:0,...change}
    assert.equal(await verifiedZeroClose(attempt,"table","new"),false)
  }
})
