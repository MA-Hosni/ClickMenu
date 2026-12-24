import type { Profile, MemberInputError } from "./identity"

export type ChallengeRequest =
  | ({ purpose: "register" } & Omit<Profile, "emailKey">)
  | { purpose: "login"; email: string }
export type VerifyRequest = { purpose: ChallengeRequest["purpose"]; challengeId: string; code: string }
export type ClubProfile = Omit<Profile, "emailKey"> & { code: string; createdAt: number }
export type ClubResponses = {
  challenge: { challengeId: string }
  verify: { authenticated: true }
  session: { member: ClubProfile | null }
  logout: { authenticated: false }
}
export type ClubError = {
  error: "invalid_input" | "invalid_code" | "method" | "forbidden" | "too_large" | "media_type" | "rate_limited" | "unavailable"
  field?: MemberInputError["field"]
}
