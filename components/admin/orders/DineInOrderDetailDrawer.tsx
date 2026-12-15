"use client";

import { useEffect, useRef, useState } from "react";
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
  getDineInOrderStatusActions,
} from "../../../features/admin/dine-in-order-detail";
import type { DineInOrderTargetStatus } from "../../../features/admin/dine-in-order-detail";
import type { DineInOrderStatus } from "../../../features/admin/dine-in-orders-list";
import type { DineInOrderDetailState } from "../../../features/admin/dine-in-order-detail";
import { formatDineInTotal, parseDineInCreatedAt } from "../../../features/admin/dine-in-orders-list";
import { requiresDineInDestructiveConfirmation } from "../../../features/admin/dine-in-order-card-actions";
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

const DESTRUCTIVE_BUTTON =
  "inline-flex items-center justify-center gap-2 min-h-[44px] px-[14px] py-[9px] border border-admin-error rounded-[6px] bg-admin-error text-white cursor-pointer hover:brightness-[0.92]";

const SECONDARY_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-[44px] px-[14px] py-2 text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink";

export default function DineInOrderDetailDrawer({
  orderId,
  latestListStatus,
  readOnly,
  onStatusUpdated,
  onReconcile,
}: {
  orderId: string;
  readOnly: boolean;
  latestListStatus: DineInOrderStatus | null;
  onStatusUpdated(orderId: string, status: DineInOrderTargetStatus): void;
  onReconcile(): void;
}) {
  const { t, language } = useAdminCopy();
  const [controller] = useState(() => createDineInOrderDetailController());
  const [state, setState] = useState<DineInOrderDetailState>(controller.getSnapshot());
  const [confirmTarget, setConfirmTarget] = useState<DineInOrderTargetStatus | null>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const locale = language === "ar" ? "ar-TN" : language === "fr" ? "fr" : "en-GB";

  useEffect(() => {
    const unsubscribe = controller.subscribe(setState);
    void controller.open(orderId);
    return unsubscribe;
  }, [controller, orderId]);

  const detail = state.detail;
  const createdAt = detail ? parseDineInCreatedAt(detail.createdAt) : null;
  const listStatusChanged = !!detail && !!latestListStatus &&
    latestListStatus !== detail.status && !state.statusUpdating;

  async function updateStatus(status: DineInOrderTargetStatus) {
    setConfirmTarget(null);
    const error = await controller.updateStatus(status);
    if (error === null) {
      onStatusUpdated(orderId, status);
      // The submitted action is disabled during the request and removed on success.
      if (document.activeElement === document.body) closeButton.current?.focus();
    } else if (error === "notFound" || error === "conflict") onReconcile();
  }

  async function refreshStatus() {
    await controller.retry();
    onReconcile();
  }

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
          ref={closeButton}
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

      {state.statusError && (
        <div
          className="flex flex-wrap items-start justify-between gap-2.5 bg-admin-error-bg rounded-[6px] px-4 py-3 text-[0.8125rem] mt-3 mx-7 mb-0"
          role="alert"
        >
          <p className="m-0 text-admin-error">{t.dineInOrderUpdateErrors[state.statusError]}</p>
          {state.statusError === "unauthorized" && (
            <a className="inline-block ms-2.5" href="/admin/login">{t.dineInOrderSignInAgain}</a>
          )}
          {(state.statusError === "unavailable" || state.statusError === "network" || state.statusError === "unexpected") && (
            <Button variant="unstyled"
              className="flex min-h-10 items-center gap-1.25 p-0 border-0 bg-transparent underline"
              type="button"
              onClick={() => void refreshStatus()}
              disabled={state.loading}
            >
              {t.dineInOrderRefreshStatus}
            </Button>
          )}
        </div>
      )}

      {state.statusUpdated && detail && (
        <p className="mt-3 mx-7 mb-0 text-admin-ink" role="status">
          {t.dineInOrderUpdated(t.dineInStatus[detail.status])}
        </p>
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

          {!readOnly && getDineInOrderStatusActions(detail.status).length > 0 && (
            <section className="mt-5.5" aria-labelledby="dine-in-order-actions-heading" aria-busy={state.statusUpdating}>
              <h3 id="dine-in-order-actions-heading" className="mt-0 mb-2.5 text-[1rem]">{t.dineInOrderActionsHeading}</h3>
              <div className="flex flex-wrap gap-2">
                {getDineInOrderStatusActions(detail.status).map((targetStatus) => {
                  const destructive = requiresDineInDestructiveConfirmation(targetStatus);
                  if (confirmTarget === targetStatus) return (
                    <div
                      className="flex flex-wrap items-center gap-2 w-full p-3 border border-admin-error rounded-[8px] bg-[color-mix(in_srgb,var(--admin-error)_5%,var(--admin-surface))]"
                      role="group"
                      key={targetStatus}
                      aria-label={targetStatus === "rejected" ? t.dineInRejectConfirmPrompt : t.dineInCancelConfirmPrompt}
                    >
                      <p className="flex-[1_0_100%] mb-0.5 text-admin-ink">
                        {targetStatus === "rejected" ? t.dineInRejectConfirmPrompt : t.dineInCancelConfirmPrompt}
                      </p>
                      <Button variant="unstyled"
                        type="button"
                        className={DESTRUCTIVE_BUTTON}
                        onClick={() => void updateStatus(targetStatus)}
                        disabled={state.statusUpdating || state.loading}
                      >
                        <X size={16} aria-hidden="true" />
                        {targetStatus === "rejected" ? t.dineInRejectConfirmed : t.dineInCancelConfirmed}
                      </Button>
                      <Button variant="unstyled"
                        type="button"
                        className={SECONDARY_BUTTON}
                        onClick={() => setConfirmTarget(null)}
                        disabled={state.statusUpdating || state.loading}
                      >
                        {t.dineInKeepOrder}
                      </Button>
                    </div>
                  );
                  return (
                    <Button variant="unstyled"
                      type="button"
                      key={targetStatus}
                      className={destructive ? DESTRUCTIVE_BUTTON : SECONDARY_BUTTON}
                      onClick={() => destructive ? setConfirmTarget(targetStatus) : void updateStatus(targetStatus)}
                      disabled={state.statusUpdating || state.loading ||
                        (!!state.statusError && state.statusError !== "conflict")}
                      aria-busy={state.statusTarget === targetStatus}
                    >
                      {state.statusTarget === targetStatus
                        ? t.dineInOrderUpdating
                        : t.dineInOrderActions[targetStatus]}
                    </Button>
                  );
                })}
              </div>
            </section>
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
