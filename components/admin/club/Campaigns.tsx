"use client"
import { useMemo, useEffect, useRef, useState, type RefObject } from "react"
import {
  Users,
  UserPlus,
  Medal,
  CalendarClock,
  Cake,
  Stamp,
  Wallet,
  Goal,
  Check,
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  parseMajorUnits,
  formatTndPrice,
  formatMajorUnitsInput,
} from "@/lib/money"
import { RewardChoice } from "./occasions/RewardChoice"
import {
  CampaignDirectory,
  campaignState,
  counts,
  type Row,
  type Directory,
} from "./CampaignDirectory"
import { EmailActivity } from "./EmailActivity"
import type { View } from "./view"
import c from "./campaigns.module.css"
import { club } from "@/features/storefront/i18n/club"
import { Button } from "@/components/ui/button"
import { useAdmin } from "@/features/admin/AdminProvider"
import type { ClubData } from "@/features/admin/club/read"
import { campaignLabel, starters } from "@/features/admin/i18n/campaigns"
import { dictionary } from "@/features/admin/i18n/administration"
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
// Store no draft, command identity, recipient or authentication material.
const marker = "clickmenu.campaign.pending"
function interrupted() {
  try {
    return sessionStorage.getItem(marker)
  } catch {
    return null
  }
}
function mark(value?: string) {
  try {
    if (value) sessionStorage.setItem(marker, value)
    else {
      try {
        sessionStorage.removeItem(marker)
      } catch {
        // Some stores still allow overwriting an acknowledged reminder.
        sessionStorage.setItem(marker, "")
      }
    }
  } catch {
    /* In-memory replay still works without storage. */
  }
}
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
type Preview = {
  letter: { subject: string; text: string; html: string }
  estimate: { total: number; sample: string[] | null }
  benefit: string
  missing: boolean
}
type Props = {
  invalidateReports: () => void
  data: ClubData
  view: View
  pendingRef: RefObject<boolean>
  unresolvedRef: RefObject<boolean>
  expire: () => void
}
type RequestData = Record<string, unknown>
export default function Campaigns({
  invalidateReports,
  data,
  view,
  pendingRef,
  unresolvedRef,
  expire,
}: Props) {
  const { uiLanguage: l, t } = useAdmin()
  const w = campaignLabel(l),
    a = useMemo(() => dictionary(l), [l])
  const [step, move] = useState(0)
  const [activity, setActivity] = useState(false)
  const [later, setLater] = useState(false)
  const [confirm, ask] = useState<{
    title: string
    description: string
    run: () => void
  }>()
  const [warning, warn] = useState<string | null>(null)
  const restoreReminder = useRef(true)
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
  const [uncertain, setUncertain] = useState<{
    body: RequestData
    key: string
  }>()
  function hold(request: typeof uncertain) {
    if (!request) warn(null)
    unresolvedRef.current = !!request
    setUncertain(request)
  }

  const clock = useRef(0)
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
  const level = (n: number) => {
    const tier = data.tiers.find((t) => t.rank === n)
    return tier
      ? tier.presentation?.names[l] ||
          [club[l].member, club[l].silver, club[l].gold][n] ||
          w("levelGone")
      : w("levelGone")
  }
  const audience = (d: Draft) =>
    [
      w(d.segment),
      d.segment === "tier"
        ? level(d.amount)
        : d.segment === "all"
          ? ""
          : ["near", "spend"].includes(d.segment)
            ? formatTndPrice(d.amount, l)
            : d.segment === "stamps"
              ? d.amount
              : d.amount + " " + w("days"),
    ]
      .filter(Boolean)
      .join(" · ")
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
    if (activity) return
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
            } else {
              clock.current = performance.now()
              setDirectory(value)
              // Storage seeds a newly opened workspace. Later reads must neither
              // erase live warnings nor restore a marker we couldn't remove.
              if (
                !restoreReminder.current ||
                pendingRef.current ||
                unresolvedRef.current
              )
                return
              restoreReminder.current = false
              const pending = interrupted()
              if (pending) warn(pending)
              // Consume public shortcuts once. No member, draft or filter in history.
              const url = new URL(location.href)
              const launch = url.searchParams.get("campaignView")
              if (launch === "activity" || launch === "create") {
                url.searchParams.delete("campaignView")
                history.replaceState(history.state, "", url)
                if (!pending) {
                  if (launch === "activity") setActivity(true)
                  else setEditor({ draft: empty })
                }
              }
            }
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
  }, [
    draft,
    language,
    filter,
    a,
    historical,
    activity,
    pendingRef,
    unresolvedRef,
  ])
  function list(next = filter) {
    if (view.changed) {
      ask({
        title: a("discard"),
        description: draft?.name || w("name"),
        run: () => reset(next),
      })
      return
    }
    reset(next)
  }
  function reset(next: typeof filter) {
    view.setChanged(false)
    move(0)
    setLater(false)
    setElapsed(0)
    setDirectory(undefined)
    setFilter({ ...next })
    setEditor(undefined)
    say("")
    setLocal("")
    setTest("")
  }
  function change(p: Partial<Draft>) {
    if (!editor || busy || uncertain || historical) return
    view.setChanged(true)
    setEditor({ ...editor, draft: { ...editor.draft, ...p } })
    say("")
  }
  function open(row?: Row, duplicate = false) {
    say("")
    lastAudience.current = null
    setPreview(undefined)
    setMobile(false)
    move(row && !duplicate && row.state !== "draft" ? 2 : 0)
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
    const replay = !file && uncertain?.key === key && uncertain.body === body
    if (pendingRef.current || busy || ((warning || uncertain) && !replay))
      return
    if (
      file &&
      !["image/png", "image/jpeg", "image/webp"].includes(file.type)
    ) {
      say(w("uploadError"))
      return
    }
    const testing = body.action === "test"
    if (!file) mark(testing ? "test" : "command")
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
        if (!file && (!uncertain || r.status !== 429)) mark()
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
      if (!file && !testing) invalidateReports()
      const result = await r.json()
      if (!file) mark()
      hold(undefined)
      if (file) {
        change({ artwork: result.id })
        return
      }
      if (testing) {
        if (result.outcome === "uncertain") {
          mark("test")
          warn("test")
        }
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
      view.setChanged(false)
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
        if (local) view.setChanged(true)
        say(local ? w("savedWithoutTime") : w("saved"))
      } else {
        reset({ ...filter, page: 0 })
        say(a("saved"))
      }
    } catch {
      say(file ? w("uploadError") : w("unknown"))
      if (testing) warn("test")
      if (!testing && !file) hold({ body, key })
    } finally {
      pendingRef.current = false
      setBusy(false)
    }
  }
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (!later) return
    const timer = setInterval(
      () => setElapsed(performance.now() - clock.current),
      1000
    )
    return () => clearInterval(timer)
  }, [later])
  function validTime() {
    try {
      return (
        !!local &&
        schedule(local, data.config.zone) > (directory?.now ?? 0) + elapsed
      )
    } catch {
      return false
    }
  }
  function launch(action: "save" | "test" | "publish", later = false) {
    if (!draft || !editor) return
    try {
      parseDraft(draft, action !== "save")
      if (later && !validTime()) {
        say(w("badTime"))
        return
      }
    } catch {
      say(w("invalid"))

      return
    }
    const id = editor.row?.id,
      revision = editor.row?.revision
    if (warning || (action === "test" && !test)) return
    if (action === "publish" && (!shown || !id)) return
    const run = () =>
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
    if (action === "save") run()
    else
      ask({
        title: w(action === "test" ? "test" : later ? "schedule" : "now"),
        description:
          action === "test"
            ? [
                test,
                language.toUpperCase(),
                draft.subject[language],
                w("testHint"),
              ].join("\n")
            : [
                draft.name,
                draft.subject[language],
                audience(draft),
                w("estimate") + " · " + shown?.estimate.total,
                shown?.benefit,
                later
                  ? local.replace("T", " ") + " · " + data.config.zone
                  : w("now"),
                w("timing"),
              ]
                .filter(Boolean)
                .join("\n"),
        run,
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
        {r.content.reward && (
          <div>
            <dt>{w("cost")}</dt>
            <dd>{formatTndPrice(Number(r.cost), l)}</dd>
          </div>
        )}
      </dl>
    )
  }
  const frozen = editor?.readonly
  const money = draft?.segment === "near" || draft?.segment === "spend"
  const zone = data.config.zone
  const done = (k: Language) =>
    draft?.subject[k].trim() &&
    draft.message[k].trim() &&
    (!draft.artwork || draft.alt[k].trim())
  const translated = (["en", "fr", "ar"] as const).every(done)
  const steps = ["audience", "content", "preview", "review"] as const
  const stepTitle = steps[step]
  const selected = data.offers.find((o) => o.id === draft?.reward)
  const missingReward =
    draft?.reward &&
    (!selected?.latest || !selected.enabled || selected.retired)
  const icons = {
    all: Users,
    new: UserPlus,
    tier: Medal,
    inactive: CalendarClock,
    birthdays: Cake,
    stamps: Stamp,
    spend: Wallet,
    near: Goal,
  }
  const changeStep = (n: number) => {
    move(n)
    say("")
    requestAnimationFrame(() =>
      document.getElementById("campaign-step")?.focus()
    )
  }
  const languageButtons = draft && (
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
          {k.toUpperCase()} {done(k) ? "✓" : ""}
        </Button>
      ))}
    </div>
  )
  if (activity)
    return (
      <EmailActivity
        l={l}
        zone={zone}
        profile={(member) => view.go({ section: "summary", member })}
        endpoint={endpoint}
        expire={expire}
        back={() => {
          setActivity(false)
          reset(filter)
        }}
      />
    )
  return (
    <div className={c.workspace}>
      {confirm && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) ask(undefined)
          }}
        >
          <DialogContent dir={l === "ar" ? "rtl" : "ltr"} closeLabel={t.close}>
            <DialogTitle>{confirm.title}</DialogTitle>
            <DialogDescription className="whitespace-pre-line leading-relaxed">
              {confirm.description}
            </DialogDescription>
            <DialogFooter>
              <Button variant="outline" onClick={() => ask(undefined)}>
                {t.close}
              </Button>
              <Button
                onClick={() => {
                  ask(undefined)
                  confirm.run()
                }}
              >
                {w("apply")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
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
      {warning && !uncertain && (
        <div role="alert" className={s.preview}>
          {w(warning === "test" ? "checkTest" : "checkFirst")}{" "}
          <Button
            variant="outline"
            disabled={!directory}
            onClick={() => {
              mark()
              warn(null)
              say("")
            }}
          >
            {w("checked")}
          </Button>
        </div>
      )}
      <fieldset disabled={busy || !!uncertain}>
        {!draft ? (
          <>
            <CampaignDirectory
              {...{
                locked: !!warning,
                directory,
                l,
                notice,
                filter,
                list,
                open,
                setActivity,
                audience,
                date,
                send,
                ask,
              }}
            />
          </>
        ) : (
          <>
            <div className={c.bar}>
              <Button variant="outline" onClick={() => list()}>
                {w("back")}
              </Button>
              {!frozen && (
                <Button
                  disabled={!!warning}
                  variant="outline"
                  onClick={() => launch("save")}
                >
                  {w("save")}
                </Button>
              )}
            </div>

            {!frozen && (
              <nav className={c.steps} aria-label={a("campaigns")}>
                {steps.map((k, i) => (
                  <Button
                    key={k}
                    variant="unstyled"
                    aria-current={step === i ? "step" : undefined}
                    onClick={() => changeStep(i)}
                  >
                    <span>
                      {(i === 0 && draft.name.trim() && shown) ||
                      (i === 1 && translated) ||
                      (i === 2 && shown && step === 3) ? (
                        <Check size={16} />
                      ) : (
                        i + 1
                      )}
                    </span>
                    {w(k)}
                  </Button>
                ))}
              </nav>
            )}
            <div className={c.bar}>
              <h2 id="campaign-step" tabIndex={-1}>
                {frozen ? <bdi>{draft.name}</bdi> : w(stepTitle)}
              </h2>
              {!frozen && step < 3 && (
                <Button onClick={() => changeStep(step + 1)}>
                  {w("next")}
                </Button>
              )}
            </div>
            {frozen && editor.row && (
              <>
                <p>
                  {audience(draft)} ·{" "}
                  {w(campaignState(editor.row, directory?.now ?? 0))} ·{" "}
                  {editor.row.zone}
                </p>
                {metrics(editor.row)}
                <p>
                  {w("created")} ·{" "}
                  {date(editor.row.created_at, editor.row.zone)}{" "}
                  {editor.row.cutoff &&
                    " · " +
                      w("cutoff") +
                      " " +
                      date(editor.row.cutoff, editor.row.zone)}{" "}
                  {editor.row.due &&
                    " · " +
                      w("when") +
                      " " +
                      date(editor.row.due, editor.row.zone)}{" "}
                  {editor.row.started &&
                    " · " +
                      w("started") +
                      " " +
                      date(editor.row.started, editor.row.zone)}
                </p>
                <p>{w("scope")}</p>
              </>
            )}
            {!frozen && step === 0 && (
              <>
                <div className={c.bar}>
                  <label className="w-full max-w-lg">
                    {w("name")}
                    <input
                      name="name"
                      required
                      maxLength={120}
                      placeholder={w("example")}
                      value={draft.name}
                      onChange={(e) => change({ name: e.target.value })}
                    />
                    <small>{w("internal")}</small>
                  </label>
                  <div role="status" className={s.preview}>
                    {shown ? (
                      <strong>
                        {w("estimate")} · {shown.estimate.total}
                      </strong>
                    ) : preview?.draft === draft ? (
                      w("invalid")
                    ) : (
                      a("loading")
                    )}
                  </div>
                </div>
                <div className={c.options}>
                  {segments.map((segment) => {
                    const Icon = icons[segment]
                    const active = draft.segment === segment
                    return (
                      <Button
                        key={segment}
                        data-segment={segment}
                        variant="unstyled"
                        aria-pressed={active}
                        onClick={() => {
                          if (!active)
                            change({
                              segment,
                              amount:
                                segment === "all"
                                  ? 0
                                  : segment === "tier"
                                    ? (data.tiers.find((t) => t.rank === 1)
                                        ?.rank ??
                                      data.tiers[0]?.rank ??
                                      0)
                                    : segment === "stamps"
                                      ? 1
                                      : ["spend", "near"].includes(segment)
                                        ? 30000
                                        : 30,
                            })
                        }}
                      >
                        <Icon aria-hidden size={21} />
                        <span>
                          <strong>{w(segment)}</strong>
                          <small>{w(`${segment}Hint`)}</small>
                        </span>
                        {active && <Check aria-hidden size={18} />}
                      </Button>
                    )
                  })}
                </div>
                <div className={s.actions}>
                  {draft.segment === "tier" ? (
                    <label>
                      {w("tier")}
                      <select
                        value={draft.amount}
                        onChange={(e) =>
                          change({ amount: Number(e.target.value) })
                        }
                      >
                        {!data.tiers.some((t) => t.rank === draft.amount) && (
                          <option disabled value={draft.amount}>
                            {w("levelGone")}
                          </option>
                        )}
                        {data.tiers.map((t) => (
                          <option key={t.rank} value={t.rank}>
                            {level(t.rank)}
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
                          inputMode={money ? "decimal" : "numeric"}
                          maxLength={16}
                          defaultValue={
                            draft.amount < 1
                              ? ""
                              : money
                                ? formatMajorUnitsInput(draft.amount)
                                : draft.amount
                          }
                          onChange={(e) => {
                            const n = e.target.value
                            change({
                              amount: money
                                ? (parseMajorUnits(n.replace(",", ".")) ?? -1)
                                : /^\d+$/.test(n)
                                  ? Number(n)
                                  : -1,
                            })
                          }}
                        />
                      </label>
                    )
                  )}
                  <p>{w("fixedAt")}</p>
                </div>
              </>
            )}
            {(step === 1 || step === 2) && (
              <div className={s.compose}>
                <div>
                  {step === 1 && (
                    <>
                      <details>
                        <summary>{w("scratch")}</summary>
                        <div className={c.options}>
                          {starters.map((item, i) => (
                            <Button
                              variant="outline"
                              key={i}
                              onClick={() => {
                                const run = () => change(item)
                                if (
                                  [
                                    ...Object.values(draft.subject),
                                    ...Object.values(draft.message),
                                  ].some(Boolean)
                                )
                                  ask({
                                    title: w("replace"),
                                    description: item.message[l],
                                    run,
                                  })
                                else run()
                              }}
                            >
                              {i === 3 ? w("starter") : item.subject[l]}
                            </Button>
                          ))}
                        </div>
                      </details>
                    </>
                  )}
                  {languageButtons}
                  {step === 1 && (
                    <>
                      <p>{w("translate")}</p>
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
                                k === "message"
                                  ? 4000
                                  : k === "subject"
                                    ? 150
                                    : 180
                              }
                              value={draft[k][language]}
                              onChange={(e) =>
                                change({
                                  [k]: {
                                    ...draft[k],
                                    [language]: e.target.value,
                                  },
                                })
                              }
                            />
                            <small>
                              {draft[k][language].length} /{" "}
                              {k === "message"
                                ? 4000
                                : k === "subject"
                                  ? 150
                                  : 180}
                            </small>
                          </label>
                        ))}
                      </fieldset>

                      <div
                        className={c.drop}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault()
                          const file = e.dataTransfer.files[0]
                          if (file && !busy && !uncertain)
                            void send({}, undefined, file)
                        }}
                      >
                        <label>
                          {w(draft.artwork ? "replaceImage" : "art")}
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

                        <small>{w("altHelp")}</small>
                        <small>
                          JPEG · PNG · WebP · ≤ 3 MB · ≤ 8192 × 8192 px · ≤ 16
                          MP
                        </small>
                      </div>
                      <h3>{w("reward")}</h3>
                      {missingReward && <p role="alert">{w("unavailable")}</p>}
                      {!draft.reward && <p>{w("none")}</p>}
                      <RewardChoice
                        view={view}
                        manual
                        value={draft.reward || ""}
                        choose={(reward) => change({ reward })}
                      />
                      {draft.reward && (
                        <Button
                          variant="ghost"
                          onClick={() => change({ reward: null })}
                        >
                          {w("removeGift")}
                        </Button>
                      )}
                    </>
                  )}
                  {step === 2 && !frozen && (
                    <>
                      {" "}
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
                            dir="ltr"
                            value={test}
                            onChange={(e) => setTest(e.target.value)}
                          />
                        </label>
                        <Button
                          variant="outline"
                          disabled={!!warning || directory?.capacity === "off"}
                          type="submit"
                        >
                          {w("test")}
                        </Button>
                      </form>
                    </>
                  )}
                  {step === 2 && shown && (
                    <details>
                      <summary>{w("plain")}</summary>
                      <p dir="auto" className="whitespace-pre-wrap">
                        {shown.letter.text}
                      </p>
                    </details>
                  )}
                </div>
                <div>
                  {" "}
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
                      <strong dir="auto">{shown.letter.subject}</strong>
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
            )}
            {step === 3 && (
              <>
                <div className={s.preview}>
                  <h3>
                    <bdi>{draft.name}</bdi>
                  </h3>
                  <p>
                    {audience(draft)} · {w("estimate")} ·{" "}
                    {shown?.estimate.total ?? "—"}
                  </p>
                  {(["en", "fr", "ar"] as const).map((k) => (
                    <p key={k}>
                      {k.toUpperCase()} {done(k) ? "✓" : "—"}{" "}
                      <bdi>{draft.subject[k]}</bdi>
                    </p>
                  ))}
                  {!translated && <p>{w("translate")}</p>}
                  <p dir="auto" className="whitespace-pre-line">
                    {draft.reward
                      ? shown?.benefit || w("unavailable")
                      : w("none")}
                  </p>
                  {draft.artwork && (
                    <p>
                      {w("alt")} · <bdi>{draft.alt[language]}</bdi>
                    </p>
                  )}
                </div>
                {!shown && (
                  <p role="status">
                    {preview?.draft === draft ? w("invalid") : a("loading")}
                  </p>
                )}
                <p>{w("timing")}</p>
                {directory && <strong>{w(directory.capacity)}</strong>}
                <div className={s.actions}>
                  {(["now", "schedule"] as const).map((k) => (
                    <Button
                      key={k}
                      variant="outline"
                      aria-pressed={later === (k === "schedule")}
                      onClick={() => {
                        setElapsed(performance.now() - clock.current)
                        setLater(k === "schedule")
                      }}
                    >
                      {later === (k === "schedule") && <Check />}
                      {w(k)}
                    </Button>
                  ))}
                </div>
                {later && (
                  <label className="max-w-sm">
                    {w("when")} · {zone}
                    <input
                      type="datetime-local"
                      value={local}
                      onChange={(e) => {
                        setLocal(e.target.value)
                        view.setChanged(true)
                      }}
                    />
                    {local && (
                      <small>
                        {validTime()
                          ? date(String(schedule(local, zone)), zone)
                          : w("badTime")}
                      </small>
                    )}
                  </label>
                )}
                {!editor.row ? (
                  <p>{w("saveFirst")}</p>
                ) : (
                  <Button
                    className="mt-4"
                    disabled={
                      !shown ||
                      !!warning ||
                      !translated ||
                      directory?.capacity === "off" ||
                      (later && !validTime())
                    }
                    onClick={() => launch("publish", later)}
                  >
                    {w(later ? "confirmSchedule" : "confirmQueue")}
                  </Button>
                )}
              </>
            )}
            {busy && <p role="status">{a("loading")}</p>}
          </>
        )}
      </fieldset>
    </div>
  )
}
