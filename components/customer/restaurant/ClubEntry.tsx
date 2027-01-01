"use client"

import { useEffect, useState } from "react"
import { CircleUserRound } from "lucide-react"
import type { Language } from "@/lib/types"
import Link from "next/link"
import { useMemberReads } from "../club/MemberReads"
import { copy } from "@/features/storefront/i18n/copy"

const labels = {
  en: ["Join the club", "My profile"],
  fr: ["Rejoindre le Club", "Mon profil"],
  ar: ["انضم إلى النادي", "ملفي الشخصي"],
}

export function ClubEntry({ language, table }: { language: Language; table: boolean }) {
  const reads=useMemberReads()
  const [signedIn, setSignedIn] = useState(false)
  useEffect(() => {
    // Mark a real Menu destination for a later multi-entry Back or Forward
    // when the Navigation API is unavailable. Preserve the router state.
    if (!("navigation" in window && window.navigation) &&
        !Number.isSafeInteger(history.state?.memberPosition)) {
      history.replaceState(
        { ...history.state, memberPosition: history.length - 1 },
        "",
        location.href
      )
    }
    // Retain only the status, never display or persist the profile here.
    let version = 0
    let alarm: number | undefined
    let expires = 0
    let retryTimer: number | undefined
    let attempts = 0
    let retryAfter = 0
    const pending = new Set<string>()
    let channel: BroadcastChannel | undefined
    try {
      channel = new BroadcastChannel("cm-club")
    } catch { /* Fall back to storage and visibility events. */ }
    function pause() {
      version++
      clearTimeout(retryTimer)
    }
    function hide() {
      pause()
      expires = 0
      attempts = 0
      clearTimeout(alarm)
      setSignedIn(false)
    }
    function schedule(delay: number) {
      if (expires && Date.now() + delay >= expires) return
      retryTimer = window.setTimeout(refresh, Math.min(delay, 2147483647))
    }
    async function refresh() {
      if (document.hidden) return pause()
      clearTimeout(retryTimer)
      if (expires && Date.now() >= expires) hide()
      const wait = retryAfter - Date.now()
      if (wait > 0) return schedule(wait)
      const id = ++version
      const result = await reads.session()
      if (!result || id !== version) return
      if (!result.ok) {
        // A failed read cannot grant, revoke or extend the last verified session.
        if (result.status !== undefined && result.status !== 408 &&
            result.status !== 429 && result.status < 500) return hide()
        if (expires && Date.now() >= expires) return hide()
        const delay = Math.max(0, result.retry ?? 0) * 1000
        retryAfter = Date.now() + delay
        if (attempts < 3) {
          schedule(Math.max(delay, 2000 * 2 ** attempts))
          attempts++
        }
        return
      }
      attempts = 0
      retryAfter = 0
      if (!result.data.member) return hide()
      const { generation } = result.data
      if (pending.has(generation)) return hide()
      try {
        if (localStorage.getItem("cm-club-pending-logout") === generation ||
            localStorage.getItem("cm-club-pending-logout:" + generation)) return hide()
      } catch { /* The session endpoint remains authoritative. */ }
      // As in Club, charge the full round trip against the server's remaining lifetime.
      const remaining = result.until! - Date.now()
      if (!generation || !(remaining > 0)) return hide()
      clearTimeout(alarm)
      expires = result.until!
      setSignedIn(true)
      alarm = window.setTimeout(hide, Math.min(remaining, 2147483647))
    }
    function resume(event: PageTransitionEvent) {
      if (event.persisted) { reads.clear(); void refresh() }
    }
    function storage(event: StorageEvent) {
      if (!event.key?.startsWith("cm-club-pending-logout")) return
      if (event.newValue) hide()
      else void refresh()
    }
    if (channel) channel.onmessage = ({ data }) => {
      if (typeof data?.profile === "string") {
        reads.invalidateProfile(data.profile, data.revision)
        return
      }
      reads.clear()
      if (typeof data?.logout === "string") {
        pending.add(data.logout)
        hide()
      } else if (data === "refresh") void refresh()
    }
    reads.profileChanged.add(refresh)
    window.addEventListener("storage", storage)
    window.addEventListener("pagehide", hide)
    window.addEventListener("pageshow", resume)
    document.addEventListener("visibilitychange", refresh)
    void refresh()
    return () => {
      pause()
      clearTimeout(alarm)
      channel?.close()
      reads.profileChanged.delete(refresh)
      window.removeEventListener("storage", storage)
      window.removeEventListener("pagehide", hide)
      window.removeEventListener("pageshow", resume)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [reads])
  const [join, profile] = labels[language]
  return (
    <Link prefetch={false} href={table ? "/club#table" : "/club"} target={table ? "_blank" : undefined}
      rel="noreferrer" data-club-entry=""
      className={signedIn
        ? "inline-grid size-11 place-items-center rounded-full bg-primary-tint text-primary hover:ring-1"
        : "inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-3 text-sm font-semibold text-primary-foreground hover:brightness-110 sm:px-5"}>
      {signedIn ? <><CircleUserRound aria-hidden size={24} /><span className="sr-only">{profile}</span></> : join}
      {table && <span className="sr-only">{copy[language].newTab}</span>}
    </Link>
  )
}
