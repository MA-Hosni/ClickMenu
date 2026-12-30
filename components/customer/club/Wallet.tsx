"use client"

import { useId, useRef, useState } from "react"
import { ChevronDown, Gift } from "lucide-react"
import type { Language } from "@/lib/types"
import { formatTndPrice } from "@/lib/money"
import { pickText } from "@/lib/text"
import type { Award } from "@/features/loyalty/wallet"
import { useWallet } from "@/features/storefront/useWallet"
import { rewards } from "@/features/storefront/i18n/rewards"
import { Button } from "@/components/ui/button"

import { rewardLabel,formatPercent } from "@/features/storefront/i18n/benefits"

function title(a: Award, l: Language) {
  if(a.max) return rewardLabel(l,a.kind,a.value,a.max,a.targetName?.[l])
  return a.kind === "fixed"
    ? formatTndPrice(a.value!, l)
    : a.kind === "percent"
      ? formatPercent(a.value!,l)
      : rewards[l][a.kind]
}

export function Wallet({
  language: l,
  generation,
  className,
}: {
  className: string
  language: Language
  generation: string
}) {
  const t = rewards[l]
  const { awards, failed, loaded, refresh } = useWallet({ generation })
  return (
    <section className={className} data-wallet="">
      <h2>{t.wallet}</h2>
      <div className="grid min-w-0 gap-3">
        {failed ? (
          <Button variant="unstyled" className="min-h-11 underline" onClick={refresh}>
            {t.error} {t.retry}
          </Button>
        ) : !loaded ? (
          <span role="status">…</span>
        ) : !awards.length ? (
          <p>{t.empty}</p>
        ) : (
          awards.map((a) => {
            const date = (instant: number) =>
              new Date(instant).toLocaleDateString(l, { timeZone: a.zone, dateStyle: "medium" })
            return (
              <details
                key={a.id}
                className="group rounded-2xl border border-current/20 p-4 [overflow-wrap:anywhere] motion-safe:animate-in motion-safe:fade-in"
              >
                <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3">
                  <Gift aria-hidden className="shrink-0" />
                  <span className="min-w-0 flex-1">
                    <small>
                      {t[a.origin]} · {t[a.state]}
                    </small>
                    <strong className="block text-lg">
                      <bdi>{title(a, l)}</bdi>
                    </strong>
                    <span className="text-sm">
                      <bdi>{date(a.starts)}</bdi> – <bdi>{date(a.expires - 1)}</bdi>
                    </span>
                  </span>
                </summary>
                <div className="mt-3 grid gap-2 border-t border-current/20 pt-3 text-sm">
                  {a.labels?.[l] && <bdi>{a.labels[l]}</bdi>}
                  {a.labels?.description?.[l] && <bdi>{a.labels.description[l]}</bdi>}
                  {a.targetName && <bdi>{pickText(a.targetName, l)}</bdi>}
                  {a.value === null && <p>{a.extras ? t.extras : t.base}</p>}
                  {!!a.min && (
                    <p>
                      {t.min} <bdi>{formatTndPrice(a.min, l)}</bdi>
                    </p>
                  )}
                  {!!a.max && (
                    <p>
                      {t.max} <bdi>{formatTndPrice(a.max, l)}</bdi>
                    </p>
                  )}
                  {["available", "restored"].includes(a.state) && <p>{t.checkout}</p>}
                </div>
              </details>
            )
          })
        )}
      </div>
    </section>
  )
}

export function CartRewards({
  wallet: w,
  language: l,
}: {
  wallet: ReturnType<typeof useWallet>
  language: Language
}) {
  const t = rewards[l]
  const [open, setOpen] = useState(false)
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const selected = w.selected
  const count = new Set(w.choices.map((c) => c.award.id)).size
  async function choose(choice?: typeof selected) {
    if (await w.choose(choice)) {
      setOpen(false)
      trigger.current?.focus()
    }
  }
  if (!count && !w.draft && !w.failed) return null
  return (
    <section
      data-cart-wallet=""
      className="grid min-w-0 gap-1 rounded-2xl border bg-card px-3 py-1 [overflow-wrap:anywhere] has-[[data-selected-reward]]:border-primary/40 has-[[data-selected-reward]]:bg-primary/5"
      aria-busy={w.busy}
    >
      <div role="status" aria-atomic="true">
        {selected && (
          <div
            key={selected.award.id + selected.key}
            data-selected-reward=""
            className="pt-2 text-sm motion-safe:animate-in motion-safe:fade-in"
          >
            <div className="flex flex-wrap justify-between gap-1 font-semibold">
              <span>
                {t.selected} · {t[selected.award.origin]}
              </span>
              <bdi>−{formatTndPrice(selected.bill.discount, l)}</bdi>
            </div>
            <bdi>{title(selected.award, l)}</bdi>
            {selected.line?.item && (
              <>
                {" "}
                · <bdi>{pickText(selected.line.item.name, l)}</bdi>
              </>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
        <Button
          ref={trigger}
          type="button"
          variant="unstyled"
          aria-expanded={open}
          aria-controls={id}
          className="flex min-h-11 flex-1 items-center gap-2 text-start font-semibold hover:text-primary"
          onClick={() => setOpen(!open)}
        >
          <Gift aria-hidden size={18} className="shrink-0" />
          {selected ? t.change : t.selector}
          {!selected && <bdi>{count}</bdi>}
          <ChevronDown
            aria-hidden
            size={16}
            className={
              open ? "rotate-180 motion-safe:transition-transform" : "motion-safe:transition-transform"
            }
          />
        </Button>
        {w.draft && (
          <Button
            variant="unstyled"
            type="button"
            className="min-h-11 underline underline-offset-4"
            disabled={w.busy}
            onClick={() => void choose()}
          >
            {t.remove}
          </Button>
        )}
      </div>
      {(w.failed || (w.draft && !selected)) && (
        <div role="alert" className="text-sm">
          {t.error}{" "}
          <Button
            variant="unstyled"
            type="button"
            className="min-h-11 underline"
            disabled={w.busy}
            onClick={w.refresh}
          >
            {t.retry}
          </Button>
        </div>
      )}
      <div id={id} hidden={!open}>
        {open && (
          <div className="grid gap-2 pb-2 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1">
            {w.choices.map((c) => (
              <Button
                variant="unstyled"
                key={c.award.id + c.key}
                disabled={w.busy}
                aria-pressed={c === selected}
                className="grid min-h-12 gap-1 rounded-xl border p-3 text-start text-sm hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary/10 motion-safe:transition-colors"
                onClick={() => void choose(c)}
                type="button"
              >
                <span className="flex flex-wrap justify-between gap-1">
                  <strong>
                    {c === selected ? t.selected : t.apply} · {t[c.award.origin]}
                  </strong>
                  <bdi>−{formatTndPrice(c.bill.discount, l)}</bdi>
                </span>
                {c.award.labels?.[l] && <bdi>{c.award.labels[l]}</bdi>}
                <bdi>{title(c.award, l)}</bdi>
                {c.line?.item && (
                  <span>
                    {t.unit} · <bdi>{pickText(c.line.item.name, l)}</bdi>
                    {c.line.options.map((o) => " · " + pickText(o.label, l))} ·{" "}
                    {c.award.extras ? t.extras : t.base}
                  </span>
                )}
                {!!c.award.min && (
                  <small>
                    {t.min} <bdi>{formatTndPrice(c.award.min, l)}</bdi>
                  </small>
                )}
                {!!c.award.max && (
                  <small>
                    {t.max} <bdi>{formatTndPrice(c.award.max, l)}</bdi>
                  </small>
                )}
                <small className="text-muted-foreground">
                  <bdi>{new Date(c.award.starts).toLocaleDateString(l, { timeZone: c.award.zone })}</bdi> –{" "}
                  <bdi>{new Date(c.award.expires - 1).toLocaleDateString(l, { timeZone: c.award.zone })}</bdi>
                </small>
              </Button>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
