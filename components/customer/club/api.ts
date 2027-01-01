import type { Account, AccountRequest, ChallengeRequest, ClubError, ClubResponses, VerifyRequest } from "@/features/members/contracts"

const routes = { account: "account", session: "session", challenge: "challenges", verify: "challenges/verify", logout: "logout" }
type Bodies = {
  account: AccountRequest
  session: undefined
  challenge: ChallengeRequest
  verify: VerifyRequest
  logout: { generation: string }
}

export async function request<K extends keyof Bodies>(
  action: K,
  body: Bodies[K],
  cancellation?: AbortSignal
): Promise<
  | { ok: true; data: (ClubResponses & { account: Account })[K]; inactive: string | null }
  | { ok: false; status?: number; field?: ClubError["field"]; invalid?: boolean; retry?: number; conflict?: boolean }
> {
  try {
    const timeout = AbortSignal.timeout(20000)
    const signal = cancellation ? AbortSignal.any([timeout,cancellation]) : timeout
    const submit = () => fetch("/api/club/" + routes[action], {
      cache: "no-store",
      signal,
      ...(body && {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    })
    // Serialize cookie installation across cooperating tabs. The server
    // rejects verification when a previous submission already signed in.
    const response = action === "verify" && navigator.locks
      ? await navigator.locks.request("cm-club-verify", { signal }, submit)
      : await submit()
    if (response.status === 429) return { ok: false, retry: Number(response.headers.get("Retry-After")) || 1 }
    const data = await response.json()
    if (response.ok) return { ok: true, data, inactive: response.headers.get("X-Club-Inactive") }
    return { ok: false, status: response.status, field: data?.field, invalid: data?.error === "invalid_code", conflict: response.status === 409 }
  } catch {
    return { ok: false }
  }
}
