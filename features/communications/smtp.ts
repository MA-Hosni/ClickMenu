import "server-only"
import nodemailer from "nodemailer"
import { emailIdentity } from "../members/identity"
import type { Letter } from "./templates"

type Environment = Record<string, string | undefined>
export function mailConfig(env: Environment = process.env) {
  const port = env.CLUB_SMTP_CAPTURE_PORT
  // Preview also runs a production build. Never interpret partial deployment
  // metadata as a local development machine.
  const hosted = Object.keys(env).some(key => key === "VERCEL" || key.startsWith("VERCEL_")) ||
    (env.NODE_ENV === "production" && env.TRUSTED_INGRESS_MODE?.trim().toLowerCase() === "vercel")
  if (hosted && (env.VERCEL !== "1" || env.VERCEL_ENV !== "production" ||
      env.NODE_ENV !== "production" || (env.VERCEL_TARGET_ENV ?? "production") !== "production"))
    throw new Error("mail_unavailable")
  const name = env.EMAIL_FROM_NAME?.trim() || (port ? "Club" : "")
  if (!name || name.length > 100 || /[\p{Cc}\u2028\u2029]/u.test(env.EMAIL_FROM_NAME ?? ""))
    throw new Error("mail_unavailable")
  if (port !== undefined) {
    if ((env.NODE_ENV !== "development" && env.NODE_ENV !== "test") || hosted ||
        !/^\d{4,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535)
      throw new Error("mail_unavailable")
    return { from: { name, address: "club@example.invalid" },
      transport: { host: "127.0.0.1", port: Number(port), secure: false, ignoreTLS: true } }
  }
  if ((env.NODE_ENV !== "development" && env.NODE_ENV !== "production") || env.NODE_TEST_CONTEXT || env.CI)
    throw new Error("mail_unavailable")
  const pass = env.GMAIL_APP_PASSWORD?.replaceAll(" ", "")
  if (!pass || !/^[a-zA-Z0-9]{16}$/.test(pass)) throw new Error("mail_unavailable")
  let user: string
  try {
    user = emailIdentity(env.GMAIL_USER).email
  } catch {
    throw new Error("mail_unavailable")
  }
  return { from: { name, address: user }, transport: {
    host: "smtp.gmail.com", port: 465, secure: true, tls: { rejectUnauthorized: true },
    auth: { user, pass },
  } }
}

export type Outcome = "sent" | "transient" | "rejected" | "uncertain" | "blocked" | "offline"

export function sender() {
  const config = mailConfig()
  const client = nodemailer.createTransport({
    ...config.transport, connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000,
    dnsTimeout: 5000, disableFileAccess: true, disableUrlAccess: true, logger: false, debug: false,
  })
  return async (recipient: string, letter: Letter): Promise<Outcome> => {
    try {
      const address = emailIdentity(recipient).email
      const receipt = await client.sendMail({
        from: config.from, to: { name: "", address }, envelope: { from: config.from.address, to: [address] },
        ...letter, textEncoding: "base64",
      })
      return receipt.accepted.length === 1 ? "sent" : "uncertain"
    } catch (error) {
      // Retry only proven pre-connection failures or explicit negative replies.
      const failure = error as {responseCode?:number;code?:string;originalCode?:string;command?:string;response?:string}|null
      const status = failure?.responseCode
      if(failure?.code==="EAUTH" || status===535 || status && /\b[45]\.4\.5\b|daily user sending limit/i.test(failure?.response??""))return "blocked"
      if (failure?.command === "CONN" && status == null &&
          (failure.code === "EDNS" || failure.code === "ECONNREFUSED" ||
           failure.originalCode === "ECONNREFUSED")) return "offline"
      if (status && status >= 400 && status < 600) return status < 500 ? "transient" : "rejected"
      return "uncertain"
    }
  }
}
