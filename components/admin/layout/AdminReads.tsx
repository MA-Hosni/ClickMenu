"use client"

import {
  createContext,
  useContext,
  type ReactNode,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { onSessionChange } from "@/features/admin/auth/session-change"
import { createClubReads } from "@/features/admin/club/reads"
import { createProfiles } from "@/features/admin/club/profile-read"
import { createDirectory } from "@/features/admin/club/directory-read"
import { readOverview } from "@/features/admin/club/overview-read"

function useSessionReads() {
  const [expired, expire] = useState(false)
  const [reads] = useState(() => createClubReads(readOverview, () => expire(true)))
  const [profiles] = useState(() => createProfiles(() => expire(true)))
  const [directory] = useState(() => createDirectory(() => expire(true)))
  const mounted = useRef(false)
  useLayoutEffect(() => {
    mounted.current = true
    if (expired) {
      profiles.stop()
      directory.stop()
      reads.stop()
      return
    }
    function lose() {
      profiles.stop()
      directory.stop()
      reads.stop()
      expire(true)
    }
    const remove = onSessionChange(lose)
    function pause() {
      profiles.pause()
      directory.pause()
      reads.pause()
    }
    function visible() {
      if (document.hidden) pause()
      else {
        profiles.resume()
        directory.resume()
        reads.resume()
      }
    }
    function restore(e: PageTransitionEvent) {
      if (e.persisted) pause()
      visible()
    }
    function recheck() {
      if (!document.hidden) {
        profiles.recheck()
        directory.recheck()
        reads.recheck()
      }
    }
    visible()
    window.addEventListener("pagehide", pause)
    window.addEventListener("pageshow", restore)
    document.addEventListener("visibilitychange", visible)
    window.addEventListener("online", recheck)
    window.addEventListener("focus", recheck)
    return () => {
      remove()
      window.removeEventListener("pagehide", pause)
      window.removeEventListener("pageshow", restore)
      document.removeEventListener("visibilitychange", visible)
      window.removeEventListener("online", recheck)
      window.removeEventListener("focus", recheck)
      mounted.current = false
      // Strict Mode reattaches synchronously. Only dispose a real unmount.
      queueMicrotask(() => {
        if (!mounted.current) {
          profiles.stop()
          directory.stop()
          reads.stop()
        }
      })
    }
  }, [profiles, directory, reads, expire, expired])
  return useMemo(
    () => ({ reports: reads, profiles, directory, expired, expire }),
    [profiles, directory, reads, expired]
  )
}

const AdminReads = createContext<ReturnType<typeof useSessionReads> | null>(null)

// Mounted only inside the authenticated admin layout. No report data is
// broadcast through context. Overview subscribes to its committed key.
export function AdminReadBoundary({ children }: { children: ReactNode }) {
  const value = useSessionReads()
  return <AdminReads.Provider value={value}>{children}</AdminReads.Provider>
}

export function useAdminReads() {
  const value = useContext(AdminReads)
  if (!value) throw Error("Authenticated administration required")
  return value
}
