import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { randomBytes } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import pg from "pg"
import "../support/register-types.mjs"
import { createTestCatalog } from "../support/catalog-fixture.mjs"

const load = createRequire(import.meta.url)

export async function testAdmin(config, profile) {
  assert.equal(config.host, "127.0.0.1")
  assert.equal(config.database, "admin_test")
  Object.assign(process.env, {
    DATABASE_DRIVER: "postgres",
    DATABASE_URL_POOLED: "",
    DATABASE_URL: `postgresql://postgres:${config.password}@127.0.0.1:${config.port}/admin_test`,
    NODE_ENV: "development",
    REALTIME_ENABLED: "false",
    TABLE_QR_RECOVERY_KEY: randomBytes(32).toString("base64"),
    ORDER_TRACKING_RECOVERY_KEY: randomBytes(32).toString("base64"),
    ABLY_CHANNEL_NAMESPACE: "test",
    ABLY_API_KEY: "test.key:" + randomBytes(32).toString("base64"),
    VERCEL_ENV: "development",
    TRUSTED_CLIENT_IP_HEADER: "",
  })
  const { postgresAuthStore } = load("../../features/admin/auth/auth-store.ts")
  const { initializeAdminPassword, loginAdminWithPassword } = load(
    "../../features/admin/auth/password-auth.ts"
  )
  const { createAdminLoginHandler, createAdminSignoutHandler } = load(
    "../../features/admin/auth/http-handlers.ts"
  )
  const { sha256, sessionCookie, getSessionUser, endSession, clearedSessionCookie, SESSION_TTL_MS } = load(
    "../../features/admin/auth/session.ts"
  )
  const { clientIp, postgresRateLimitStore } = load("../../lib/rate-limit-store.ts")
  const { staffHandler } = load("../../features/admin/auth/management.ts")
  const { runStaffCommand } = load("../../features/admin/operations/commands.ts")
  const { claimSessions, dispatchSessions, invalidateSessions } = load("../../features/realtime/outbox.ts")
  const { realtimeConfig } = load("../../features/realtime/ably.ts")
  const { withDatabaseTransaction, closePostgresTransactionPool } = load("../../db/transaction.ts")
  const { closePostgresDatabasePool } = load("../../db/index.ts")
  const { sql } = load("drizzle-orm")
  const db = new pg.Client(config)
  await db.connect()
  const query = (text, params) => db.query(text, params)
  const scalar = async (text) => Object.values((await query(text)).rows[0])[0]
  const count = (table) => scalar("SELECT count(*)::int FROM " + table)
  const origin = "https://localhost"
  const request = (cookie, body, path = "/") =>
    new Request(origin + path, {
      method: body ? "POST" : "GET",
      headers: { cookie, origin, "content-type": "application/json" },
      body: body && JSON.stringify(body),
    })
  const call = (action, cookie, body, path) => staffHandler(action)(request(cookie, body, path))
  const password = "Test-A1!" + randomBytes(18).toString("hex")
  const next = password + "2"
  const store = postgresAuthStore()
  const login = createAdminLoginHandler({
    getRateLimitStore: postgresRateLimitStore,
    getClientIp: clientIp,
    sessionCookie,
    login: (body, tx) => loginAdminWithPassword(postgresAuthStore(tx), body),
  })
  const signIn = async (deviceLabel, secret = password) => {
    const res = await login(request("", { password: secret, deviceLabel }))
    assert.equal(res.status, 200)
    const header = res.headers.get("set-cookie")
    assert.match(header, /HttpOnly; SameSite=Lax; Max-Age=43200; Secure/)
    assert.deepEqual(await res.json(), { user: { name: "Owner" } })
    return header.split(";")[0]
  }
  const original = globalThis.fetch
  const sent = []
  globalThis.fetch = async (_, options) => {
    sent.push(JSON.parse(options.body))
    return new Response(null, { status: 201 })
  }
  try {
    const files = readdirSync("drizzle").sort()
    const apply = (name) => query(readFileSync("drizzle/" + name + "/migration.sql", "utf8"))
    for (const name of files) await apply(name)
    await initializeAdminPassword(store, password)
    await query(`UPDATE restaurant_catalogs SET payload=$1, revision=1, price_reviewed_revision=1,
      price_reviewed_at=1 WHERE id=1`, [JSON.stringify({ ...createTestCatalog(), revision: 1 })])
    await assert.rejects(query("INSERT INTO sessions(token_hash,credential_version,created_at,expires_at) VALUES ('missing-device',1,1,2)"),
      { code: "23514", constraint: "sessions_device_required" })
    assert.equal(await count("sessions"), 0)
    assert.equal((await login(request("", { password: "bad" }))).status, 401)
    assert.equal(await count("activity_events"), 0)
    await query("ALTER TABLE activity_events ADD CONSTRAINT simulate_failure CHECK (action <> 'login')")
    assert.equal((await login(request("", { password }))).status, 503)
    assert.equal(await count("sessions"), 0)
    await query("ALTER TABLE activity_events DROP CONSTRAINT simulate_failure")
    const a = await signIn("  Counter  ")
    const b = await signIn()
    assert.equal(await count("realtime_outbox"), 0)
    assert.equal(await count("activity_events"), 2)
    const { sessions } = await (await call("sessions", a)).json()
    assert.equal(sessions.length, 2)
    assert.equal(sessions.find((s) => s.current).deviceLabel, "Counter")
    assert.equal(sessions.find((s) => !s.current).deviceLabel, null)
    assert.equal(new Set(sessions.map((s) => s.deviceId)).size, 2)
    assert.equal(sessions[0].expiresAt - sessions[0].createdAt, SESSION_TTL_MS)
    assert.doesNotMatch(JSON.stringify(sessions), /token|hash|password/i)
    for (const action of ["grant", "sessions", "activity", "revoke-all", "change-password"])
      assert.equal((await call(action, "")).status, 401)
    const grant = { audience: "staff" }
    const crossOrigin = request(a, grant)
    crossOrigin.headers.set("origin", "https://another.invalid")
    assert.equal((await staffHandler("grant")(crossOrigin)).status, 403)
    assert.equal((await call("grant", a, { audience: "a".repeat(8192) })).status, 413)
    assert.equal((await call("activity", a, undefined, "/?cursor=invalid")).status, 400)
    assert.equal((await call("grant", a, grant)).status, 503)
    process.env.REALTIME_ENABLED = "true"
    for (const audience of ["guest", "join", "*"])
      assert.equal((await call("grant", a, { audience })).status, 403)
    assert.equal((await call("grant", a, { ...grant, channel: "*" })).status, 403)
    const foreign = "clickmenu:restaurant:independent:staff"
    assert.equal((await call("grant", a, { ...grant, channel: foreign })).status, 403)
    assert.equal((await call("grant", a, { ...grant, namespace: "independent" })).status, 403)
    const authorized = await call("grant", a, grant)
    assert.equal(authorized.status, 200)
    const issued = await authorized.json()
    assert.equal(issued.channel, "clickmenu:restaurant:test:staff")
    const claims = JSON.parse(Buffer.from(issued.token.split(".")[1], "base64url"))
    assert.deepEqual(JSON.parse(claims["x-ably-capability"]), { [issued.channel]: ["subscribe"] })
    const signout = createAdminSignoutHandler({
      endSession: (cookie) => endSession(store, cookie),
      clearedSessionCookie,
    })
    assert.equal((await signout(request(a, {}))).status, 200)
    assert.equal((await call("grant", a, grant)).status, 401)
    assert.ok(await getSessionUser(store, b))
    assert.equal(sent.length, 0)
    await dispatchSessions()
    assert.equal(sent.length, 1)
    assert.deepEqual(Object.keys(sent[0].data).sort(), ["aggregateId", "id", "type", "version"])
    console.log(
      "PASS device enforcement, login, device metadata, absolute expiry, isolation, logout and authorized grants"
    )

    const key = () => randomBytes(32).toString("base64url")
    let effects = 0
    const command = {
      cookie: b,
      operation: "test",
      targetKind: "fixture",
      key: key(),
      canonical: ["fixture", "1"],
      async authorize() {},
      async execute(tx) {
        effects++
        await tx.execute(sql`UPDATE admin_credentials SET session_revision=session_revision+1`)
        await invalidateSessions(tx, 10)
        assert.equal(sent.length, 1)
        assert.equal(await scalar("SELECT count(*)::int FROM realtime_outbox WHERE delivered_at IS NULL"), 0)
        return { resourceId: "fixture", revision: 10, status: 201 }
      },
    }
    const results = await Promise.all([runStaffCommand(command), runStaffCommand(command)])
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 201])
    assert.equal(effects, 1)
    assert.equal((await runStaffCommand(command)).revision, "10")
    assert.equal(effects, 1)
    await assert.rejects(runStaffCommand({ ...command, canonical: ["fixture", "2"] }), { status: 409 })
    await assert.rejects(runStaffCommand({ ...command, key: "invalid" }), { status: 400 })
    await assert.rejects(
      runStaffCommand({
        ...command,
        authorize: async () => {
          throw Error("denied")
        },
      }),
      /denied/
    )
    const counts = async () => [
      await count("activity_events"),
      await count("command_receipts"),
      await count("realtime_outbox"),
    ]
    const before = await counts()
    const rev = await scalar("SELECT session_revision FROM admin_credentials")
    await assert.rejects(
      runStaffCommand({
        ...command,
        key: key(),
        async execute(tx) {
          await tx.execute(sql`UPDATE admin_credentials SET session_revision=session_revision+1`)
          await invalidateSessions(tx, 11)
          throw new Error("rollback")
        },
      }),
      /rollback/
    )
    assert.deepEqual(await counts(), before)
    assert.equal(await scalar("SELECT session_revision FROM admin_credentials"), rev)
    assert.equal(sent.length, 1) // Domain commands commit without publishing.
    await dispatchSessions()
    assert.equal(sent.length, 2)
    assert.equal(sent.at(-1).data.version, "10")
    console.log(
      "PASS atomic command, concurrent duplicates, lost response, reauthorization, conflict and rollback"
    )

    const channel = realtimeConfig().channel
    const enqueue = (version) => withDatabaseTransaction((tx) => invalidateSessions(tx, version))
    await enqueue(11)
    await enqueue(12)
    // A second runtime on this database must claim the same audience.
    process.env.VERCEL_ENV = "production"
    assert.equal(realtimeConfig().channel, channel)
    const now = Date.now()
    const batches = await Promise.all([claimSessions(channel, now), claimSessions(channel, now)])
    assert.equal(batches.flat().length, 2)
    assert.equal(new Set(batches.flat().map((row) => row.id)).size, 2)
    assert.equal((await claimSessions(channel, now + 29999)).length, 0)
    assert.equal((await claimSessions(channel, now + 30000)).length, 2)
    await query("UPDATE realtime_outbox SET lease_until=0 WHERE delivered_at IS NULL")
    let published
    await dispatchSessions(async (_, event) => {
      published = event
      // Simulate a successful send followed by a crash before acknowledgement.
      await query("UPDATE realtime_outbox SET attempts=attempts+1, lease_until=0 WHERE delivered_at IS NULL")
    })
    assert.equal(published.version, "12")
    await dispatchSessions()
    assert.deepEqual(sent.at(-1).data, published)
    assert.equal(await scalar("SELECT count(*)::int FROM realtime_outbox WHERE delivered_at IS NULL"), 0)
    await enqueue(13)
    for (const delay of [5000, 15000, 60000, 300000, 300000]) {
      const start = Date.now()
      await dispatchSessions(async () => {
        throw Error("transport")
      })
      const due = Number(
        await scalar("SELECT next_attempt_at FROM realtime_outbox WHERE delivered_at IS NULL")
      )
      assert.ok(due >= start + delay && due <= Date.now() + delay)
      await query("UPDATE realtime_outbox SET next_attempt_at=0 WHERE delivered_at IS NULL")
    }
    await dispatchSessions()
    await query(
      `INSERT INTO realtime_outbox(id,created_at,event_type,aggregate_id,version,audience,next_attempt_at,delivered_at)
      SELECT 'old-'||n,1,'sessions.changed','sessions',n,$1,1,1 FROM generate_series(1,51) n`,
      [channel]
    )
    await dispatchSessions()
    assert.equal(await scalar("SELECT count(*)::int FROM realtime_outbox WHERE delivered_at=1"), 1)
    await query(
      `INSERT INTO realtime_outbox(id,created_at,event_type,aggregate_id,version,audience,next_attempt_at)
      SELECT 'due-'||n,1,'sessions.changed','sessions',n,$1,1 FROM generate_series(1,51) n`,
      [channel]
    )
    assert.equal((await claimSessions("another-channel", Date.now())).length, 0)
    assert.equal((await claimSessions(channel, Date.now())).length, 50)
    assert.equal((await claimSessions(channel, Date.now())).length, 1)
    await query(`INSERT INTO realtime_outbox(id,created_at,event_type,aggregate_id,version,audience,next_attempt_at)
      VALUES ('foreign',1,'sessions.changed','sessions',100,$1,1)`, [foreign])
    await enqueue(101)
    let dispatch
    await dispatchSessions(async (config, event) => {
      dispatch = { channel: config.channel, version: event.version }
    })
    assert.deepEqual(dispatch, { channel, version: "101" })
    assert.equal(await scalar(`SELECT count(*)::int FROM realtime_outbox WHERE id='foreign'
      AND attempts=0 AND lease_until IS NULL AND delivered_at IS NULL`), 1)
    console.log("PASS exact audience dispatch leaves independent namespace unclaimed")
    console.log(
      "PASS post-commit delivery, concurrent claims, lease expiry, coalescing, crash, retry delays and bounded cleanup"
    )

    assert.equal((await call("revoke-all", b, { currentPassword: "bad" })).status, 403)
    assert.equal(
      (await call("change-password", b, { currentPassword: "bad", newPassword: next })).status,
      403
    )
    // A login verified against an old credential cannot issue a session after revocation.
    const verified = Promise.withResolvers()
    const resume = Promise.withResolvers()
    const pending = loginAdminWithPassword(
      {
        ...store,
        async createSession(row) {
          verified.resolve()
          await resume.promise
          return store.createSession(row)
        },
      },
      { password }
    )
    await verified.promise
    const attempt = await Promise.all([
      call("revoke-all", b, { currentPassword: password }),
      call("change-password", b, { currentPassword: password, newPassword: next }),
    ])
    resume.resolve()
    await assert.rejects(pending, { status: 401 })
    assert.equal(await count("sessions"), 0)
    assert.deepEqual(attempt.map((r) => r.status).sort(), [200, 401])
    await assert.rejects(runStaffCommand(command), { status: 401 })
    assert.equal(await getSessionUser(store, b), null)
    const changed = attempt[1].status === 200
    const c = await signIn(undefined, changed ? next : password)
    const action = changed ? "revoke-all" : "change-password"
    const body = changed ? { currentPassword: next } : { currentPassword: password, newPassword: next }
    assert.equal((await call(action, c, body)).status, 200)
    assert.equal(await getSessionUser(store, c), null)
    assert.equal((await login(request("", { password }))).status, 401)
    const d = await signIn("Kitchen", next)
    const activity = await (await call("activity", d)).json()
    assert.equal(activity.events.filter((e) => e.action === "change-password").length, 1)
    assert.equal(activity.events.filter((e) => e.action === "revoke-all").length, 1)
    for (const secret of [
      password,
      next,
      b.split("=")[1],
      await sha256(b.split("=")[1]),
      process.env.ABLY_API_KEY,
    ])
      assert.ok(!JSON.stringify(activity).includes(secret))
    assert.equal(await count("admin_audit_events"), 3)
    await query(`INSERT INTO activity_events(id,created_at,actor_kind,action,target_kind,target_id,outcome,command_id)
      SELECT gen_random_uuid(), 1, 'staff', 'test','fixture','1','success','cmd' FROM generate_series(1,55)`)
    const page = await (await call("activity", d)).json()
    const more = await (await call("activity", d, undefined, "/?cursor=" + page.nextCursor)).json()
    assert.equal(page.events.length, 50)
    assert.equal(
      new Set([...page.events, ...more.events].map((row) => row.id)).size,
      await count("activity_events")
    )
    // Exercise empty membership registration before association races seed members.
    const { testClub } = await import("./club.mjs")
    await testClub(query, config)
    const { checkOwnership } = await import("./ownership.mjs")
    const checkExpiredReset = await checkOwnership(query, d, profile, await signIn("Counter", next), config)
    const { checkAdministration } = await import("./club-admin.mjs")
    await checkAdministration(query,d)
    if (process.env.M08_BENCH === "1") await (await import("./report-benchmark.mjs")).benchmark()
    await query("UPDATE sessions SET created_at=created_at-43200000")
    await checkExpiredReset()
    assert.equal((await call("grant", d, grant)).status, 401)
    console.log(
      "PASS credential race, revoke-all, password change, audit redaction, expired and revoked access"
    )
  } finally {
    globalThis.fetch = original
    await closePostgresDatabasePool()
    await closePostgresTransactionPool()
    await db.end()
  }
}
