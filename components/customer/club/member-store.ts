import { createRead } from "../../../features/storefront/member-reads"
import type {
  ClubResponses,
  Account,
  AccountRequest,
} from "@/features/members/contracts"
import type { Award } from "@/features/loyalty/wallet"
import { request as send } from "./api"

export type SessionReason = "sync" | "verify" | "confirmed" | "limited" | "conflict"
export type AuthNotice = "refresh" | { logout: string; expiresAt?: number }

export function createMemberReads(request = send) {
  const identity = createRead<ClubResponses["session"]>(15000)
  const history = createRead<Account>(30000)
  const wallet = createRead<Award[]>(10000)
  // A public generation tag identifies the last verified reader even after
  // hiding drops its data. It never authorizes a request or supplies a view.
  let owner: string | undefined
  let latestRevision = 0
  let pendingChanges: Map<string, number> | undefined
  const clear = () => {
    identity.clear()
    history.clear()
    wallet.clear()
  }
  const checkoutChanged = new Set<() => void>()
  const rewardsChanged = new Set<() => void>()
  // Checkout has its own table claim. A notice only asks it to revalidate
  // with the server, never to adopt an identity from the sending tab.
  let checkoutNotice: { generation: string; revision: number } | undefined
  function notifyCheckout(generation: string, revision: number) {
    if (
      checkoutNotice?.generation === generation &&
      checkoutNotice.revision >= revision
    )
      return
    checkoutNotice = { generation, revision }
    checkoutChanged.forEach((notify) => notify())
  }
  const session = (reason: SessionReason = "sync") => {
    // A pre-cookie read cannot confirm sign-in. Preserve the retry deadline.
    if (reason === "verify") identity.invalidate()
    return identity.get(
      "session",
      async (signal, started) => {
        // An initial read can have no known owner yet. If its own generation
        // changed while in flight, re-read inside the same shared promise.
        const changes = new Map<string, number>()
        pendingChanges = changes
        let response = await request("session", undefined, signal)
        let changed: string | undefined
        let revision = 0
        while (
          !signal.aborted &&
          response.ok &&
          response.data.member &&
          changes.has(response.data.generation)
        ) {
          changed = response.data.generation
          revision = changes.get(response.data.generation)!
          changes.clear()
          response = await request("session", undefined, signal)
        }
        if (pendingChanges === changes) pendingChanges = undefined
        if (signal.aborted || !response.ok) return response
        const data = response.data
        if (!data.member) {
          owner = undefined
          latestRevision = 0
          history.clear()
          wallet.clear()
          return { ...response, until: started + 15000 }
        }
        if (started + data.expiresAt - data.serverTime <= Date.now()) {
          history.clear()
          wallet.clear()
          return { ok: false, status: 401 }
        }
        if (owner !== data.generation) {
          owner = data.generation
          latestRevision = changed === owner ? revision : 0
          // The registered checkout may already have its separate table claim.
          if (latestRevision) notifyCheckout(owner, latestRevision)
          history.clear()
          wallet.clear()
        }
        return {
          ...response,
          until: started + data.expiresAt - data.serverTime,
        }
      },
      reason !== "sync"
    )
  }
  const authChanged = new Set<(notice: AuthNotice) => void>()
  const profileChanged = new Set<(generation: string) => void>()
  function invalidateProfile(generation: string, revision: number) {
    if (
      !/^[\w-]{43}$/.test(generation) ||
      !Number.isSafeInteger(revision) ||
      revision < 1
    )
      return
    if (generation !== owner) {
      if (owner === undefined && checkoutChanged.size)
        notifyCheckout(generation, revision)
      // Only the session response can identify a previously unknown reader.
      pendingChanges?.set(
        generation,
        Math.max(revision, pendingChanges.get(generation) ?? 0)
      )
      return
    }
    if (revision <= latestRevision) return
    latestRevision = revision
    identity.invalidate()
    // Purchases do not render contact data. Editing always forces a read
    // and checks its revision in case it shared a pending purchases call.
    profileChanged.forEach((notify) => notify(generation))
    notifyCheckout(generation, revision)
  }
  function forget() {
    checkoutNotice = undefined
    owner = undefined
    latestRevision = 0
    clear()
  }

  // Invalidation must outlive route subscribers. Tracking retains the slots
  // but never starts a Club read just because a peer changed its profile.
  let club: BroadcastChannel | undefined
  function listen() {
    try {
      club = new BroadcastChannel("cm-club")
      club.onmessage = ({ data }) => {
        if (typeof data?.profile === "string") {
          invalidateProfile(data.profile, data.revision)
          return
        }
        if (
          data !== "refresh" &&
          (typeof data?.logout !== "string" || !/^[\w-]{43}$/.test(data.logout))
        )
          return
        forget()
        authChanged.forEach((notify) => notify(data))
      }
    } catch {
      // Storage and visibility handlers remain available without messaging.
    }
    return () => {
      club?.close()
      club = undefined
    }
  }

  async function saveProfile(
    change: Extract<AccountRequest, { revision: number }>
  ) {
    let result = await request("account", change)
    if (!result.ok && (!result.status || result.status >= 500)) {
      // A missing acknowledgement warrants one comparison read, never a second write.
      const check = await request("account", {
        generation: change.generation,
        page: 0,
      })
      if (
        !check.ok ||
        (check.data.revision === change.revision + 1 &&
          check.data.fullName === change.fullName.trim().normalize("NFC") &&
          check.data.phone === change.phone.trim())
      )
        result = check
    }
    if (result.ok) {
      invalidateProfile(change.generation, result.data.revision)
      try {
        club?.postMessage({
          profile: change.generation,
          revision: result.data.revision,
        })
      } catch {
        /* Visibility restoration also checks the session. */
      }
    }
    return result
  }
  return {
    identity,
    forget,
    listen,
    authChanged,
    subscribeAccount(notify: () => void) {
      authChanged.add(notify)
      checkoutChanged.add(notify)
      return () => {
        authChanged.delete(notify)
        checkoutChanged.delete(notify)
      }
    },
    get channel() {
      return club
    },
    staleContact(generation: string, revision: number) {
      return owner === generation && revision < latestRevision
    },
    history,
    wallet,
    session,
    clear,
    rewardsChanged,
    profileChanged,
    saveProfile,
  }
}
