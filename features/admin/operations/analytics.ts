import "server-only"
import { sql } from "drizzle-orm"
import type { DatabaseTransaction } from "../../../db/transaction"
import { invalid } from "./pagination"
import { range, checked } from "./report-range"
import type { LocalizedText } from "../../../lib/types"

type Awards = {
  issued: number
  redeemed: number
  expired: number
  available: number
  revoked: number
  restored: number
  rate: number | null
  cost: number
  uses: number
}
type Facts = {
  money: {
    originalDiscount: number
    reversedDiscount: number
    gross: number
    discount: number
    tender: number
    reversed: number
    outstanding: number
    collected: number
    linked: number
    paid: number
    qualifying: number
    lifetime: number
    average: number | null
    frequency: number | null
    free: number
    zero: number
    unpaid: number
    reversals: number
    tier: number
    previous: number | null
    rejected: number
  }
  people: {
    registered: number
    joined: number
    previous: number | null
    payers: number
    repeat: number
    active: number
    inactive: number
    never: number
  }
  series: { day: string; joined: number; revenue: number }[]
  tiers: { rank: number; names: LocalizedText | null; members: number; promotions: number }[]
  stamps: {
    earned: number
    removed: number
    effective: number
    cycles: number
    goal: number | null
    deficits: number
  }
  awards: (Awards & { origin: string | null; kind: string | null })[]
  campaigns: (Pick<Awards, "issued" | "redeemed" | "cost" | "rate"> & {
    name: string
    state: string
    publishedOn: string
    audience: number
    attempts: number
    pending: number
    accepted: number
    failed: number
    skipped: number
    uncertain: number
    sending: number
    total: number
  })[]
  previousFrom: string | null
  previousTo: string | null
  step: number
}
export type Report = Awaited<ReturnType<typeof analytics>>

export async function analytics(tx: DatabaseTransaction, params: URLSearchParams) {
  if (params.toString().length > 180 || params.getAll("page").length > 1) invalid()
  const page = params.get("page") ?? "0"
  if (!/^(0|[1-9]\d{0,5})$/.test(page)) invalid()
  params.delete("page")
  await tx.execute<Record<string, unknown>>(sql`set local statement_timeout='12s'`)
  const {
    rows: [clock],
  } = await tx.execute<{ today: string; zone: string; at: string; midnight: string }>(sql`
    select zone,(statement_timestamp() at time zone zone)::date::text today,
    (extract(epoch from (((statement_timestamp() at time zone zone)::date+1)::timestamp at time zone zone))*1000)::bigint::text midnight,
    floor(extract(epoch from statement_timestamp())*1000)::bigint::text at
    from (select coalesce((select timezone from restaurant_settings where id=1),'Africa/Tunis') zone) z`)
  const [from, to] = range(params, clock.today)
  const now = Number(clock.at)
  // All commercial reads share one statement snapshot. Reversals restate the sale date.
  const {
    rows: [row],
  } = await tx.execute<{ report: Facts }>(statement(from, to, clock.zone, now, Number(page)))
  const result = {
    ...row.report,
    from,
    to,
    zone: clock.zone,
    at: now,
    today: clock.today,
    midnight: Number(clock.midnight),
  }
  checked(result)
  const m = result.money
  if (
    BigInt(m.gross) !== BigInt(m.originalDiscount) + BigInt(m.tender) + BigInt(m.outstanding) ||
    m.tender - m.reversed !== m.collected ||
    m.linked > m.collected ||
    result.tiers.reduce((n, t) => n + t.members, 0) !== result.people.registered ||
    result.series.reduce((n, b) => n + b.revenue, 0) !== m.linked ||
    result.series.reduce((n,b)=>n+b.joined,0)!==result.people.joined ||
    result.campaigns.some(
      (c) => c.pending + c.sending + c.accepted + c.failed + c.skipped + c.uncertain !== c.audience
    ) ||
    m.discount !== m.tier + result.awards.filter((a) => a.origin).reduce((v, a) => v + a.cost, 0)
  )
    throw Error("Report does not reconcile")
  return result
}

export function statement(
  from: string | null,
  to: string,
  zone: string,
  now: number,
  page: number
) {
  return sql`
with bounds as (
 select ${from}::date lo,${to}::date+1 hi,${zone}::text zone,${now}::bigint ms
), dates as (
 select *,lo-(hi-lo) as prior,
 extract(epoch from (lo::timestamp at time zone zone))*1000 start_ms,
 extract(epoch from (hi::timestamp at time zone zone))*1000 end_ms
 from bounds
), payments_by_visit as (
 select p.visit_id,sum(p.amount_millimes) tender,sum(coalesce(r.amount_millimes,0)) reversed
 from payments p left join payment_reversals r on r.payment_id=p.id group by p.visit_id
), bills as materialized (
 select v.id,s.member_id,s.award,s.tier,
 coalesce(s.local_date,(to_timestamp(v.closed_at/1000.0) at time zone 'Africa/Tunis')::date) as day,
 coalesce(s.kind,case when v.state='exceptional' then 'unpaid' when p.tender is null then 'zero' else 'paid' end) kind,
 coalesce(s.gross,p.tender,v.unresolved_millimes,0) gross,coalesce(s.discount,0) discount,
 coalesce(p.tender,0) tender,coalesce(p.reversed,0) reversed,coalesce(v.unresolved_millimes,0) outstanding,
 coalesce(p.tender-p.reversed,0) net
 from table_visits v left join visit_settlements s on s.visit_id=v.id
 left join payments_by_visit p on p.visit_id=v.id
 where v.closed_at is not null and exists(select from dine_in_orders o where o.visit_id=v.id)
), period as materialized (
 select b.* from bills b, dates d where day<hi and (lo is null or day>=lo)
), paid as (
 select member_id,min(day) first_day,max(day) last_day,
 count(*) filter(where day<hi and (lo is null or day>=lo)) n
 from bills, dates where member_id is not null and net>0 group by member_id
), population as materialized (
 select m.id,(to_timestamp(m.created_at/1000.0) at time zone d.zone)::date joined,
 p.last_day,p.n,p.first_day
 from members m cross join dates d left join paid p on p.member_id=m.id
), people as (
 select count(*) registered,count(*) filter(where joined<hi and (lo is null or joined>=lo)) joined,
 case when (select lo from dates) is not null then count(*) filter(where joined>=prior and joined<lo) end previous,
 count(*) filter(where n>0) payers,
 count(*) filter(where n>1 or (n>0 and first_day<lo)) as repeat,
 count(*) filter(where last_day>= (to_timestamp(ms/1000.0) at time zone zone)::date-29) active,
 count(*) filter(where last_day is null or last_day<(to_timestamp(ms/1000.0) at time zone zone)::date-29) inactive,
 count(*) filter(where last_day is null) never
 from population,dates
), credits as (
 select coalesce(sum(spend),0) lifetime,
 coalesce(sum(spend) filter(where local_date<hi and (lo is null or local_date>=lo)),0) qualifying,
 count(*) filter(where stamps=1 and local_date<hi and (lo is null or local_date>=lo)) earned,
 count(*) filter(where stamps=-1 and local_date<hi and (lo is null or local_date>=lo)) removed
 from loyalty_entries,dates
), money as (
 select coalesce(sum(gross),0) gross,coalesce(sum(discount),0) discount,
 coalesce(sum(tender),0) tender,coalesce(sum(reversed),0) reversed,coalesce(sum(net),0) collected,
 coalesce(sum(outstanding),0) outstanding,coalesce(sum(net) filter(where member_id is not null),0) linked,
 count(*) filter(where member_id is not null and net>0) paid,
 round(avg(net) filter(where member_id is not null and net>0)) average,
 count(*) filter(where kind='discounted') free,count(*) filter(where kind='zero') zero,
 count(*) filter(where kind='rejected') rejected,count(*) filter(where kind='unpaid') unpaid,
 count(*) filter(where reversed>0) reversals,
 coalesce(sum(discount) filter(where tier is not null and reversed=0),0) tier,
 coalesce(sum(discount) filter(where reversed>0),0) reversed_discount
 from period
), ranks as (
 select e.member_id,t.rank,e.schedule_revision,e.created_at,earned.rank original_rank from tier_events e join tier_versions earned on earned.id=e.tier
 join tier_versions t on t.level=earned.level and t.policy=(select policy from club_settings)
 where e.revoked is null and not exists(select from tier_events x where x.revoked=e.id)
), distribution as (
 select rank,count(*) members from (
 select m.id,coalesce(r.rank,0) rank from members m left join (select distinct on (member_id) member_id,rank from ranks order by member_id,schedule_revision desc nulls last,created_at desc,original_rank desc) r on m.id=r.member_id
 ) a group by rank
), promotions as (
 select rank,count(*) promotions from ranks,dates where created_at<end_ms and (lo is null or created_at>=start_ms) group by rank
), tiers as (
 select rank,names,coalesce(members,0) members,coalesce(promotions,0) promotions
 from (select rank,t.presentation->'names' names from tier_versions t join club_settings c on c.policy=t.policy) current_ranks
 full join distribution using(rank) full join promotions using(rank)
), events as (
 select award,bool_or(action='void') voided,bool_or(action='expired') expired,
 count(*) filter(where action='redeem')>count(*) filter(where action='restore') spent,
 bool_or(action='restore') restored,bool_or(action='deficit') deficit
 from reward_events group by award
), grants as materialized (
 select a.id,a.origin,a.source,w.kind,a.member_id,
 a.created_at<end_ms and (lo is null or a.created_at>=start_ms) issued,
 e.restored,e.deficit,
 case when e.voided or (a.origin='points' and live_award(a.id)='void') then 'void' when e.expired then 'expired' when e.spent then 'spent'
 when h.visit_id is not null then 'held' when w.target is not null and coalesce(x.retired,true) then 'target'
 when a.expires_at<=ms then 'expired' when h.award is not null then 'held'
 when a.starts>ms then 'upcoming' else 'available' end state,
 b.discount cost,b.day<hi and (lo is null or b.day>=lo) used
 from issued_rewards a cross join dates join reward_versions w on w.id=a.reward
 left join events e on e.award=a.id left join reward_targets x on x.reward=a.reward
 left join reward_holds h on h.award=a.id and (h.visit_id is not null or h.lease_end>ms)
 left join bills b on b.award=a.id and b.reversed=0
), awards as (
 select origin,kind,count(*) filter(where issued) issued,
 count(*) filter(where issued and state='spent') redeemed,
 count(*) filter(where issued and state='expired') expired,
 count(*) filter(where issued and state='void') revoked,
 count(*) filter(where issued and state='available') available,
 count(*) filter(where issued and restored) restored,
 count(*) filter(where used) uses,coalesce(sum(cost) filter(where used),0) cost
 from grants group by grouping sets ((origin),(kind),())
), campaigns_page as (
 select c.id,c.name,c.state,c.cutoff,count(*) over() total from campaigns c,dates
 where c.cutoff<end_ms and (lo is null or c.cutoff>=start_ms)
 order by c.cutoff desc,c.id limit 8 offset ${page * 8}
), delivery as (
 select c.id,c.name,c.state,c.total,c.cutoff,count(j.id) audience,coalesce(sum(j.attempts),0) attempts,
 count(*) filter(where j.status='queued') pending,count(*) filter(where j.status='sending') sending,
 count(*) filter(where j.status='sent') accepted,count(*) filter(where j.failure='delivery') failed,
 count(*) filter(where j.failure='interrupted') uncertain,count(*) filter(where j.status in ('skipped','canceled')) skipped,
 count(g.id) issued,count(*) filter(where g.state='spent') redeemed,coalesce(sum(g.cost),0) cost
 from campaigns_page c left join mail_jobs j on j.campaign=c.id
 left join grants g on g.origin='campaign' and g.source=c.id and g.member_id=j.member_id
 group by c.id,c.name,c.state,c.total,c.cutoff
), daily as (
 select day,sum(net) revenue,0 joined from period where member_id is not null group by day
 union all select joined,0,count(*) from population,dates where joined<hi and (lo is null or joined>=lo) group by joined
), axis as (
 select coalesce(lo,(select min(day) from daily),hi-1) base,hi from dates
), scale as (
 select *,greatest(1,ceil((hi-base)/30.0)::int) step from axis
), buckets as (
 select base+((day-base)/step)*step as day,sum(revenue) revenue,sum(joined) joined from daily,scale group by 1
), series as (
 select (base+n)::text as day,coalesce(revenue,0) revenue,coalesce(joined,0) joined
 from scale cross join lateral generate_series(0,hi-base-1,step) n left join buckets on day=base+n
)
select jsonb_build_object(
 'money',(to_jsonb(money)-'reversed_discount')||jsonb_build_object('discount',money.discount-reversed_discount,
 'originalDiscount',money.discount,'reversedDiscount',reversed_discount,
 'lifetime',lifetime,'qualifying',qualifying,'frequency',round(100.0*paid/nullif(payers,0)),
 'previous',case when lo is not null then (select coalesce(sum(net),0) from bills where day>=prior and day<lo and member_id is not null) end),
 'people',to_jsonb(people),'previousFrom',prior,'previousTo',lo-1,'step',step,
 'series',(select jsonb_agg(series order by day) from series),
 'tiers',coalesce((select jsonb_agg(tiers order by rank) from tiers),'[]'),
 'stamps',jsonb_build_object('earned',earned,'removed',removed,'effective',earned-removed,
 'goal',(select goal from club_settings join loyalty_policies on club_settings.policy=loyalty_policies.id),
 'cycles',(select count(*) from grants where issued and origin='stamp'),
 'deficits',(select count(*) from grants where issued and deficit)),
 'awards',(select jsonb_agg(to_jsonb(a)||jsonb_build_object('rate',round(10000.0*redeemed/nullif(issued,0)))) from awards a),
 'campaigns',coalesce((select jsonb_agg(to_jsonb(c)-'id'-'cutoff'||jsonb_build_object(
   'publishedOn',(to_timestamp(c.cutoff/1000.0) at time zone dates.zone)::date,
   'rate',round(10000.0*redeemed/nullif(issued,0))) order by cutoff desc,id) from delivery c),'[]')
) report from money,credits,people,dates,scale`
}
