"use client"
import { useEffect, useMemo, useRef, useState } from "react"
import { useAdmin } from "@/features/admin/AdminProvider"
import { dictionary, type Word } from "@/features/admin/i18n/administration"
import { createDineInIdempotencyKey } from "@/features/storefront/dine-in-order"
import { clubBodyLimit } from "@/features/admin/club/terms"
import type { ClubData } from "@/features/admin/club/read"
import type { Query } from "./view"
import { Button } from "@/components/ui/button"
import ClubSettings from "./ClubSettings"
import Campaigns from "./Campaigns"
import { Editors } from "./Editors"
import { Directory, Profile, History } from "./Customers"
import s from "./workspace.module.css"

const areas: Word[] = ["overview", "customers", "loyalty", "rewards", "campaigns", "settings"]
export default function Workspace() {
  const { user, loading } = useAdmin()
  return user && !loading ? <ClubAdmin /> : null
}
function ClubAdmin() {
  const { uiLanguage, t, saved, reload, dirty: catalogDirty } = useAdmin()
  const w = useMemo(() => dictionary(uiLanguage), [uiLanguage])
  const directory = useRef<Query>({ section: "customers" })
  const [query, setQuery] = useState<Query>({ section: "settings" })
  const [data, setData] = useState<ClubData>()
  const [message, setMessage] = useState<Word>()
  const [busy, setBusy] = useState(false)
  const dirty = useRef(new Set<HTMLFormElement>())
  const [unconfirmed, setUnconfirmed] = useState<{ key: string; body: string }>()
  const pending = useRef(false)
  const unresolvedRef = useRef(false)
  const [expired, expire] = useState(false)
  const area = query.member ? "customers" : query.section === "history" ? "rewards" : query.section
  const page = Number(query.page ?? 0)
  function go(q: Query, force = false) {
    if (!force) {
      if (pending.current || unresolvedRef.current || unconfirmed) return false
      if (dirty.current.size && !window.confirm(w("discard"))) return false
    }
    dirty.current.clear()
    setUnconfirmed(undefined)
    setData(undefined)
    setMessage(undefined)
    if (q.section === "customers") directory.current = q
    setQuery({ ...q })
    return true
  }
  useEffect(() => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    fetch("/api/admin/club", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...query, previous: undefined, action: "read" }),
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
      cache: "no-store",
    })
      .then(async (r) => {
        if (r.status === 401) {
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
  }, [query])
  useEffect(() => {
    function leave(e: BeforeUnloadEvent) {
      if (pending.current || unresolvedRef.current || unconfirmed || dirty.current.size) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    function click(e: MouseEvent) {
      if (!(e.target instanceof Element) || !e.target.closest("a[href]")) return
      if (pending.current || unresolvedRef.current || unconfirmed || (dirty.current.size && !window.confirm(w("discard")))) {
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
  }, [w, unconfirmed])
  async function save(input: Record<string, unknown>, summary?: string) {
    if (
      !data ||
      pending.current ||
      unconfirmed ||
      (input.action === "availability" && dirty.current.size && !window.confirm(w("discard"))) ||
      !window.confirm([summary, w("confirm")].filter(Boolean).join("\n"))
    )
      return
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
    await send({ body, key: createDineInIdempotencyKey() })
  }
  async function send(command: { body: string; key: string }) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setMessage(undefined)
    try {
      const r = await fetch("/api/admin/club", {
        method: "POST",
        headers: { "content-type": "application/json", "idempotency-key": command.key },
        signal: AbortSignal.timeout(20000),
        body: command.body,
      })
      if (r.status === 401) {
        expire(true)
        return
      }
      if (!r.ok) {
        if (r.status >= 500 || r.status === 408 || (unconfirmed && r.status === 429))
          throw Error()
        setUnconfirmed(undefined)
        if (r.status === 409) setMessage("stale")
        else if (r.status === 413) setMessage("oversized")
        else setMessage(r.status === 400 ? "invalid" : "error")
        return
      }
      go(query, true)
      setMessage("saved")
    } catch {
      // The transaction may have committed. Only replay its original bytes and key.
      setUnconfirmed(command)
      setMessage("error")
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  if (expired) return <Button onClick={() => location.reload()}>{w("retry")}</Button>
  const links = (keys: Word[], member?: string) => (
    <nav className={s.links}>
      {keys.map((k) => (
        <Button
          variant="unstyled"
          key={k}
          aria-current={(member ? query.section : area) === k ? "page" : undefined}
          onClick={() =>
            go(k === "customers" && query.member ? directory.current : { section: k, member })
          }
        >
          {w(k)}
        </Button>
      ))}
    </nav>
  )
  function navigate(n: number) {
    if (query.section !== "customers") return go({ ...query, page: String(page + n) })
    const previous = query.previous ?? []
    return go({
      ...query,
      page: String(page + n),
      cursor: n === 1 ? (data?.next ?? undefined) : previous.at(-1),
      previous: n === 1 ? [...previous, query.cursor] : previous.slice(0, -1),
    })
  }
  function switchEditor() {
    const reward = [...dirty.current].find((form) => form.dataset.edit === "reward")
    if (reward && !window.confirm(w("discard"))) return false
    if (reward) dirty.current.delete(reward)
    return true
  }
  const view = { query, go, save, switchEditor }
  const list =
    query.section === "visits"
      ? data?.detail?.visits
      : query.section === "mail"
        ? data?.detail?.mail
        : query.section === "history"
          ? data?.grants
          : query.section === "customers"
            ? data?.people
            : undefined
  return (
    <section className="mx-auto max-w-5xl">
      <div className={s.work}>
        <h1 className="font-sans text-2xl font-semibold tracking-tight">{t.club.title}</h1>
        {links(areas)}
        {query.member && data && (
          <>
            <h2>
              <bdi>{data.people[0].full_name}</bdi>
            </h2>
            <p>
              <bdi>{data.people[0].email}</bdi> · <bdi>{data.people[0].code}</bdi>
            </p>
            {links(["summary", "visits", "history", "gift", "birthday", "mail"], query.member)}
          </>
        )}
        {area === "campaigns" && data ? (
          <Campaigns data={data} dirty={dirty} pendingRef={pending} unresolvedRef={unresolvedRef} expire={()=>expire(true)} />
        ) : (
          <>
            {message && (
              <div role="status" className={s.notice}>
                {w(message)} {message === "stale" && catalogDirty && w("catalog")}{" "}
                {unconfirmed ? (
                  <Button variant="unstyled" onClick={() => void send(unconfirmed)}>
                    {w("replay")}
                  </Button>
                ) : message !== "saved" && (
                  <Button
                    variant="unstyled"
                    onClick={() => {
                      if (go(query) && message === "stale" && !catalogDirty) void reload()
                    }}
                  >
                    {w("retry")}
                  </Button>
                )}
              </div>
            )}
            {!data && !message && <p role="status">{w("loading")}</p>}
            {data && (
              <fieldset
                disabled={busy || !!unconfirmed}
                onSubmitCapture={(e) => {
                  if ([...dirty.current].some((f) => f !== e.target) && !window.confirm(w("discard"))) {
                    e.preventDefault()
                    e.stopPropagation()
                  }
                }}
                onChange={(e) => {
                  const form = (e.target as Element).closest<HTMLFormElement>("[data-edit]")
                  if (form) dirty.current.add(form)
                }}
              >
                {area === "overview" && (
                  <>
                    <h2>
                      {w("total")} · {data.config.total}
                    </h2>
                    <p>
                      {w("stamp")} ·{" "}
                      {data.offers.find((v) => v.id === data.config.reward && v.enabled)?.labels?.[
                        uiLanguage
                      ] ?? w("off")}{" "}
                      {data.config.goal}
                    </p>
                    {links(["customers", "loyalty", "rewards"])}
                  </>
                )}
                {query.section === "customers" && <Directory data={data} {...view} />}
                {query.member && <Profile data={data} {...view} />}
                {query.section === "history" && <History data={data} {...view} />}
                <Editors data={data} {...view} />
                {list && (page > 0 || list.length > 20 || data.next) && (
                  <div className={s.actions}>
                    {[-1, 1].map((n) => (
                      <Button
                        key={n}
                        variant="outline"
                        disabled={n < 0 ? !page : list.length <= 20 && !data.next}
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
