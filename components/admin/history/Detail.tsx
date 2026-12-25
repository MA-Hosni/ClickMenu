import { useCallback, useRef, type RefObject } from "react"
import { useAdminCopy } from "@/features/admin/i18n/admin-copy"
import { dates, receiptPage, type Receipt, type Session } from "@/features/admin/financial-history"
import { formatTndPrice } from "@/lib/money"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { Financials, Outcome, ReadStatus } from "./Summary"
import { type Read, usePage } from "./reads"

export default function Detail({
  record,
  read,
  opener,
  close,
}: {
  record?: Session
  read: Read
  opener: RefObject<HTMLButtonElement | null>
  close: () => void
}) {
  const { t, language } = useAdminCopy()
  return (
    <Sheet
      open={!!record}
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <SheetContent
        lang={language}
        dir={language === "ar" ? "rtl" : "ltr"}
        closeLabel={t.close}
        finalFocus={opener}
        className="@container w-full bg-admin-surface font-sans text-sm text-admin-ink [overflow-wrap:anywhere] sm:w-[34rem]"
      >
        <div className="max-h-[28dvh] shrink-0 overflow-auto border-b border-admin-line px-[min(1.25rem,20px)] pb-3 pe-20 pt-[max(1.25rem,env(safe-area-inset-top))] @max-[18rem]:mt-[max(4rem,env(safe-area-inset-top))] @max-[18rem]:max-h-[min(calc(5.25rem+1px),32dvh)] @max-[18rem]:pe-[min(1.25rem,20px)] @max-[18rem]:pt-0">
          <SheetTitle className="font-sans text-xl font-semibold @max-[18rem]:leading-[1.4]">
            <bdi>{record?.label}</bdi>
          </SheetTitle>
          <p className="text-admin-muted">
            {t.history.details} · <bdi dir="ltr">{record?.visitId.slice(0, 8)}</bdi>
          </p>
        </div>
        {record && <ReceiptView key={record.visitId} record={record} read={read} />}
      </SheetContent>
    </Sheet>
  )
}

function ReceiptView({ record, read }: { record: Session; read: Read }) {
  const { language, t } = useAdminCopy()
  const { visitId } = record
  const path = "/api/admin/settlement?visitId=" + encodeURIComponent(visitId) + "&page="
  const parse = useCallback(
    (value: Receipt, _previous: Receipt | undefined, url: string) =>
      receiptPage(value, visitId, Number(new URLSearchParams(url.split("?")[1]).get("page"))),
    [visitId],
  )
  const state = usePage<Receipt>(read, path + "0", parse)
  const data = state.data
  const current = data ?? record
  const time = dates(language,current.zone)
  const body = useRef<HTMLDivElement>(null)
  const money = (value: number) => formatTndPrice(value, language)
  const navigate = (page: number) => {
    body.current?.scrollTo(0, 0)
    void state.load(path + page)
  }
  return (
    <>
      <div
        ref={body}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-[min(1.25rem,20px)] pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <div className="my-3 flex flex-wrap items-center justify-between gap-2">
          <div className="text-admin-muted">
            {t.history.closed} · <bdi>{time.stamp(current.closedAt)}</bdi>
            {current.paidAt !== null && (
              <p>
                {t.history.paidAt} · <bdi>{time.stamp(current.paidAt)}</bdi>
              </p>
            )}
          </div>
          <Outcome record={current} />
        </div>
        <div className="bg-admin-paper p-[min(0.75rem,12px)]">
          <Financials detail record={current} />
        </div>
        {data?.outcome === "unpaid" && data.reason && (
          <div className="mt-4 border-s-2 border-admin-error ps-3">
            <strong className="text-admin-error">{t.settlement.reason}</strong>
            <p dir="auto" className="whitespace-pre-wrap">
              {data.reason}
            </p>
          </div>
        )}
        <ReadStatus
          state={state}
          message={state.error === 404 ? t.history.missing : data ? t.history.moreError : t.history.error}
        />
        {data?.rounds.map((round) => (
          <section key={round.number} className="border-b border-admin-line py-4">
            <h3 className="flex flex-wrap justify-between gap-1 font-sans text-sm font-semibold">
              {t.settlement.round} {round.number}
              <span className="text-admin-muted">
                {t.dineInStatus[round.status as keyof typeof t.dineInStatus]}
              </span>
            </h3>
            <div className="mb-2 text-[0.8125rem] text-admin-muted">
              <bdi>{time.stamp(round.time)}</bdi>
              {round.status !== "completed" && (
                <span className="block font-medium text-admin-error">{t.history.excluded}</span>
              )}
            </div>
            {round.items.map((item, i) => (
              <div key={i} className="mt-2 flex flex-wrap items-baseline justify-between gap-x-2">
                <div className="min-w-0 flex-[1_1_10rem]">
                  <bdi className="font-medium">{item.name}</bdi>
                  {item.options.map((option, j) => (
                    <div className="text-admin-muted" key={j}>
                      <bdi>{option.name}</bdi> <bdi className="money">+{money(option.price)}</bdi>
                    </div>
                  ))}
                  <div className="text-admin-muted">
                    <bdi dir="ltr">
                      {item.quantity} × <span className="money">{money(item.unit)}</span>
                    </bdi>
                  </div>
                </div>
                <span className="ms-auto font-semibold">
                  <bdi className="money">{money(item.total)}</bdi>
                </span>
              </div>
            ))}
          </section>
        ))}
      </div>
      {data && data.count > 10 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-admin-line px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Button
            variant="outline"
            className="min-h-11"
            disabled={!data.page || state.loading || state.waiting}
            onClick={() => navigate(data.page - 1)}
          >
            {t.settlement.previous}
          </Button>
          <bdi dir="ltr" role="status">
            {data.page + 1} / {Math.ceil(data.count / 10)}
          </bdi>
          <Button
            variant="outline"
            className="min-h-11"
            disabled={(data.page + 1) * 10 >= data.count || state.loading || state.waiting}
            onClick={() => navigate(data.page + 1)}
          >
            {t.settlement.next}
          </Button>
        </div>
      )}
    </>
  )
}
