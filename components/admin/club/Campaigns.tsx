"use client"
import { useMemo, useEffect, useRef, useState, type RefObject } from "react"
import { club } from "@/features/storefront/i18n/club"
import { Button } from "@/components/ui/button"
import { useAdmin } from "@/features/admin/AdminProvider"
import type { ClubData } from "@/features/admin/club/read"
import { campaignLabel, holiday } from "@/features/admin/i18n/campaigns"
import { dictionary, type Word } from "@/features/admin/i18n/administration"
import {
  segments,
  type Draft,
  parseDraft,
  schedule,
} from "@/features/communications/campaign"
import { createDineInIdempotencyKey } from "@/features/storefront/dine-in-order"
import type { Language } from "@/lib/types"
import s from "./workspace.module.css"

const endpoint = "/api/admin/club/campaigns"
const blank = { en: "", fr: "", ar: "" }
const empty: Draft = {
  name: "",
  segment: "all",
  amount: 0,
  subject: blank,
  message: blank,
  alt: blank,
  artwork: null,
  reward: null,
}
const counts = [
  "total",
  "pending",
  "processing",
  "accepted",
  "failed",
  "uncertain",
  "stopped",
  "issued",
  "redeemed",
] as const
type Row = Record<(typeof counts)[number], number> & {
  id: string
  state: "draft" | "published" | "paused" | "canceled"
  content: Draft
  revision: number
  due: string | null
  zone: string
  created_at: string
  cutoff: string | null
  started: string | null
}
type Directory = {
  now: number
  rows: Row[]
  more: boolean
  capacity: "ready" | "off" | "limited" | "blocked"
  stats: Record<"accepted" | "pending" | "failed" | "uncertain", number>
}
type Preview = {
  letter: { subject: string; html: string }
  estimate: { total: number; sample: string[] | null }
  benefit: string
  missing: boolean
}
type Props = {
  data: ClubData
  dirty: RefObject<Set<HTMLFormElement>>
  pendingRef: RefObject<boolean>
  unresolvedRef: RefObject<boolean>
  expire: () => void
}
type RequestData = Record<string, unknown>
function CampaignRows({
  directory,
  l,
  open,
  send,
  date,
  metrics,
}: {
  directory: Directory
  l: Language
  open: (row: Row, duplicate?: boolean) => void
  send: (data: RequestData) => Promise<void>
  date: (ms: string, zone: string) => string
  metrics: (r: Row) => React.ReactNode
}) {
  const w = campaignLabel(l),
    a = dictionary(l)
  return directory.rows.map((r) => {
    const live = r.state === "published" || r.state === "paused"
    const state =
      r.state !== "published"
        ? r.state
        : Number(r.due) > directory.now
          ? "scheduled"
          : r.processing
            ? "processing"
            : r.pending
              ? "eligible"
              : "complete"
    return (
      <article key={r.id}>
        <h3>
          <bdi>{r.content.name}</bdi> · {w(state)}
        </h3>
        <p>
          {w(r.content.segment)}{" "}
          {r.content.amount || r.content.segment === "tier"
            ? ["near", "spend"].includes(r.content.segment)
              ? r.content.amount / 1000
              : r.content.amount
            : ""}{" "}
          {r.content.reward && " · " + a("gift")}
        </p>
        <p>
          {w("created")} · {date(r.created_at, r.zone)}{" "}
          {r.due && " · " + w("when") + " " + date(r.due, r.zone)}{" "}
          {r.cutoff && " · " + w("cutoff") + " " + date(r.cutoff, r.zone)}
          {r.started && " · " + w("started") + " " + date(r.started, r.zone)}
        </p>
        {r.state !== "draft" && metrics(r)}
        <div className={s.actions}>
          <Button variant="outline" onClick={() => open(r)}>
            {w(r.state === "draft" ? "edit" : "results")}
          </Button>
          <Button variant="outline" onClick={() => open(r, true)}>
            {w("duplicate")}
          </Button>
          {live &&
            r.pending > 0 &&
            (
              [r.state === "paused" ? "resume" : "pause", "cancel"] as const
            ).map((action) => (
              <Button
                key={action}
                variant="outline"
                onClick={() => {
                  if (
                    window.confirm(
                      [w(action), r.content.name, w("stopHint")].join("\n")
                    )
                  )
                    void send({
                      action,
                      id: r.id,
                      revision: r.revision,
                      confirm: true,
                    })
                }}
              >
                {w(action)}
              </Button>
            ))}
        </div>
      </article>
    )
  })
}
export default function Campaigns({ data, dirty, pendingRef, unresolvedRef, expire }: Props) {
  const { uiLanguage: l } = useAdmin()
  const w = campaignLabel(l),
    a = useMemo(() => dictionary(l), [l])
  const [directory, setDirectory] = useState<Directory>()
  const [filter, setFilter] = useState({ q: "", filter: "", page: 0 })
  const [editor, setEditor] = useState<{
    draft: Draft
    row?: Row
    readonly?: boolean
  }>()
  const [language, setLanguage] = useState<Language>(l)
  const [mobile, setMobile] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, say] = useState("")
  const [test, setTest] = useState("")
  const [local, setLocal] = useState("")
  const [uncertain, setUncertain] = useState<{ body: RequestData; key: string }>()
  function hold(request: typeof uncertain) {
    unresolvedRef.current = !!request
    setUncertain(request)
  }
  const form = useRef<HTMLFormElement>(null)
  const [preview, setPreview] = useState<{
    draft: Draft
    language: Language
    value?: Preview
  }>()
  const draft = editor?.draft
  const historical = editor?.readonly === true
  const shown =
    preview?.draft === draft && preview?.language === language
      ? preview.value
      : undefined
  const date = (ms: string, zone: string) =>
    new Intl.DateTimeFormat(l, {
      timeZone: zone,
      dateStyle: "medium",
      timeStyle: "short",
    }).format(Number(ms))
  const lastAudience = useRef<{
    key: string
    at: number
    estimate: Preview["estimate"]
  } | null>(null)
  const end = useRef(expire)
  useEffect(() => {
    end.current = expire
  }, [expire])
  useEffect(() => {
    const controller = new AbortController()
    const signal = controller.signal
    const timer = setTimeout(
      async () => {
        try {
          const key = JSON.stringify([draft?.segment, draft?.amount])
          const cached = lastAudience.current
          const reuse = cached?.key === key && Date.now() - cached.at < 30000
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(
              draft
                ? {
                    action: "preview",
                    estimate: !historical && !reuse,
                    historical,
                    draft: { ...draft, name: draft.name || "—" },
                    language,
                  }
                : { action: "list", ...filter }
            ),
            signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
          })
          if (signal.aborted) return
          if (res.status === 401) return end.current()
          if (!res.ok) throw Error()
          const value = await res.json()
          if (!signal.aborted) {
            if (draft) {
              if (reuse) value.estimate = cached.estimate
              else
                lastAudience.current = {
                  key,
                  at: Date.now(),
                  estimate: value.estimate,
                }
              setPreview({ draft, language, value })
            } else setDirectory(value)
          }
        } catch {
          if (!signal.aborted) {
            if (draft) setPreview({ draft, language })
            else say(a("error"))
          }
        }
      },
      draft ? 350 : 0
    )
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [draft, language, filter, a, historical])
  function list(next = filter) {
    if (
      form.current &&
      dirty.current.has(form.current) &&
      !window.confirm(a("discard"))
    )
      return
    if (form.current) dirty.current.delete(form.current)
    setDirectory(undefined)
    setFilter({ ...next })
    setEditor(undefined)
    say("")
    setLocal("")
    setTest("")
  }
  function change(p: Partial<Draft>) {
    if (!editor) return
    if (form.current) dirty.current.add(form.current)
    setEditor({ ...editor, draft: { ...editor.draft, ...p } })
    say("")
  }
  function open(row?: Row, duplicate = false) {
    say("")
    lastAudience.current = null
    setPreview(undefined)
    setLanguage(l)
    setEditor({
      draft: row
        ? { ...row.content, name: duplicate ? "" : row.content.name }
        : empty,
      row: duplicate ? undefined : row,
      readonly: !!row && !duplicate && row.state !== "draft",
    })
  }
  async function send(
    body: RequestData,
    key = createDineInIdempotencyKey(),
    file?: File
  ) {
    if (pendingRef.current || busy || (uncertain && key !== uncertain.key))
      return
    const testing = body.action === "test"
    pendingRef.current = true
    setBusy(true)
    say("")
    try {
      const r = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": file?.type || "application/json",
          "idempotency-key": key,
        },
        body: file ?? JSON.stringify(body),
        signal: AbortSignal.timeout(25000),
      })
      if (r.status === 401) return expire()
      if (!r.ok) {
        if (r.status >= 500 || r.status === 408) throw Error()
        if (r.status !== 429) hold(undefined)
        say(
          file
            ? w("uploadError")
            : r.status === 409
              ? a("stale")
              : r.status === 403
                ? w("off")
                : r.status === 429
                  ? w("limited")
                  : w("invalid")
        )
        return
      }
      const result = await r.json()
      hold(undefined)
      if (file) {
        change({ artwork: result.id })
        return
      }
      if (testing) {
        say(
          result.outcome === "sent"
            ? w("accepted")
            : result.outcome === "uncertain"
              ? w("unknown")
              : result.outcome === "blocked"
                ? w("blocked")
                : w("failed")
        )
        return
      }
      if (form.current) dirty.current.delete(form.current)
      if (body.action === "save" && draft) {
        setEditor({
          draft,
          row: {
            ...editor?.row,
            id: result.resourceId,
            revision: Number(result.revision),
            content: draft,
            state: "draft",
          } as Row,
        })
        say(w("saved"))
      } else {
        list({ ...filter, page: 0 })
        say(a("saved"))
      }
    } catch {
      say(file ? w("uploadError") : w("unknown"))
      if (!testing && !file) hold({ body, key })
    } finally {
      pendingRef.current = false
      setBusy(false)
    }
  }
  function launch(action: "save" | "test" | "publish", later = false) {
    if (!draft || !editor) return
    try {
      parseDraft(draft, action !== "save")
      if (
        later &&
        (!local || schedule(local, data.config.zone) <= (directory?.now ?? 0))
      )
        throw Error()
    } catch {
      say(w("invalid"))
      form.current?.reportValidity()
      return
    }
    const id = editor.row?.id,
      revision = editor.row?.revision
    if (action === "test") {
      if (
        !test ||
        !window.confirm(w("test") + " · " + test + "\n" + w("testHint"))
      )
        return
    } else if (action === "publish") {
      if (
        !shown ||
        !id ||
        !window.confirm(
          [
            draft.name,
            draft.subject[language],
            w(draft.segment) +
              (draft.segment === "all"
                ? ""
                : " · " +
                  draft.amount /
                    (draft.segment === "spend" || draft.segment === "near"
                      ? 1000
                      : 1)),
            w("estimate") + " · " + shown.estimate.total,
            shown.benefit,
            later ? local + " · " + data.config.zone : w("now"),
            w("timing"),
            a("confirm"),
          ]
            .filter(Boolean)
            .join("\n")
        )
      )
        return
    }
    void send({
      action,
      id,
      revision,
      draft,
      confirm: true,
      zone: data.config.zone,
      local: later ? local : "",
      ...(action === "test" ? { language, email: test } : {}),
    })
  }
  function metrics(r: Row) {
    return (
      <dl className={s.metrics}>
        {counts.map((k) => (
          <div key={k}>
            <dt>{w(k)}</dt>
            <dd>{r[k]}</dd>
          </div>
        ))}
      </dl>
    )
  }
  const frozen = editor?.readonly
  const money = draft?.segment === "near" || draft?.segment === "spend"
  const zone = data.config.zone
  return (
    <div>
      <div role="status" className={notice ? s.notice : undefined}>
        {notice}{" "}
        {uncertain && (
          <Button
            disabled={busy}
            onClick={() => void send(uncertain.body, uncertain.key)}
          >
            {a("replay")}
          </Button>
        )}
      </div>
      <fieldset disabled={busy || !!uncertain}>
        {!draft ? (
          <>
            <div className={s.actions}>
              <h2>{a("campaigns")}</h2>
              <Button onClick={() => open()}>{w("create")}</Button>
            </div>
            {directory && (
              <>
                <p>{w("recent")}</p>
                <p>
                  {(["pending", "accepted", "failed", "uncertain"] as const)
                    .map((k) => w(k) + " " + directory.stats[k])
                    .join(" · ")}
                </p>
                {directory.capacity !== "ready" && (
                  <p className={s.notice}>{w(directory.capacity)}</p>
                )}
              </>
            )}
            <form
              className={s.actions}
              onSubmit={(e) => {
                e.preventDefault()
                const f = new FormData(e.currentTarget)
                list({
                  q: String(f.get("q")),
                  filter: String(f.get("state")),
                  page: 0,
                })
              }}
            >
              <label>
                {w("search")}
                <input
                  name="q"
                  type="search"
                  maxLength={120}
                  defaultValue={filter.q}
                />
              </label>
              <label>
                {w("status")}
                <select name="state" defaultValue={filter.filter}>
                  <option value="">{w("status")}</option>
                  {(["draft", "published", "paused", "canceled"] as const).map(
                    (k) => (
                      <option key={k} value={k}>
                        {w(k)}
                      </option>
                    )
                  )}
                </select>
              </label>
              <Button variant="outline" type="submit">
                {w("refresh")}
              </Button>
            </form>
            {!directory ? (
              a("loading")
            ) : !directory.rows.length ? (
              <p>{w(filter.q || filter.filter ? "nothing" : "empty")}</p>
            ) : (
              <CampaignRows
                directory={directory}
                l={l}
                open={open}
                send={send}
                date={date}
                metrics={metrics}
              />
            )}
            <div className={s.actions}>
              {filter.page > 0 && (
                <Button
                  onClick={() => list({ ...filter, page: filter.page - 1 })}
                >
                  {a("previous")}
                </Button>
              )}
              {directory?.more && (
                <Button
                  onClick={() => list({ ...filter, page: filter.page + 1 })}
                >
                  {a("next")}
                </Button>
              )}
            </div>
          </>
        ) : (
          <>
            <div className={s.actions}>
              <Button variant="outline" onClick={() => list()}>
                {w("back")}
              </Button>
              {!frozen && (
                <Button onClick={() => launch("save")}>{w("save")}</Button>
              )}
            </div>
            {!frozen &&
              !Object.values(draft.message).some(Boolean) &&
              !Object.values(draft.subject).some(Boolean) && (
                <Button variant="outline" onClick={() => change(holiday)}>
                  {w("starter")}
                </Button>
              )}
            {frozen && editor.row && metrics(editor.row)}
            <div className={s.compose}>
              <form
                ref={form}
                onSubmit={(e) => {
                  e.preventDefault()
                  launch("save")
                }}
              >
                <fieldset disabled={frozen} className={s.fields}>
                  <label>
                    {w("name")}
                    <input
                      name="name"
                      required
                      maxLength={120}
                      value={draft.name}
                      onChange={(e) => change({ name: e.target.value })}
                    />
                  </label>
                  <label>
                    {w("audience")}
                    <select
                      value={draft.segment}
                      onChange={(e) => {
                        const segment = e.target.value as Draft["segment"]
                        change({
                          segment,
                          amount:
                            segment === "all"
                              ? 0
                              : segment === "tier"
                                ? 1
                                : segment === "stamps"
                                  ? 1
                                  : segment === "spend" || segment === "near"
                                    ? 30000
                                    : 30,
                        })
                      }}
                    >
                      {segments.map((k) => (
                        <option key={k} value={k}>
                          {w(k)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {draft.segment === "tier" ? (
                    <label>
                      {w("tier")}
                      <select
                        value={draft.amount}
                        onChange={(e) =>
                          change({ amount: Number(e.target.value) })
                        }
                      >
                        {data.tiers.map((t) => (
                          <option key={t.rank} value={t.rank}>
                            {t.presentation?.names[l] ||
                              [club[l].member, club[l].silver, club[l].gold][
                                t.rank
                              ] ||
                              t.rank}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    draft.segment !== "all" && (
                      <label>
                        {money || draft.segment === "stamps"
                          ? w(draft.segment)
                          : w("days")}
                        <input
                          key={draft.segment}
                          type="number"
                          required
                          min={money ? "0.001" : 1}
                          step={money ? "0.001" : 1}
                          defaultValue={draft.amount / (money ? 1000 : 1)}
                          onChange={(e) =>
                            change({
                              amount: Math.round(
                                Number(e.target.value) * (money ? 1000 : 1)
                              ),
                            })
                          }
                        />
                      </label>
                    )
                  )}
                  <label>
                    {w("reward")}
                    <select
                      value={draft.reward || ""}
                      onChange={(e) =>
                        change({ reward: e.target.value || null })
                      }
                    >
                      <option value="">{w("none")}</option>
                      {draft.reward &&
                        !data.offers.some(
                          (o) =>
                            o.id === draft.reward &&
                            o.latest &&
                            o.enabled &&
                            !o.retired
                        ) && (
                          <option disabled value={draft.reward}>
                            {w("unavailable")}
                          </option>
                        )}
                      {data.offers
                        .filter((o) => o.latest && o.enabled && !o.retired)
                        .map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.labels?.[l]} · {a(o.kind as Word)}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    {w("art")}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) void send({}, undefined, f)
                        e.target.value = ""
                      }}
                    />
                  </label>
                  {draft.artwork && (
                    <Button
                      variant="outline"
                      type="button"
                      onClick={() => change({ artwork: null })}
                    >
                      {w("remove")}
                    </Button>
                  )}
                </fieldset>
                <div className={s.links}>
                  {(["en", "fr", "ar"] as const).map((k) => (
                    <Button
                      key={k}
                      variant="unstyled"
                      aria-pressed={k === language}
                      aria-current={k === language ? "true" : undefined}
                      type="button"
                      onClick={() => setLanguage(k)}
                    >
                      {k.toUpperCase()}{" "}
                      {draft.subject[k] && draft.message[k] ? "✓" : ""}
                    </Button>
                  ))}
                </div>
                <fieldset className={s.fields} disabled={frozen}>
                  {(
                    [
                      "subject",
                      "message",
                      ...(draft.artwork ? ["alt" as const] : []),
                    ] as const
                  ).map((k) => (
                    <label key={k}>
                      {w(k)} · {language.toUpperCase()}
                      <textarea
                        rows={k === "message" ? 7 : 2}
                        lang={language}
                        dir={language === "ar" ? "rtl" : "ltr"}
                        name={k}
                        maxLength={
                          k === "message" ? 4000 : k === "subject" ? 150 : 180
                        }
                        value={draft[k][language]}
                        onChange={(e) =>
                          change({
                            [k]: { ...draft[k], [language]: e.target.value },
                          })
                        }
                      />
                    </label>
                  ))}
                </fieldset>
              </form>
              <div>
                <h2>{w("preview")}</h2>
                <div className={s.actions}>
                  {(["desktop", "mobile"] as const).map((k) => (
                    <Button
                      variant={
                        mobile === (k === "mobile") ? "default" : "outline"
                      }
                      key={k}
                      onClick={() => setMobile(k === "mobile")}
                    >
                      {w(k)}
                    </Button>
                  ))}
                </div>
                {shown ? (
                  <>
                    {!frozen && (
                      <p>
                        {w("estimate")} · {shown.estimate.total}
                      </p>
                    )}
                    {!frozen && <p>{shown.estimate.sample?.join(" · ")}</p>}
                    {shown.missing && <p role="alert">{w("missing")}</p>}
                    <iframe
                      title={w("preview")}
                      className={s.email}
                      style={{ maxWidth: mobile ? 360 : "100%" }}
                      sandbox=""
                      referrerPolicy="no-referrer"
                      srcDoc={shown.letter.html.replace(
                        "<head>",
                        `<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">`
                      )}
                    />
                  </>
                ) : (
                  <p role="status">
                    {preview?.draft === draft ? w("invalid") : a("loading")}
                  </p>
                )}
              </div>
            </div>
            {!frozen && (
              <>
                <h3>{w("test")}</h3>
                <p>{w("testHint")}</p>
                <form
                  className={s.actions}
                  onSubmit={(e) => {
                    e.preventDefault()
                    launch("test")
                  }}
                >
                  <label>
                    {w("address")}
                    <input
                      required
                      type="email"
                      value={test}
                      onChange={(e) => setTest(e.target.value)}
                    />
                  </label>
                  <Button variant="outline" type="submit">
                    {w("test")}
                  </Button>
                </form>
                <h3>{w("review")}</h3>
                {shown && (
                  <div className={s.preview}>
                    <strong>
                      <bdi>{draft.name}</bdi>
                    </strong>
                    <p>
                      <bdi>{draft.subject[language]}</bdi>
                    </p>
                    <p>
                      {w(draft.segment)}{" "}
                      {draft.segment !== "all" &&
                        draft.amount / (money ? 1000 : 1)}{" "}
                      · {w("estimate")} {shown.estimate.total}
                    </p>
                    <p style={{ whiteSpace: "pre-line" }} dir="auto">
                      {shown.benefit || w("none")}
                    </p>
                  </div>
                )}
                <p>{w("timing")}</p>
                {directory?.capacity && directory.capacity !== "ready" && (
                  <p>{w(directory.capacity)}</p>
                )}
                <div className={s.actions}>
                  <Button onClick={() => launch("save")}>{w("save")}</Button>
                  {editor.row && (
                    <>
                      <Button
                        disabled={!shown || directory?.capacity === "off"}
                        onClick={() => launch("publish")}
                      >
                        {w("now")}
                      </Button>
                      <label>
                        {w("when")} · {zone}
                        <input
                          type="datetime-local"
                          value={local}
                          onChange={(e) => setLocal(e.target.value)}
                        />
                      </label>
                      <Button
                        variant="outline"
                        disabled={
                          !shown || !local || directory?.capacity === "off"
                        }
                        onClick={() => launch("publish", true)}
                      >
                        {w("schedule")}
                      </Button>
                    </>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </fieldset>
    </div>
  )
}
