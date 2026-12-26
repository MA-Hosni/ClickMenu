"use client"

import { Gift } from "lucide-react"
import type { Language } from "@/lib/types"
import { formatTndPrice } from "@/lib/money"
import { pickText } from "@/lib/text"
import type { Award } from "@/features/loyalty/wallet"
import { useWallet } from "@/features/storefront/useWallet"
import { rewards } from "@/features/storefront/i18n/rewards"
import { Button } from "@/components/ui/button"

function title(a: Award, l: Language) {
  return a.kind === "fixed"
    ? formatTndPrice(a.value!, l)
    : a.kind === "percent"
      ? a.value! / 100 + "%"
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
  if (!w.choices.length && !w.draft && !w.failed) return null
  return (
    <section
      className="grid gap-2 rounded-2xl border bg-card p-3 [overflow-wrap:anywhere]"
      aria-busy={w.busy}
    >
      <h3 className="text-xl">{t.wallet}</h3>
      {w.choices.map((c) => (
        <Button
          variant="unstyled"
          key={c.award.id + c.key}
          disabled={w.busy}
          aria-pressed={c === w.selected}
          className="min-h-12 rounded-xl border p-3 text-start text-sm aria-pressed:border-primary aria-pressed:bg-primary/10 motion-safe:transition-colors"
          onClick={() => void w.choose(c)}
          type="button"
        >
          <span className="flex flex-wrap justify-between gap-1">
            <strong>
              {c === w.selected ? t.selected : t.apply} · {t[c.award.origin]}
            </strong>
            <bdi>−{formatTndPrice(c.bill.discount, l)}</bdi>
          </span>
          <bdi>{title(c.award, l)}</bdi>
          {!!c.award.min && (
            <small className="block">
              {t.min} <bdi>{formatTndPrice(c.award.min, l)}</bdi>
            </small>
          )}
          {!!c.award.max && (
            <small className="block">
              {t.max} <bdi>{formatTndPrice(c.award.max, l)}</bdi>
            </small>
          )}
          {c.line?.item && (
            <span className="block">
              {t.unit} · {pickText(c.line.item.name, l)}
              {c.line.options.map((o) => " · " + pickText(o.label, l))} · {c.award.extras ? t.extras : t.base}
            </span>
          )}
        </Button>
      ))}
      {(w.failed || (w.draft && !w.selected)) && (
        <Button variant="unstyled" type="button" className="min-h-11 underline" onClick={w.refresh}>
          {t.error} {t.retry}
        </Button>
      )}
      {w.draft && (
        <Button
          variant="unstyled"
          type="button"
          className="min-h-11 underline"
          disabled={w.busy}
          onClick={() => void w.choose()}
        >
          {t.remove}
        </Button>
      )}
      {w.selected && (
        <p role="status">
          {t.total} <bdi>{formatTndPrice(w.selected.bill.net, l)}</bdi>
        </p>
      )}
    </section>
  )
}
