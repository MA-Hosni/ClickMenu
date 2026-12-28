import type { Language } from "../../lib/types"

export type Profile = {
  fullName: string
  email: string
  emailKey: string
  phone: string
  birthday: string
  language: Language
}

export class MemberInputError extends Error {
  readonly field: keyof Omit<Profile, "emailKey"> | "request"

  constructor(field: MemberInputError["field"]) {
    super("invalid_member_input")
    this.field = field
  }
}

function field(value: unknown, name: MemberInputError["field"], max: number) {
  if (typeof value !== "string" || value.length > max * 2 + 32)
    throw new MemberInputError(name)
  const text = value.trim()
  if (!text || [...text].length > max || /[\p{Cc}\p{Cs}\u2028-\u202e\u2066-\u2069]/u.test(text))
    throw new MemberInputError(name)
  return text
}

// ASCII dot-atom mailbox and DNS labels. Keep the submitted casing for delivery.
export function emailIdentity(value: unknown) {
  const email = field(value, "email", 254)
  const [local, domain, extra] = email.split("@")
  if (extra !== undefined || !domain?.includes(".") || local.length > 64 ||
      !/^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~.-]+$/.test(local) ||
      local.startsWith(".") || local.endsWith(".") || local.includes("..") ||
      domain.split(".").some(part => !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/.test(part)))
    throw new MemberInputError("email")
  return { email, emailKey: email.toLowerCase() }
}

export function registration(value: unknown, today: string): Profile {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some(k => !["fullName", "email", "phone", "birthday", "language"].includes(k)) ||
      Object.getPrototypeOf(value) !== Object.prototype)
    throw new MemberInputError("request")
  const input = value as Record<string, unknown>
  const { fullName, phone } = contact(input)
  const birthday = field(input.birthday, "birthday", 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthday) || birthday < "0001-01-01" ||
      birthday > today || !Number.isFinite(Date.parse(birthday)) ||
      new Date(birthday).toISOString().slice(0, 10) !== birthday)
    throw new MemberInputError("birthday")
  const language = field(input.language, "language", 2)
  if (language !== "en" && language !== "fr" && language !== "ar")
    throw new MemberInputError("language")
  return { ...emailIdentity(input.email), fullName, phone, birthday, language }
}

export function loginIdentity(value: unknown) {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 1 || !Object.hasOwn(value, "email"))
    throw new MemberInputError("request")
  return emailIdentity((value as { email: unknown }).email)
}

export function contact(input: Record<string, unknown>) {
  const fullName = field(input.fullName, "fullName", 120)
  if (!/\p{L}/u.test(fullName)) throw new MemberInputError("fullName")
  const phone = field(input.phone, "phone", 32)
  if (!/^\+?[\p{Nd} ().-]+$/u.test(phone) || !/^\p{Nd}{5,15}$/u.test(phone.replace(/[+ ().-]/g, "")))
    throw new MemberInputError("phone")
  return { fullName, phone }
}
