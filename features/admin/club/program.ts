import "server-only"
import { sql } from "drizzle-orm"
import type { DatabaseTransaction as Tx } from "../../../db/transaction"
import { needsSelectionCheck, validateProgram, type Program } from "../../loyalty/program"
import { invalid, stale } from "./terms"

export async function currentProgram(tx: Tx) {
  const [p] = (
    await tx.execute<Program & Record<string, unknown>>(sql`
    select active,welcome,rate,coalesce((select jsonb_agg(jsonb_build_object(
      'id',milestone,'threshold',threshold,'reward',reward,'active',s.active) order by threshold,milestone)
      from points_steps s where s.program=p.revision),'[]') steps
    from points_programs p order by revision desc limit 1`)
  ).rows
  if (!p) stale()
  return p as Program
}

export async function pausedStampTerms(tx: Tx) {
  return (
    await tx.execute<{ goal: number; minimum: string; daily: number; reward: string | null }>(sql`
    select p.goal,p.minimum,p.daily,p.reward from activity_events e
    join loyalty_policies p on p.id=e.club_change->>'before'
    where e.action='club.stamps' and e.outcome='success' and p.goal is not null
    order by (e.club_change->>'revision')::bigint desc limit 1`)
  ).rows[0]
}

export async function pendingCards(tx: Tx) {
  return (
    await tx.execute<{ count: number; token: string }>(sql`
    select count(*)::int,encode(sha256(convert_to(coalesce(jsonb_agg(jsonb_build_array(member_id,card)
      order by member_id,card)::text,''),'UTF8')),'hex') token from (
      select l.member_id,l.card from loyalty_entries l join loyalty_policies p on p.id=l.policy
      where l.card is not null and p.reward is null and not exists
        (select from loyalty_policies b where b.id='promise:'||p.id)
      group by l.member_id,l.card,p.goal having sum(l.stamps)>=p.goal
    ) due`)
  ).rows[0]
}

export type Impact = { id: string; count: number; token: string }
type Input = Record<string, unknown>
// Caller holds the settings lock through preview or through the command commit.
// Only a new / reactivated / reduced threshold may request catch-up.
export async function impact(tx: Tx, p: Program, old: Program) {
  if (!validateProgram(p)) invalid()
  const prior = new Map(old.steps.map((s) => [s.id, s]))
  if (old.steps.some((s) => !p.steps.some((n) => n.id === s.id))) invalid()
  const changed = p.steps.filter((s) => {
    const was = prior.get(s.id)
    if (!was && !/^new:[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(s.id))
      invalid()
    const changed = s.active && (!was || !was.active || was.threshold > s.threshold)
    if (changed && !p.active) invalid()
    return changed
  })
  if (!changed.length) return []
  return (
    await tx.execute<Impact>(sql`
    with balances as materialized (select id,club_points(id) balance from members)
    select s.id,count(m.id)::int,encode(sha256(convert_to(coalesce(jsonb_agg(m.id order by m.id)
      filter(where m.id is not null)::text,''),'UTF8')),'hex') token
    from jsonb_to_recordset(${JSON.stringify(changed)}::jsonb) s(id text,threshold int)
    left join balances m on m.balance>=s.threshold and not exists(
      select from issued_rewards a where a.member_id=m.id and a.origin='points' and a.source=s.id)
    group by s.id order by s.id`)
  ).rows
}

export async function publishPoints(
  tx: Tx,
  b: Input,
  revision: number,
  zone: string,
  check: (reward: string, retained: boolean) => Promise<string>
) {
  const p = b.program as Program,
    old = await currentProgram(tx)
  const due = await impact(tx, p, old)
  const choices = b.choices as Record<string, string>
  if (!choices || typeof choices !== "object" || Array.isArray(choices)) invalid()
  if (JSON.stringify(b.impact) !== JSON.stringify(due)) stale()
  const include: string[] = []
  for (const row of due) {
    if (!row.count) continue
    if (choices[row.id] === "include") include.push(row.id)
    else if (choices[row.id] !== "future") invalid()
  }
  if (Object.keys(choices).some((id) => !due.some((s) => s.count && s.id === id))) invalid()
  for (const step of p.steps) {
    const previous = old.steps.find((s) => s.id === step.id)
    if (
      !step.active &&
      (!previous || previous.reward !== step.reward || previous.threshold !== step.threshold)
    )
      invalid()
    if (needsSelectionCheck(old, p.active, step)) {
      const retained = previous?.reward === step.reward
      // The two original vouchers have no editable library definition.
      if (!retained || !step.reward.startsWith("points:")) await check(step.reward, retained)
    }
  }
  await tx.execute(sql`insert into points_programs values(${revision},${p.active},${p.welcome},${p.rate})`)
  await tx.execute(sql`insert into points_steps(program,milestone,threshold,reward,active)
    select ${revision},id,threshold,reward,active from jsonb_to_recordset(${JSON.stringify(p.steps)}::jsonb)
    as s(id text,threshold int,reward text,active boolean)`)
  if (include.length) {
    const expected = due.reduce((n, s) => n + (include.includes(s.id) ? s.count : 0), 0)
    if (expected > 5000) invalid()
    await tx.execute(sql`select issue_steps(jsonb_agg(jsonb_build_object('who',m.id,'step',s.milestone)),clock_timestamp(),${zone})
      from points_offers() s join members m on club_points(m.id)>=s.threshold
      where s.milestone in(select jsonb_array_elements_text(${JSON.stringify(include)}::jsonb))
      and not exists(select from issued_rewards a where a.member_id=m.id and a.origin='points' and a.source=s.milestone)`)
    const [result] = (
      await tx.execute<{ n: number }>(
        sql`select count(*)::int n from points_unlocks where program=${revision}`
      )
    ).rows
    if (result.n !== expected) stale()
  }
  return { program: revision, included: include }
}
