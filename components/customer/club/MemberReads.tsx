"use client"

import {
  useCallback,
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react"
import { createRead } from "@/features/storefront/member-reads"
import type {
  ClubResponses,
  Account,
  AccountRequest,
} from "@/features/members/contracts"
import type { Award } from "@/features/loyalty/wallet"
import { useDeadline } from "./useDeadline"
import {
  WalletWriteContext,
  type WalletWrites,
} from "@/features/storefront/wallet-writes"
import { request } from "./api"

export type AuthNotice = "refresh" | { logout: string; expiresAt?: number }

function createMemberReads() {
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
  const session = (force = false) =>
    identity.get(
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
          if (latestRevision) checkoutChanged.forEach((notify) => notify())
          history.clear()
          wallet.clear()
        }
        return {
          ...response,
          until: started + data.expiresAt - data.serverTime,
        }
      },
      force
    )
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
    checkoutChanged.forEach((notify) => notify())
  }
  function forget() {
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
const Context = createContext<ReturnType<typeof createMemberReads> | null>(null)
export function useMemberReads() {
  const reads = useContext(Context)
  if (!reads) throw Error("Missing member read boundary")
  return reads
}
export function MemberReads({ children }: { children: ReactNode }) {
  const [reads] = useState(createMemberReads)
  const [writes] = useState<WalletWrites>(() => new Map())
  useEffect(() => {
    const hide = () => {
      if (document.hidden) reads.clear()
    }
    const storage = (event: StorageEvent) => {
      // Resolving a guard in a sibling must not abort our own confirmation.
      if (event.newValue && event.key?.startsWith("cm-club-pending-logout"))
        reads.clear()
    }
    const stopListening = reads.listen()
    let channel: BroadcastChannel | undefined
    try {
      channel = new BroadcastChannel("cm-rewards")
      channel.onmessage = () => {
        reads.wallet.clear()
        reads.rewardsChanged.forEach((notify) => notify())
      }
    } catch {
      /* Focus and visibility restoration also reconcile. */
    }
    window.addEventListener("pagehide", reads.clear)
    window.addEventListener("storage", storage)
    document.addEventListener("visibilitychange", hide)
    return () => {
      stopListening()
      channel?.close()
      reads.clear()
      window.removeEventListener("pagehide", reads.clear)
      window.removeEventListener("storage", storage)
      document.removeEventListener("visibilitychange", hide)
    }
  }, [reads])
  return (
    <Context.Provider value={reads}>
      <WalletWriteContext.Provider value={writes}>
        {children}
      </WalletWriteContext.Provider>
    </Context.Provider>
  )
}

export function usePrivateRead<T>(
  slot: ReturnType<typeof createRead<T>>,
  key: string,
  load: Parameters<typeof slot.get>[1],
  sync: () => void
) {
  const [view, show] = useState(() => ({
    key,
    result: slot.peek(key),
    failed: false,
  }))
  const [attempt, retry] = useState(0)
  const refresh = useCallback(() => retry((n) => n + 1), [])
  const result = view.key === key ? view.result : slot.peek(key)
  const expire = useCallback(() => {
    show({ key, result: undefined, failed: false })
    refresh()
  }, [key, refresh])
  useDeadline(result?.until ?? 0, expire)
  useEffect(() => {
    let live = true
    void slot.get(key, load, attempt > 0).then((response) => {
      if (!live || !response) return
      if (!response.ok && [401, 403, 409].includes(response.status ?? 0))
        return sync()
      show({ key, result: slot.peek(key), failed: !response.ok })
    })
    return () => {
      live = false
    }
  }, [slot, key, load, sync, attempt])
  return {
    data: result?.data,
    failed: view.key === key && view.failed,
    refresh,
  }
}
