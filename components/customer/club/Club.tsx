"use client"

import { Button } from "@/components/ui/button"
import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowLeft, Copy } from "lucide-react"
import { useLocale } from "@/lib/use-locale"
import { copy } from "@/features/storefront/i18n/copy"
import { club } from "@/features/storefront/i18n/club"
import type { ClubProfile, ClubSession } from "@/features/members/contracts"
import type { Language } from "@/lib/types"
import RestaurantBrand from "../restaurant/RestaurantBrand"
import { useDeadline } from "./useDeadline"
import Auth, { type Draft } from "./Auth"
import Deck from "./Card"
import { request } from "./api"
import s from "./club.module.css"

// A public correlation tag only. Clearing browser storage cannot revoke a session.
const logoutKey = "cm-club-pending-logout"
function storedLogout() {
  try {
    const value = localStorage.getItem(logoutKey)
    return value && /^[\w-]{43}$/.test(value) ? value : null
  } catch {
    return null
  }
}

function Portal({
  name,
  timeZone,
  language,
  profile,
  logout,
  busy,
}: {
  name: string
  timeZone: string
  language: Language
  profile: ClubProfile
  logout: () => void
  busy: boolean
}) {
  const t = club[language]
  const [feedback, setFeedback] = useState<"copied" | "manual" | null>(null)
  const cashier = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  // Switch the entire greeting rather than guessing where a given name ends.
  const concise = Array.from(profile.fullName).length > 26
  const code = (
    <div className={s.code}>
      <span>{t.id}</span>
      <bdi dir="ltr">{profile.code}</bdi>
    </div>
  )
  return (
    <>
      <div className={s.hero}>
        <h1>
          {concise ? t.shortWelcome : t.welcome}{" "}
          <bdi className={concise ? "sr-only" : undefined}>{profile.fullName}</bdi>
        </h1>
        <Deck name={name} timeZone={timeZone} language={language} profile={profile} />
        <div className={s.tools}>
          {code}
          <div className={s.actions}>
            <Button ref={trigger} variant="unstyled" className={s.primary} onClick={() => cashier.current?.showModal()}>
              {t.show}
            </Button>
            <Button
              variant="unstyled"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(profile.code)
                  setFeedback("copied")
                } catch {
                  setFeedback("manual")
                }
              }}
            >
              <Copy size={17} aria-hidden />
              {t.copy}
            </Button>
          </div>
          <p role="status">{feedback && t[feedback]}</p>
        </div>
      </div>
      <dialog
        className={s.cashier}
        ref={cashier}
        aria-label={t.show}
        onClose={() => trigger.current?.focus({ preventScroll: true })}
      >
        <div>
          <h2><bdi>{name}</bdi></h2>
          {code}
          <bdi>{profile.fullName}</bdi>
        </div>
        <Button variant="unstyled" className={s.primary} onClick={() => cashier.current?.close()}>
          {t.close}
        </Button>
      </dialog>
      <section className={s.section}>
        <h2>{t.profile}</h2>
        <div>
          <dl>
            {(["fullName", "email", "phone", "birthday", "since"] as const).map((key) => (
              <div key={key}>
                <dt>{t[key]}</dt>
                <dd>
                  <bdi dir={key === "fullName" ? "auto" : "ltr"}>
                    {key === "since" || key === "birthday"
                      ? new Date(key === "since" ? profile.createdAt : profile.birthday).toLocaleDateString(
                          language,
                          {
                            dateStyle: "long",
                            timeZone: key === "since" ? timeZone : "UTC",
                          }
                        )
                      : profile[key]}
                  </bdi>
                </dd>
              </div>
            ))}
          </dl>
          <Button variant="unstyled" disabled={busy} onClick={logout}>
            {t.logout}
          </Button>
        </div>
      </section>
    </>
  )
}

export default function Club({
  name,
  timeZone,
  checkSession,
}: {
  name: string
  timeZone: string
  checkSession: boolean
}) {
  const [language, choose] = useLocale("storefront")
  const t = club[language]
  const [session, setSession] = useState<ClubSession | null | undefined>(checkSession ? undefined : null)
  const member = session && session.member
  const [failure, setFailure] = useState<"unavailable" | "changed" | "uncertain" | "pending" | "limited" | null>(null)
  const pending = useRef<string | null>(null)
  const [retryUntil, setRetryUntil] = useState(0)
  const [logoutUntil, setLogoutUntil] = useState(0)
  const retry = useDeadline(Math.max(retryUntil, logoutUntil))
  const [draft, setDraft] = useState<Draft>({})
  const expected = useRef<string | null>(null)
  const expireDraft = useCallback(() => {
    setDraft((previous) => ({ ...previous, current: undefined }))
  }, [])
  useDeadline(draft.current?.expires ?? 0, expireDraft)
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<"register" | "login" | null>(null)
  const channel = useRef<BroadcastChannel | null>(null)
  const version = useRef(0)
  const invalidate = useCallback(() => {
    version.current++
  }, [])
  const main = useRef<HTMLElement>(null)
  const [table, setTable] = useState(false)
  const closeAuth = useCallback(() => {
    if (location.hash === "#join" || location.hash === "#login")
      history.replaceState(history.state, "", location.pathname)
    setMode(null)
  }, [])
  const conceal = useCallback((target: string) => {
    invalidate()
    pending.current = target
    setSession(undefined)
    setFailure("uncertain")
    closeAuth()
  }, [closeAuth, invalidate])

  const refresh = useCallback(
    async (reason: "sync" | "verify" | "confirmed" | "limited" | "conflict" = "sync") => {
      const id = ++version.current
      const started = Date.now()
      // A peer may finish and remove the marker while this read is in flight.
      const atStart = pending.current ?? storedLogout()
      const result = await request("session", undefined)
      if (id !== version.current) return
      const target = storedLogout() ?? atStart
      if (!result.ok && result.retry) setRetryUntil(Date.now() + result.retry * 1000)
      if (!result.ok) {
        setFailure(target && reason !== "confirmed" ? "uncertain" : "unavailable")
        setSession(undefined)
        closeAuth()
        return
      }
      const data = result.data
      // An active read may precede a delayed commit. An M01-B anonymous
      // response cannot attest to the status of a tagged session either.
      if (target && !data.member && !result.inactive && reason !== "confirmed") {
        conceal(target)
        return
      }
      if (target && data.member && (!data.generation || data.generation === target || data.generation === atStart)) {
        conceal(data.generation || target)
        if (data.generation && reason !== "conflict")
          setFailure(reason === "limited" ? "limited" : "pending")
        return
      }
      if (!data.member) {
        if (target && (result.inactive === target || result.inactive === "none")) {
          pending.current = null
          try {
            if (storedLogout() === target) localStorage.removeItem(logoutKey)
          } catch { /* In-memory protection still applies when storage is unavailable. */ }
        }
        setFailure(null)
        setSession(null)
        if (target) expected.current = null
        return false
      }
      if (reason === "conflict" || (expected.current && data.generation !== expected.current)) {
        setSession(undefined)
        setFailure("changed")
        closeAuth()
        return
      }
      expected.current = data.generation
      pending.current = null
      setLogoutUntil(0)
      setRetryUntil(0)
      setFailure(null)
      setDraft({})
      setSession({ ...data, expiresAt: started + (data.expiresAt - data.serverTime) })
      closeAuth()
      if (reason === "verify") {
        main.current?.focus()
        window.scrollTo(0, 0)
      }
      return true
    },
    [closeAuth, conceal]
  )
  const sync = useCallback(() => {
    setSession((current) => (current === null ? null : undefined))
    void refresh()
  }, [refresh])
  useDeadline(session?.expiresAt ?? 0, sync)
  useEffect(() => {
    function hide() {
      invalidate()
      if (main.current) main.current.hidden = true
      setSession((current) => (current === null ? null : undefined))
    }
    function visible() {
      if (document.hidden) hide()
      else {
        if (main.current) main.current.hidden = false
        sync()
      }
    }
    function resume(e: PageTransitionEvent) {
      if (e.persisted) visible()
    }
    function route() {
      setTable(location.hash === "#table" && history.length === 1)
      setMode(location.hash === "#join" ? "register" : location.hash === "#login" ? "login" : null)
    }
    let listening = true
    queueMicrotask(() => {
      if (!listening) return
      route()
      if (checkSession) void refresh()
    })
    window.addEventListener("hashchange", route)
    if ("BroadcastChannel" in window) {
      channel.current = new BroadcastChannel("cm-club")
      channel.current.onmessage = ({ data }) => {
        if (data === "refresh") sync()
        else if (typeof data?.logout === "string" && /^[\w-]{43}$/.test(data.logout)) {
          conceal(data.logout)
        }
      }
    }
    function storage(event: StorageEvent) {
      if (event.key !== logoutKey || channel.current) return
      if (event.newValue && /^[\w-]{43}$/.test(event.newValue)) conceal(event.newValue)
      else sync()
    }
    window.addEventListener("storage", storage)
    document.addEventListener("visibilitychange", visible)
    window.addEventListener("pagehide", hide)
    window.addEventListener("pageshow", resume)
    return () => {
      listening = false
      invalidate()
      channel.current?.close()
      window.removeEventListener("storage", storage)
      window.removeEventListener("hashchange", route)
      document.removeEventListener("visibilitychange", visible)
      window.removeEventListener("pagehide", hide)
      window.removeEventListener("pageshow", resume)
    }
  }, [checkSession, conceal, invalidate, refresh, sync])

  async function logout() {
    const target = session?.generation ?? pending.current
    if (!target || busy || retry) return
    setBusy(true)
    conceal(target)
    setFailure(null)
    try {
      localStorage.setItem(logoutKey, target)
    } catch { /* Keep the guard in this page and notify live peers. */ }
    channel.current?.postMessage({ logout: target })
    const result = await request("logout", { generation: target })
    if (!result.ok && result.retry) setLogoutUntil(Date.now() + result.retry * 1000)
    channel.current?.postMessage("refresh")
    await refresh(result.ok ? "confirmed" : result.retry ? "limited" : result.conflict ? "conflict" : "sync")
    setBusy(false)
    main.current?.focus()
    window.scrollTo(0, 0)
  }

  const actions = (
    <div className={s.actions}>
      <a
        className={s.primary}
        href="#join"
        onClick={(e) => {
          if (table) {
            e.preventDefault()
            setMode("register")
          }
        }}
      >
        {t.join}
      </a>
      <a
        href="#login"
        onClick={(e) => {
          if (table) {
            e.preventDefault()
            setMode("login")
          }
        }}
      >
        {t.login}
      </a>
    </div>
  )
  return (
    <div className={s.club}>
      <header>
        <a
          href="/menu"
          onClick={(e) => {
            if (table) {
              e.preventDefault()
              window.close()
            }
          }}
          data-table-return={table || undefined}
        >
          <ArrowLeft aria-hidden size={18} className="rtl:rotate-180" />
          {copy[language].menu}
        </a>
        <div>
          <RestaurantBrand />
          <bdi>{name}</bdi>
        </div>
        <select
          aria-label={copy[language].languageLabel}
          value={language}
          onChange={(e) => choose(e.target.value as Language)}
        >
          <option value="en">EN</option>
          <option value="fr">FR</option>
          <option value="ar">عربي</option>
        </select>
      </header>
      <main ref={main} tabIndex={-1}>
        {failure && (
          <div role="alert">
            {t[failure]} {retry > 0 && retry}
            {failure === "pending" || failure === "limited" ? (
              <Button variant="unstyled" disabled={busy || !!retry} onClick={logout}>
                {t.logout}
              </Button>
            ) : !member && (
              <Button variant="unstyled" disabled={busy || !!retry} onClick={() => {
                if (failure === "changed") expected.current = null
                void refresh()
              }}>
                {t.retry}
              </Button>
            )}
          </div>
        )}
        {member === undefined ? (
          !failure && <p role="status">{t.wait}…</p>
        ) : member ? (
          <Portal
            key={member.code}
            name={name}
            timeZone={timeZone}
            language={language}
            profile={member}
            logout={logout}
            busy={busy || !!retry}
          />
        ) : (
          <>
            <div className={s.hero}>
              <h1>{t.title}</h1>
              <Deck name={name} language={language} />
              <div className={s.tools}>
                <p>{t.intro}</p>
                {actions}
                <small>{t.note}</small>
              </div>
            </div>
            <section className={s.section}>
              <h2>{t.how}</h2>
              <ol>
                {t.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </section>
            <section className={s.section}>
              <h2>{t.faq}</h2>
              <div>
                {t.questions.map(([q, a]) => (
                  <details key={q}>
                    <summary>{q}</summary>
                    <p>{a}</p>
                  </details>
                ))}
              </div>
            </section>
            <section className={s.section}>
              <h2>{t.invitation}</h2>
              {actions}
            </section>
          </>
        )}
        {mode && member === null && (
          <Auth
            key={mode}
            language={language}
            initial={mode}
            close={closeAuth}
            draft={draft}
            save={(next) => {
              invalidate()
              expected.current = next.current?.generation ?? null
              setDraft(next)
            }}
            restore={() => {
              channel.current?.postMessage("refresh")
              return refresh("verify")
            }}
          />
        )}
      </main>
    </div>
  )
}
