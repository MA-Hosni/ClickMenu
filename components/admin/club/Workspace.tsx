"use client"
import { Award, Gift, LayoutDashboard, Megaphone, Settings2, Users } from "lucide-react"
import { profileKey } from "@/features/admin/club/profile-read"
import { directoryKey } from "@/features/admin/club/directory-read"
import { useCallback, useSyncExternalStore, useEffect, useEffectEvent, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { validateProgram } from "@/features/loyalty/program"
import { useAdmin } from "@/features/admin/AdminProvider"
import { dictionary, type Word } from "@/features/admin/i18n/administration"
import { createDineInIdempotencyKey } from "@/features/storefront/dine-in-order"
import { clubBodyLimit } from "@/features/admin/club/terms"
import { followsLink, leavesEditor } from "@/features/admin/club/navigation"
import type { ClubData } from "@/features/admin/club/read"
import type { Query } from "./view"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import {occasionText} from "@/features/admin/i18n/occasions"
import {programText} from "@/features/admin/i18n/program"
import { rewardText } from "@/features/admin/i18n/reward-library"
import { Issuance } from "./rewards/History"
import ClubSettings from "./ClubSettings"
import Campaigns from "./Campaigns"
import { Correction } from "./occasions/Correction"
import Overview from "./Overview"
import { useAdminReads } from "../layout/AdminReads"
import { Editors } from "./Editors"
import { History, HistoryLoading } from "./Customers"
import { Directory } from "./customers/Directory"
import { Profile } from "./customers/Profile"
import s from "./workspace.module.css"

const areas = ["overview", "customers", "loyalty", "rewards", "campaigns", "settings"] as const
type Area = (typeof areas)[number]
const icons = {
  overview: LayoutDashboard,
  customers: Users,
  loyalty: Award,
  rewards: Gift,
  campaigns: Megaphone,
  settings: Settings2,
}

function currentSection() {
  if (typeof window === "undefined") return "settings"
  const key = new URLSearchParams(window.location.search).get("section")
  return areas.find((k) => k === key) ?? "settings"
}

function sectionPosition(): number | undefined {
  // Prefer the browser's index across reloads, with a section counter for older browsers.
  const navigation = (window as Window & { navigation?: { currentEntry?: { index: number } } })
    .navigation
  const index = navigation?.currentEntry?.index ?? window.history.state?.clubPosition
  return Number.isSafeInteger(index) && index >= 0 ? index : undefined
}

// Fragment entries share the originating view. Only numeric positions go into history.
function markEntry(index: number, view: number) {
  history.replaceState({ ...history.state, clubPosition: index, clubView: view }, "", location.href)
}

function programKey(){
  const p=typeof location==="undefined"?null:new URLSearchParams(location.search).get("program")
  return p==="points"||p==="levels"?p:"stamps"
}
function recordSection(section: Area, index: number,program:unknown) {
  const url = new URL(window.location.href)
  url.hash = ""
  url.searchParams.set("section", section)
  if(section==="loyalty")url.searchParams.set("program",String(program??"stamps"))
  else url.searchParams.delete("program")
  window.history.pushState({ clubPosition: index }, "", url)
}
export default function Workspace() {
  const { user, loading } = useAdmin()
  return user && !loading ? <ClubAdmin /> : null
}
function ClubAdmin() {
  const router = useRouter()
  const { uiLanguage, t, saved, reload, dirty: catalogDirty } = useAdmin()
  const w = useMemo(() => dictionary(uiLanguage), [uiLanguage])
  const { reports, directory, profiles: activity, expired, expire } = useAdminReads()
  const profiles = useRef(new Map<number, Query>())
  const returnAward = useRef<string | undefined>(undefined)
  const returnTo = useRef<{id:string;scroll:number} | undefined>(undefined)
  const request = useRef<AbortController|null>(null)
  const [query, setQuery] = useState<Query>(() => {
    const section = currentSection()
    return section === "customers" ? directory.current() : { section, program: programKey() }
  })
  const [searchDraft, setSearchDraft] = useState(query.q ?? "")
  const customers = query.section === "customers"
  const key = customers && !expired ? directoryKey(query) : ""
  const paged = !!query.cursor || Number(query.page) > 0
  const subscribe = useCallback((notify:()=>void) => {
    if (!key) return () => {}
    const restart = () => setQuery(q => q.section === "customers"
      ? { ...q, page: undefined, cursor: undefined, previous: undefined } : q)
    return directory.subscribe(key, notify, paged ? restart : undefined)
  }, [key, directory, paged])
  const snapshot = useSyncExternalStore(subscribe,()=>key ? directory.get(key) : undefined,()=>undefined)
  const directoryData = snapshot?.data
  const [editor, setData] = useState<ClubData>()
  const pageKey = expired ? "" : profileKey(query)
  const subscribePage = useCallback((notify:()=>void) =>
    pageKey ? activity.subscribe(pageKey, notify) : () => {}, [activity,pageKey])
  const pageRead = useSyncExternalStore(subscribePage, () => pageKey ? activity.get(pageKey) : undefined, () => undefined)
  const identity = useSyncExternalStore(subscribePage, () =>
    pageKey && query.member ? activity.identity(query.member) : undefined, () => undefined)
  const data = pageKey ? pageRead?.data : editor
  useEffect(() => directory.onReset(() => {
    setSearchDraft("")
    returnTo.current = undefined
    profiles.current.clear()
    setQuery(previous => previous.section === "customers" ? {section:"customers"} : previous)
  }), [directory])
  const [message, setMessage] = useState<Word>()
  const [busy, setBusy] = useState(false)
  const dirty = useRef(new Set<HTMLFormElement>())
  const [unconfirmed, setUnconfirmed] = useState<{ key: string; body: string }>()
  const [discard,setDiscard] = useState<{leave:()=>void}>()
  const [review,setReview] = useState<{body:string; summary:string}>()
  const position = useRef({ index: 0, view: 0, href: "" })
  const [refreshRevision, setRefreshRevision] = useState<string>()
  const refreshController = useRef<AbortController | null>(null)
  useEffect(() => () => refreshController.current?.abort(), [])
  const pending = useRef(false)
  const unresolvedRef = useRef(false)
  const area = query.member ? "customers" : query.section === "history" ? "rewards" : query.section
  const [creating,setCreating]=useState(false)
  const [changed,setChanged]=useState(false)
  const page = Number(query.page ?? 0)
  const selected = areas.find((k) => k === area) ?? "settings"
  const occasion = query.section==="birthday"||query.section==="gift"||query.section==="rewards"||query.section==="campaigns"
  const label=occasionText(uiLanguage)
  function go(q: Query, force = false, restoring = false) {
    if (!force) {
      if (pending.current || unresolvedRef.current || unconfirmed) return false
      if(changed&&(!restoring||occasion)){
        const delta=(sectionPosition() ?? position.current.index)-position.current.index
        setDiscard({leave:()=>{
          if(restoring&&delta){setDiscard(undefined);setChanged(false);window.history.go(delta)}
          else go(q,true)
        }})
        return false
      }
      if ((changed||dirty.current.size) && !window.confirm(w("discard"))) return false
    }
    // Only public section names enter history. Member details and search stay in memory.
    const target = q.member ? "customers" : areas.find((k) => k === q.section)
    const inspecting = q.redemption && query.section === "history"
    if (!restoring && target && (inspecting || target !== selected || (!!q.member !== !!query.member) || (target==="loyalty" && (q.program??"stamps")!==(query.program??"stamps")))) {
      const index = position.current.index + 1
      for(const key of profiles.current.keys()) if(key >= index) profiles.current.delete(key)
      recordSection(target, index, q.program)
      position.current = { index, view: index, href: location.href }
    }
    if(q.member) {
      if(query.section==="customers") returnTo.current = {id:q.member,scroll:window.scrollY}
    } else if(!query.member || target!=="customers") returnTo.current = undefined
    request.current?.abort()
    setReview(undefined)
    setDiscard(undefined)
    setChanged(false)
    setRefreshRevision(undefined)
    setCreating(false)
    dirty.current.clear()
    setUnconfirmed(undefined)
    setData(undefined)
    setMessage(undefined)
    if (q.section === "customers") {
      // Returning from a profile restores the submitted search, never a pending edit.
      if (query.section !== "customers") setSearchDraft(q.q ?? "")
      if (q !== directory.current()) directory.apply({...q,section:"customers"})
    } else setSearchDraft("")
    returnAward.current = q.section === "history" && q.member === query.member ? query.redemption : undefined
    const nextQuery = restoring ? q : { ...q }
    if (q.member && !restoring) {
      profiles.current.set(position.current.view, nextQuery)
      if (profiles.current.size > 64) profiles.current.delete(profiles.current.keys().next().value!)
    }
    setQuery(nextQuery)
    return true
  }
  const restore = useEffectEvent(() => {
    if (location.pathname !== "/admin/club") return
    const section = currentSection()
    const previous = position.current
    const href = location.href
    const destination = sectionPosition()
    // Native anchor navigation creates an unmarked entry. Stamp it once so even
    // a multi-entry traversal back to it can recover the exact view and distance.
    if (history.state?.clubPosition == null && href !== previous.href &&
        href.split("#")[0] === previous.href.split("#")[0]) {
      const index = destination ?? previous.index + 1
      markEntry(index, previous.view)
      position.current = { index, view: previous.view, href }
      return
    }
    const view = history.state?.clubView ?? destination
    const next = section==="customers" ? profiles.current.get(view)??directory.current() : {section,program:programKey()}
    if ((section !== selected || (section==="customers" && view!==previous.view) || (section==="loyalty"&&programKey()!==(query.program??"stamps"))) && !go(next, false, true)) {
      // popstate already moved the browser. Undo that traversal without truncating Forward.
      const delta = previous.index - (destination ?? previous.index)
      if (delta) window.history.go(delta)
      return
    }
    const index = destination ?? previous.index
    position.current = { index, view: view ?? index, href }
  })
  useEffect(() => {
    const index = sectionPosition() ?? 0
    position.current = { index, view: history.state?.clubView ?? index, href: location.href }
    if (history.state?.clubPosition == null) markEntry(index, index)
    const pop = () => restore()
    // WebKit blurs the focus-only skip link on mouse down, hiding it before
    // mouse up. Keep it visible for the click and its native anchor action.
    const skip = document.querySelector<HTMLAnchorElement>('a[href="#admin-content"]')
    const keepFocus = (event: MouseEvent) => {
      if (event.button === 0 && document.activeElement === skip) event.preventDefault()
    }
    skip?.addEventListener("mousedown", keepFocus)
    window.addEventListener("popstate", pop)
    return () => {
      window.removeEventListener("popstate", pop)
      skip?.removeEventListener("mousedown", keepFocus)
    }
  }, [])
  useEffect(() => {
    if (expired || pageKey || query.section === "overview" || query.section === "customers") return
    const controller = new AbortController()
    request.current=controller
    let timer: ReturnType<typeof setTimeout>
    fetch("/api/admin/club", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...query, previous: undefined, action: "read" }),
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
      cache: "no-store",
    })
      .then(async (r) => {
        if(controller.signal.aborted) return
        if (r.status === 401 || r.status === 403) {
          expire(true)
          return
        }
        if (!r.ok) throw Error()
        const value: ClubData = await r.json()
        if (controller.signal.aborted) return
        if (value.expiresAt <= Date.now()) {
          expire(true)
          return
        }
        setData(value)
        timer = setTimeout(() => expire(true), Math.max(0, value.expiresAt - Date.now()))
      })
      .catch(() => {
        if (!controller.signal.aborted) setMessage("error")
      })
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [query, expire, expired, pageKey])
  useEffect(()=>{
    if(!data && !directoryData) return
    if(query.member){
      const target = query.redemption
        ? document.querySelector<HTMLElement>("[data-matched-visit]")
        : returnAward.current
          ? document.querySelector<HTMLElement>(`[data-redemption="${CSS.escape(returnAward.current)}"]`)
          : null
      if (target) {
        target.focus({preventScroll:true})
        target.scrollIntoView({block:"center",behavior:"instant"})
        return
      }
      const heading=document.querySelector<HTMLElement>("[data-profile]")
      if (heading?.closest("fieldset")?.contains(document.activeElement)) return
      heading?.focus({preventScroll:true})
      heading?.closest("fieldset")?.scrollIntoView({block:"start",behavior:"instant"})
    } else if (directoryData && returnTo.current) {
      const { id, scroll } = returnTo.current
      returnTo.current = undefined
      const index = directoryData.people.findIndex(person => person.id === id)
      const target = document.querySelectorAll<HTMLElement>("[data-customer]")[index] ?? document.querySelector<HTMLElement>("[name=q]")
      target?.focus({preventScroll:true})
      window.scrollTo({top:scroll,behavior:"instant"})
      document.activeElement?.closest("tr")?.scrollIntoView({block:"nearest",behavior:"instant"})
    }
  },[data,directoryData,query])
  useEffect(() => {
    function leave(e: BeforeUnloadEvent) {
      if (pending.current || unresolvedRef.current || unconfirmed || changed || dirty.current.size) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    function click(e: MouseEvent) {
      const link = e.target instanceof Element ? e.target.closest("a[href]") : null
      if (!(link instanceof HTMLAnchorElement)) return
      // The active admin sidebar Link cancels its own navigation.
      if (link.matches('#admin-nav a[aria-current="page"]')) return
      if (!URL.canParse(link.href)) return
      const destination = new URL(link.href)
      const download = link.hasAttribute("download")
      // Firefox can clear state without popstate when following the exact same
      // anchor again. Repeat the focus and scroll without replacing that entry.
      if (destination.href === location.href && destination.hash === "#admin-content" &&
          followsLink(e, link.target, download)) {
        const main = document.getElementById("admin-content")
        if (main) {
          e.preventDefault()
          main.focus({ preventScroll: true })
          main.scrollIntoView()
          return
        }
      }
      if (!leavesEditor(e, destination, new URL(location.href), link.target, download)) return
      if(changed && occasion && !pending.current && !unconfirmed && !unresolvedRef.current){
        e.preventDefault()
        e.stopPropagation()
        setDiscard(existing => existing ?? {leave: () => {
          if (pending.current || unresolvedRef.current) return
          setDiscard(undefined)
          setChanged(false)
          dirty.current.clear()
          if (destination.origin === location.origin && destination.pathname !== location.pathname)
            router.push(destination.href)
          else requestAnimationFrame(() => location.assign(destination.href))
        }})
        return
      }
      if (
        pending.current ||
        unresolvedRef.current ||
        unconfirmed ||
        ((changed||dirty.current.size) && !window.confirm(w("discard")))
      ) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener("beforeunload", leave)
    document.addEventListener("click", click, true)
    return () => {
      window.removeEventListener("beforeunload", leave)
      document.removeEventListener("click", click, true)
    }
  }, [w, unconfirmed,changed,occasion,router])
  async function save(input: Record<string, unknown>, summary?: string) {
    if(changed&&query.section==="rewards"&&input.action!=="birthday"){
      setDiscard({leave:()=>{setDiscard(undefined);void saveConfirmed(input,summary)}})
      return
    }
    return saveConfirmed(input,summary)
  }
  async function saveConfirmed(input:Record<string,unknown>,summary?:string){
    const consequential = input.action === "availability" || (input.action === "reward" && !!input.definition)
    if (
      !data ||
      pending.current ||
      unconfirmed || refreshRevision ||
      (input.action === "availability" && dirty.current.size && !window.confirm(w("discard"))) ||
      (!consequential && !["birthday","override","correct","gift"].includes(String(input.action)) && input.action !== "tiers" && input.action !== "stamps" && input.action !== "points" && input.action !== "reward" && !window.confirm([summary, w("confirm")].filter(Boolean).join("\n")))
    )
      return
    // Replacement is the only command on a cached tab. Recheck after the
    // blocking confirmation and require a new deliberate submit on refresh.
    if (pageKey && (!activity.fresh(pageKey) || activity.get(pageKey).data !== data)) {
      activity.refresh(pageKey)
      setMessage("stale")
      return
    }
    const body = JSON.stringify({
      ...input,
      member: query.member,
      memberRevision: query.member ? data.people[0].revision : undefined,
      revision: data.config.revision,
      catalog: saved.revision,
      confirm: true,
    })
    if (new TextEncoder().encode(body).length > clubBodyLimit(input.action)) {
      setMessage("oversized")
      return
    }
    if (consequential && summary) {
      setReview({body,summary})
      return
    }
    await send({ body, key: createDineInIdempotencyKey() })
  }
  async function refreshCreated(revision: string, controller: AbortController) {
    // A receipt is final. Retry only this read, never a new creation command.
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)])
    try {
      const response = await fetch("/api/admin/club", {
        method:"POST", headers:{"content-type":"application/json"}, cache:"no-store",
        body:JSON.stringify({action:"read",section:"loyalty"}), signal
      })
      signal.throwIfAborted()
      if(response.status===401||response.status===403) return expire(true)
      if(!response.ok) throw Error()
      const fresh: ClubData = await response.json()
      signal.throwIfAborted()
      if(typeof fresh.config?.revision !== "string" || !validateProgram(fresh.program!) ||
        !Array.isArray(fresh.offers) || !fresh.offers.every(o=>typeof o?.id==="string" && Number.isInteger(o.days)) ||
        !Array.isArray(fresh.tiers) || !Number.isFinite(fresh.expiresAt)) throw Error()
      if(fresh.expiresAt <= Date.now()) return expire(true)
      if(BigInt(fresh.config.revision)<BigInt(revision)) throw Error()
      if(fresh.config.revision !== revision) {
        setMessage("stale")
        return
      }
      setData(previous => previous && {...previous, offers:fresh.offers, config:{...previous.config,revision}})
      setRefreshRevision(undefined)
      setMessage("saved")
    } catch {
      if(!controller.signal.aborted) setRefreshRevision(revision)
    }
  }
  async function retryRefresh(revision:string) {
    if(pending.current) return
    pending.current = true
    setBusy(true)
    const controller = new AbortController()
    refreshController.current = controller
    try {
      await refreshCreated(revision,controller)
    } finally {
      pending.current=false
      setBusy(false)
    }
  }
  async function send(command: { body: string; key: string }) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setMessage(undefined)
    const controller = new AbortController()
    refreshController.current = controller
    try {
      const r = await fetch("/api/admin/club", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": command.key },
        signal: AbortSignal.timeout(20000),
        body: command.body,
      })
      if (r.status === 401 || r.status === 403) {
        expire(true)
        return
      }
      if (!r.ok) {
        if (r.status >= 500 || r.status === 408 || (unconfirmed && r.status === 429)) throw Error()
        setUnconfirmed(undefined)
        if (r.status === 409) {
          if (query.member) {
            activity.invalidate(query.member)
            directory.invalidate()
            reports.invalidate()
          }
          setMessage("stale")
        }
        else if (r.status === 413) setMessage("oversized")
        else setMessage(r.status === 400 ? "invalid" : "error")
        return
      }
      activity.invalidate(query.member)
      directory.invalidate()
      reports.invalidate()
      if(creating && JSON.parse(command.body).action==="reward"){
        const receipt = await r.json()
        if(controller.signal.aborted) return
        if(!/^\d+$/.test(String(receipt?.revision))) throw Error()
        dirty.current.clear()
        setCreating(false)
        setUnconfirmed(undefined)
        const revision = String(receipt.revision)
        setRefreshRevision(revision)
        document.getElementById("admin-content")?.scrollIntoView({block:"start"})
        await refreshCreated(revision,controller)
        return
      }
      const action=JSON.parse(command.body).action
      if(action==="gift"){
        const result=await r.json()
        if(result.resourceId!==query.member||!/^\d+$/.test(result.revision))throw Error()
        go({...query,receipt:result.revision},true)
      }else go(action==="correct"?{section:"birthday",member:query.member}:action==="replace"?{...query,page:undefined}:query,true)
      if(area==="rewards"||area==="loyalty")document.getElementById("admin-content")?.scrollIntoView({block:"start"})
      setMessage("saved")
    } catch {
      activity.invalidate(query.member)
      reports.invalidate()
      directory.invalidate()
      // The transaction may have committed. Only replay its original bytes and key.
      setUnconfirmed(command)
      setMessage("error")
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  if (expired)
    return (
      <div role="alert">
        {w("expiredSession")} {query.section==="gift"&&w("giftRecovery")} <Button onClick={() => location.reload()}>{w("retry")}</Button>
      </div>
    )
  function navigate(n: number) {
    if (query.section !== "customers") return go({ ...query, page: String(page + n) })
    const previous = query.previous ?? []
    if(n < 0 && !previous.length) return go({...query,page:undefined,cursor:undefined,previous:undefined})
    return go({
      ...query,
      page: String(page + n),
      cursor: n === 1 ? (directoryData?.next ?? undefined) : previous.at(-1),
      previous: n === 1 ? [...previous, query.cursor].slice(-32) : previous.slice(0, -1),
    })
  }
  function switchEditor(leave:()=>void) {
    if(pending.current||unconfirmed)return
    const reward = [...dirty.current].find((form) => form.dataset.edit === "reward")
    if (!reward) return leave()
    setDiscard({leave:()=>{dirty.current.delete(reward);setDiscard(undefined);leave()}})
  }
  const view = { query, go, save, switchEditor,creating,setCreating,refreshRequired:!!refreshRevision,changed,setChanged,expire:()=>expire(true) }
  const list =
    query.section === "visits"
      ? data?.detail?.visits
      : query.section === "mail"
        ? data?.detail?.mail
        : query.section === "history"
          ? data?.grants
          : query.section === "customers"
            ? directoryData?.people
            : undefined
  const next = customers ? directoryData?.next : data?.next
  return (
    <section className="w-full min-w-0">
      {discard && <Dialog open onOpenChange={open=>{if(!open)setDiscard(undefined)}}>
        <DialogContent dir={uiLanguage==="ar"?"rtl":"ltr"} className="max-w-[min(28rem,calc(100%-2rem))] gap-5 p-6" showCloseButton={false}>
          <DialogTitle>{w("discard")}</DialogTitle>
          <DialogDescription>{changed&&occasion?label("leave"):changed&&!creating?programText(uiLanguage)("leave"):rewardText(uiLanguage)("leave")}</DialogDescription>
          <DialogFooter><Button variant="outline" onClick={()=>setDiscard(undefined)}>{rewardText(uiLanguage)("cancel")}</Button>
          <Button onClick={discard.leave}>{rewardText(uiLanguage)("discard")}</Button></DialogFooter>
        </DialogContent>
      </Dialog>}
      {review && <Dialog open onOpenChange={(open)=>{if(!open)setReview(undefined)}}>
        <DialogContent dir={uiLanguage==="ar"?"rtl":"ltr"} className="max-w-[min(30rem,calc(100%-2rem))] gap-5 p-6" showCloseButton={false}>
          <DialogTitle>{review.summary.split("\n")[0]}</DialogTitle>
          <DialogDescription className="whitespace-pre-line leading-relaxed">{review.summary.split("\n").slice(1).join("\n\n")}</DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={()=>setReview(undefined)}>{rewardText(uiLanguage)("cancel")}</Button>
            <Button onClick={()=>{
              setReview(undefined)
              void send({body:review.body,key:createDineInIdempotencyKey()})
            }}>{review.summary.split("\n")[0]}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>}
      <div className={s.work}>
        <div className={s.heading}>
          <h1>{t.club.title}</h1>
          <p>{w(`${selected}Intro`)}</p>
        </div>
        <nav className={s.sections} aria-label={t.club.title}>
          {areas.map((k) => {
            const Icon = icons[k]
            return (
              <Button
                key={k}
                variant="unstyled"
                aria-current={selected === k ? "page" : undefined}
                onClick={() => {
                  const reset = k === "customers" && query.section === "customers"
                  if (go(k === "customers" && !reset ? directory.current() : { section: k }) && reset)
                    setSearchDraft("")
                }}
              >
                <Icon size={17} aria-hidden />
                {w(k)}
              </Button>
            )
          })}
        </nav>
        {area === "overview" ? (
          <Overview language={uiLanguage} reports={reports} open={(section) => go({ section })} />
        ) : area === "campaigns" && data ? (
          <Campaigns
            invalidateReports={()=>{ reports.invalidate(); directory.invalidate(); activity.invalidate() }}
            data={data}
            view={{...view,data}}
            pendingRef={pending}
            unresolvedRef={unresolvedRef}
            expire={() => expire(true)}
          />
        ) : (
          <>
            {refreshRevision && !message && (
              <div role="status" className={s.notice} style={{position:"static"}}>
                {programText(uiLanguage)(busy?"refreshing":"refreshFailed")}{" "}
                <Button variant="outline" disabled={busy} onClick={()=>void retryRefresh(refreshRevision)}>
                  {programText(uiLanguage)("refresh")}
                </Button>
              </div>
            )}
            {message && (
              <div role="status" className={s.notice} style={(area==="rewards"||area==="loyalty")&&message==="saved"?{position:"static"}:undefined}>
                {w(message)} {unconfirmed&&query.section==="gift"&&label("check")} {message === "stale" && catalogDirty && w("catalog")}{" "}
                {unconfirmed ? (
                  <Button variant="unstyled" disabled={busy} onClick={() => void send(unconfirmed)}>
                    {w("replay")}
                  </Button>
                ) : (
                  message !== "saved" && (
                    <Button
                      variant="unstyled"
                      onClick={() => {
                        if (pageKey && message === "stale") {
                          activity.refresh(pageKey)
                          setMessage(undefined)
                          return
                        }
                        if (go(query) && message === "stale" && !catalogDirty) void reload()
                      }}
                    >
                      {w("retry")}
                    </Button>
                  )
                )}
              </div>
            )}
            {pageRead?.failed && <div role="alert" className={s.notice}>
              {w("error")} <Button disabled={!!pageRead.retry} onClick={()=>activity.refresh(pageKey)}>{w("retry")}</Button>
            </div>}
            {!data && !customers && !message && !pageRead?.failed && (
              <p role="status" className={query.member ? "sr-only" : undefined}>{w("loading")}</p>
            )}
            {(data || customers || query.member) && (
              <fieldset
                className="scroll-mt-24"
                disabled={busy || !!unconfirmed}
                onSubmitCapture={(e) => {
                  if ([...dirty.current].some((f) => f !== e.target) && !window.confirm(w("discard"))) {
                    e.preventDefault()
                    e.stopPropagation()
                  }
                }}
                onChange={(e) => {
                  const form = (e.target as Element).closest<HTMLFormElement>("[data-edit]")
                  if (form && form.dataset.edit!=="program") dirty.current.add(form)
                }}
              >
                {customers && <Directory text={searchDraft} setText={setSearchDraft}
                  failed={!!snapshot?.failed} cooling={!!snapshot?.retry} retry={()=>directory.refresh(key)}
                  refreshing={!!directoryData&&!!snapshot?.pending} data={directoryData} query={query} go={go} />}
                {query.member && <Profile key={query.member} identity={identity} loading={!data && !message && !pageRead?.failed} back={()=>go(directory.current())} returnToRewards={() => {
                  const { view, index } = position.current
                  window.history.go(view - 1 - index)
                }} data={data} {...view} />}
                {query.member && query.section === "history" &&
                  <History key={pageKey} data={data} loading={!data && !pageRead?.failed} {...view} />}
                {pageKey && !data && !pageRead?.failed && (query.section === "mail" || query.section === "visits") &&
                  <section><h3>{w(query.section)}</h3><HistoryLoading /></section>}
                {query.section === "birthday" && query.correcting === true ? (
                  <Correction key={"correct-" + query.member} view={data ? { ...view, data } : undefined} />
                ) : data && <>
                {query.section === "history" && !query.member && <Issuance data={data} {...view} />}
                <Editors data={data} {...view} />
                </>}
                {list && (page > 0 || list.length > 20 || next) && (
                  <div className={s.actions}>
                    {list.length > 0 ? (
                      <span dir="ltr" role="status">{page * 20 + 1}–{page * 20 + Math.min(list.length,20)}</span>
                    ) : (
                      <span role="status">{w("emptyPage")}</span>
                    )}
                    {[-1, 1].map((n) => (
                      <Button
                        key={n}
                        variant="outline"
                        disabled={n < 0 ? !page : !list.length || (list.length <= 20 && !next)}
                        onClick={() => navigate(n)}
                      >
                        {w(n < 0 ? "previous" : "next")}
                      </Button>
                    ))}
                  </div>
                )}
              </fieldset>
            )}
          </>
        )}
      </div>
      {area === "settings" && <ClubSettings />}
    </section>
  )
}
