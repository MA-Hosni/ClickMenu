import test from "node:test"
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import "../support/register-types.mjs"
const load = createRequire(import.meta.url)
const { previewBirthday } = load("../../features/admin/club/birthday-window.ts")

test("fixed windows use the member's actual anniversary, including distant and historical dates", () => {
  const preview = (first,last,birth="1996-06-15",today="2026-12-31") =>
    previewBirthday(birth, today, {mode:"dates",first,last})
  for(const year of [2015,2026,2027,2028,2029,2036]) {
    const day=year+"-06-15"
    assert.equal(preview(year+"-06-12",year+"-06-18"),day)
    assert.equal(preview(day,day),day)
    assert.equal(preview(day,year+"-12-31"),day)
    assert.equal(preview(year+"-01-01",day),day)
  }
  assert.equal(preview("2029-12-30","2030-01-03","1990-01-01"),"2030-01-01")
  assert.equal(preview("2028-02-28","2028-03-01","2000-02-29"),"2028-02-29")
  assert.equal(preview("2029-02-28","2029-02-28","2000-02-29"),"2029-02-28")
  assert.equal(preview("2028-02-28","2028-02-28","2000-02-29"),null)
  assert.equal(preview("0001-01-01","9999-12-31"),"2025-06-15")
  assert.equal(preview("2036-06-16","9999-12-31"),"2037-06-15")
  for(const first of ["","2029-02-29","2030-01-01","2029-06-16"])
    assert.equal(preview(first,"2029-06-18"),null)
})

test("open relative windows follow restaurant midnight and the preparation year order",()=>{
  for(const [prior,following,today] of [["0","0","2026-12-31"],["3","0","2026-12-28"],["0","3","2027-01-03"],["3","3","2027-01-01"]])
    assert.equal(previewBirthday("1996-12-31",today,{mode:"relative",prior,following}),"2026-12-31")
})

test("only genuine replacement navigation challenges the editor",()=>{
  const {leavesEditor}=load("../../features/admin/club/navigation.ts")
  const here="https://olive.example/admin/club?section=customers"
  const check=(url,props={},target="",download=false)=>leavesEditor({button:0,...props},new URL(url,here),new URL(here),target,download)
  for(const url of ["#admin-content",here+"#other",here+"#"]) assert.equal(check(url),false)
  for(const props of [{ctrlKey:true},{metaKey:true},{altKey:true},{shiftKey:true},{button:1},{defaultPrevented:true}])
    assert.equal(check("/menu",props),false)
  for(const target of ["_blank","report"]) assert.equal(check("/menu",{},target),false)
  assert.equal(check("/menu",{},"",true),false)
  for(const url of ["?section=rewards#x","/menu#x","https://other.example/#x",here])
    assert.equal(check(url,{},"_self"),true)
})
