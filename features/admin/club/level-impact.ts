import "server-only"
import { heldLevels } from "../../loyalty/held-levels"
import { sql } from "drizzle-orm"
import type { DatabaseTransaction } from "../../../db/transaction"
import type { schedule } from "./terms"

// Caller holds the shared preview lock or exclusive publication lock.
// Bind the summary to individual outcomes without disclosing member identifiers.
export async function levelImpact(
  tx: DatabaseTransaction,
  rows: ReturnType<typeof schedule>
) {
  const {
    rows: [result],
  } = await tx.execute<{
    promotions: number
    increases: number
    protected: number
    retained: number
    token: string
  }>(sql`
 with proposed as materialized (
 select * from jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) as p(level text,rank int,bps int,threshold bigint,archived boolean)
 ), change as materialized (
 select level_schedule_changed((select policy from club_settings),${JSON.stringify(rows)}::jsonb) commercial
 ), baseline as materialized (
 select m.id, t.level, greatest(t.bps,rate.bps) bps,coalesce(s.spend,0) spend,t.archived
 from members m left join (${heldLevels}) h on h.member_id=m.id
 join tier_versions t on t.policy=(select policy from club_settings) and t.rank=coalesce(h.rank,0)
 left join (select a.member_id,max(v.bps) bps from (
 select member_id,tier source,id qualification from tier_events where revoked is null
 union all select member_id,source,qualification from level_grants
 ) a join tier_versions v on v.id=a.source
 where not exists(select from tier_events r where r.revoked=a.qualification)
 group by a.member_id) rate on rate.member_id=m.id
 left join (select member_id,sum(spend) spend from loyalty_entries group by member_id) s on s.member_id=m.id
 ), outcomes as (
 select m.id,m.level,m.bps,p.archived and not m.archived retaining,
 coalesce(max(n.rank),p.rank) destination,p.rank,
 greatest(p.bps,max(n.bps)) offered
 from baseline m join proposed p on p.level=m.level
 cross join change
 left join proposed n on change.commercial and not n.archived and n.rank>p.rank and n.threshold<=m.spend
 group by m.id,m.level,m.bps,m.archived,p.rank,p.archived,p.bps
 )
 select count(*) filter(where destination>o.rank)::int promotions,
 count(*) filter(where offered>o.bps)::int increases,
 -- Intermediate and outgoing benefits survive even when the final card offers less.
 count(*) filter(where greatest(offered,o.bps)>card.bps)::int protected,
 count(*) filter(where retaining and destination=o.rank)::int retained,
 encode(sha256(convert_to(jsonb_build_array(${JSON.stringify(rows)}::jsonb,jsonb_agg(to_jsonb(o) order by id))::text,'UTF8')),'hex') token
 from outcomes o join proposed card on card.rank=o.destination`)
  return result
}
