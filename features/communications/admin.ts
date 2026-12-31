import "server-only"
import { sql, eq } from "drizzle-orm"
import {
  withDatabaseTransaction as transaction,
  type DatabaseTransaction as Tx,
} from "../../db/transaction"
import { campaigns } from "../../db/schema"
import { authorizeStaff } from "../admin/auth/staff"
import { runStaffCommand } from "../admin/operations/commands"
import { field, invalid, stale } from "../admin/club/terms"
import {
  parseDraft,
  schedule,
  render,
  rewardDetails,
  words,
  type Draft,
  type Offer,
} from "./campaign"
import { audience } from "./audience"
import { artwork } from "./artwork"
import { allowed, capacity, reserve, block } from "./budget"
import { sender } from "./smtp"
import { emailIdentity } from "../members/identity"
import { ApiError } from "../../lib/api-error"
import type { Language, LocalizedText } from "../../lib/types"

type Input = Record<string, unknown>
export async function context(tx: Tx) {
  const {
    rows: [cfg],
  } = await tx.execute<{ zone: string; brand: string; link: string }>(sql`
 select coalesce(s.timezone,'Africa/Tunis') zone,coalesce(nullif(c.brand,''),a.payload::jsonb#>>'{settings,name}','') brand,
 coalesce(a.payload::jsonb#>>'{settings,publicUrl}','') link from club_settings c left join restaurant_settings s on s.id=1
 left join restaurant_catalogs a on a.id=1 where c.id=1 for share of c`)
  return cfg
}
export async function offer(tx: Tx, id: string, latest = false) {
  return (
    await tx.execute<Offer & { name: LocalizedText }>(sql`
 select v.*,x.name from reward_versions v join reward_definitions d on d.id=v.definition
 left join reward_targets x on x.reward=v.id where v.id=${id} and d.enabled and
 (v.target is null or x.retired=false) and (not ${latest} or not exists(select from reward_versions n where n.definition=v.definition and n.version>v.version))
 for share of d`)
  ).rows[0]
}
async function validate(tx: Tx, d: Draft, publish: boolean) {
  if (
    d.artwork &&
    !(
      await tx.execute<Record<string, unknown>>(
        sql`select id from campaign_media where id=${d.artwork} and ready and not retiring for share`
      )
    ).rows.length
  )
    stale()
  if (
    d.segment === "tier" &&
    !(
      await tx.execute<Record<string, unknown>>(
        sql`select from tier_versions where policy=(select policy from club_settings) and rank=${d.amount}`
      )
    ).rows.length
  )
    invalid()
  if (d.reward) {
    const v = await offer(tx, d.reward, publish)
    if (!v) stale()
    return v
  }
}
export function command(cookie: string | null, key: string | null, b: Input) {
  const action = field(b.action)
  if (
    !["save", "publish", "pause", "resume", "cancel"].includes(action) ||
    b.confirm !== true
  )
    invalid()
  return runStaffCommand({
    cookie,
    key,
    operation: "campaign." + action,
    targetKind: "campaign",
    canonical: [JSON.stringify(b)],
    async authorize() {},
    async execute(tx, id) {
      await tx.execute<Record<string, unknown>>(
        sql`set local statement_timeout='10s'`
      )
      const cfg = await context(tx)
      const [old] = b.id
        ? await tx
            .select()
            .from(campaigns)
            .where(eq(campaigns.id, field(b.id)))
            .for("update")
        : []
      if (b.id && (!old || old.revision !== b.revision)) stale()
      const revision = (old?.revision ?? 0) + 1
      const resourceId = old?.id ?? id
      if (action === "save" || action === "publish") {
        const publish = action === "publish"
        if ((old && old.state !== "draft") || (publish && !old)) stale()
        const content = parseDraft(b.draft, publish)
        if (publish && !allowed(true)) throw new ApiError("unavailable", 403)
        await validate(tx, content, publish)
        const now = Date.now()
        const due = publish
          ? b.local
            ? schedule(field(b.local, 16), cfg.zone)
            : now
          : null
        if (due !== null && (due < now || b.zone !== cfg.zone)) invalid()
        const data = {
          revision,
          name: content.name,
          content,
          zone: cfg.zone,
          due,
          cutoff: publish ? now : null,
          state: publish ? "published" : "draft",
          artwork: content.artwork,
          reward: content.reward,
        }
        if (old)
          await tx
            .update(campaigns)
            .set(data)
            .where(eq(campaigns.id, resourceId))
        else await tx.insert(campaigns).values({ ...data, id, createdAt: now })
        if (publish) {
          await tx.execute<
            Record<string, unknown>
          >(sql`insert into mail_jobs(id,created_at,updated_at,member_id,purpose,language,status,attempts,campaign,due,priority)
 select gen_random_uuid()::text,${now},${now},m.id,'campaign',m.language,'queued',0,${resourceId},${due},5 from (${audience(content, now, cfg.zone)}) m`)
        }
      } else {
        if (
          !old ||
          !["published", "paused"].includes(old.state) ||
          (action === "resume" && old.state !== "paused") ||
          (action === "pause" && old.state !== "published")
        )
          stale()
        const state =
          action === "cancel"
            ? "canceled"
            : action === "pause"
              ? "paused"
              : "published"
        await tx
          .update(campaigns)
          .set({ state, revision })
          .where(eq(campaigns.id, old.id))
        if (state === "canceled")
          await tx.execute<Record<string, unknown>>(
            sql`update mail_jobs set status='canceled',updated_at=${Date.now()} where campaign=${old.id} and status='queued'`
          )
      }
      await authorizeStaff(tx, cookie)
      return { resourceId, revision, status: 200 }
    },
  })
}
export async function directory(cookie: string | null, b: Input) {
  return transaction(async (tx) => {
    await authorizeStaff(tx, cookie)
    const q = field(b.q ?? "", 120, true),
      filter = field(b.filter ?? "", 20, true)
    const page = Number(b.page ?? 0)
    if (!Number.isInteger(page) || page < 0 || page > 10000) invalid()
    const now = Date.now()
    if (b.action === "activity") {
      const purpose = field(b.purpose ?? "", 20, true)
      const status = field(b.status ?? "", 20, true)
      const campaign = field(b.campaign ?? "", 120, true)
      const days = Number(b.days ?? 0)
      if (
        ![
          "",
          "welcome",
          "tier",
          "stamp",
          "gift",
          "birthday",
          "campaign",
        ].includes(purpose) ||
        ![
          "",
          "queued",
          "sending",
          "failed",
          "sent",
          "uncertain",
          "canceled",
          "skipped",
        ].includes(status) ||
        ![0, 1, 7, 30].includes(days)
      )
        invalid()
      await tx.execute(sql`set local statement_timeout='6s'`)
      const { rows } = await tx.execute<Record<string, unknown>>(sql`
        with activity as (
         select j.id, j.created_at,j.updated_at,j.language,j.attempts,
         case when j.failure='interrupted' then 'uncertain' else j.status end status,
         j.purpose,m.id member,m.full_name recipient,c.name campaign
         from mail_jobs j join members m on m.id=j.member_id left join campaigns c on c.id=j.campaign
         where j.purpose in ('welcome','tier','stamp','gift','birthday','campaign')
         and (${purpose}='' or j.purpose=${purpose})
         and j.created_at>=${days ? now - days * 86400000 : 0}
         and (${campaign}='' or strpos(lower(c.name),lower(${campaign}))>0)
         and strpos(lower(m.full_name),lower(${q}))>0)
        select created_at,updated_at,language,attempts,status,purpose,member,recipient,campaign
        from activity where (${status}='' or status=${status})
        order by created_at desc,id limit 21 offset ${page * 20}`)
      await authorizeStaff(tx, cookie)
      return { rows: rows.slice(0, 20), more: rows.length > 20 }
    }
    const { rows } = await tx.execute<
      Record<string, unknown>
    >(sql`with page as (
 select * from campaigns where strpos(lower(name),lower(${q}))>0 and
 (${filter}='' or state=${filter}) order by created_at desc,id limit 21 offset ${page * 20})
 select p.id,p.created_at,p.state,p.revision,p.content,p.zone,p.due,p.cutoff,t.* from page p
 cross join lateral(select count(*)::int total,count(*) filter(where j.status='queued')::int pending,
 count(*) filter(where j.status='sending')::int processing,count(*) filter(where j.status='sent')::int accepted,
 count(*) filter(where j.failure='delivery')::int failed,count(*) filter(where j.failure='interrupted')::int uncertain,
 count(*) filter(where j.status in ('skipped','canceled'))::int stopped,
 coalesce(sum(j.attempts),0) attempts,
 coalesce(sum((select sum(s.discount) from visit_settlements s where s.award=a.id
 and not exists(select from payment_reversals r where r.payment_id=s.payment_id))) filter(where a.id is not null),0) cost,
 count(a.id)::int issued,count(*) filter(where a.id is not null and live_award(a.id)='spent')::int redeemed,
 min(j.updated_at) filter(where j.attempts>0) started
 from mail_jobs j left join issued_rewards a on a.origin='campaign' and a.source=p.id and a.member_id=j.member_id where j.campaign=p.id)t
 order by p.created_at desc,p.id`)
    const {
      rows: [stats],
    } = await tx.execute<
      Record<string, unknown>
    >(sql`select count(*) filter(where status='queued') pending,
 count(*) filter(where status='sent' and updated_at>=${now - 86400000}) accepted,
 count(*) filter(where failure='delivery' and updated_at>=${now - 86400000}) failed,
 count(*) filter(where failure='interrupted') uncertain from mail_jobs where purpose not in ('register','login')`)
    await authorizeStaff(tx, cookie)
    return {
      now,
      rows: rows.slice(0, 20),
      more: rows.length > 20,
      stats,
      capacity: await capacity(tx),
    }
  })
}
export async function preview(cookie: string | null, b: Input, test = false) {
  const l = b.language as Language
  if (!["en", "fr", "ar"].includes(l)) invalid()
  const d = parseDraft(b.draft, test)
  const { cfg, v, estimate } = await transaction(async (tx) => {
    await authorizeStaff(tx, cookie)
    await tx.execute<Record<string, unknown>>(
      sql`set local statement_timeout='6s'`
    )
    const cfg = await context(tx),
      v =
        !test && b.historical === true
          ? (
              await tx.execute<Offer & { name: LocalizedText }>(
                sql`select v.*,x.name from reward_versions v left join reward_targets x on x.reward=v.id where v.id=${d.reward}`
              )
            ).rows[0]
          : await validate(tx, d, true)
    if (test || b.estimate === false) return { cfg, v, estimate: undefined }
    const {
      rows: [estimate],
    } = await tx.execute<
      Record<string, unknown>
    >(sql`select count(*)::int total,(array_agg(full_name) filter(where position<=5)) sample
 from (select full_name,row_number() over(order by id) position from (${audience(d, Date.now(), cfg.zone)}) m) names`)
    await authorizeStaff(tx, cookie)
    return { cfg, v, estimate }
  })
  const bytes = await artwork(d.artwork)
  const benefit = v
    ? rewardDetails(l, v, cfg.zone, undefined, undefined, v.name?.[l])
    : ""
  const letter = render(
    l,
    cfg.brand,
    words(l, "Alex", "Camille", "نور"),
    (test ? "[TEST] " : "") + d.subject[l],
    d.message[l],
    cfg.link || process.env.SITE_URL || "",
    benefit,
    bytes
      ? {
          src: test
            ? "cid:campaign@club"
            : "data:image/jpeg;base64," + bytes.toString("base64"),
          alt: d.alt[l],
        }
      : undefined
  )
  if (!test)
    return { estimate, letter, benefit: benefit && benefit.text, missing: !!d.artwork && !bytes }
  if (!allowed(true)) throw new ApiError("unavailable", 403)
  let address: string
  try {
    address = emailIdentity(b.email).email
  } catch {
    return invalid()
  }
  const send = sender()
  await transaction(async (tx) => {
    await authorizeStaff(tx, cookie)
    if (!(await reserve(tx, true))) throw new ApiError("rate_limited", 429)
    await authorizeStaff(tx, cookie)
  })
  const outcome = await send(address, attach(letter, bytes))
  if (outcome === "blocked") await transaction(block)
  return { outcome }
}
export function attach(letter: ReturnType<typeof render>, bytes?: Buffer) {
  return bytes
    ? {
        ...letter,
        attachments: [
          {
            filename: "offer.jpg",
            content: bytes,
            cid: "campaign@club",
            contentType: "image/jpeg",
          },
        ],
      }
    : letter
}
