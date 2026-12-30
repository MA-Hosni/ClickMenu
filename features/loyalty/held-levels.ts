import "server-only"
import { sql } from "drizzle-orm"

// Bulk equivalent of level_rank for reports and publication. Resolve by the
// original event's rank on ties, then translate identity into today's order.
export const heldLevels = sql`
 select distinct on (e.member_id) e.member_id,t.rank
 from tier_events e join tier_versions earned on earned.id=e.tier
 join tier_versions t on t.level=earned.level and t.policy=(select policy from club_settings)
 where e.revoked is null and not exists(select from tier_events r where r.revoked=e.id)
 order by e.member_id,e.schedule_revision desc nulls last,e.created_at desc,earned.rank desc`
