"use client";

import { useEffect, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import {
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "../../ui/sheet";
import { Button } from "../../ui/button";
import { useAdminCopy } from "../../../features/admin/i18n/admin-copy";
import {
  createDineInOrderDetailController,
} from "../../../features/admin/dine-in-order-detail";
import type { DineInOrderStatus } from "../../../features/admin/dine-in-orders-list";
import type { DineInOrderDetailState } from "../../../features/admin/dine-in-order-detail";
import { formatDineInTotal, parseDineInCreatedAt } from "../../../features/admin/dine-in-orders-list";
import DineInOrderNote from "./DineInOrderNote";

/** The status colour of an order, matching the board. */
const STATUS_TEXT: Record<DineInOrderStatus, string> = {
  pending: "text-admin-attention-ink",
  confirmed: "text-admin-accent",
  preparing: "text-admin-on",
  completed: "text-admin-muted",
  rejected: "text-admin-off",
  cancelled: "text-admin-off",
};

const SECONDARY_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-[44px] px-[14px] py-2 text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink";

export default function DineInOrderDetailDrawer({
  orderId,
  latestListStatus,
}: {
  orderId: string;
  latestListStatus: DineInOrderStatus | null;
}) {
  const { t, language } = useAdminCopy();
  const [controller] = useState(() => createDineInOrderDetailController());
  const [state, setState] = useState<DineInOrderDetailState>(controller.getSnapshot());
  const locale = language === "ar" ? "ar-TN" : language === "fr" ? "fr" : "en-GB";

  useEffect(() => {
    const unsubscribe = controller.subscribe(setState);
    void controller.open(orderId);
    return unsubscribe;
  }, [controller, orderId]);

  const detail = state.detail;
  const createdAt = detail ? parseDineInCreatedAt(detail.createdAt) : null;
  const listStatusChanged = !!detail && !!latestListStatus &&
    latestListStatus !== detail.status;

  return (
    <SheetContent
      className="w-[min(34rem,100vw)] max-w-screen h-dvh overflow-hidden border-admin-line! bg-admin-surface! text-admin-ink font-sans text-[0.875rem] leading-normal"
      side="right"
      showCloseButton={false}
      closeLabel={t.close}
      dir={language === "ar" ? "rtl" : "ltr"}
      lang={language}
    >
      <SheetHeader className="flex-none flex-row items-start justify-between gap-4.5 pt-6 pr-7 pb-4.5 pl-7 border-b border-admin-line">
        <div>
          <SheetTitle className="m-0 text-admin-ink font-sans tracking-normal text-[1.25rem] font-semibold">
            {detail
              ? t.dineInOrderDetailTitle(detail.orderId.slice(0, 8).toUpperCase())
              : t.dineInOrderDetailHeading}
          </SheetTitle>
          <SheetDescription className="mt-1.25 text-admin-muted">
            {t.dineInOrderDetailDescription}
          </SheetDescription>
        </div>
        <SheetClose
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="flex-none size-11 border-admin-control bg-admin-surface text-admin-ink"
              aria-label={t.dineInOrderClose}
            >
              <X size={20} aria-hidden="true" />
            </Button>
          }
        />
      </SheetHeader>

      {state.loading && (
        <p className="m-0 py-6 px-7 text-admin-muted" role="status">{t.dineInOrderDetailLoading}</p>
      )}

      {state.error && (
        <div
          className="flex flex-wrap items-start justify-between gap-2.5 bg-admin-error-bg rounded-[6px] px-4 py-3 text-[0.8125rem] my-5 mx-7"
          role="alert"
        >
          <p className="m-0 text-admin-error">{t.dineInOrderDetailError}</p>
          <Button variant="unstyled"
            className="flex min-h-10 items-center gap-1.25 p-0 border-0 bg-transparent underline"
            type="button"
            onClick={() => void controller.retry()}
          >
            <RefreshCw size={14} aria-hidden="true" />
            {t.dineInOrderDetailRetry}
          </Button>
        </div>
      )}

      {detail && createdAt && (
        <div className="min-h-0 overflow-y-auto pt-5 pr-7 pb-7.5 pl-7 overscroll-contain">
          <dl className="grid grid-cols-2 max-[360px]:grid-cols-1 gap-x-4.5 gap-y-3.5 m-0">
            <div className="min-w-0">
              <dt className="text-admin-muted text-[0.75rem]">{t.dineInOrderTableLabel}</dt>
              <dd className="mt-0.75 mb-0 wrap-break-word font-medium">{t.dineInTable(detail.tableLabel)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-admin-muted text-[0.75rem]">{t.dineInOrderCustomerLabel}</dt>
              <dd className="mt-0.75 mb-0 wrap-break-word font-medium">{detail.customerName?.trim() || t.dineInOrderNotProvided}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-admin-muted text-[0.75rem]">{t.dineInOrderDateLabel}</dt>
              <dd className="mt-0.75 mb-0 wrap-break-word font-medium">
                <time dateTime={createdAt.toISOString()}>
                  {new Intl.DateTimeFormat(locale, {
                    timeZone: "Africa/Tunis",
                    weekday: "long", year: "numeric", month: "short", day: "numeric",
                    hour: "2-digit", minute: "2-digit",
                  }).format(createdAt)}
                </time>
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-admin-muted text-[0.75rem]">{t.dineInOrderStatusLabel}</dt>
              <dd className="mt-0.75 mb-0 wrap-break-word font-medium">
                <span className={`text-sm font-semibold ${STATUS_TEXT[detail.status]}`}>
                  {t.dineInStatus[detail.status]}
                </span>
              </dd>
            </div>
          </dl>

          <DineInOrderNote note={detail.customerNotes} label={t.dineInOrderNotesLabel} />
          {detail.cancelReason && <DineInOrderNote note={detail.cancelReason} label={t.cancelReason} />}

          {listStatusChanged && (
            <p className="flex flex-wrap items-center gap-2.5 mt-4.5 mb-0" role="status">
              {t.dineInOrderStatusChanged}
              <Button variant="unstyled"
                type="button"
                className={SECONDARY_BUTTON}
                onClick={() => void controller.retry()}
                disabled={state.loading}
              >
                {t.dineInOrderRefreshDetails}
              </Button>
            </p>
          )}

          <h3 className="mt-6.5 mb-2 text-[1rem] font-semibold">{t.dineInOrderItemsHeading}</h3>
          <ol className="m-0 p-0 list-none">
            {detail.items.map((item) => (
              <li key={item.lineNumber} className="py-3.75 border-b border-admin-line">
                <div className="flex items-baseline justify-between gap-3">
                  <strong className="min-w-0 wrap-break-word">{item.productName}</strong>
                  <span className="text-admin-muted text-end">{t.dineInOrderQuantity(item.quantity)}</span>
                </div>
                <dl className="flex items-baseline justify-between gap-4.5 mt-2.5 mb-0">
                  <div className="flex-[1_1_50%] min-w-0">
                    <dt className="text-admin-muted text-[0.75rem]">{t.dineInOrderUnitPrice}</dt>
                    <dd className="mt-0.75 mb-0 money">{formatDineInTotal(item.unitPriceMillimes, language)}</dd>
                  </div>
                  <div className="flex-[1_1_50%] min-w-0 flex-col items-end">
                    <dt className="text-admin-muted text-[0.75rem]">{t.dineInOrderLineTotal}</dt>
                    <dd className="mt-0.75 mb-0 money">{formatDineInTotal(item.lineTotalMillimes, language)}</dd>
                  </div>
                </dl>
                {item.options.length > 0 && (
                  <ul className="grid gap-1.25 mt-2.5 ps-3.5 border-s-2 border-admin-line">
                    {item.options.map((option) => (
                      <li key={option.id} className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 wrap-break-word">{option.name}</span>
                        <span className="text-admin-muted text-end">
                          {t.dineInOrderOptionAdjustment(formatDineInTotal(option.priceAdjustmentMillimes, language))}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>

          <dl className="grid gap-2.5 mt-4.5 mb-0">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-admin-muted text-[0.75rem]">{t.dineInOrderSubtotal}</dt>
              <dd className="mt-0.75 mb-0 money">{formatDineInTotal(detail.subtotalMillimes, language)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 pt-2.5 border-t border-admin-line text-[1rem] font-semibold">
              <dt className="text-admin-muted text-[0.75rem]">{t.dineInOrderTotal}</dt>
              <dd className="mt-0.75 mb-0 money">{formatDineInTotal(detail.totalMillimes, language)}</dd>
            </div>
          </dl>
        </div>
      )}
    </SheetContent>
  );
}
