"use client"

import { useLayoutEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { formatTndPrice } from "../../../lib/money"
import type { Language } from "../../../lib/types"
import { copy } from "../../../features/storefront/i18n/copy"
import {
  createDineInIdempotencyKey,
  visitDestinations,
  type VisitDestination,
} from "../../../features/storefront/dine-in-order"
import type { useDineInCheckout } from "../../../features/storefront/useDineInCheckout"

type Checkout = ReturnType<typeof useDineInCheckout>
type Cancel = NonNullable<
  NonNullable<Checkout["session"]>["rounds"][number]["cancel"]
>
type Props = { checkout: Checkout; language: Language }

export function VisitNavigation({
  checkout,
  language,
  active,
  navigate,
  quantity,
}: Props & {
  active?: VisitDestination
  navigate: (view: VisitDestination) => void
  quantity: number
}) {
  const t = copy[language]
  const views = visitDestinations(checkout.ownership, !!checkout.session)
  if (!views.length) return null
  const cart =
    checkout.receipt || checkout.completedOrderId
      ? t.visitReceipt
      : checkout.pending
        ? t.visitSaved
        : t.visitCart + (quantity ? " (" + quantity + ")" : "")
  return (
    <nav
      aria-label={t.sessionBill}
      className={
        active
          ? "flex border-b border-border px-2"
          : "fixed start-1/2 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-10 flex w-[min(92%,26rem)] -translate-x-1/2 rounded-[2rem] bg-primary p-1 text-primary-foreground shadow-lg rtl:translate-x-1/2 print:hidden [body:has([data-modal])_&]:opacity-0"
      }
    >
      {views.map((view) => (
        <Button
          variant="unstyled"
          key={view}
          type="button"
          aria-current={active === view ? "page" : undefined}
          className={
            "min-h-12! min-w-0 flex-auto px-1 py-1 text-sm font-semibold [overflow-wrap:anywhere] " +
            (active
              ? "border-b-2 border-transparent hover:bg-primary-tint aria-[current=page]:border-primary aria-[current=page]:text-primary"
              : "rounded-3xl hover:bg-primary-veil")
          }
          onClick={() => navigate(view)}
        >
          {view === "cart"
            ? cart
            : view === "orders"
              ? t.visitOrders
              : t.visitBill}
        </Button>
      ))}
    </nav>
  )
}

// Owned above the portal. Closing the sheet or switching pages cannot drop an
// in-flight guard or change the key of an uncertain, still eligible command.
export function useVisitCommand(checkout: Checkout) {
  const { claim, tableToken, session, refreshContext } = checkout
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<{ claim: string; request: boolean }>()
  const running = useRef(false)
  const currentTable = useRef(tableToken)
  useLayoutEffect(() => {
    currentTable.current = tableToken
    return () => {
      currentTable.current = ""
    }
  }, [tableToken])
  const retries = useRef(new Map<string, string>())
  async function send(cancel?: Cancel) {
    if (running.current || !claim || !session) return
    if (
      cancel
        ? !session.rounds.some(
            (r) => r.status === "pending" && r.cancel === cancel
          )
        : session.requested
    )
      return
    const body = JSON.stringify({
      tableToken,
      claim,
      action: cancel ? "cancel" : "request",
      ...cancel,
    })
    running.current = true
    setBusy(true)
    setFailure(undefined)
    try {
      const key = retries.current.get(body) ?? createDineInIdempotencyKey()
      retries.current.set(body, key)
      const response = await fetch("/api/dine-in/session", {
        method: "POST",
        body,
        signal: AbortSignal.timeout(10000),
        headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      })
      if (!response.ok) throw new Error()
      retries.current.delete(body)
    } catch {
      setFailure({ claim, request: !cancel })
    } finally {
      if (currentTable.current === tableToken) await refreshContext()
      running.current = false
      setBusy(false)
    }
  }
  return {
    busy,
    failed:
      failure?.claim === claim &&
      !!claim &&
      !(failure?.request && session?.requested),
    send,
  }
}

function Cancellation({
  language,
  cancel,
  command,
}: {
  language: Language
  cancel: Cancel
  command: ReturnType<typeof useVisitCommand>
}) {
  const t = copy[language]
  const [confirm, setConfirm] = useState(false)
  const first = useRef<HTMLButtonElement>(null)
  const group = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = group.current
    return () => {
      if (node?.contains(document.activeElement))
        node.closest("section")?.focus({ preventScroll: true })
    }
  }, [])
  function toggle(next: boolean) {
    setConfirm(next)
    first.current?.focus()
  }
  return (
    <div
      ref={group}
      onKeyDown={(event) => {
        if (confirm && event.key === "Escape") {
          event.stopPropagation()
          toggle(false)
        }
      }}
    >
      {confirm && <p className="font-medium">{t.visitConfirm}</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          ref={first}
          className="min-h-11"
          variant={confirm ? "outline" : "link"}
          disabled={command.busy}
          onClick={() => toggle(!confirm)}
        >
          {confirm ? t.visitKeep : t.cancelRound}
        </Button>
        {confirm && (
          <Button
            variant="destructive"
            className="min-h-11"
            disabled={command.busy}
            onClick={() => {
              const section = group.current?.closest("section")
              section?.focus({ preventScroll: true })
              section?.closest("[data-drawer]")?.scrollTo(0, 0)
              setConfirm(false)
              void command.send(cancel)
            }}
          >
            {t.visitCancel}
          </Button>
        )}
      </div>
    </div>
  )
}

export default function SessionBill({
  checkout,
  language,
  bill,
  command,
  hasDraft,
}: Props & {
  bill: boolean
  command: ReturnType<typeof useVisitCommand>
  hasDraft: boolean
}) {
  const { session, claim, ownership, refreshContext } = checkout
  const t = copy[language]
  const section = useRef<HTMLElement>(null)
  if (!session)
    return (
      <section ref={section} tabIndex={-1} className="p-5">
        <p role="status">
          {ownership === "available" || ownership === "changed"
            ? t.visitEnded
            : t.visitUnavailable}
        </p>
        {ownership !== "available" && (
          <Button
            variant="link"
            onClick={() => {
              section.current?.focus()
              void refreshContext()
            }}
          >
            {t.dineRefreshAccess}
          </Button>
        )}
      </section>
    )
  const labels: Record<string, string> = {
    pending: t.trackingStatusPending,
    confirmed: t.trackingStatusConfirmed,
    preparing: t.trackingStatusPreparing,
    completed: t.trackingStatusCompleted,
    rejected: t.trackingStatusRejected,
    cancelled: t.trackingStatusCancelled,
  }
  const price = (n: number) => (
    <bdi className="money inline-block max-w-full [overflow-wrap:anywhere] whitespace-normal!">
      {formatTndPrice(n, language)}
    </bdi>
  )
  const message =
    ownership === "other"
      ? t.visitViewer + (hasDraft ? " " + t.visitRetained : "")
      : ownership === "changed"
        ? t.dineOwnershipChanged
        : ownership === "unowned"
          ? t.visitReset
          : checkout.orderingEnabled
            ? t.visitOwner
            : t.orderingUnavailable

  function read(page: number) {
    section.current?.focus({ preventScroll: true })
    section.current?.closest("[data-drawer]")?.scrollTo(0, 0)
    void refreshContext(page)
  }

  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-label={t.sessionBill}
      className="px-4 pt-4 pb-[calc(2rem+env(safe-area-inset-bottom))] focus:outline-none @min-[21rem]:px-5 [&_button]:scroll-mt-28"
    >
      {bill && (
        <div className="grid gap-2 border-b border-border pb-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 font-semibold">
            {t.accepted}
            <span className="ms-auto max-w-full text-[clamp(1rem,6cqw,1.5rem)] text-primary">
              {price(session.accepted)}
            </span>
          </div>
          <div className="flex flex-wrap justify-between gap-x-3">
            {t.pendingAmount}
            <span className="ms-auto max-w-full">{price(session.pending)}</span>
          </div>
          {session.requested ? (
            <p role="status" className="font-semibold text-primary">
              {t.requested}
              {claim && checkout.orderingEnabled && (
                <span className="block text-sm font-normal">{t.visitMore}</span>
              )}
            </p>
          ) : (
            claim && (
              <Button
                disabled={command.busy}
                className="mt-2 min-h-12! rounded-full"
                onClick={() => {
                  section.current?.focus({ preventScroll: true })
                  void command.send()
                }}
              >
                {t.askBill}
              </Button>
            )
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-2 py-1">
        <p className="flex-auto basis-40 text-sm text-muted-foreground">
          {message}
        </p>
        <Button
          variant="link"
          className="min-h-11 px-0"
          disabled={command.busy}
          onClick={() =>
            ownership === "changed" ? void refreshContext() : read(session.page)
          }
        >
          {ownership === "changed" ? t.dineRefreshAccess : t.trackingRefresh}
        </Button>
      </div>
      {command.failed && (
        <p className="py-2 font-medium" role="alert">
          {t.visitFailed}
        </p>
      )}
      {session.count > 10 && (
        <div className="flex flex-wrap items-center justify-between gap-1 border-t border-border py-2 text-sm">
          <Button
            className="min-h-11"
            variant="outline"
            disabled={!session.page || command.busy}
            onClick={() => read(session.page - 1)}
          >
            {t.earlier}
          </Button>
          <span>
            {session.page + 1} {t.visitOf} {Math.ceil(session.count / 10)}
          </span>
          <Button
            className="min-h-11"
            variant="outline"
            disabled={(session.page + 1) * 10 >= session.count || command.busy}
            onClick={() => read(session.page + 1)}
          >
            {t.later}
          </Button>
        </div>
      )}
      {session.rounds.map((round) => {
        const excluded =
          round.status === "cancelled" || round.status === "rejected"
        return (
          <article
            key={round.number}
            className="grid grid-cols-1 gap-2 border-t border-border py-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 font-semibold">
              <h3>
                {t.tableOrderReference} {round.number}{" "}
                <bdi className="ms-2 text-sm font-normal text-muted-foreground">
                  {new Date(round.time).toLocaleTimeString(language, {
                    timeZone: "Africa/Tunis",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </bdi>
              </h3>
              <span
                className={
                  "ms-auto " +
                  (excluded ? "text-muted-foreground line-through" : "")
                }
              >
                {price(round.total)}
              </span>
            </div>
            <p
              className={
                round.status === "pending"
                  ? "font-semibold text-primary"
                  : "text-sm text-muted-foreground"
              }
            >
              {labels[round.status]}{" "}
              {excluded && <strong className="block">{t.visitExcluded}</strong>}
            </p>
            {round.items.map((item, index) => (
              <div
                key={index}
                className="flex flex-wrap items-baseline justify-between gap-x-3 text-[0.95rem]"
              >
                <div className="min-w-0 flex-auto basis-36">
                  <bdi>{item.name}</bdi> × {item.quantity}
                  {item.quantity > 1 && <> · {price(item.unit)}</>}
                  {item.options.map((option, i) => (
                    <div className="text-sm text-muted-foreground" key={i}>
                      <bdi>{option.name}</bdi> · {price(option.price)}
                    </div>
                  ))}
                </div>
                {round.items.length > 1 && (
                  <span className="ms-auto">{price(item.total)}</span>
                )}
              </div>
            ))}
            {!bill && claim && round.status === "pending" && round.cancel && (
              <Cancellation
                key={[claim, round.cancel.ticket, round.cancel.revision].join(
                  ":"
                )}
                language={language}
                cancel={round.cancel}
                command={command}
              />
            )}
          </article>
        )
      })}
    </section>
  )
}
