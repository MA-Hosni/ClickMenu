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
import Levels, { stampHeadline } from "./Levels"
import { benefits,publishedCopy,rewardLabel,formatPercent,validity } from "@/features/storefront/i18n/benefits"
import type { PublicProgram } from "@/features/loyalty/public-program"
import Deck from "./Card"
import { AccountPanel } from "./AccountPanel"
import { Wallet } from "./Wallet"
import { MemberSections } from "./Benefits"
import { formatTndPrice, formatMinorUnits } from "@/lib/money"
import { request } from "./api"
import s from "./club.module.css"

// One key per public tag. Concurrent tabs never rewrite each other's guards.
const logoutKey = "cm-club-pending-logout"
const logoutPrefix = logoutKey + ":"
const generationPattern = /^[\w-]{43}$/
type LogoutTarget = Pick<ClubSession, "generation" | "expiresAt">

function readGuards(guards: Map<string, number>) {
  try {
    const legacy = localStorage.getItem(logoutKey)
    if (legacy && generationPattern.test(legacy) && !guards.has(legacy)) guards.set(legacy, Infinity)
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(logoutPrefix)) continue
      const generation = key.slice(logoutPrefix.length)
      const expiresAt = Number(localStorage.getItem(key))
      if (generationPattern.test(generation) && expiresAt > 0) guards.set(generation, expiresAt)
    }
  } catch { /* Live notifications still protect this document. */ }
}

function resolveGuard(guards: Map<string, number>, generation: string) {
  guards.delete(generation)
  try {
    localStorage.removeItem(logoutPrefix + generation)
    if (localStorage.getItem(logoutKey) === generation) localStorage.removeItem(logoutKey)
  } catch { /* A retained marker can only keep this generation concealed. */ }
}

function Portal({
  name,
  timeZone,
  language,
  generation,
  profile,
  sync,
  logout,
  busy,
}: {
  name: string
  timeZone: string
  language: Language
  generation: string
  profile: ClubProfile
  sync: () => void
  logout: () => void
  busy: boolean
}) {
  const t = club[language]
  const upcoming = profile.progress?.upcoming
  const recovery = profile.progress?.reactivation
  const [feedback, setFeedback] = useState<"copied" | "manual" | null>(null)
  const cashier = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  // Switch the entire greeting rather than guessing where a given name ends.
  const progress = profile.progress
  const tier = progress?.presentation?.names[language] ?? (progress && [t.member,t.silver,t.gold][progress.rank])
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
        <Deck name={progress?.brand || name} timeZone={timeZone} language={language} profile={profile} tier={tier}
          finish={progress?.presentation ?? { material: progress?.rank === 2 ? "obsidian" : progress?.rank === 1 ? "silver" : "ivory" }} />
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
      {progress && <MemberSections language={language} sections={[
        { kind:"lifetime", title:t.tiers, rows:[
          {id:"rank", label:progress.archived?t.retained:t.member, value:tier},
          ...(progress.points === undefined ? [] : [{id:"points", label:benefits[language].points, value:progress.points}]),
          ...(progress.points !== undefined && recovery ? [{
            id: "reactivation",
            label: rewardLabel(language, recovery.kind, recovery.value, recovery.maximum, recovery.item?.[language]),
            value: benefits[language].reactivate(recovery.threshold - progress.points),
          }] : []),
          ...(progress.points === undefined || (!upcoming && recovery) ? [] : [upcoming
            ? {id:"milestone",label:rewardLabel(language, upcoming.kind, upcoming.value, upcoming.maximum, upcoming.item?.[language]),value:(upcoming.threshold-progress.points)+" "+benefits[language].points}
            : {id:"milestone", label:benefits[language].points, value:{en:"No further rewards to unlock right now",fr:"Aucune autre récompense à débloquer pour le moment",ar:"لا توجد مكافآت إضافية لفتحها حاليًا"}[language]}]),
          ...(progress.presentation?.benefits[language]?[{id:"benefit",label:t.tiers,value:progress.presentation.benefits[language]}]:[]),
          {id:"discount", label:t.rate, value:<bdi>{formatPercent(progress.bps,language)}</bdi>},
          {id:"earned", label:t.earned, value:<bdi>{formatTndPrice(progress.spend,language)}</bdi>},
          ...(progress.next === null ? [] : [{id:"next", label:t.nextTier, value:<bdi>{formatTndPrice(progress.next,language)}</bdi>}]),
        ]},
        { kind:"stamps", title:t.stamps, stamps:progress.stamps ?? undefined,
          rows:progress.stamps?.deficit ? [{id:"deficit",label:t.deficit,value:null}] : [] },
      ]} />}
      <Wallet className={s.section} language={language} generation={generation} />
      <section className={s.section}>
        <h2>{t.profile}</h2>
        <div>
          <dl data-club-profile="">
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
          <AccountPanel key={generation} generation={generation} language={language} sync={sync} />
          <Button className="mt-4 underline" variant="unstyled" disabled={busy} onClick={logout}>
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
  program,
}: {
  name: string
  timeZone: string
  checkSession: boolean
  program?: PublicProgram | null
}) {
  const [language, choose] = useLocale("storefront")
  const t = club[language]
  const b = publishedCopy(language,program?.points)
  const stamps = program?.stamps
  const [session, setSession] = useState<(ClubSession & { alarm: number }) | null | undefined>(checkSession ? undefined : null)
  const member = session && session.member
  const [failure, setFailure] = useState<"unavailable" | "changed" | "uncertain" | "pending" | "limited" | null>(null)
  const pending = useRef(new Map<string, number>())
  const retryTarget = useRef<LogoutTarget | null>(null)
  const [retryUntil, setRetryUntil] = useState(0)
  const [logoutUntil, setLogoutUntil] = useState(0)
  const retry = useDeadline(Math.max(retryUntil, logoutUntil))
  const [draft, setDraft] = useState<Draft>({})
  const expected = useRef<string | null>(null)
  const expireDraft = useCallback(() => {
    setDraft((previous) => ({ ...previous, current: undefined }))
  }, [setDraft])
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
  const conceal = useCallback(() => {
    invalidate()
    retryTarget.current = null
    setSession(undefined)
    setFailure("uncertain")
    closeAuth()
  }, [closeAuth, invalidate])

  const refresh = useCallback(
    async (reason: "sync" | "verify" | "confirmed" | "limited" | "conflict" = "sync") => {
      const id = ++version.current
      const started = Date.now()
      // A peer may finish and remove the marker while this read is in flight.
      const guards = pending.current
      readGuards(guards)
      const result = await request("session", undefined)
      if (id !== version.current) return
      readGuards(guards)
      if (!result.ok && result.retry) setRetryUntil(Date.now() + result.retry * 1000)
      if (!result.ok) {
        setFailure(guards.size && reason !== "confirmed" ? "uncertain" : "unavailable")
        setSession(undefined)
        closeAuth()
        return
      }
      const data = result.data
      // An active read may precede a delayed commit. An M01-B anonymous
      // response cannot attest to the status of a tagged session either.
      if (guards.size && !data.member && !result.inactive && reason !== "confirmed") {
        conceal()
        return
      }
      if (!data.member) {
        if (expected.current && guards.has(expected.current)) expected.current = null
        if (result.inactive && guards.has(result.inactive)) resolveGuard(guards, result.inactive)
        setFailure(null)
        setSession(null)
        return false
      }
      // Only the server clock can retire other sessions' absolute deadlines.
      for (const [generation, expiresAt] of guards) {
        if (generation !== data.generation && expiresAt <= data.serverTime) resolveGuard(guards, generation)
      }
      if (reason === "conflict" || (expected.current && data.generation !== expected.current)) {
        setSession(undefined)
        setFailure("changed")
        closeAuth()
        return
      }
      if (guards.size && (!data.generation || guards.has(data.generation))) {
        conceal()
        if (data.generation) {
          retryTarget.current = { generation: data.generation, expiresAt: data.expiresAt }
          setFailure(reason === "limited" ? "limited" : "pending")
        }
        return
      }
      expected.current = data.generation
      retryTarget.current = null
      setLogoutUntil(0)
      setRetryUntil(0)
      setFailure(null)
      setDraft({})
      setSession({ ...data, alarm: started + (data.expiresAt - data.serverTime) })
      closeAuth()
      if (reason === "verify") {
        main.current?.focus()
        window.scrollTo(0, 0)
      }
      return true
    },
    [closeAuth, conceal,setDraft]
  )
  const sync = useCallback(() => {
    setSession((current) => (current === null ? null : undefined))
    void refresh()
  }, [refresh])
  useDeadline(session?.alarm ?? 0, sync)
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
        else if (typeof data?.logout === "string" && generationPattern.test(data.logout)) {
          pending.current.set(data.logout, data.expiresAt || Infinity)
          conceal()
        }
      }
    }
    function storage(event: StorageEvent) {
      if (channel.current || !event.key) return
      const generation = event.key === logoutKey ? event.newValue
        : event.key.startsWith(logoutPrefix) ? event.key.slice(logoutPrefix.length) : null
      if (!generation || !generationPattern.test(generation)) return
      if (!event.newValue) return sync()
      pending.current.set(generation, Number(event.newValue) || Infinity)
      conceal()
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
    const target = session ?? retryTarget.current
    if (!target || busy || retry) return
    setBusy(true)
    const { generation, expiresAt } = target
    pending.current.set(generation, expiresAt)
    conceal()
    setFailure(null)
    try {
      localStorage.setItem(logoutPrefix + generation, String(expiresAt))
    } catch { /* Keep the guard in this page and notify live peers. */ }
    channel.current?.postMessage({ logout: generation, expiresAt })
    const result = await request("logout", { generation })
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
        {b.login}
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
            generation={session.generation}
            profile={member}
            sync={sync}
            logout={logout}
            busy={busy || !!retry}
          />
        ) : (
          <div className={s.landing}>
            <div className={s.hero}>
              <h1>{program ? b.headline : t.title}</h1>
              <Deck name={program?.brand || name} language={language}
              finish={program?.levels[0]?.presentation??undefined}
              stack={program?.levels.slice(1).filter((_,i,rest)=>i===0||i===rest.length-1).reverse().map(v=>v.presentation??{material:v.rank===1?"silver":"obsidian"})} />
              <div className={s.tools}>
                <p>{program ? b.intro : t.intro}</p>
                {actions}
                {program && <small>{b.bonus}</small>}
                <small>{b.code}</small>
              </div>
            </div>
            {program && <Levels program={program} name={program.brand || name} language={language} />}
            <section className={s.section}>
              <h2>{t.faq}</h2>
              <div>
                {program && (
                  <>
                    {b.faq.map(([q, a]) => (
                      <details key={q}>
                        <summary>{q}</summary>
                        <p>{a}</p>
                      </details>
                    ))}
                    {!!b.steps.length&&<details>
                      <summary>{b.question}</summary>
                      <p>{b.answer}</p>
                      {b.steps.map(s=><p key={s.threshold}>{s.threshold} · {s.details}</p>)}
                    </details>}
                    {stamps && (
                      <>
                        <details>
                          <summary>{b.stampQuestion}</summary>
                          <p>{b.rule(stamps.minimum===1?"":formatMinorUnits(stamps.minimum, language), stamps.daily)}</p>
                        </details>
                        <details id="stamp-terms">
                          <summary>{b.prizeQuestion}</summary>
                          {stamps.kind && <p>{stampHeadline(stamps, language)}</p>}
                          <p>{b.frozen}</p>
                          {stamps.maximum > 0 && (
                            <p>
                              {b.cap} · <bdi>{formatTndPrice(stamps.maximum, language)}</bdi>{" "}
                              {stamps.names?.[language]}
                            </p>
                          )}
                          {stamps.redemption > 0 && (
                            <p>
                              {b.min} · <bdi>{formatTndPrice(stamps.redemption, language)}</bdi>
                            </p>
                          )}
                          {stamps.kind &&
                            ["dish", "category", "choice"].includes(stamps.kind) &&
                            !stamps.extras && <p>{b.excludes}</p>}
                          {stamps.days && (
                            <p>
                              {validity(stamps.days,language)}
                            </p>
                          )}
                        </details>
                      </>
                    )}
                    <details>
                      <summary>{b.tierQuestion}</summary>
                      <p>{b.lead}</p>
                    </details>
                  </>
                )}
                {t.questions.map(([q, a]) => (
                  <details key={q}>
                    <summary>{q}</summary>
                    <p>{a}</p>
                  </details>
                ))}
              </div>
            </section>
            <section className={s.closing}>
              <h2>{program ? b.closing : t.invitation}</h2>
              {program && <p>{b.invitation}</p>}
              {actions}
            </section>
          </div>
        )}
        {mode && member === null && (
          <Auth bonus={program?.points?.welcome?b.bonus:undefined}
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
