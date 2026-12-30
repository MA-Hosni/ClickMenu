import {heldLevels} from "../loyalty/held-levels"
import { sql } from "drizzle-orm"
import type { Draft } from "./campaign"

// Publication and estimation share the same one-row-per-member query.
// A never-purchaser becomes inactive only after the entire inactivity period.
export function audience(d: Draft, now: number, zone: string) {
  const n = d.amount
  const since = now - n * 86400000
  const today = sql`(to_timestamp(${now}::double precision/1000) at time zone ${zone})::date`
  const predicates = {
    all: sql`true`,
    new: sql`m.created_at>=${since}`,
    tier: sql`coalesce(held.rank,0)=${n}`,
    inactive: sql`m.created_at<${since} and not exists(select from visit_settlements s where s.member_id=m.id
 and s.kind in ('paid','discounted','zero') and s.created_at>=${since}
 and not exists(select from payment_reversals r where r.payment_id=s.payment_id))`,
    birthdays: sql`exists(select from generate_series(0,1) years(y)
 cross join lateral (select make_date(extract(year from ${today})::int+y,extract(month from m.birthday)::int,1) b) dates
 where least(b+extract(day from m.birthday)::int-1,(b+interval '1 month')::date-1) between ${today} and ${today}+${n}::int-1)`,
    stamps: sql`exists(select from open_card(m.id,(select policy from club_settings)) c join loyalty_policies p on p.id=c.terms
 where not c.deficit and p.goal-c.credits=${n} and (p.reward is null or stamp_offer(m.id,c.seq,p.reward)))`,
    spend: sql`coalesce(t.spend,0)>=${n}`,
    near: sql`(select min(threshold) from tier_versions where policy=(select policy from club_settings)
 and not archived and rank>coalesce(held.rank,0))-coalesce(t.spend,0) between 1 and ${n}`,
  }
  const spending =
    d.segment === "near" || d.segment === "spend"
      ? sql`left join (select member_id,sum(spend) spend from loyalty_entries group by member_id)t on t.member_id=m.id`
      : sql``
  const levels=d.segment==="near"||d.segment==="tier"?sql`left join (${heldLevels}) held on held.member_id=m.id`:sql``
  return sql`select m.id,m.language,m.full_name from members m ${levels} ${spending} where m.created_at<=${now} and ${predicates[d.segment]}`
}
