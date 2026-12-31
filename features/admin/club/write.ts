import "server-only"
import {levelImpact} from "./level-impact"
import { publishPoints,pendingCards,pausedStampTerms } from "./program"
import { randomUUID } from "node:crypto"
import { sql, eq } from "drizzle-orm"
import {
  clubSettings,
  loyaltyPolicies,
  tierVersions,
  rewardVersions,
  rewardDefinitions,
  birthdayPolicies,
  restaurantCatalogs,
} from "../../../db/schema"
import type { DatabaseTransaction as Tx } from "../../../db/transaction"
import type { Catalog } from "../../../lib/types"
import { authorizeStaff } from "../auth/staff"
import { lastStaffGift } from "./read"
import { runStaffCommand } from "../operations/commands"
import {
  amount,
  positive,
  field,
  invalid,
  stale,
  translated,
  civil,
  schedule,
  appearance,
  type Presentation,
} from "./terms"

type Input = Record<string, unknown>
function target(menu: Catalog, kind: string, id: string) {
  if (!menu?.items.some((i) => i.available && (kind === "dish" ? i.id === id : i.category === id)))
    stale()
}
async function selected(tx: Tx, id: unknown, menu: Catalog, retained = false) {
  const {
    rows: [v],
  } = await tx.execute<{
    kind: string
    target: string | null
  }>(sql`select v.kind,v.target from reward_versions v
 join reward_definitions d on d.id=v.definition and d.enabled left join reward_targets x on x.reward=v.id
 where v.id=${field(id)} and (v.target is null or x.retired=false)
 and (${retained} or not exists(select from reward_versions z where z.definition=v.definition and z.version>v.version))`)
  if (!v) stale()
  if (v.target) target(menu, v.kind, v.target)
  if (v.kind==="choice"&&!menu?.items.some(i=>i.available)) stale()
  return id as string
}
async function reward(tx: Tx, b: Input, menu: Catalog) {
  const definition = b.definition ? field(b.definition) : randomUUID()
  const {
    rows: [old],
  } = await tx.execute<{ version: number }>(
    sql`select version from reward_versions where definition=${definition} order by version desc limit 1`
  )
  if (b.definition && !old) stale()
  if (typeof b.enabled !== "boolean") invalid()
  await tx
    .insert(rewardDefinitions)
    .values({ id: definition, enabled: b.enabled })
    .onConflictDoUpdate({ target: rewardDefinitions.id, set: { enabled: b.enabled } })
  if (b.action === "availability") {
    if (!old || b.enabled) invalid()
    return definition
  }
  const kind = field(b.kind)
  if (!["percent", "fixed", "choice", "category", "dish"].includes(kind)) invalid()
  const item = ["dish", "category"].includes(kind) ? field(b.target) : null
  if (item) target(menu, kind, item)
  const value = kind === "percent" ? amount(b.value, 2) : kind === "fixed" ? amount(b.value) : null
  const maximum = b.maximum ? amount(b.maximum) : null
  if (value === 0 || maximum === 0 || (kind === "percent" && Number(value) > 10000)) invalid()
  const days = positive(b.days)
  if (days > 365000) invalid()
  await tx.insert(rewardVersions).values({
    id: randomUUID(),
    definition,
    version: (old?.version ?? 0) + 1,
    kind,
    target: item,
    value,
    labels: { ...translated(b.names), description: translated(b.description, true) },
    extras: value === null && b.extras === true,
    minimum: amount(b.minimum),
    maximum,
    days,
  })
  return definition
}
async function publish(tx: Tx, b: Input, current: string, menu: Catalog) {
  const tiers = await tx
    .select()
    .from(tierVersions)
    .where(eq(tierVersions.policy, current))
    .orderBy(tierVersions.rank)
  const [old] = await tx.select().from(loyaltyPolicies).where(eq(loyaltyPolicies.id, current))
  const policy = randomUUID()
  if (b.action === "stamps") {
    if (typeof b.enabled !== "boolean") invalid()
    if(b.enabled && b.reward){
      const pending=await pendingCards(tx)
      if((pending.count||b.pending!==undefined)&&pending.token!==b.pending)stale()
    }
    const retained = b.enabled && !old.goal ? (await pausedStampTerms(tx))?.reward : old.reward
    const terms = b.enabled
      ? {
          goal: positive(b.goal),
          reward: b.reward === "" ? null : await selected(tx, b.reward, menu, b.reward === retained),
          minimum: amount(b.minimum),
          daily: positive(b.daily),
        }
      : { goal: null, reward: null, minimum: 1, daily: 1 }
    if (!terms.minimum) invalid()
    await tx.insert(loyaltyPolicies).values({ id: policy, ...terms })
    await tx.insert(tierVersions).values(tiers.map((t) => ({ ...t, id: randomUUID(), policy })))
  } else {
    const rows = schedule(
      b.tiers,
      tiers.map((t) => t.level)
    )
    if((await levelImpact(tx,rows)).token!==b.impact)stale()
    const drafts = b.tiers as Presentation[]
    await tx.insert(loyaltyPolicies).values({ ...old, id: policy })
    await tx
      .insert(tierVersions)
      .values(
        rows.map(({index,level,...t}) => ({ ...t, level:level??randomUUID(), id: randomUUID(), policy, presentation: appearance(drafts[index]) }))
      )
  }
  return policy
}
async function birthdaySnapshot(tx: Tx, id: string) {
  const { rows } = await tx.execute<Record<string, unknown>>(
    sql`select reward,prior,following,first_day::text,last_day::text from birthday_policies where id=${id}`
  )
  return rows[0] ?? null
}
async function birthday(tx: Tx, b: Input, memberId: string | null, menu: Catalog) {
  const id = memberId ?? "global"
  const before = await birthdaySnapshot(tx, id)
  if (b.mode === "inherit" && memberId) {
    await tx.delete(birthdayPolicies).where(eq(birthdayPolicies.id, id))
    return { before, after: null }
  }
  const data: typeof birthdayPolicies.$inferInsert = {
    id,
    memberId,
    reward: null,
    firstDay: null,
    lastDay: null,
    prior: null,
    following: null,
  }
  if (b.mode !== "off") {
    data.reward = await selected(tx, b.reward, menu)
    if (b.mode === "dates") {
      data.firstDay = civil(b.first)
      data.lastDay = civil(b.last)
      if (data.lastDay < data.firstDay) invalid()
    } else if (b.mode === "relative") {
      data.prior = amount(b.prior, 0)
      data.following = amount(b.following, 0)
      if (data.prior + data.following > 365) invalid()
    } else invalid()
  }
  await tx
    .insert(birthdayPolicies)
    .values(data)
    .onConflictDoUpdate({ target: birthdayPolicies.id, set: data })
  return { before, after: await birthdaySnapshot(tx, id) }
}
// Retired targets stay retired across ID reuse. Stamp debt belongs to D6.
async function replaceTarget(tx: Tx, member: string, original: string, version: string) {
  const source = "replacement:" + original
  const {
    rows: [row],
  } = await tx.execute<{ id: string }>(sql`
 insert into issued_rewards(id,member_id,reward,origin,source,created_at,starts,expires_at,zone)
 select gen_random_uuid(),a.member_id,${version},'manual',${source},moment,moment,a.expires_at,a.zone
 from issued_rewards a join reward_targets x on x.reward=a.reward and x.retired
 cross join (select floor(extract(epoch from clock_timestamp())*1000)::bigint moment) t
 where a.id=${original} and a.member_id=${member} and a.origin in ('manual','birthday','campaign')
 and a.starts<=moment and moment<a.expires_at and live_award(a.id)='available'
 and not exists(select from reward_holds where award=a.id and (visit_id is not null or lease_end>moment))
 on conflict(member_id,origin,source) do nothing returning id`)
  if (!row) stale()
  return { before: original, after: row.id, version }
}
export function change(cookie: string | null, key: string | null, b: Input) {
  const action = field(b.action)
  if (
    ![
      "reward",
      "availability",
      "stamps",
      "points",
      "tiers",
      "birthday",
      "override",
      "gift",
      "replace",
      "correct",
      "brand",
    ].includes(action)
  )
    invalid()
  const member = ["override", "gift", "replace", "correct"].includes(action) ? field(b.member) : null
  const reason = action === "correct" || action === "replace" ? field(b.reason, 500) : undefined
  if (b.confirm !== true) invalid()
  return runStaffCommand({
    cookie,
    key,
    operation: "club." + action,
    targetKind: member ? "member" : "club",
    reason,
    canonical: [JSON.stringify(b)],
    async authorize() {},
    async execute(tx, commandId) {
      const {
        rows: [calendar],
      } = await tx.execute<{ timezone: string }>(
        sql`select timezone from restaurant_settings where id=1 for share`
      )
      const zone = calendar?.timezone ?? "Africa/Tunis"
      const [club] = await tx
        .select()
        .from(clubSettings)
        .where(eq(clubSettings.id, 1))
        .for(member ? "share" : "update")
      if (!club || String(club.revision) !== b.revision) stale()
      const [catalog] = await tx
        .select()
        .from(restaurantCatalogs)
        .where(eq(restaurantCatalogs.id, 1))
        .for("share")
      if ((catalog?.revision ?? 0) !== b.catalog) stale()
      const menu = JSON.parse(catalog?.payload ?? "null") as Catalog
      let clubChange: Record<string, unknown> = {}
      let policy = club.policy,
        brand = club.brand,
        resourceId = "1",
        revision = club.revision + 1
      if (member) {
        // Wallet currentAccount locks the member before prepare_birthday reads policy.
        const {
          rows: [person],
        } = await tx.execute<{ revision: string; today: string; birthday: string }>(
          sql`select revision::text,birthday::text,(clock_timestamp() at time zone ${zone})::date::text today from members where id=${member} for no key update`
        )
        if (!person || person.revision !== b.memberRevision) stale()
        if (action === "correct" || action === "override")
          await tx.execute(sql`select id from birthday_policies where id=${member} for update`)
        revision = Number(person.revision) + 1
        resourceId = member
        await authorizeStaff(tx, cookie)
        if (action === "replace") {
          const version = await selected(tx, b.reward, menu)
          clubChange = await replaceTarget(tx, member, field(b.original), version)
        } else if (action === "gift") {
          const previousGift = (await lastStaffGift(tx, member))?.id
          if (b.previousGift !== previousGift) stale()
          const version = await selected(tx, b.reward, menu)
          const {
            rows: [gift],
          } = await tx.execute<{ award: string }>(
            sql`select issue_gift(${member},${version},'manual',${commandId},clock_timestamp(),${zone}) award`
          )
          clubChange = { award: gift.award, version, previousGift }
        } else if (action === "correct") {
          const date = civil(b.birthday)
          if (date > person.today || date === person.birthday) invalid()
          clubChange = { before: person.birthday, after: date }
          await tx.execute(sql`update members set birthday=${date} where id=${member}`)
        } else clubChange = await birthday(tx, b, member, menu)
        if (action === "correct" || action === "override")
          await tx.execute(sql`select prepare_birthday(${member},clock_timestamp(),${zone})`)
        await tx.execute(
          sql`update members set revision=revision+1,updated_at=greatest(updated_at,${Date.now()}) where id=${member}`
        )
      } else {
        if (action === "reward" || action === "availability") resourceId = await reward(tx, b, menu)
        else if(action==="points") clubChange=await publishPoints(tx,b,revision,zone,(id,retained)=>selected(tx,id,menu,retained))
        else if (action === "birthday") clubChange = await birthday(tx, b, null, menu)
        else if (action === "brand") brand = field(b.brand, 64, true) || null
        else resourceId = policy = await publish(tx, b, policy, menu)
        if (action === "brand") clubChange = { before: club.brand, after: brand }
        if (action === "tiers" || action === "stamps")
          clubChange = { before: club.policy, after: policy }
        if (action === "reward" || action === "availability") {
          const {
            rows: [version],
          } = await tx.execute<{ id: string }>(
            sql`select id from reward_versions where definition=${resourceId} order by version desc limit 1`
          )
          clubChange = { version: version.id, enabled: b.enabled }
        }
        await tx.update(clubSettings).set({ revision, policy, brand }).where(eq(clubSettings.id, 1))
      }
      // Roll back the whole command, including issuance, if the reviewed civil day changed.
      if (b.expectedDay !== undefined && ["birthday","override","correct","gift"].includes(action)) {
        const {rows:[date]}=await tx.execute<{day:string}>(sql`select (clock_timestamp() at time zone ${zone})::date::text as "day"`)
        if (date.day!==civil(b.expectedDay)) stale()
      }
      await authorizeStaff(tx, cookie)
      return { resourceId, revision, status: 200, clubChange: { ...clubChange, revision } }
    },
  })
}
