import { useCallback } from "react"
import { useAdminReads } from "../layout/AdminReads"

// The layout instance is the authentication generation. A sheet can disappear
// while its response still has authority over this generation's private reads.
export function useSettlementAccess() {
  const { directory, profiles, reports, expire } = useAdminReads()
  return useCallback(async (url: string, init: RequestInit, scope?: string) => {
    if (!directory.active()) throw Error("Settlement session ended")
    const response = await fetch(url, { ...init, redirect: "manual" })
    // A lookup denial ends private reads but cannot undo a payment already
    // dispatched. Only its original sender may consume a matching receipt.
    const receipt = url === "/api/admin/settlement" && init.method === "POST" && response.ok
    if (!directory.active() && !receipt) throw Error("Settlement session changed")
    const changed = response.headers.get("X-Settlement-Scope")
    if (response.status === 401 || response.status === 403 || response.redirected ||
        response.type === "opaqueredirect" || (scope && changed && scope !== changed)) {
      profiles.stop()
      directory.stop()
      reports.stop()
      expire(true)
      throw Error("Settlement access changed")
    }
    return response
  }, [directory, profiles, reports, expire])
}
