import "server-only"
import { sql } from "drizzle-orm"
import type { DatabaseTransaction } from "../../../db/transaction"
import type { LocalizedText } from "../../../lib/types"
import { offerSteps, reactivationStep } from "../../loyalty/read-public-program"

type Step = {
  threshold: number
  name?: LocalizedText
  value: number | null
  kind: string
  days?: number
}

export async function customerSummary(tx: DatabaseTransaction, member: string) {
  const {
    rows: [points],
  } = await tx.execute<{
    balance: string
    welcome: number
    active: boolean
    rate: number
    next: Step | null
    recover: Step | null
    earned: number
  }>(sql`select club_points(${member})::text balance,
 case when original.active then original.welcome else 0 end welcome,current_program.active,current_program.rate,
 case when current_program.active then (${offerSteps(member)})->0 end as next,
 (${reactivationStep(member)}) recover,
 (select count(*)::int from issued_rewards where member_id=${member} and origin='points') earned
 from points_registrations reg join points_programs original on original.revision=reg.program
 cross join (select active,rate from points_programs order by revision desc limit 1) current_program
 where reg.member_id=${member}`)
  const {
    rows: [finances],
  } = await tx.execute<{
    paid: number
    collected: string
    gross: string
    discount: string
    reversed: string
    outstanding: string
  }>(sql`select count(*) filter(where tender>0 and r.id is null)::int paid,
 coalesce(sum(s.tender-coalesce(r.amount_millimes,0)),0)::text collected,
 coalesce(sum(s.gross),0)::text gross, coalesce(sum(s.discount),0)::text discount,
 coalesce(sum(r.amount_millimes),0)::text reversed,coalesce(sum(s.unresolved),0)::text outstanding
 from visit_settlements s left join payment_reversals r on r.payment_id=s.payment_id
 where s.member_id=${member} and s.kind<>'rejected'`)
  return { points, finances }
}
