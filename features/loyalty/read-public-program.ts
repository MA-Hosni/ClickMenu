import "server-only"
import { sql } from "drizzle-orm"
import { getDb } from "../../db"
import { publicProgram, type PublishedTerms } from "./public-program"

// One consistent snapshot. Project only the public offer, never members, drafts or activity details.
export async function readPublicProgram() {
  const [row] = await getDb().select({ program: sql<PublishedTerms>`to_jsonb(offer)` }).from(sql`(
    select c.brand, p.goal, p.minimum::text, p.daily,
      r.kind, r.value::text, r.days, r.maximum::text, r.minimum::text as redemption, r.extras,
      jsonb_build_object('en',x.name->>'en','fr',x.name->>'fr','ar',x.name->>'ar') as names,
      (p.reward is null or (r.id is not null and d.enabled is distinct from false
        and (r.target is null or x.retired = false)
        and (r.kind in ('fixed','percent') or exists (
          select from restaurant_catalogs a, jsonb_array_elements(a.payload::jsonb->'items') item
          where a.id=1 and item->>'available'='true' and (r.kind='choice'
            or item->>(case when r.kind='dish' then 'id' else 'category' end)=r.target)
        )))) as enabled,
      (select jsonb_agg(jsonb_build_object(
         'rank',t.rank,'threshold',t.threshold,'bps',t.bps,'presentation',t.presentation
       ) order by t.rank) from tier_versions t where t.policy = c.policy) as levels
    from club_settings c join loyalty_policies p on p.id = c.policy
    left join reward_versions r on r.id = p.reward
    left join reward_definitions d on d.id = r.definition
    left join reward_targets x on x.reward = r.id
    where c.id = 1 and exists (select from reward_versions where id='points:1000')
  ) offer`)
  return row?.program?.levels?.length ? publicProgram(row.program) : null
}
