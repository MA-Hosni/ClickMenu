import "server-only"
import { createHmac } from "node:crypto"
import { ApiError } from "../../lib/api-error"

export function enabled() {
  return process.env.CLICKMENU_V2_ENABLED === "true"
}

export function realtimeConfig() {
  const key = process.env.ABLY_API_KEY
  const namespace = process.env.ABLY_CHANNEL_NAMESPACE
  const environment = process.env.VERCEL_ENV || process.env.NODE_ENV
  if (
    !enabled() ||
    process.env.REALTIME_ENABLED !== "true" ||
    !key ||
    !/^[\w-]+\.[\w-]+:[\w+/=-]{24,}$/.test(key) ||
    !namespace ||
    !/^[a-z0-9-]{1,48}$/.test(namespace) ||
    !environment ||
    !/^[a-z0-9-]+$/.test(environment)
  )
    return null
  return { key, channel: `clickmenu:${environment}:${namespace}:staff` }
}

// Ably JWTs are signed locally. Only the key name is public.
export function staffGrant(expiresAt: number, now = Date.now()) {
  const config = realtimeConfig()
  if (!config) throw new ApiError("unavailable", 503)
  const [kid, secret] = config.key.split(":")
  const iat = Math.floor(now / 1000)
  const exp = Math.min(iat + 300, Math.floor(expiresAt / 1000))
  if (exp <= iat) throw new ApiError("authentication_required", 401)
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url")
  const claims = { iat, exp, "x-ably-capability": JSON.stringify({ [config.channel]: ["subscribe"] }) }
  const data = encode({ alg: "HS256", typ: "JWT", kid }) + "." + encode(claims)
  const signature = createHmac("sha256", secret).update(data).digest("base64url")
  return { channel: config.channel, token: data + "." + signature }
}

export type StaffEvent = { id: string; type: "sessions.changed" | "operations.changed"; aggregateId: string; version: string }

export async function publish(config: NonNullable<ReturnType<typeof realtimeConfig>>, event: StaffEvent | StaffEvent[]) {
  const message = (data: StaffEvent) => ({ name: data.type, data })
  const response = await fetch(
    `https://main.realtime.ably.net/channels/${encodeURIComponent(config.channel)}/messages`,
    {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(2500),
      headers: {
        Authorization: "Basic " + Buffer.from(config.key).toString("base64"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(Array.isArray(event) ? event.map(message) : message(event)),
    }
  )
  if (!response.ok) throw new Error("Invalidation unavailable")
}
