import "server-only"
import nodemailer from "nodemailer"
import { emailIdentity } from "../members/identity"
import type { Letter } from "./templates"

type Environment = Record<string, string | undefined>
export function mailConfig(env: Environment = process.env) {
  const port = env.CLUB_SMTP_CAPTURE_PORT
  const name = env.EMAIL_FROM_NAME?.trim() || (port ? "Club" : "")
  if (!name || name.length > 100 || /[\p{Cc}\u2028\u2029]/u.test(env.EMAIL_FROM_NAME ?? ""))
    throw new Error("mail_unavailable")
  if (port !== undefined) {
    if ((env.NODE_ENV !== "development" && env.NODE_ENV !== "test") || env.VERCEL ||
        !/^\d{4,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535)
      throw new Error("mail_unavailable")
    return { from: { name, address: "club@example.invalid" },
      transport: { host: "127.0.0.1", port: Number(port), secure: false, ignoreTLS: true } }
  }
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

export type Outcome = "sent" | "transient" | "rejected" | "uncertain"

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
      // Only explicit negative replies prove that SMTP did not accept the message.
      const status = (error as { responseCode?: number } | null)?.responseCode
      if (status && status >= 400 && status < 600) return status < 500 ? "transient" : "rejected"
      return "uncertain"
    }
  }
}
