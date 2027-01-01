import "server-only"
import { randomUUID } from "node:crypto"
import { sql } from "drizzle-orm"
import type { DatabaseTransaction as Tx } from "../../db/transaction"
import { rewardItems } from "../../db/schema"
import type { DineInOrderItemSnapshot } from "../orders/order-domain"
import type { NewDineInOrderItem } from "../orders/order-persistence"
import { DineInOrderDomainError } from "../orders/order-domain"
import { stale } from "../orders/ownership"
import { cartEvidence, rewardQuote, type Reward } from "./quote"

export type Award = Reward & {
  id: string
  origin: "birthday" | "stamp" | "manual" | "campaign" | "points"
  starts: number
  expires: number
  zone: string
  targetName: Record<"en" | "fr" | "ar", string> | null
  labels: (Partial<Record<"en" | "fr" | "ar", string>> & {description?:Record<"en" | "fr" | "ar", string>}) | null
  state: "spent" | "expired" | "available" | "void" | "held" | "target" | "upcoming" | "restored"
}
type Row = Award & { lease?:string; token: string | null; visit: string | null; line: string | null; draft: Draft | null }
type Menu = { items: { id: string; category: string; price: number }[] }
type Draft = { fingerprint?: string; account: string; key: string; gross: number; discount: number }

export async function wallet(tx: Tx, member: string, visit: string | null = null) {
  const now = Date.now()
  const { rows } = await tx.execute<Row>(sql`
    SELECT r.id,r.origin,t.kind,t.value,t.target,t.extras,t.minimum AS min,t.maximum AS max,t.labels,x.name AS "targetName",
      coalesce(r.starts,r.created_at) AS starts,r.expires_at AS expires,coalesce(r.zone,s.zone) AS zone,
      h.lease_end AS lease,h.token,h.visit_id AS visit,h.line_id AS line,h.draft,
      CASE WHEN live_award(r.id)<>'available' THEN live_award(r.id)
        WHEN h.visit_id IS NOT NULL THEN 'held'
        WHEN t.target IS NOT NULL AND coalesce(x.retired,true) THEN 'target'
        WHEN h.award IS NOT NULL AND r.expires_at>${now} THEN 'held'
        WHEN r.expires_at<=${now} THEN 'expired' WHEN r.starts>${now} THEN 'upcoming'
        WHEN EXISTS (SELECT FROM reward_events e WHERE e.award=r.id AND action='restore') THEN 'restored'
        ELSE 'available' END AS state
    FROM issued_rewards r JOIN reward_versions t ON t.id=r.reward
    LEFT JOIN reward_targets x ON x.reward=t.id
    LEFT JOIN visit_settlements s ON s.visit_id=r.visit_id
    LEFT JOIN reward_holds h ON h.award=r.id AND (h.visit_id IS NOT NULL OR h.lease_end>${now})
    WHERE r.member_id=${member} AND (${visit}::text IS NULL OR r.origin<>'stamp'
      OR r.created_at<(SELECT created_at FROM table_visits WHERE id=${visit}))
    ORDER BY r.expires_at,r.id`)
  return rows.map((r) => ({
    ...r,
    starts: Number(r.starts),
    expires: Number(r.expires),
    min: Number(r.min),
    max: r.max == null ? undefined : Number(r.max),
    value: r.value == null ? null : Number(r.value),
  }))
}

export function publicAward(row: Row): Award {
  const {
    id,
    kind,
    value,
    target,
    extras,
    min,
    max,
    labels,
    targetName,
    origin,
    starts,
    expires,
    zone,
    state,
  } = row
  return {
    id,
    kind,
    value,
    target,
    extras,
    min,
    max,
    labels,
    targetName,
    origin,
    starts,
    expires,
    zone,
    state,
  }
}

function quoteLines(items: readonly DineInOrderItemSnapshot[], menu: Menu) {
  return items.map((i) => {
    const product = menu.items.find((p) => p.id === i.productIdSnapshot)!
    return {
      id: JSON.stringify([i.productIdSnapshot, i.optionSnapshots.map((o) => o.id).sort()]),
      product: product.id,
      options: i.optionSnapshots.map((o): [string, number] => [o.id, o.priceAdjustmentMillimes]),
      quantity: i.quantity,
      unit: i.unitPriceMillimes,
      category: product.category,
      extras: i.unitPriceMillimes - product.price,
    }
  })
}

export async function reserve(
  tx: Tx,
  member: string,
  previous: unknown,
  award: unknown,
  draft: Draft,
  items?: readonly DineInOrderItemSnapshot[],
  menu?: Menu,
  visit: string | null = null
) {
  const now = Date.now()
  await tx.execute(sql`DELETE FROM reward_holds WHERE member_id=${member} AND lease_end<=${now}`)
  const rows = await wallet(tx, member, visit)
  const active = rows.find((r) => r.token && !r.visit)
  if ((active?.token ?? null) !== previous) stale()
  if (active) await tx.execute(sql`DELETE FROM reward_holds WHERE token=${active.token} AND visit_id IS NULL`)
  if (award === null) return
  const chosen = rows.find((r) => r.id === award)
  if (
    !chosen ||
    !(chosen === active ? chosen.state === "held" : chosen.state === "available" || chosen.state === "restored")
  )
    stale()
  if (!items || !menu || rows.some((r) => r.visit && r.visit === visit)) stale()
  const lines = quoteLines(items, menu)
  const bill = rewardQuote(lines, chosen, draft.key || undefined)
  if (!bill || draft.discount !== bill.discount || draft.gross !== bill.gross) stale()
  if (draft.fingerprint !== cartEvidence(lines)) stale()
  await tx.execute(sql`INSERT INTO reward_holds(award,member_id,token,draft,created_at,lease_end)
    VALUES (${chosen.id},${member},${randomUUID()},${JSON.stringify(draft)}::jsonb,${now},${now + 600000})`)
}

// Called only after the exact-replay lookup. A definite refusal keeps the cart editable.
function reviewAgain(): never {
  throw new DineInOrderDomainError("invalid_selection", "Review the reward and current menu before ordering.")
}

export async function bindReward(
  tx: Tx,
  items: NewDineInOrderItem[],
  catalog: unknown,
  member?: string,
  token?: string,
  account?: string
) {
  const menu = (catalog as { items: { id: string; category: string; price: number }[] }).items
  const evidence = items.map((i) => {
    const product = menu.find((p) => p.id === i.productIdSnapshot)!
    return { lineId: i.id, base: product.price, category: product.category }
  })
  await tx.insert(rewardItems).values(evidence)
  if (!token) {
    if (
      member &&
      account &&
      (
        await tx.execute<{ token: string }>(sql`SELECT token FROM reward_holds
      WHERE member_id=${member} AND lease_end>${Date.now()} AND draft->>'account'=${account}`)
      ).rows.length
    )
      reviewAgain()
    return
  }
  if (!member || !account) reviewAgain()
  const { visitId, orderId } = items[0]
  const reward = (await wallet(tx, member, visitId)).find((r) => r.token === token && !r.visit)
  const lines = quoteLines(items, catalog as Menu)
  if (
    !reward?.draft ||
    reward.state !== "held" ||
    reward.draft.account !== account ||
    reward.draft.fingerprint !== cartEvidence(lines)
  )
    reviewAgain()
  const line = items[lines.findIndex((l) => l.id === reward.draft?.key)]?.id
  const result = rewardQuote(lines, reward, reward.draft.key || undefined)
  if (!result || result.discount !== reward.draft.discount || result.gross !== reward.draft.gross)
    reviewAgain()
  const { rows } = await tx.execute<{
    award: string
  }>(sql`UPDATE reward_holds SET visit_id=${visitId}, order_id=${orderId},line_id=${line ?? null},lease_end=NULL
    WHERE token=${token} AND visit_id IS NULL AND lease_end>${Date.now()} RETURNING award`)
  if (!rows.length) reviewAgain()
}
