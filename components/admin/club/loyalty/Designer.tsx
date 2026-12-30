import { useState, type ReactNode } from "react"
import { Minus, Plus, RotateCcw, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog"
import { StampCard } from "@/components/customer/club/Levels"
import { benefits } from "@/features/storefront/i18n/benefits"
import { amount } from "@/features/admin/club/terms"
import { formatMajorUnitsInput, formatMinorUnits } from "@/lib/money"
import { simulate, validateProgram, type Step, type Program } from "@/features/loyalty/program"
import type { Impact } from "@/features/admin/club/program"
import type { View } from "../view"
import { icons } from "../rewards/Preview"
import { Creator } from "../rewards/Creator"
import { Picker, useRewards } from "./Picker"
import s from "./program.module.css"

function PrizeIcon({ kind }: { kind?: string }) {
  const Icon = icons[kind as keyof typeof icons]
  return Icon ? <Icon size={17} aria-hidden /> : null
}
function Toggle({ label, value, on }: { label: string; value: boolean; on: (b: boolean) => void }) {
  return (
    <div className={s.row}>
      <Button
        variant="unstyled"
        className={s.toggle}
        role="switch"
        aria-label={label}
        aria-checked={value}
        onClick={() => on(!value)}
      />
      {label}
    </div>
  )
}
function number(v: string, decimal = false) {
  try {
    return amount(v, decimal ? 3 : 0)
  } catch {
    return -1
  }
}
function integer(n: number) {
  return n > 0 && n <= 2147483647
}
function Stepper({
  label,
  name,
  value,
  on,
  min = 1,
  max = 2147483647,
}: {
  label: string
  name: string
  value: string
  on: (s: string) => void
  min?: number
  max?: number
}) {
  return (
    <div className={s.numbers}>
      <Button
        variant="outline"
        size="icon"
        aria-label={"− " + label}
        disabled={Number(value) <= min}
        onClick={() => on(String(Math.max(min, Number(value) - 1)))}
      >
        <Minus />
      </Button>
      <input
        dir="ltr"
        name={name}
        inputMode="numeric"
        aria-label={label}
        value={value}
        onChange={(e) => on(e.target.value)}
      />
      <Button
        variant="outline"
        size="icon"
        aria-label={"+ " + label}
        disabled={Number(value) >= max}
        onClick={() => on(String(Math.min(max, Number(value) + 1)))}
      >
        <Plus />
      </Button>
    </div>
  )
}

export function Designer({ view, levels }: { view: View; levels: ReactNode }) {
  const { data, query, go } = view
  const { t } = useRewards(view)
  const tab = query.program ?? "stamps"
  return (
    <div className={s.page}>
      <nav className={s.tabs}>
        {(["stamps", "points", "levels"] as const).map((k) => (
          <Button
            variant="ghost"
            key={k}
            aria-current={tab === k ? "page" : undefined}
            onClick={() => {
              if (tab !== k) go({ section: "loyalty", program: k })
            }}
          >
            {t(k)}
          </Button>
        ))}
      </nav>
      {tab === "levels" ? levels : <Editor view={view} points={tab === "points"} original={data.program!} />}
    </div>
  )
}

function Editor({ view, points, original }: { view: View; points: boolean; original: Program }) {
  const { get, available, describe, t, saved, l, w, money } = useRewards(view)
  const { data, changed, setChanged } = view
  const { config: c } = data
  const initial = data.paused ?? c
  const b = benefits[l]
  const [enabled, enable] = useState(points ? original.active : !!c.goal)
  const [goal, setGoal] = useState(String(initial.goal ?? 10))
  const [daily, limit] = useState(String(initial.daily))
  const [customLimit, customizeLimit] = useState(initial.daily !== 1)
  const [customMin, customizeMin] = useState(Number(initial.minimum) !== 1)
  const [minimum, setMin] = useState(formatMajorUnitsInput(Number(initial.minimum)))
  const [reward, select] = useState(initial.reward ?? "")
  const [welcome, bonus] = useState(String(original.welcome))
  const [rate, setRate] = useState(String(original.rate))
  const [steps, setSteps] = useState(original.steps)
  const [edit, setEdit] = useState<Step>()
  const [threshold, reach] = useState("")
  const [spend, pay] = useState(points ? "50" : "20")
  const [progress, visit] = useState("0")
  const [replay, play] = useState(0)
  const [review, confirm] = useState<Impact[]>()
  const [choices, choose] = useState<Record<string, string>>({})
  const [error, fail] = useState("")
  const [working, wait] = useState(false)
  const change =
    <T,>(fn: (value: T) => void) =>
    (v: T) => {
      fn(v)
      setChanged(true)
      fail("")
    }
  const p = { active: enabled, welcome: number(welcome), rate: number(rate), steps }
  const n = number(goal),
    d = number(daily),
    min = number(minimum, true),
    bill = number(spend, true)
  const valid = points
    ? validateProgram(p) &&
      !edit &&
      (enabled ||
        !steps.some(
          (s) =>
            s.active &&
            !original.steps.some((old) => old.active && old.id === s.id && old.threshold <= s.threshold)
        )) &&
      (!enabled ||
        steps.every((step) => {
          const o = get(step.reward)
          return !step.active || (!!o && available(o))
        }))
    : !enabled ||
      (integer(n) && integer(d) && min > 0 && (!reward || (!!get(reward) && available(get(reward)!))))
  const result = simulate(p, Math.max(0, bill))
  const earned = enabled && bill >= min ? Math.max(0, Math.min(n, number(progress))) : 0
  const current = points ? original.active : !!c.goal
  const compared = (before: unknown, after: unknown) =>
    before === after ? String(after) : before + " → " + after
  const summary = [
    compared(t(current ? "active" : "paused"), t(enabled ? "active" : "paused")),
    ...(points
      ? [
          t("welcome") + " · " + compared(original.welcome, p.welcome),
          t("rate") + " · " + compared(original.rate, p.rate),
          ...steps.flatMap((step) => {
            const old = original.steps.find((o) => o.id === step.id)
            const details = (a: Step) =>
              a.threshold + " · " + describe(a.reward) + " · " + t(a.active ? "active" : "archive")
            return old && details(old) === details(step)
              ? []
              : [compared(old ? details(old) : "+", details(step))]
          }),
          t("preserved"),
        ]
      : [
          ...(enabled
            ? [
                t("required") + " · " + compared(c.goal ?? "—", n),
                compared(describe(c.reward ?? ""), describe(reward)),
                t("minimum") + " · " + compared(money(c.minimum), money(Math.max(0, min))),
                w("daily") + " · " + compared(c.daily, d),
              ]
            : []),
          t("frozen"),
          t("due") + " · " + (enabled && reward ? data.pending?.count : 0),
        ]),
  ]
  async function check() {
    if (!valid) {
      fail(t("invalid"))
      return
    }
    choose({})
    if (!points) {
      confirm([])
      return
    }
    wait(true)
    try {
      const response = await fetch("/api/admin/club", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "read", section: "loyalty", preview: p }),
        signal: AbortSignal.timeout(20000),
      })
      if (response.status === 401) {
        view.expire()
        return
      }
      if (!response.ok) throw Error()
      const fresh = await response.json()
      if (fresh.config.revision !== c.revision) {
        fail(w("stale"))
        return
      }
      confirm(fresh.audience)
    } catch {
      fail(w("error"))
    } finally {
      wait(false)
    }
  }
  function publish() {
    confirm(undefined)
    view.save(
      points
        ? { action: "points", program: p, impact: review, choices }
        : { action: "stamps", enabled, goal, daily, minimum, reward, pending: data.pending?.token }
    )
  }
  function put(step: Step) {
    const next = [...steps.filter((s) => s.id !== step.id), step].sort((a, b) => a.threshold - b.threshold)
    if (!validateProgram({ ...p, steps: next })) {
      fail(t("invalid"))
      return
    }
    change(setSteps)(next)
    setEdit(undefined)
  }
  function start(step: Step) {
    setEdit(step)
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[name="threshold"]')?.focus())
    reach(step.threshold ? String(step.threshold) : "")
    setChanged(true)
  }
  const included = review?.reduce((sum, row) => sum + (choices[row.id] === "include" ? row.count : 0), 0) ?? 0
  if (view.creating)
    return (
      <Creator
        editor={{ mode: "create" }}
        view={view}
        close={() => view.switchEditor(() => view.setCreating(false))}
      />
    )
  return (
    <>
      <div className={s.grid}>
        <form
          data-edit="program"
          inert={working}
          onSubmit={(event) => {
            event.preventDefault()
            void check()
          }}
        >
          <section>
            <div className={s.bar}>
              <h2>{t(points ? "points" : "stamps")}</h2>
              <Toggle label={t(enabled ? "active" : "paused")} value={enabled} on={change(enable)} />
            </div>
            <p>
              {enabled
                ? t(points ? "pointLead" : "stampLead")
                : points
                  ? t("preserved")
                  : t("stop") + " " + t("frozen")}
            </p>
          </section>
          {!points ? (
            <>
              <section>
                <h3>{t("required")}</h3>
                <p>{t("goalHelp")}</p>
                <Stepper name="goal" label={t("required")} value={goal} on={change(setGoal)} />
                <div className={s.row}>
                  {[5, 8, 10, 12, 15, 20].map((x) => (
                    <Button
                      key={x}
                      variant={n === x ? "default" : "outline"}
                      aria-pressed={n === x}
                      onClick={() => change(setGoal)(String(x))}
                    >
                      {x}
                    </Button>
                  ))}
                </div>
              </section>
              <section>
                <h3>{t("reward")}</h3>
                {!reward && <p>{t("pending")}</p>}
                <Picker view={view} value={reward} choose={change(select)} later />
              </section>
              <section>
                <Toggle
                  label={t("minimum")}
                  value={customMin}
                  on={(x) => {
                    customizeMin(x)
                    change(setMin)(x ? "15" : "0.001")
                  }}
                />
                {!customMin ? (
                  <p>{t("positive")}</p>
                ) : (
                  <label className={s.row}>
                    TND{" "}
                    <input
                      name="minimum"
                      inputMode="decimal"
                      dir="ltr"
                      value={minimum}
                      onChange={(e) => change(setMin)(e.target.value)}
                    />
                  </label>
                )}
                <Toggle
                  label={t("daily")}
                  value={customLimit}
                  on={(x) => {
                    customizeLimit(x)
                    change(limit)(x ? "2" : "1")
                  }}
                />
                {!customLimit ? (
                  <p>{t("once")}</p>
                ) : (
                  <Stepper label={w("daily")} name="daily" value={daily} on={change(limit)} />
                )}
                <p>{t("frozen")}</p>
              </section>
            </>
          ) : (
            <>
              <section>
                <Toggle
                  label={t("welcome")}
                  value={welcome !== "0"}
                  on={(x) => change(bonus)(x ? "250" : "0")}
                />
                {welcome !== "0" && (
                  <Stepper min={0} name="welcome" label={t("welcome")} value={welcome} on={change(bonus)} />
                )}
                <p>{t("newOnly")}</p>
              </section>
              <section>
                <h3>{t("rate")}</h3>
                <Stepper name="rate" label={t("rate")} value={rate} max={1000} on={change(setRate)} />
                <p>{t("prospective")}</p>
                {enabled && p.rate > 0 && (
                  <div className={s.bar}>
                    {[10, 25, 50].map((x) => (
                      <small key={x}>
                        {x} TND → {p.rate * x} {t("points")}
                      </small>
                    ))}
                  </div>
                )}
              </section>
              <section>
                <h3>{t("milestones")}</h3>
                <p>{t("automatic")}</p>
                {steps.map((step) => (
                  <div className={s.step} key={step.id} data-archived={!step.active}>
                    <b className={s.row}>
                      <PrizeIcon kind={get(step.reward)?.kind} />
                      {step.threshold} {t("points")} · {t(step.active ? "active" : "archived")}
                    </b>
                    <p>{describe(step.reward)}</p>
                    <div className={s.row}>
                      <Button variant="outline" disabled={!enabled || !!edit} onClick={() => start(step)}>
                        {t(step.active ? "edit" : "restore")}
                      </Button>
                      {step.active && (
                        <Button
                          variant="ghost"
                          disabled={!!edit}
                          onClick={() => {
                            const prior = original.steps.find((a) => a.id === step.id)
                            if (prior) put({ ...prior, active: false })
                            else change(setSteps)(steps.filter((a) => a !== step))
                          }}
                        >
                          {t("archive")}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
                {edit ? (
                  <div className={s.box}>
                    <label>
                      {t("reach")}
                      <input
                        name="threshold"
                        inputMode="numeric"
                        value={threshold}
                        onChange={(e) => reach(e.target.value)}
                      />
                    </label>
                    <Picker
                      view={view}
                      value={edit.reward}
                      choose={(id) => setEdit({ ...edit, reward: id })}
                    />
                    <div className={s.row}>
                      <Button onClick={() => put({ ...edit, threshold: number(threshold), active: true })}>
                        {t("saved")}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setEdit(undefined)
                          fail("")
                        }}
                      >
                        {t("cancel")}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    disabled={!enabled}
                    onClick={() =>
                      start({ id: "new:" + crypto.randomUUID(), threshold: 0, reward: "", active: true })
                    }
                  >
                    <Plus />
                    {t("add")}
                  </Button>
                )}
              </section>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className={s.row + " " + s.actions}>
            <Button type="submit" disabled={!changed || working || !!edit}>
              {t(working ? "busy" : "review")}
            </Button>
            <Button variant="ghost" onClick={() => view.go(view.query)}>
              {t("cancel")}
            </Button>
            {changed && <small>{t("changes")}</small>}
          </div>
        </form>
        <aside className={s.preview}>
          <div>
            <small>{t("custom")}</small>
            <h2>{t("try")}</h2>
          </div>
          {!points && integer(n) && (
            <StampCard
              key={replay}
              earned={earned}
              goal={n}
              name={c.brand || saved.settings.name}
              label={b.stamps}
            />
          )}
          <label>
            {t(points ? "spend" : "bill")} · TND
            <input
              inputMode="decimal"
              dir="ltr"
              name="sample"
              value={spend}
              onChange={(e) => pay(e.target.value)}
            />
          </label>
          {bill < 0 ? (
            <p role="alert">{t("invalid")}</p>
          ) : points ? (
            <>
              <div className={s.row}>
                {[0, 20, 50, 100, 150].map((x) => (
                  <Button
                    key={x}
                    variant={bill === x * 1000 ? "default" : "outline"}
                    onClick={() => pay(String(x))}
                  >
                    {x}
                  </Button>
                ))}
              </div>
              <div aria-live="polite" className={s.box}>
                <small>{t("total")}</small>
                <strong className={s.amount}>{result.total}</strong>
                <p>
                  {t("welcome")} +{enabled ? p.welcome : 0} · {t("earned")} +{result.earned}
                </p>
                {result.next && (
                  <b>
                    {t("left")} · {result.next.threshold - result.total}
                  </b>
                )}
                {!result.unlocked.length && <small>{t("none")}</small>}
              </div>
              {enabled &&
                steps
                  .filter((a) => a.active)
                  .map((step) => (
                    <div className={s.step} key={step.id}>
                      <b>
                        {step.threshold} ·{" "}
                        {result.total >= step.threshold ? (
                          <>
                            <Check className="inline" size={16} /> {t("unlocked")}
                          </>
                        ) : (
                          t("points")
                        )}
                      </b>
                      <p>{describe(step.reward)}</p>
                    </div>
                  ))}
            </>
          ) : (
            <>
              <div className={s.bar}>
                <b>{t("visits")}</b>
                <Button variant="ghost" onClick={() => play(replay + 1)}>
                  <RotateCcw />
                  {t("replay")}
                </Button>
              </div>
              <Stepper name="visits" min={0} max={n} value={progress} label={t("visits")} on={visit} />
              <div aria-live="polite" className={s.box}>
                <b>
                  {t("eligible")} · {earned} / {n}
                </b>
                <p>{!enabled ? t("stop") : valid ? b.rule(formatMinorUnits(min, l), d) : t("invalid")}</p>
                {enabled && <p>{reward ? describe(reward) : t("pending")}</p>}
              </div>
            </>
          )}
        </aside>
      </div>
      {review && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v) confirm(undefined)
          }}
        >
          <DialogContent
            dir={l === "ar" ? "rtl" : "ltr"}
            className="max-h-[88dvh] overflow-y-auto p-6 sm:max-w-lg"
          >
            <DialogTitle>{t("review")}</DialogTitle>
            <DialogDescription className="leading-relaxed whitespace-pre-line">
              {summary.join("\n")}
            </DialogDescription>
            {review
              .filter((a) => a.count > 0)
              .map((row) => (
                <fieldset key={row.id} className="grid gap-3">
                  <legend>
                    {steps.find((a) => a.id === row.id)?.threshold} · {t("count")} · {row.count}
                  </legend>
                  {(["include", "future"] as const).map((option) => (
                    <label key={option} className="flex items-center gap-3 text-sm">
                      <input
                        type="radio"
                        name={row.id}
                        checked={choices[row.id] === option}
                        onChange={() => choose({ ...choices, [row.id]: option })}
                      />
                      {t(option)}
                    </label>
                  ))}
                </fieldset>
              ))}
            {included > 5000 && <p role="alert">{t("limit")}</p>}
            <DialogFooter>
              <Button variant="outline" onClick={() => confirm(undefined)}>
                {t("cancel")}
              </Button>
              <Button
                disabled={included > 5000 || review.some((row) => row.count && !choices[row.id])}
                onClick={publish}
              >
                {t("publish")}
                {included ? " · " + included : ""}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
