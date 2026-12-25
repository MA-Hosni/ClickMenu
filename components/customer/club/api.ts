import type { ChallengeRequest, ClubError, ClubResponses, VerifyRequest } from "@/features/members/contracts"

const routes = { session: "session", challenge: "challenges", verify: "challenges/verify", logout: "logout" }
type Bodies = {
  session: undefined
  challenge: ChallengeRequest
  verify: VerifyRequest
  logout: { generation: string }
}

export async function request<K extends keyof Bodies>(
  action: K,
  body: Bodies[K]
): Promise<
  | { ok: true; data: ClubResponses[K] }
  | { ok: false; field?: ClubError["field"]; invalid?: boolean; retry?: number }
> {
  try {
    const submit = () => fetch("/api/club/" + routes[action], {
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
      ...(body && {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    })
    // Serialize cookie installation across cooperating tabs. The server
    // rejects verification when a previous submission already signed in.
    const response = action === "verify" && navigator.locks
      ? await navigator.locks.request("cm-club-verify", submit)
      : await submit()
    if (response.status === 429) return { ok: false, retry: Number(response.headers.get("Retry-After")) || 1 }
    const data = await response.json()
    if (response.ok) return { ok: true, data }
    return { ok: false, field: data.field, invalid: data.error === "invalid_code" }
  } catch {
    return { ok: false }
  }
}
