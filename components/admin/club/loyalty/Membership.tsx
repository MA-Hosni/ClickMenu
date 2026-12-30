import { useLayoutEffect, useState, useRef } from "react"
import {
  Plus,
  ArrowLeft,
  Calculator,
  Check,
  Pencil,
  Archive,
  RotateCcw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Card } from "@/components/customer/club/Card"
import { club } from "@/features/storefront/i18n/club"
import { levelText } from "@/features/admin/i18n/levels"
import {
  amount,
  metals,
  schedule,
  type Presentation,
} from "@/features/admin/club/terms"
import { formatPercent } from "@/features/storefront/i18n/benefits"
import { formatMajorUnitsInput } from "@/lib/money"
import type { Language } from "@/lib/types"
import { quote } from "@/features/loyalty/quote"
import type { View } from "../view"
import { useDisplay } from "../Customers"
import s from "./membership.module.css"

const languages = ["en", "fr", "ar"] as const
const blank = { en: "", fr: "", ar: "" }
type Draft = Presentation & {
  level: string | null
  threshold: string
  rate: string
  archived: boolean
  color: string
}
type Review = NonNullable<View["data"]["levelReview"]>
function draft(t: View["data"]["tiers"][number]): Draft {
  const base = (["member", "silver", "gold"] as const)[t.rank]
  const p = t.presentation
  return {
    level: t.level,
    threshold: formatMajorUnitsInput(Number(t.threshold)),
    rate: String(t.bps / 100),
    archived: t.archived,
    names: p?.names ?? {
      en: club.en[base],
      fr: club.fr[base],
      ar: club.ar[base],
    },
    benefits: p?.benefits ?? blank,
    material:
      p?.material ??
      (t.rank === 0 ? "ivory" : t.rank === 1 ? "silver" : "obsidian"),
    color: p?.color ?? "",
  }
}
function parse(value: string, digits = 3) {
  try {
    return amount(value, digits)
  } catch {
    return -1
  }
}
function AmountField({
  label,
  value,
  on,
}: {
  label: string
  value: string
  on: (v: string) => void
}) {
  return (
    <label>
      {label} · TND
      <input
        inputMode="decimal"
        dir="ltr"
        value={value}
        maxLength={20}
        aria-invalid={parse(value) < 0}
        onChange={(e) => on(e.target.value)}
      />
    </label>
  )
}
const finishes = Object.keys(metals) as Array<Presentation["material"]>
export function Membership({ view }: { view: View }) {
  const { data, setChanged } = view
  const { l, money, saved } = useDisplay(data)
  const t = levelText[l]
  const brand = data.config.brand || saved.settings.name
  const original = data.tiers.map(draft)
  const [editing, setEditing] = useState<Draft>()
  const [language, select] = useState<Language>(l)
  const [personal, toggle] = useState(false)
  const [name, setName] = useState("Nour Ben Salem")
  const [sample, setSample] = useState("150")
  const [bill, setBill] = useState("50")
  const [sim, setSim] = useState(false)
  const [review, confirm] = useState<Review>()
  const [busy, wait] = useState(false)
  const [error, fail] = useState("")
  const opener = useRef("")
  const d = editing
  const previous = original.find((v) => v.level === d?.level)
  const rows = d
    ? [...original.filter((v) => v.level !== d.level), d]
    : original
  const validColor =
    !d ||
    (!d.color && d.material !== "custom") ||
    /^#[a-f0-9]{6}$/i.test(d.color)
  const base = d?.level === original[0].level
  const rate = d ? parse(d.rate, 2) : 0
  const invalidRate = rate < 0 || rate > 10000
  const missing = d && languages.some((k) => !d.names[k].trim())
  let ordered: ReturnType<typeof schedule> = []
  try {
    ordered = schedule(
      rows,
      data.tiers.map((v) => v.level)
    )
  } catch {
    /* Show validation beside the affected field. */
  }
  const active = ordered.filter((a) => !a.archived)
  const spend = parse(sample),
    gross = parse(bill)
  const reached = active.filter((a) => a.threshold <= spend)
  const current = reached.at(-1),
    next = active[reached.length]
  const discount = Math.max(0, ...reached.map((v) => v.bps))
  const savings = (bps: number) => {
    if (gross < 0 || bps < 0 || bps > 10000) return null
    const result = quote([{ id: "sample", unit: gross, quantity: 1 }], {
      kind: "percent",
      bps,
    })
    return (
      <div className={s.amounts}>
        <span>
          {t.saves}
          <strong>{money(result.discount)}</strong>
        </span>
        <span>
          {t.pays}
          <strong>{money(result.net)}</strong>
        </span>
      </div>
    )
  }
  const card = (v: Draft, k: Language = l, person = false) => (
    <div className={s.card} lang={k} dir={k === "ar" ? "rtl" : "ltr"}>
      <Card
        language={k}
        name={brand}
        tier={v.names[k] || "—"}
        finish={v}
        timeZone="Africa/Tunis"
        profile={
          person
            ? { fullName: name, createdAt: 1735689600000, code: "•••• ••••" }
            : undefined
        }
      />
    </div>
  )
  function jump(id: string) {
    requestAnimationFrame(() => {
      const target = document.getElementById(id)
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: "start" })
    })
  }
  // Abort saves work. Identity checks also cover an already resolved response.
  const pending = useRef<AbortController | null>(null)
  useLayoutEffect(
    () => () => {
      pending.current?.abort()
      pending.current = null
    },
    []
  )
  function invalidate() {
    pending.current?.abort()
    pending.current = null
    wait(false)
    confirm(undefined)
  }
  function open(v: Draft) {
    invalidate()
    opener.current = document.activeElement?.id ?? ""
    setEditing(v)
    select(l)
    fail("")
    setSample(v.threshold || "0")
    jump("level-start")
  }
  function close() {
    invalidate()
    setEditing(undefined)
    setChanged(false)
    fail("")
    requestAnimationFrame(() =>
      document.getElementById(opener.current)?.focus()
    )
  }
  function update(patch: Partial<Draft>) {
    if (!d) return
    invalidate()
    setEditing({ ...d, ...patch })
    fail("")
    setChanged(true)
  }
  async function check() {
    if (
      pending.current ||
      busy ||
      !d ||
      missing ||
      invalidRate ||
      !validColor ||
      !ordered.length
    )
      return
    const request = new AbortController()
    pending.current = request
    wait(true)
    fail("")
    try {
      const levelPreview = rows.map(({ level, threshold, rate, archived }) => ({
        level,
        threshold,
        rate,
        archived,
      }))
      const res = await fetch("/api/admin/club", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "read",
          section: "loyalty",
          levelPreview,
        }),
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(20000)]),
      })
      if (pending.current !== request) return
      if (res.status === 401) return view.expire()
      if (!res.ok) throw Error()
      const fresh = await res.json()
      if (pending.current !== request) return
      if (fresh.config.revision !== data.config.revision || !fresh.levelReview)
        throw Error()
      confirm(fresh.levelReview)
    } catch {
      if (pending.current === request) fail(t.stale)
    } finally {
      if (pending.current === request) {
        pending.current = null
        wait(false)
      }
    }
  }
  const simulator = (
    <Dialog open={sim} onOpenChange={setSim}>
      <DialogContent
        dir={l === "ar" ? "rtl" : "ltr"}
        closeLabel={t.cancel}
        className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-xl sm:p-6"
      >
        <DialogTitle className="pe-9 font-sans text-xl font-semibold tracking-tight">
          {t.try}
        </DialogTitle>
        <DialogDescription>{t.new}</DialogDescription>
        <div className={s.stack}>
          <AmountField label={t.spend} value={sample} on={setSample} />
          <div className={s.row}>
            {active.map((a) => (
              <Button
                key={a.rank}
                variant="outline"
                size="sm"
                onClick={() => setSample(formatMajorUnitsInput(a.threshold))}
              >
                {money(a.threshold)}
              </Button>
            ))}
          </div>
          {current && (
            <>
              {card(rows[current.index], language, personal)}
              <strong>
                {rows[current.index].names[language]} ·{" "}
                {formatPercent(discount, l)}
              </strong>
              <p>
                {next
                  ? money(next.threshold - spend) +
                    " " +
                    t.next +
                    " " +
                    rows[next.index].names[language]
                  : t.top}
              </p>
              <AmountField label={t.bill} value={bill} on={setBill} />
              {savings(discount)}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
  const simulate = (
    <Button
      variant="outline"
      type="button"
      disabled={!active.length}
      onClick={() => setSim(true)}
    >
      <Calculator />
      {t.try}
    </Button>
  )
  if (!d)
    return (
      <section className={s.root}>
        <div className={s.bar}>
          <div>
            <h2>{t.title}</h2>
            <p>{t.intro}</p>
          </div>
          <div className={s.row}>
            {simulate}
            <Button
              id="level-add"
              disabled={rows.length >= 32}
              onClick={() =>
                open({
                  level: null,
                  threshold: "",
                  rate: "0",
                  names: blank,
                  benefits: blank,
                  material: "champagne",
                  color: "",
                  archived: false,
                })
              }
            >
              <Plus />
              {t.add}
            </Button>
          </div>
        </div>
        {[false, true].map(
          (archived) =>
            rows.some((v) => v.archived === archived) && (
              <section key={String(archived)}>
                {archived && <h3>{t.archived}</h3>}
                <div className={s.library}>
                  {rows.map(
                    (v, i) =>
                      v.archived === archived && (
                        <article key={v.level}>
                          {card(v)}
                          <div className={s.bar}>
                            <h3>{v.names[l]}</h3>
                            <strong>
                              {formatPercent(data.tiers[i].bps, l)}
                            </strong>
                          </div>
                          <p>
                            {i
                              ? t.spend + " · " + money(data.tiers[i].threshold)
                              : t.join}
                          </p>
                          <p>
                            {t.count} · {data.tiers[i].holders}
                          </p>
                          <div className={s.row}>
                            {!archived && (
                              <Button
                                id={"level-edit-" + i}
                                variant="outline"
                                onClick={() => open(v)}
                              >
                                <Pencil />
                                {t.edit}
                              </Button>
                            )}
                            {i > 0 && (
                              <Button
                                id={"level-archive-" + i}
                                variant="ghost"
                                onClick={() => {
                                  open({ ...v, archived: !archived })
                                  setChanged(true)
                                }}
                              >
                                {archived ? <RotateCcw /> : <Archive />}
                                {archived ? t.restore : t.archive}
                              </Button>
                            )}
                          </div>
                        </article>
                      )
                  )}
                </div>
              </section>
            )
        )}
        {simulator}
      </section>
    )
  const action = d.archived
    ? t.archive
    : previous?.archived
      ? t.restore
      : previous
        ? t.edit
        : t.add
  const valid = !missing && validColor && ordered.length > 0
  const differences = [
    [
      t.spend,
      previous && money(parse(previous.threshold)),
      parse(d.threshold) < 0 ? "" : money(parse(d.threshold)),
    ],
    [
      t.rate,
      previous && formatPercent(parse(previous.rate, 2), l),
      invalidRate ? "" : formatPercent(rate, l),
    ],
    [t.finish, previous && t[previous.material], t[d.material]],
    ["HEX", previous?.color, d.color],
    ...languages.flatMap((k) => [
      [t.name + " · " + k, previous?.names[k], d.names[k]],
      [t.description + " · " + k, previous?.benefits[k], d.benefits[k]],
    ]),
  ].filter(([, a, b]) => (a ?? "") !== b)
  return (
    <section className={s.root}>
      <div className={s.bar}>
        <Button id="level-start" variant="ghost" onClick={close}>
          <ArrowLeft className="rtl:rotate-180" />
          {t.title}
        </Button>
        <Button
          className={s.mobile}
          variant="outline"
          onClick={() => jump("level-preview")}
        >
          {t.preview}
        </Button>
      </div>
      <form
        data-edit="program"
        onSubmit={(e) => {
          e.preventDefault()
          void check()
        }}
      >
        <fieldset disabled={busy} className={s.layout}>
          <div className={s.stack}>
            <h2>
              {action} · {d.names[l] || t.title}
            </h2>
            {d.archived ? (
              <p>{t.warn}</p>
            ) : (
              <>
                <div className={s.row}>
                  {languages.map((k) => (
                    <Button
                      key={k}
                      type="button"
                      variant={language === k ? "default" : "outline"}
                      aria-pressed={language === k}
                      onClick={() => select(k)}
                    >
                      {{ en: "English", fr: "Français", ar: "العربية" }[k]}
                      {d.names[k].trim() ? <Check /> : " *"}
                    </Button>
                  ))}
                </div>
                <label>
                  {t.name}
                  <input
                    lang={language}
                    dir={language === "ar" ? "rtl" : "ltr"}
                    maxLength={64}
                    value={d.names[language]}
                    onChange={(e) =>
                      update({
                        names: { ...d.names, [language]: e.target.value },
                      })
                    }
                  />
                </label>
                {missing && <small>{t.missing}</small>}
                <label>
                  {t.description}
                  <textarea
                    maxLength={240}
                    lang={language}
                    dir={language === "ar" ? "rtl" : "ltr"}
                    value={d.benefits[language]}
                    onChange={(e) =>
                      update({
                        benefits: { ...d.benefits, [language]: e.target.value },
                      })
                    }
                  />
                </label>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const names = { ...d.names },
                      benefits = { ...d.benefits }
                    for (const k of languages) {
                      names[k] ||= names[language]
                      benefits[k] ||= benefits[language]
                    }
                    update({ names, benefits })
                  }}
                >
                  {t.copy}
                </Button>
                <hr />
                {base ? (
                  <strong>{t.join}</strong>
                ) : (
                  <AmountField
                    label={t.spend}
                    value={d.threshold}
                    on={(v) => {
                      update({ threshold: v })
                      setSample(v)
                    }}
                  />
                )}
                {!ordered.length && !invalidRate && (
                  <small role="alert">{t.invalid}</small>
                )}
                <label>
                  {t.rate} · %
                  <input
                    dir="ltr"
                    inputMode="decimal"
                    maxLength={20}
                    value={d.rate}
                    aria-invalid={invalidRate}
                    onChange={(e) => update({ rate: e.target.value })}
                  />
                </label>
                {invalidRate ? (
                  <small role="alert">{t.invalidRate}</small>
                ) : (
                  <p>
                    {previous &&
                      rate < parse(previous.rate, 2) &&
                      t.reduced + " "}
                    {t.protect}
                  </p>
                )}
                {active.some((v, i) => i > 0 && v.bps < active[i - 1].bps) && (
                  <strong>{t.less}</strong>
                )}
                <hr />
                <h3>{t.finish}</h3>
                <div className={s.gallery}>
                  {finishes.map((material) => (
                    <Button
                      type="button"
                      key={material}
                      variant="unstyled"
                      aria-pressed={material === d.material}
                      onClick={() =>
                        update({
                          material,
                          color:
                            material === "custom"
                              ? d.color || metals.custom
                              : "",
                        })
                      }
                    >
                      <span
                        style={{
                          backgroundColor:
                            material === "custom" && validColor && d.color
                              ? d.color
                              : metals[material],
                        }}
                      />
                      {t[material]}
                    </Button>
                  ))}
                </div>
                {(d.material === "custom" || d.color) && (
                  <>
                    <div className={s.row}>
                      <input
                        type="color"
                        aria-label={t.custom}
                        value={validColor ? d.color : metals.custom}
                        onChange={(e) => update({ color: e.target.value })}
                      />
                      <label>
                        HEX
                        <input
                          dir="ltr"
                          maxLength={7}
                          aria-invalid={!validColor}
                          value={d.color}
                          onChange={(e) => update({ color: e.target.value })}
                        />
                      </label>
                      <Button
                        variant="ghost"
                        type="button"
                        onClick={() => update({ color: metals.custom })}
                      >
                        {t.reset}
                      </Button>
                    </div>
                    {!validColor && <small role="alert">HEX · #43316D</small>}
                    <div className={s.row}>
                      {["#502756", "#185264", "#bc785e", "#f3e1ab"].map(
                        (color) => (
                          <Button
                            key={color}
                            variant="outline"
                            type="button"
                            onClick={() => update({ color })}
                          >
                            <span
                              className="size-4 rounded-full"
                              style={{ backgroundColor: color }}
                            />
                            {color}
                          </Button>
                        )
                      )}
                    </div>
                  </>
                )}
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <div className={s.row}>
              <Button
                type="submit"
                disabled={
                  !valid ||
                  (!differences.length && previous?.archived === d.archived)
                }
              >
                {busy ? "…" : t.review}
              </Button>
              <Button type="button" variant="ghost" onClick={close}>
                {t.cancel}
              </Button>
            </div>
          </div>
          <aside className={s.stack}>
            <h3 tabIndex={-1} id="level-preview">
              {t.preview}
            </h3>
            {card(d, language, personal)}
            <label className={s.row}>
              <input
                type="checkbox"
                checked={personal}
                onChange={() => toggle(!personal)}
              />
              {t.personal}
            </label>
            {personal && (
              <label>
                {t.holder}
                <input
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
            {d.benefits[language] && <p dir="auto">{d.benefits[language]}</p>}
            <AmountField label={t.bill} value={bill} on={setBill} />
            {savings(rate)}
            {simulate}
            <Button
              className={s.mobile}
              variant="outline"
              type="button"
              onClick={() => jump("level-start")}
            >
              {t.back}
            </Button>
          </aside>
        </fieldset>
      </form>
      {simulator}
      <Dialog
        open={!!review}
        onOpenChange={(open) => {
          if (!open) confirm(undefined)
        }}
      >
        <DialogContent
          dir={l === "ar" ? "rtl" : "ltr"}
          closeLabel={t.cancel}
          className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-xl sm:p-6"
        >
          <DialogTitle className="pe-9 font-sans text-xl font-semibold tracking-tight">
            {action} · {d.names[l]}
          </DialogTitle>
          <DialogDescription>
            {previous && rate < parse(previous.rate, 2) && t.reduced + " "}
            {t.protect}
          </DialogDescription>
          {review && (
            <div className={s.stack}>
              {d.archived && <p>{t.warn}</p>}
              {differences.map(([key, a, b]) => (
                <div key={key} className={s.bar}>
                  <span>{key}</span>
                  <bdi>
                    {a || "—"} → {b || "—"}
                  </bdi>
                </div>
              ))}
              <hr />
              {[
                [t.promotions, review.promotions],
                [t.increase, review.increases],
                [t.lower, review.protected],
                [t.retained, review.retained],
              ].map(([key, value]) => (
                <div key={key} className={s.bar}>
                  {key}
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => confirm(undefined)}>
              {t.cancel}
            </Button>
            <Button
              onClick={() => {
                confirm(undefined)
                view.save({
                  action: "tiers",
                  tiers: rows,
                  impact: review?.token,
                })
              }}
            >
              {t.publish}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
