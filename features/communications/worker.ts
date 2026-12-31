import "server-only"
import { club } from "../storefront/i18n/club"
import { randomUUID } from "node:crypto"
import { sql } from "drizzle-orm"
import {
  withDatabaseTransaction as transaction,
  type DatabaseTransaction as Tx,
} from "../../db/transaction"
import type { Language, LocalizedText } from "../../lib/types"
import type { Presentation } from "../admin/club/terms"
import { allowed, block, reserve } from "./budget"
import { context, attach, offer } from "./admin"
import { artwork, cleanupArtwork } from "./artwork"
import {
  nextState,
  render,
  rewardDetails,
  words,
  type Draft,
  type Offer,
} from "./campaign"
import { sender, type Outcome } from "./smtp"

type Job = {
  id: string
  purpose: string
  member_id: string
  language: Language
  attempts: number
  campaign: string | null
}
const instant = sql`floor(extract(epoch from clock_timestamp())*1000)::bigint`
async function bound(tx: Tx) {
  await tx.execute<Record<string, unknown>>(sql`set local lock_timeout='1s'`)
  await tx.execute<Record<string, unknown>>(
    sql`set local statement_timeout='5s'`
  )
}
// Rotate a bounded key-ordered page. Existing annual gifts and immutable
// occasion keys remain authoritative even if membership changes between pages.
export async function prepareBirthdays() {
  return transaction(async (tx) => {
    await bound(tx)
    const { zone } = await context(tx)
    const key = "club:birthday:page"
    await tx.execute<Record<string, unknown>>(
      sql`insert into rate_limits(key,window_start,count) values(${key},0,0) on conflict do nothing`
    )
    const {
      rows: [cursor],
    } = await tx.execute<{ count: number }>(
      sql`select count from rate_limits where key=${key} for update`
    )
    const { rows } = await tx.execute<
      Record<string, unknown>
    >(sql`with page as materialized(
 select id from members order by id limit 250 offset ${cursor.count}),
 candidates as materialized(
 select m.id from members m join page using(id) order by m.id for no key update of m)
 select prepare_birthday(id,statement_timestamp(),${zone}) from candidates`)
    await tx.execute<Record<string, unknown>>(
      sql`update rate_limits set count=${rows.length < 250 ? 0 : cursor.count + 250},window_start=${Date.now()} where key=${key}`
    )
    return rows.length
  })
}
async function message(tx: Tx, j: Job, zone: string, now: number) {
  const l = j.language,
    w = (en: string, fr: string, ar: string) => words(l, en, fr, ar)
  const visit = w(
    "Available on a subsequent visit.",
    "Disponible lors d’une prochaine visite.",
    "متاح في زيارة لاحقة."
  )
  if (j.purpose === "tier") {
    // Payment jobs predate publication notices and are keyed by the credit.
    const origin = j.id.startsWith("publication:")
      ? sql`e.id=${j.id}`
      : sql`e.entry=${j.id} and e.id not like 'publication:%'
          and exists(select from loyalty_entries c where c.id=e.entry and c.created_at=e.created_at)`
    const {
      rows: [tier],
    } = await tx.execute<{
      rank: number
      bps: number
      presentation: Presentation
    }>(sql`
 select v.rank,rate.bps,v.presentation from tier_events e join tier_versions v on v.id=e.tier
 join tier_versions held on held.policy=(select policy from club_settings) and held.rank=member_rank(e.member_id)
 join tier_versions rate on rate.id=level_rate(e.member_id,held.id)
 where ${origin} and held.level=v.level and e.member_id=${j.member_id} and e.revoked is null
 and not exists(select from tier_events x where x.revoked=e.id) order by v.rank desc limit 1`)
    if (!tier) return
    return {
      subject: w("New membership tier", "Nouveau niveau", "مستوى عضوية جديد"),
      body: [
        tier.presentation?.names[l] ||
          [club[l].member, club[l].silver, club[l].gold][tier.rank] ||
          w("Tier", "Niveau", "المستوى") + " " + tier.rank,
        tier.presentation?.benefits[l],
        tier.bps ? tier.bps / 100 + "%" : "",
        visit,
      ]
        .filter(Boolean)
        .join("\n"),
      benefit: "",
      image: null,
      alt: "",
    }
  }
  let draft: Draft | undefined
  if (j.campaign) {
    const {
      rows: [c],
    } = await tx.execute<{ content: Draft; zone: string }>(
      sql`select content,zone from campaigns where id=${j.campaign}`
    )
    draft = c.content
    if (!draft.reward)
      return {
        subject: draft.subject[l],
        body: draft.message[l],
        benefit: "",
        image: draft.artwork,
        alt: draft.alt[l],
      }
    const {
      rows: [existing],
    } = await tx.execute<Record<string, unknown>>(
      sql`select id from issued_rewards where origin='campaign' and member_id=${j.member_id} and source=${j.campaign}`
    )
    if (!existing) {
      const version = await offer(tx, draft.reward)
      if (!version) return
      if (version.target) {
        const { rows } = await tx.execute<Record<string, unknown>>(
          sql`select reward from reward_targets where reward=${draft.reward} and not retired for share`
        )
        if (!rows.length) return
      }
      await tx.execute<Record<string, unknown>>(
        sql`select issue_gift(${j.member_id},${draft.reward},'campaign',${j.campaign},clock_timestamp(),${c.zone})`
      )
    }
  }
  const {
    rows: [r],
  } = await tx.execute<
    Offer & {
      starts: string
      expires_at: string
      tz: string
      name: LocalizedText
      days_before: number
    }
  >(sql`
 select v.*,a.expires_at,coalesce(a.starts,a.created_at) starts,coalesce(a.zone,s.zone,${zone}) tz,x.name,n.days_before
 from issued_rewards a join reward_versions v on v.id=a.reward
 left join visit_settlements s on s.visit_id=a.visit_id left join reward_targets x on x.reward=a.reward
 left join birthday_notices n on n.award=a.id and 'birthday:'||n.id=${j.id}
 join members m on m.id=a.member_id
 where a.member_id=${j.member_id} and live_award(a.id)='available' and a.expires_at>${now}
 and (v.target is null or x.retired=false) and
 ((a.origin='campaign' and a.source=${j.campaign}) or (a.origin='manual' and 'gift:'||a.id=${j.id})
 or (a.origin='stamp' and a.id=${j.id}) or (n.id is not null and
 (to_timestamp(n.created_at/1000.0) at time zone a.zone)::date=(clock_timestamp() at time zone a.zone)::date
 and (clock_timestamp() at time zone a.zone)::date+n.days_before=
 least(make_date(a.birthday_year,extract(month from m.birthday)::int,1)+extract(day from m.birthday)::int-1,
 (make_date(a.birthday_year,extract(month from m.birthday)::int,1)+interval '1 month')::date-1)))`)
  if (!r) return
  const benefit = rewardDetails(
    l,
    r,
    r.tz,
    Number(r.starts),
    Number(r.expires_at),
    r.name?.[l]
  )
  const birthday =
    r.days_before === 0
      ? w("Happy birthday", "Joyeux anniversaire", "عيد ميلاد سعيد")
      : w(
          "Your birthday gift",
          "Votre cadeau d’anniversaire",
          "هدية عيد ميلادك"
        )
  return {
    subject:
      draft?.subject[l] ??
      (j.purpose === "birthday"
        ? birthday
        : j.purpose === "stamp"
          ? w("Stamp card complete", "Carte à tampons complétée", "اكتملت بطاقة الأختام")
          : w("A gift for you", "Un cadeau pour vous", "هدية لك")),
    body:
      draft?.message[l] ??
      (j.purpose === "stamp"
        ? visit
        : Number(r.starts) > now
          ? w(
              "Coming soon. Check the dates below.",
              "À venir. Consultez les dates.",
              "قريبًا. راجع التواريخ أدناه."
            )
          : w(
              "See your rewards in the Club.",
              "Retrouvez vos cadeaux dans le Club.",
              "اطّلع على مكافآتك في النادي."
            )),
    benefit,
    image: draft?.artwork,
    alt: draft?.alt[l] ?? "",
  }
}
const exhausted = new Error("Mail allowance unavailable")
async function claim() {
  return transaction(async (tx) => {
    await bound(tx)
    const cfg = await context(tx)
    const bulk = allowed(true)
    // Take campaign and member locks before the job lock (cancel and reversal order).
    const {
      rows: [j],
    } = await tx.execute<Job>(sql`select j.* from mail_jobs j
 where j.status='queued' and j.purpose in ('tier','stamp','gift','birthday','campaign')
 and j.due<=${Date.now()} and (j.campaign is null or (${bulk} and exists(select from campaigns c where c.id=j.campaign and c.state='published')))
 order by j.priority,j.due,j.id limit 1`)
    if (!j) return
    if (
      j.campaign &&
      !(
        await tx.execute<Record<string, unknown>>(
          sql`select from campaigns where id=${j.campaign} and state='published' and due<=${instant} for share`
        )
      ).rows.length
    )
      return
    const {
      rows: [m],
    } = await tx.execute<{ email: string; full_name: string }>(
      sql`select email,full_name from members where id=${j.member_id} for no key update skip locked`
    )
    if (
      !m ||
      !(
        await tx.execute<Record<string, unknown>>(
          sql`select from mail_jobs where id=${j.id} and status='queued' and due<=${instant} for update skip locked`
        )
      ).rows.length
    )
      return
    const now = Date.now()
    const data = await message(tx, j, cfg.zone, now)
    if (!data) {
      await tx.execute<Record<string, unknown>>(
        sql`update mail_jobs set status='skipped',updated_at=greatest(created_at,${now}) where id=${j.id}`
      )
      return "skipped" as const
    }
    // Roll back any newly issued reward if no attempt can be reserved.
    if (!(await reserve(tx, !!j.campaign))) throw exhausted
    const lease = randomUUID()
    await tx.execute<Record<string, unknown>>(
      sql`update mail_jobs set status='sending',lease=${lease},attempts=attempts+1,updated_at=greatest(created_at,${now}) where id=${j.id}`
    )
    return { j, m, cfg, data, lease, now }
  }).catch((error) => {
    if (error !== exhausted) throw error
    return undefined
  })
}
export async function finish(
  id: string,
  lease: string,
  attempt: number,
  outcome: Outcome
) {
  return transaction(async (tx) => {
    // Serialize requeue with cancellation. A concurrent cancel either sees
    // this retry or commits first and prevents requeue in the next statement.
    await tx.execute<Record<string, unknown>>(
      sql`select from campaigns where id=(select campaign from mail_jobs where id=${id}) for share`
    )
    const state = nextState(outcome, attempt)
    const failure =
      state === "failed"
        ? outcome === "uncertain"
          ? "interrupted"
          : "delivery"
        : null
    if (outcome === "blocked") await block(tx)
    const result = await tx.execute<
      Record<string, unknown>
    >(sql`update mail_jobs j set lease=null,updated_at=greatest(created_at,${instant}),
 status=case when ${state}='queued' and exists(select from campaigns where id=j.campaign and state='canceled') then 'canceled' else ${state} end,
 failure=${failure},due=${Date.now() + (attempt === 1 ? 15 : 60) * 60000}
 where id=${id} and lease=${lease} and status='sending' and attempts=${attempt} returning id`)
    return result.rows.length === 1
  })
}
export async function runMail(limit = 5) {
  if (!allowed(false)) return { enabled: false, processed: 0 }
  const stop = Date.now() + 30000
  const send = sender()
  await transaction((tx) =>
    tx.execute<
      Record<string, unknown>
    >(sql`update mail_jobs set status='failed',failure='interrupted',lease=null,updated_at=${instant}
 where id in(select id from mail_jobs where status='sending' and lease is not null and updated_at<${Date.now() - 600000} limit 50 for update skip locked)`)
  )
  let processed = 0
  while (processed < Math.min(limit, 5) && Date.now() < stop) {
    const job = await claim()
    if (!job) break
    processed++
    if (job === "skipped") continue
    const { data, j, m, cfg, lease, now } = job
    const bytes = await artwork(data.image ?? null)
    const letter = render(
      j.language,
      cfg.brand,
      m.full_name,
      data.subject,
      data.body,
      cfg.link || process.env.SITE_URL || "",
      data.benefit,
      bytes ? { src: "cid:campaign@club", alt: data.alt } : undefined
    )
    const result =
      Date.now() - now > 30000
        ? "offline"
        : await send(m.email, attach(letter, bytes))
    await finish(j.id, lease, j.attempts + 1, result)
    if (result === "blocked" || result === "offline") break
  }
  return { enabled: true, processed }
}
export async function maintenance() {
  if (!allowed(false)) {
    await cleanupArtwork()
    return { enabled: false }
  }
  await prepareBirthdays()
  const result = await runMail()
  await cleanupArtwork()
  return result
}
