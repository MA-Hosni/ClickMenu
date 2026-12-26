import type { Profile, MemberInputError } from "./identity"

export type ChallengeRequest =
  | ({ purpose: "register" } & Omit<Profile, "emailKey">)
  | { purpose: "login"; email: string }
export type VerifyRequest = { purpose: ChallengeRequest["purpose"]; challengeId: string; code: string }
export type Progress = {
  brand?:string|null; presentation?:import("../admin/club/terms").Presentation|null
  rank: number; bps: number; spend: number; next: number | null; stamps: { count: number; goal: number; deficit: boolean } | null
}
export type ClubProfile = Omit<Profile, "emailKey"> & { code: string; createdAt: number; progress?: Progress }
export type ClubSession = { member: ClubProfile; generation: string; expiresAt: number; serverTime: number }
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
