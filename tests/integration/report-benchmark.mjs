import { createRequire } from "node:module"
import assert from "node:assert/strict"
const load = createRequire(import.meta.url)

// Called only from the disposable schema rehearsal. Shadow financial tables
// on this connection, keeping the real populated membership and wallet fixtures.
export async function benchmark() {
  const { statement } = load("../../features/admin/operations/analytics.ts")
  const { withDatabaseTransaction } = load("../../db/transaction.ts")
  const { sql } = load("drizzle-orm")
  await withDatabaseTransaction(async (tx) => {
    for (const query of [
      "create temp table table_visits on commit drop as select i::text id, (1767225600000::bigint-i::bigint*864000) closed_at,case when i%50=0 then 'exceptional' else 'closed' end state,case when i%50=0 then 23200 else 0 end unresolved_millimes from generate_series(1,100000)i",
      "create temp table dine_in_orders on commit drop as select id visit_id,n from table_visits cross join generate_series(1,2)n",
      "create index on dine_in_orders(visit_id)",
      "create temp table settlement_lines on commit drop as select visit_id,n,x from dine_in_orders cross join generate_series(1,2)x",
      "create temp table visit_settlements on commit drop as select id visit_id,'crm'||(id::int%10000+1) member_id,null::text award,null::text tier, (to_timestamp(closed_at/1000) at time zone 'Africa/Tunis')::date local_date,case when state='exceptional' then 'unpaid' else 'paid' end kind,23200 gross,0 discount from table_visits",
      "create unique index on visit_settlements(visit_id)",
      "create temp table payments on commit drop as select id,id visit_id,23200 amount_millimes from table_visits where state='closed'",
      "create index on payments(visit_id)",
      "create temp table payment_reversals on commit drop as select id payment_id,amount_millimes from payments where id::int%41=0",
      "create unique index on payment_reversals(payment_id)",
      "analyze table_visits",
      "analyze payments",
      "analyze visit_settlements",
      "analyze payment_reversals",
      "analyze dine_in_orders",
    ])
      await tx.execute(sql.raw(query))
    for (const start of [
      "2026-01-01",
      "2025-12-26",
      "2025-12-03",
      "2025-08-01",
      null,
      "2030-01-01",
    ]) {
      const times = []
      let plan
      for (let i = 0; i < 3; i++) {
        const q = statement(
          start,
          start === "2030-01-01" ? start : "2026-01-01",
          "Africa/Tunis",
          Date.now(),
          0
        )
        const { rows } = await tx.execute(sql`explain(analyze,buffers,format json) ${q}`)
        plan = rows[0]["QUERY PLAN"][0]
        times.push(plan["Execution Time"])
      }
      const nodes = new Set()
      function collect(p) {
        nodes.add(p["Node Type"])
        for (const child of p.Plans ?? []) collect(child)
      }
      collect(plan.Plan)
      assert.ok(plan.Plan["Actual Rows"] === 1)
      console.log(
        "M08 bench",
        start,
        times.sort((a, b) => a - b)[1],
        plan.Plan["Shared Hit Blocks"],
        plan.Plan["Temp Written Blocks"],
        [...nodes].join(",")
      )
    }
  })
}
