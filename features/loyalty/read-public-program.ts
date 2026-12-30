import "server-only"
import { sql } from "drizzle-orm"
import { getDb } from "../../db"
import { publicProgram, type PublishedTerms } from "./public-program"

// The member projection returns only the next obtainable benefit. No member
// identifiers, award IDs, or redemption history enter either JSON projection.
export function offerSteps(member?: string) {
  const eligible = member === undefined ? sql`` : sql`
    and s.threshold > club_points(${member})
    and not exists(select from issued_rewards a where a.member_id=${member}
      and a.origin='points' and a.source=s.milestone)
    order by s.threshold limit 1`
  return sql`select jsonb_agg(prize order by threshold) from (
    select s.threshold,jsonb_build_object('threshold',s.threshold,'days',v.days,'kind',v.kind,
          'name',jsonb_build_object('en',v.labels->>'en','fr',v.labels->>'fr','ar',v.labels->>'ar'),
          'item',jsonb_build_object('en',y.name->>'en','fr',y.name->>'fr','ar',y.name->>'ar'),
          'value',v.value,'minimum',v.minimum,'maximum',v.maximum,'extras',v.extras) as prize
        from points_offers() s join reward_versions v on v.id=s.reward left join reward_targets y on y.reward=v.id
        where (v.kind in ('fixed','percent') or exists(
          select from restaurant_catalogs rc,jsonb_array_elements(rc.payload::jsonb->'items') it
          where rc.id=1 and it->>'available'='true' and (v.kind='choice'
           or it->>(case when v.kind='dish' then 'id' else 'category' end)=v.target)))
    ${eligible}
  ) offers`
}

// An unused grant can recover at its original threshold even after the
// public milestone changes. Never expose grant IDs or extend its lifetime.
export function reactivationStep(member: string) {
  return sql`select jsonb_build_object(
      'threshold',s.threshold,'kind',v.kind,'value',v.value,'maximum',v.maximum,'item',jsonb_build_object('en',y.name->>'en','fr',y.name->>'fr','ar',y.name->>'ar'))
    from issued_rewards a
    join points_unlocks u on u.award=a.id
    join points_steps s on s.program=u.program and s.milestone=u.milestone
    join reward_versions v on v.id=a.reward
    left join reward_targets y on y.reward=v.id
    where a.member_id=${member} and a.origin='points'
      and s.threshold>club_points(${member})
      and a.expires_at>extract(epoch from statement_timestamp())*1000
      and (v.target is null or y.retired=false)
      and (select active from points_programs order by revision desc limit 1)
      and not exists (
        select count(*) from reward_events e where e.award=a.id
        having bool_or(e.action in ('void','expired'))
          or count(*) filter(where e.action='redeem') > count(*) filter(where e.action='restore')
      )
    order by s.threshold,a.expires_at,a.id limit 1`
}

// One consistent snapshot. Project only the public offer, never members, drafts or activity details.
export async function readPublicProgram() {
  const [row] = await getDb().select({ program: sql<PublishedTerms>`to_jsonb(offer)` }).from(sql`(
    select c.brand, p.goal, p.minimum::text, p.daily,
      (select jsonb_build_object('welcome',pp.welcome,'rate',pp.rate,'steps',coalesce((
        ${offerSteps()}
      ),'[]')) from points_programs pp where pp.revision=(select max(revision) from points_programs) and pp.active) points,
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
       ) order by t.rank) from tier_versions t where t.policy = c.policy and not t.archived) as levels
    from club_settings c join loyalty_policies p on p.id = c.policy
    left join reward_versions r on r.id = p.reward
    left join reward_definitions d on d.id = r.definition
    left join reward_targets x on x.reward = r.id
    where c.id = 1
  ) offer`)
  return row?.program?.levels?.length ? publicProgram(row.program) : null
}
