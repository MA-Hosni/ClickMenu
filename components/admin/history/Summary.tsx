import { rewards } from "@/features/storefront/i18n/rewards"
import { useAdminCopy } from "@/features/admin/i18n/admin-copy"
import { method, type Session } from "@/features/admin/financial-history"
import { formatTndPrice } from "@/lib/money"
import { Button } from "@/components/ui/button"

export function Outcome({ record }: { record: Session }) {
  const { t } = useAdminCopy()
  const payment = method(record.method)
  return (
    <span className="max-w-32 text-end @min-[42rem]:text-start">
      <span
        className={
          record.reversed
            ? "block font-semibold text-admin-attention-ink"
            : record.outcome === "unpaid"
            ? "block font-semibold text-admin-error"
            : "block font-semibold text-admin-accent"
        }
      >
        {record.reversed ? t.settlement.reversed : record.kind === "rejected" ? t.settlement.rejected :
          t.history[record.kind === "discounted" ? "discounted" : record.outcome]}
      </span>
      {payment && <span className="text-sm text-admin-muted">{t.settlement[payment]}</span>}
    </span>
  )
}

export function Financials({ record, detail = false }: { record: Session; detail?: boolean }) {
  const { t, language } = useAdminCopy()
  const h = t.history
  const figures: [string,number][] = [
    ...(record.discount ? [[t.settlement.gross,record.gross],[t.settlement.discount,record.discount]] as [string,number][] : []),
    ...(record.reversed ? [[t.settlement.reversed,record.reversed]] as [string,number][] : []),
    [h.final, record.finalAmount],
    [h.collected, record.collected],
  ]
  return (
    <span
      className={
        detail
          ? "grid gap-1"
          : "col-span-full flex flex-wrap justify-between gap-x-3 gap-y-1 @min-[42rem]:col-span-1 @min-[42rem]:w-[21rem] @min-[42rem]:justify-end"
      }
    >
      {record.rewardOrigin && <strong>{rewards[language][record.rewardOrigin]}</strong>}
      {figures.map(([label, value]) => (
        <span
          key={label}
          className={
            detail
              ? "flex flex-wrap items-baseline justify-between gap-x-2"
              : "grid @min-[42rem]:min-w-36 @min-[42rem]:text-end"
          }
        >
          <span className="text-[0.8125rem] text-admin-muted">{label}</span>
          <bdi className="money text-base font-semibold">{formatTndPrice(value, language)}</bdi>
        </span>
      ))}
      {record.outcome === "paid" && record.collected !== record.finalAmount && (
        <span className="w-full text-end text-[0.8125rem] font-medium text-admin-attention-ink">
          {h.collectionDifference}
        </span>
      )}
      {(detail || record.outstanding > 0) && (
        <span
          className={
            "flex w-full flex-wrap items-baseline gap-x-2 " +
            (detail ? "justify-between" : "justify-end") +
            (record.outstanding ? " font-semibold text-admin-error" : " text-admin-muted")
          }
        >
          {t.settlement.outstanding}
          <bdi className="money">{formatTndPrice(record.outstanding, language)}</bdi>
        </span>
      )}
    </span>
  )
}

export function ReadStatus({
  state,
  message,
}: {
  state: { loading: boolean; error?: number; waiting?: boolean; retry: () => void }
  message: string
}) {
  const { t } = useAdminCopy()
  if (state.loading)
    return (
      <p role="status" className="py-4 text-admin-muted">
        {t.history.loading}
      </p>
    )
  if (!state.error) return null
  return (
    <div
      role="alert"
      className="my-3 flex flex-wrap items-center justify-between gap-x-3 bg-admin-error-bg px-3 py-2 text-admin-error"
    >
      <span>
        {message} {state.waiting && t.history.wait}
      </span>
      <Button
        variant="unstyled"
        className="min-h-11 font-semibold underline"
        disabled={state.waiting}
        onClick={state.retry}
      >
        {t.dineInOrdersRetry}
      </Button>
    </div>
  )
}
