
import { and, eq, lt, sql } from "drizzle-orm";

import { getDb } from "../db";
import { rateLimits } from "../db/schema";
import { withDatabaseTransaction } from "../db/transaction";
import { clientIp } from "./client-ip";

import {
  RATE_LIMIT_MAX_WINDOW_MS,
  type RateLimitStore,
} from "./rate-limit";

/**
 * PostgreSQL-backed rate-limit counters.
 */
export function postgresRateLimitStore(
  db = getDb(),
  options: { now?: () => number; random?: () => number } = {},
): RateLimitStore {
  const now = options.now ?? Date.now;
  const random = options.random ?? Math.random;

  return {
    async hit(key, windowStart) {
      // Occasionally remove expired counters.
      if (random() < 0.01) {
        await db
          .delete(rateLimits)
          .where(
            lt(
              rateLimits.windowStart,
              now() - RATE_LIMIT_MAX_WINDOW_MS,
            ),
          );
      }

      // Atomically insert or increment the counter.
      const [row] = await db
        .insert(rateLimits)
        .values({
          key,
          windowStart,
          count: 1,
        })
        .onConflictDoUpdate({
          target: rateLimits.key,
          set: {
            count: sql`
              CASE
                WHEN ${rateLimits.windowStart} = ${windowStart}
                THEN ${rateLimits.count} + 1
                ELSE 1
              END
            `,
            windowStart,
          },
        })
        .returning({
          count: rateLimits.count,
        });

      return row?.count ?? 1;
    },
    async clear(key) {
      await db.delete(rateLimits).where(eq(rateLimits.key, key));
    },
    async read(key, windowStart) {
      const [row] = await db
        .select({ count: rateLimits.count })
        .from(rateLimits)
        .where(and(
          eq(rateLimits.key, key),
          eq(rateLimits.windowStart, windowStart),
        ))
        .limit(1);
      return row?.count ?? 0;
    },
    async withLimitLock(key, callback) {
      return withDatabaseTransaction(async (transaction) => {
        await transaction.execute(sql`
          SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0::bigint))
        `);
        return callback(transaction);
      });
    },
  };
}
export { clientIp };
