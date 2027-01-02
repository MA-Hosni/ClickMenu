import "server-only"
import {customerSummary} from "./customer-summary"
import {heldLevels} from "../../loyalty/held-levels"
import {levelImpact} from "./level-impact"
import {schedule} from "./terms"
import { currentProgram, impact, pendingCards, pausedStampTerms } from "./program"
import type { Program } from "../../loyalty/program"
import { sha256 } from "../../../lib/crypto"
import { sql } from "drizzle-orm"
import { withDatabaseTransaction, type DatabaseTransaction as Tx } from "../../../db/transaction"
import type { LocalizedText } from "../../../lib/types"
import { authorizeStaff } from "../auth/staff"
import { field, amount, civil, invalid, type Presentation } from "./terms"

type Person = {
  id: string
  full_name: string
  email: string
  phone: string
  birthday: string
  language: string
  code: string
  created_at: string
  revision: string
  rank: number
  effective: number | null
  spend: string
  visits: number
  latest: string | null
  average: string | null
}
type Tier = { level:string; archived:boolean; holders:number; rank: number; bps: number; threshold: string; presentation: Presentation | null }
type Policy = {
  member_id: string | null
  reward: string | null
  prior: number | null
  following: number | null
  first_day: string | null
  last_day: string | null
}
type Offer = {
  latest: boolean
  id: string
  definition: string
  enabled: boolean
  labels: LocalizedText & { description?: LocalizedText }
  kind: string
  value: string | null
  minimum: string
  maximum: string | null
  days: number
  extras: boolean
  target: string | null
  retired: boolean
}
type Grant = {
 zone: string | null
 redeemed:string|null
 milestone:number|null
 restored:boolean
  replaceable: boolean
  replaced: boolean
  target_name: LocalizedText | null
  starts: string
  id: string
  full_name: string
  origin: string
  created_at: string
  expires_at: string
  state: string
  labels: LocalizedText
  kind: string
  value: string | null
  visit: string | null
  extras: boolean
  minimum: string
  maximum: string | null
}
type Purchase = {
  visit_id: string
  created_at: string
  zone: string
  kind: string
  gross: string
  discount: string
  net: string
  tender: string
  collected: string
  unresolved: string
  reversed: string
  bps: number | null
  labels: LocalizedText | null
  rewardKind: string | null
  items: { name: string; quantity: number; net:string;discount:string; options: { name: string }[] }[]
}
export type Cursor = { value: string; id: string; scope: string }
type Input = Record<string, unknown>
const pageSize = 20
export async function customers(tx: Tx, b: Input, who: string | null, zone: string) {
  const q = field(b.q ?? "", 160, true)
  const digits = /^[+()0-9 .-]+$/.test(q) ? q.replace(/\D/g, "") : ""
  const level = b.level ? field(b.level) : null
  const joined = b.joined ? civil(b.joined) : null,
    last = b.last ? civil(b.last) : null
  const count = b.stamps ? amount(b.stamps, 0) : null
  const rank = b.rank === 0 ? 0 : b.rank ? amount(b.rank, 0) : null
  const month = b.month ? amount(b.month, 0) : null
  const spend = b.spend ? amount(b.spend) : 0
  const now = Date.now()
  if (
    (month !== null && (month < 1 || month > 12)) ||
    Number(rank) > 2147483647 ||
    Number(count) > 2147483647
  )
    invalid()
  const sort = b.sort === "spend" ? "spend" : b.sort === "name" ? "full_name" : "created_at"
  const scope = await sha256(
    JSON.stringify([q, joined, last, count, rank, level, month, spend, b.available === true, sort])
  )
  const cursor = b.cursor as Cursor | undefined
  if (
    cursor &&
    (cursor.scope !== scope ||
      !field(cursor.id) ||
      !field(cursor.value, 500) ||
      (sort !== "full_name" && !/^\d{1,25}$/.test(cursor.value)))
  )
    invalid()
  const key =
    sort === "spend"
      ? sql`-coalesce(t.spend,0)`
      : sort === "full_name"
        ? sql`m.full_name`
        : sql`-m.created_at`
  const after = cursor
    ? sql`and (${key},m.id)>(${sort === "full_name" ? sql`${cursor.value}::text` : sql`-${cursor.value}::numeric`},${cursor.id})`
    : sql``
  const people = (
    await tx.execute<Person>(sql`with totals as (
 select member_id,sum(spend) spend from loyalty_entries where (${who}::text is null or member_id=${who}) group by member_id
 ), visits as (
 select s.member_id,count(*)::int visits,max(s.created_at) latest,
 round(avg(s.net) filter(where s.kind in ('paid','discounted','zero') and r.id is null))::text average
 from visit_settlements s left join payment_reversals r on r.payment_id=s.payment_id
 where s.kind<>'rejected' and (${who}::text is null or s.member_id=${who}) group by s.member_id)
 select m.id,m.full_name,m.email,m.code,m.created_at::text,
 ${who ? sql`m.phone,m.birthday::text,m.language,m.revision::text,`:sql``}
 coalesce(held.rank,0) rank,case when ${who}::text is not null then
 (select bps from tier_versions where id=level_rate(m.id,(select id from tier_versions where policy=(select policy from club_settings) and rank=coalesce(held.rank,0)))) end effective,coalesce(t.spend,0)::text spend,coalesce(v.visits,0) visits,v.latest::text,v.average
 from members m left join (${heldLevels}) held on held.member_id=m.id left join totals t on t.member_id=m.id left join visits v on v.member_id=m.id
 where (${who}::text is null or m.id=${who})
 and (strpos(lower(concat_ws(' ',m.full_name,m.email,m.phone,m.code)),lower(${q}))>0
 or (${digits}<>'' and strpos(regexp_replace(m.phone,'[^0-9]','','g'),${digits})>0))
 and (${level}::text is null or coalesce(held.rank,0)=(select rank from tier_versions where policy=(select policy from club_settings) and level=${level}))
 and (${joined}::date is null or m.created_at>=extract(epoch from (${joined}::date::timestamp at time zone ${zone}))*1000)
 and (${last}::date is null or v.latest>=extract(epoch from (${last}::date::timestamp at time zone ${zone}))*1000)
 and (${month}::int is null or extract(month from m.birthday)=${month})
 and (${rank}::int is null or coalesce(held.rank,0)=${rank})
 and coalesce(t.spend,0)>=${spend}
 and (${count}::int is null or exists(select from open_card(m.id,(select policy from club_settings)) c join loyalty_policies p on p.id=c.terms where c.credits>=${count} and p.goal is not null and (p.reward is null or stamp_offer(m.id,c.seq,p.reward))))
 and (not ${b.available === true} or exists(select from issued_rewards a join reward_versions w on a.reward=w.id left join reward_targets x on x.reward=w.id
 where a.member_id=m.id and live_award(a.id)='available' and a.expires_at>${now} and coalesce(a.starts,0)<=${now}
 and (w.target is null or x.retired=false) and not exists(select from reward_holds h where h.award=a.id and (h.visit_id is not null or h.lease_end>${now}))))
 ${after} order by ${key},m.id limit 21`)
  ).rows
  const end = people[pageSize - 1]
  return {
    people: people.slice(0, pageSize),
    next: people.length > pageSize ? { id: end.id, scope, value: end[sort] } : null,
  }
}
function awardState(now:number){
 return sql`case when live_award(a.id)<>'available' then live_award(a.id) when h.visit_id is not null then 'held'
 when v.target is not null and coalesce(x.retired,true) then 'target' when h.award is not null and a.expires_at>${now} then 'held'
 when a.expires_at<=${now} then 'expired' when a.starts>${now} then 'upcoming' else 'available' end`
}
async function history(tx: Tx, who: string | null, state: string, offset: number, input: Input = {}, zone="Africa/Tunis") {
  const q=field(input.q??"",100,true)
  const definition=field(input.definition??"",120,true)
  const origin=field(input.origin??"",20,true)
  const day=input.day?civil(input.day):null
  const now = Date.now()
  return (
    await tx.execute<Grant>(sql`select page.*,consumed.visit,consumed.redeemed from (
 select * from (select a.id,
 (select s.threshold from points_unlocks u join points_steps s using(program,milestone) where u.award=a.id) milestone,
 exists(select from reward_events e where e.award=a.id and e.action='restore') restored,
 exists(select from issued_rewards z where z.member_id=a.member_id and z.origin='manual' and z.source='replacement:'||a.id) replaced,a.zone,
 (x.retired and a.origin<>'stamp' and a.starts<=${now} and a.expires_at>${now} and live_award(a.id)='available' and h.award is null) replaceable,x.name target_name,coalesce(a.starts,a.created_at) starts,m.full_name,a.origin,a.created_at,a.expires_at,v.labels,v.kind,v.value,v.extras,v.minimum,v.maximum,
 ${awardState(now)} state
 from issued_rewards a join members m on m.id=a.member_id join reward_versions v on v.id=a.reward
 left join reward_targets x on x.reward=v.id left join reward_holds h on h.award=a.id and (h.visit_id is not null or h.lease_end>${now})
 where (${who}::text is null or a.member_id=${who})
 and (${definition}='' or v.definition=${definition})
 and (${origin}='' or a.origin=${origin})
 and (${q}='' or strpos(lower(m.full_name),lower(${q}))>0)
 and (${day}::date is null or (to_timestamp(a.created_at/1000.0) at time zone ${zone})::date=${day}::date)
 ) grants where (${state}='' or state=${state} or (${state}='restored' and restored))
 order by created_at desc,id limit 21 offset ${offset}) page
 left join lateral (
   select min(e.visit_id) visit,min(e.created_at)::text redeemed
   from reward_events e join visit_settlements s on s.visit_id=e.visit_id and s.award=e.award
   join issued_rewards a on a.id=s.award and a.member_id=s.member_id
   where page.state='spent' and e.award=page.id and e.action='redeem' and s.kind<>'rejected'
     and not exists(select from payment_reversals r where r.payment_id=s.payment_id)
   having count(*)=1
 ) consumed on true order by page.created_at desc,page.id`)
  ).rows
}
type Redemption = { visit: string; award: string }
async function profile(tx: Tx, who: string, offset: number, section: string, today: string, match?: Redemption) {
  // Same civil anniversary rule as prepare_birthday, including February 29.
  const {
    rows: [birthday],
  } = await tx.execute<{ anniversary: string; issued: boolean }>(sql`with dates as (
 select least(month_start+extract(day from m.birthday)::int-1,(month_start+interval '1 month')::date-1) anniversary
 from members m cross join generate_series(0,1) step
 cross join lateral (select make_date(extract(year from ${today}::date)::int+step,extract(month from m.birthday)::int,1) month_start) d
 where m.id=${who})
 select anniversary::text,exists(select from issued_rewards where member_id=${who} and birthday_year=extract(year from anniversary)) issued
 from dates where anniversary>=${today}::date order by anniversary limit 1`)
  const now=Date.now()
  const year=Number(today.slice(0,4))
  const annual=section==="birthday"?(await tx.execute<{year:number;state:string;labels:Offer["labels"];kind:string;starts:string;expires_at:string;zone:string}>(sql`
    select a.birthday_year as "year",${awardState(now)} state,v.labels,v.kind,a.starts,a.expires_at,a.zone
    from issued_rewards a join reward_versions v on v.id=a.reward
    left join reward_targets x on x.reward=v.id left join reward_holds h on h.award=a.id and (h.visit_id is not null or h.lease_end>${now})
    where a.member_id=${who} and a.birthday_year between ${year-1} and ${year+1} order by year desc`)).rows:[]
  const corrections =
    section === "birthday"
      ? (
          await tx.execute<{
            created_at: string
            reason: string
            before: string
            after: string
          }>(sql`select created_at,reason,club_change->>'before' as before,club_change->>'after' as after from activity_events
 where target_kind='member' and target_id=${who} and action='club.correct' order by created_at desc,id limit 10`)
        ).rows
      : []
  const card = (
    await tx.execute<{
      frozen: boolean
      credits: number
      goal: number
      minimum: string
      daily: number
      labels: LocalizedText | null
      days: number | null
      deficit: boolean
    }>(sql`select c.terms<>a.policy and (c.credits>0 or c.deficit) frozen,c.credits,c.deficit,p.goal,p.minimum,p.daily,r.labels,r.days from club_settings a
 cross join lateral open_card(${who},a.policy)c join loyalty_policies p on p.id=c.terms left join reward_versions r on r.id=coalesce(p.reward,(select reward from loyalty_policies where id='promise:'||p.id)) where p.goal is not null and (p.reward is null or stamp_offer(${who},c.seq,p.reward))`)
  ).rows[0]
  const frequent = (
    await tx.execute<{
      name: string
      n: string
    }>(sql`select i.product_name_snapshot as name,sum(l.quantity) n from visit_settlements s join settlement_lines l on l.visit_id=s.visit_id join dine_in_order_items i on i.id=l.line_id
 where s.member_id=${who} group by i.product_id_snapshot,i.product_name_snapshot order by n desc,name limit 5`)
  ).rows
  const mail =
    section === "mail"
      ? (
          await tx.execute<{ created_at: string; attempts:number; purpose: string; status: string }>(
            sql`select created_at,attempts,case when purpose='gift' then 'giftNotice' else purpose end purpose,case
              when status='queued' and attempts>0 then 'retrying'
              when status='queued' and due>floor(extract(epoch from statement_timestamp())*1000) then 'planned'
              when failure='interrupted' then 'uncertain' else status end status from mail_jobs where member_id=${who} order by created_at desc,id limit 21 offset ${offset}`
          )
        ).rows
      : []
  const visits =
    section === "visits"
      ? (
          await tx.execute<Purchase>(sql`select s.visit_id,s.created_at,s.zone,s.kind,s.gross,s.discount,s.net,s.unresolved,s.tender,(s.tender-coalesce(r.amount_millimes,0))::text collected,coalesce(r.amount_millimes,0) reversed,t.bps,v.labels,v.kind "rewardKind",
 coalesce((select jsonb_agg(jsonb_build_object('name',i.product_name_snapshot,'quantity',l.quantity,'net',l.net::text,'discount',l.discount::text,'options',i.option_snapshots) order by l.line_id) from settlement_lines l join dine_in_order_items i on i.id=l.line_id where l.visit_id=s.visit_id),'[]') items
 from visit_settlements s left join tier_versions t on t.id=coalesce(s.rate_source,s.tier) left join payment_reversals r on r.payment_id=s.payment_id left join issued_rewards a on a.id=s.award left join reward_versions v on v.id=a.reward
 where s.member_id=${who} and s.kind<>'rejected'
 ${match ? sql`and s.visit_id=${match.visit} and s.award=${match.award} and a.member_id=s.member_id
   and r.payment_id is null and live_award(a.id)='spent'
   and exists(select from reward_events e where e.award=s.award and e.visit_id=s.visit_id and e.action='redeem')` : sql``}
 order by s.created_at desc,s.visit_id limit ${match ? 1 : 21} offset ${offset}`)
        ).rows
      : []
  const summary=section==="summary"?await customerSummary(tx,who):null
  // Empty or filtered pages may change even when the grant isn't on this page.
  const rewardBoundary = section === "history" || section === "summary"
    ? (await tx.execute<{ boundary: string | null }>(sql`select least(
        min(starts) filter(where starts > ${now}), min(expires_at) filter(where expires_at > ${now}),
        min(h.lease_end) filter(where h.visit_id is null and h.lease_end > ${now})
      )::text boundary from issued_rewards a left join reward_holds h on h.award=a.id where a.member_id=${who}`)).rows[0].boundary : null
  return { ...summary,rewardBoundary,birthday, annual, corrections, card, frequent, mail, visits }
}
// Call only after locking the member. Revision orders receipts even when clocks tie.
// Include consumed and expired gifts, independently of history filters and pagination.
export async function lastStaffGift(tx: Tx, member: string, revision?:string) {
  const now=Date.now()
  const { rows } = await tx.execute<Pick<Grant, "id" | "created_at" | "labels" | "kind" | "value" | "expires_at" | "zone" | "minimum" | "maximum" | "extras" | "target_name"> & {revision:string;delivery:string|null;state:string}>(
    sql`select a.id,a.created_at,v.labels,v.kind,v.value,v.minimum,v.maximum,v.extras,x.name target_name,
        r.result_revision::text revision,a.zone,a.expires_at,${awardState(now)} state,
        case when j.failure='interrupted' then 'uncertain' when j.status='queued' and j.attempts>0 then 'retrying' else j.status end delivery
        from issued_rewards a
        join command_receipts r on r.id=a.source and r.operation='club.gift'
          and r.actor_scope='admin:1' and r.resource_id=a.member_id
        join reward_versions v on v.id=a.reward
        left join reward_targets x on x.reward=v.id left join reward_holds h on h.award=a.id and (h.visit_id is not null or h.lease_end>${now})
        left join mail_jobs j on j.id='gift:'||a.id and j.member_id=a.member_id
        where a.member_id=${member} and a.origin='manual' and (${revision??null}::text is null or r.result_revision::text=${revision??null})
        order by r.result_revision desc limit 1`
  )
  return rows[0] ?? null
}
export function readClub(cookie: string | null, b: Input) {
  return withDatabaseTransaction(async (tx) => {
    await authorizeStaff(tx, cookie)
    const who = b.member ? field(b.member) : null,
      section = field(b.section)
    if (
      !(
        who
          ? ["summary", "history", "mail", "visits", "gift", "birthday"]
          : ["settings", "overview", "customers", "rewards", "loyalty", "history", "campaigns"]
      ).includes(section)
    )
      invalid()
    const offset = amount(b.page ?? "0", 0) * pageSize
    if (offset > 10000000) invalid()
    const {
      rows: [config],
    } = await tx.execute<{
      revision: string
      brand: string | null
      goal: number | null
      reward: string | null
      minimum: string
      daily: number
      zone: string
      total: string
      today: string
      directoryDayMs: string
    }>(sql`select a.revision::text,a.brand,p.goal,p.reward,p.minimum,p.daily,coalesce(s.timezone,'Africa/Tunis') zone,
 (extract(epoch from ((((statement_timestamp() at time zone coalesce(s.timezone,'Africa/Tunis'))::date+1)::timestamp
 at time zone coalesce(s.timezone,'Africa/Tunis'))-statement_timestamp()))*1000)::bigint::text "directoryDayMs",
 (clock_timestamp() at time zone coalesce(s.timezone,'Africa/Tunis'))::date::text today,(select count(*) from members) total from club_settings a join loyalty_policies p on p.id=a.policy left join restaurant_settings s on s.id=1 where a.id=1 for share of a`)
    // Lock before reading the override so that it agrees with the member revision.
    if (who) await tx.execute(sql`select id from members where id=${who} for share`)
    const program=section==="loyalty"?await currentProgram(tx):null
    const paused = program && !config.goal ? await pausedStampTerms(tx) : undefined
    const pending=program?await pendingCards(tx):null
    const audience=program&&b.preview?await impact(tx,b.preview as Program,program):[]
    const tiers = (
      await tx.execute<Tier>(
        sql`select level,archived,rank,bps,threshold,presentation,coalesce(holders,0) holders from tier_versions left join (select coalesce(h.rank,0) rank,count(*)::int holders from members m left join (${heldLevels}) h on m.id=h.member_id where ${section==="loyalty"} group by 1) counts using(rank) where policy=(select policy from club_settings) order by rank`
      )
    ).rows
    if(section==="customers" && b.level && !tiers.some(t=>t.level===b.level)) invalid()
    const levelReview=program&&b.levelPreview?await levelImpact(tx,schedule(b.levelPreview,tiers.map(t=>t.level))):null
    const offers = ["history", "loyalty", "birthday", "rewards", "gift", "overview", "campaigns"].includes(section)
      ? (
          await tx.execute<Offer>(sql`with versions as (select v.*,coalesce(d.enabled,true) enabled,coalesce(x.retired,v.target is not null) retired,
 row_number() over(partition by v.definition order by v.version desc)=1 as latest
 from reward_versions v left join reward_definitions d on d.id=v.definition left join reward_targets x on x.reward=v.id
 where d.id is not null or v.id in (select jsonb_array_elements_text(${JSON.stringify(program?.steps.map(s=>s.reward)??[])}::jsonb)))
 select * from versions where latest or id in (select jsonb_array_elements_text(${JSON.stringify(program?.steps.map(s=>s.reward)??[])}::jsonb)) or id=${paused?.reward??config.reward} or id in (select reward from birthday_policies where member_id is null or member_id=${who}) order by definition,version desc`)
        ).rows
      : []
    const usage = section==="rewards" ? (await tx.execute<{
      definition:string
      stamp:boolean
      birthday:boolean
      points:boolean
      campaign:boolean
      earlier:boolean
      issued:string
      manual:string
    }>(sql`with versions as (
      select v.id,v.definition,coalesce(v.id=${config.reward},false) as stamp,
       exists(select from birthday_policies b where b.reward=v.id) as birthday,
       exists(select from points_steps s where s.reward=v.id and s.program=(select max(revision) from points_programs) and s.active) as points,
       exists(select from campaigns c where c.reward=v.id and c.state in ('published','paused')) as campaign,
       v.version<max(v.version) over(partition by v.definition) as earlier
      from reward_versions v join reward_definitions d on d.id=v.definition
    ), counts as (
      select reward,count(*) issued,count(*) filter(where origin='manual') manual
      from issued_rewards group by reward
    )
    select definition,bool_or(stamp) stamp,bool_or(birthday) birthday,bool_or(campaign) campaign,
      bool_or(points) points,bool_or(earlier and (stamp or birthday or campaign or points)) earlier,
      coalesce(sum(issued),0)::text issued,coalesce(sum(manual),0)::text manual
    from versions left join counts on reward=id group by definition`)).rows : []
    const policies =
      section === "birthday" || section === "rewards"
        ? (
            await tx.execute<Policy>(
              sql`select member_id,reward,prior,following,first_day::text,last_day::text from birthday_policies where member_id is null or member_id=${who}`
            )
          ).rows
        : []
    const { people, next } =
      who || section === "customers"
        ? await customers(tx, who ? {} : b, who, config.zone)
        : { people: [], next: null }
    if (who && !people.length) invalid()
    const match = b.redemption !== undefined || b.visit !== undefined
      ? { visit: field(b.visit), award: field(b.redemption) } : undefined
    if (match && (section !== "visits" || !who || offset)) invalid()
    const detail = who ? await profile(tx, who, offset, section, config.today, match) : null
    const grants =
      section === "summary" && who
        ? await history(tx, who, "available", 0)
        : section === "history"
          ? await history(tx, who, field(b.state ?? "", 20, true), offset,b,config.zone)
          : []
    const lastGift = who && section === "gift" ? await lastStaffGift(tx, who) : null
    const received=lastGift && who && b.receipt ? (b.receipt===lastGift.revision?lastGift:await lastStaffGift(tx,who,field(b.receipt,20))):null
    const { expiresAt } = await authorizeStaff(tx, cookie)
    return { levelReview,config, program, paused, pending, audience, tiers, offers, usage, policies, people, next, detail, grants, lastGift, received, expiresAt }
  })
}
export type ClubData = Awaited<ReturnType<typeof readClub>>
