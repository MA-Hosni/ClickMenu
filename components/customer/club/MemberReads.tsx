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
import { useDeadline } from "./useDeadline"
import {
  WalletWriteContext,
  type WalletWrites,
} from "@/features/storefront/wallet-writes"
import { createMemberReads } from "./member-store"
export type { AuthNotice } from "./member-store"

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
