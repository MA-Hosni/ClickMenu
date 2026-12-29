import test from "node:test"
import assert from "node:assert/strict"
import { publicProgram } from "../../features/loyalty/public-program.ts"

const terms = {
  brand: "Olive", goal: 10, daily: 1, minimum: "1",
  kind: null, value: null, names: null, days: null, enabled: true,
  levels: [0, 150000, 500000].map((threshold, rank) =>
    ({ rank, threshold, bps: rank * 500, presentation: null })),
}
test("default earning and explicit off are distinct, even after a tier edit", () => {
  assert.equal(publicProgram(terms).stamps.goal, 10)
  assert.equal(publicProgram(terms).stamps.kind, null)
  assert.equal(publicProgram({...terms,goal:null}).stamps, null)
  assert.equal(publicProgram({...terms,enabled:false,goal:3,kind:"fixed",value:"5000"}).stamps, null)
})
test("published goals and voucher terms replace pending terms", () => {
  for (const goal of [1,3,8,10,12,100]) {
    const program = publicProgram({...terms,goal,kind:"fixed",value:"5000",days:7,enabled:true})
    assert.equal(program.stamps.goal,goal)
    assert.equal(program.stamps.kind,"fixed")
    assert.equal(program.stamps.value,5000)
  }
})
test("timeline reflects changed thresholds, additional and removed tiers", () => {
  const levels = [...terms.levels, {rank:3, threshold:700000, bps:1250, presentation:null}]
  levels[1] = {...levels[1],threshold:175000}
  assert.equal(publicProgram({...terms,levels}).levels[1].threshold,175000)
  assert.equal(publicProgram({...terms,levels}).maxBps,1250)
  assert.equal(publicProgram({...terms,levels:levels.slice(0,2)}).maxBps,500)
  assert.equal(publicProgram(terms).maxBps,1000)
})

test("targeted offers never fall back to a pending free meal when a name is missing", () => {
  for (const kind of ["dish","category"]) {
    assert.equal(publicProgram({...terms,kind}).stamps, null)
    assert.equal(publicProgram({...terms,kind,names:{en:"Tea",ar:"شاي",fr:""}}).stamps, null)
  }
})
