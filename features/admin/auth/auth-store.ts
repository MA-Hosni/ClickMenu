import "server-only";
import { and, eq, gt, lte, or } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { getDb } from "../../../db";
import { hasDatabaseRows } from "../../../db/result";
import { adminCredentials, sessions } from "../../../db/schema";
import { withDatabaseTransaction, type DatabaseTransaction } from "../../../db/transaction";
import { ApiError } from "../../../lib/api-error";
import { enabled } from "../../realtime/ably";
import { lockCredential, sessionChange } from "./staff";
import { SESSION_TTL_MS, type AuthStore } from "./session";

/** PostgreSQL-backed singleton administrator credentials and hashed sessions. */
export function postgresAuthStore(loginTransaction?: DatabaseTransaction): AuthStore {
  const db = getDb();
  return {
    async getAdminCredential() {
      const [row] = await db
        .select({
          passwordHash: adminCredentials.passwordHash,
          credentialVersion: adminCredentials.credentialVersion,
        })
        .from(adminCredentials)
        .where(eq(adminCredentials.id, 1))
        .limit(1);
      return row ?? null;
    },
    async initializePassword(passwordHash, eventId, now) {
      const result = await db.execute<{ id: number }>(sql`
        WITH inserted AS (
          INSERT INTO admin_credentials (id, password_hash, credential_version, password_changed_at)
          VALUES (1, ${passwordHash}, 1, ${now})
          ON CONFLICT (id) DO NOTHING
          RETURNING id
        ), audited AS (
          INSERT INTO admin_audit_events (id, action, actor, created_at)
          SELECT ${eventId}, 'initialized', 'cli', ${now} FROM inserted
          RETURNING id
        )
        SELECT id FROM audited
      `);
      return hasDatabaseRows(result);
    },
    async resetPassword(passwordHash, eventId, now) {
      const result = await db.execute<{ id: number }>(sql`
        WITH updated AS (
          UPDATE admin_credentials
          SET password_hash = ${passwordHash},
              credential_version = credential_version + 1,
              password_changed_at = ${now}
          WHERE id = 1
          RETURNING id
        ), revoked AS (
          DELETE FROM sessions WHERE EXISTS (SELECT 1 FROM updated)
          RETURNING token_hash
        ), audited AS (
          INSERT INTO admin_audit_events (id, action, actor, created_at)
          SELECT ${eventId}, 'reset', 'cli', ${now} FROM updated
          RETURNING id
        )
        SELECT id FROM audited
      `);
      return hasDatabaseRows(result);
    },
    async createSession(session) {
      async function issue(tx: DatabaseTransaction) {
        const credential = await lockCredential(tx, true);
        if (credential.version !== session.credentialVersion)
          throw new ApiError("Sign in again.", 401);
        // Older hosted schemas have no device columns. Drizzle inserts include
        // omitted columns as DEFAULT, so use an explicit projection there.
        if (!enabled() && !hasDatabaseRows(await tx.execute(sql`
          SELECT 1 FROM pg_attribute WHERE attrelid = 'sessions'::regclass
          AND attname = 'device_id' AND NOT attisdropped`))) {
          await tx.execute(sql`INSERT INTO sessions(token_hash, credential_version, expires_at, created_at)
            VALUES (${session.tokenHash}, ${session.credentialVersion}, ${session.expiresAt}, ${session.createdAt})`);
          return;
        }
        await tx.insert(sessions).values(session);
        if (enabled()) await sessionChange(tx, session.deviceId, "login");
      }
      if (loginTransaction) await issue(loginTransaction);
      else await withDatabaseTransaction(issue);
    },
    async getSessionUser(tokenHash, now) {
      const [row] = await db
        .select({ tokenHash: sessions.tokenHash })
        .from(sessions)
        .innerJoin(
          adminCredentials,
          eq(adminCredentials.credentialVersion, sessions.credentialVersion),
        )
        .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now),
          gt(sessions.createdAt, now - SESSION_TTL_MS), lte(sessions.createdAt, now),
          enabled() ? sql`device_id IS NOT NULL` : undefined))
        .limit(1);
      return row ? { name: "The Hood" } : null;
    },
    async deleteSession(tokenHash) {
      if (!enabled()) {
        await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
        return;
      }
      return withDatabaseTransaction(async tx => {
        const credential = await lockCredential(tx, true);
        const [row] = await tx.delete(sessions).where(eq(sessions.tokenHash, tokenHash))
          .returning({ deviceId: sessions.deviceId, version: sessions.credentialVersion,
            createdAt: sessions.createdAt, expiresAt: sessions.expiresAt });
        const now = Date.now();
        if (row?.deviceId && row.version === credential.version && row.expiresAt > now &&
            row.createdAt > now - SESSION_TTL_MS) {
          await sessionChange(tx, row.deviceId, "logout");
          return true;
        }
        return false;
      });
    },
    async deleteExpiredSessions(now) {
      await db.delete(sessions).where(or(lte(sessions.expiresAt, now), lte(sessions.createdAt, now - SESSION_TTL_MS)));
    },
  };
}
