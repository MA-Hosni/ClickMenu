import type { Profile, MemberInputError } from "./identity"

export type ChallengeRequest =
  | ({ purpose: "register" } & Omit<Profile, "emailKey">)
  | { purpose: "login"; email: string }
export type VerifyRequest = { purpose: ChallengeRequest["purpose"]; challengeId: string; code: string }
export type Progress = {
  points?: number
  reactivation?: {
    threshold: number
    kind: string
    value: number | null
    maximum: number | null
    item: import("../../lib/types").LocalizedText | null
  } | null
  upcoming?: import("../loyalty/public-program").PublicPoints["steps"][number] | null
  brand?:string|null; presentation?:import("../admin/club/terms").Presentation|null
  archived?:boolean; rank: number; bps: number; spend: number; next: number | null; stamps: ({ count: number; deficit: boolean } & NonNullable<import("../loyalty/public-program").PublicProgram["stamps"]>) | null
}
export type ClubProfile = Omit<Profile, "emailKey"> & { code: string; createdAt: number; progress?: Progress }
export type ClubSession = { member: ClubProfile; generation: string; expiresAt: number; serverTime: number }
export type Purchase = {
  closed: string
  zone: string
  tender: string
  reversed: string
  unresolved: string
  items: { name: string; quantity: number }[]
}
export type AccountRequest = { generation: string } & (
  | { page?: number }
  | { revision: number; fullName: string; phone: string }
)
export type Account = { revision: number; fullName: string; phone: string; visits: Purchase[]; more: boolean }
export type ClubResponses = {
  challenge: { challengeId: string; generation: string; lifetimeMs: number; resendMs: number }
  verify: { authenticated: true }
  session: ClubSession | { member: null }
  logout: { authenticated: false }
}
export type ClubError = {
  error: "invalid_input" | "invalid_code" | "session_changed" | "method" | "forbidden" | "too_large" | "media_type" | "rate_limited" | "unavailable"
  field?: MemberInputError["field"]
}
