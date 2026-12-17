"use client";

import { formatElapsed } from "../../../features/admin/i18n/elapsed";
import { Button } from "@/components/ui/button";

import { useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { useAdminCopy } from "../../../features/admin/i18n/admin-copy";
import { getDineInOrderCardActions } from "../../../features/admin/dine-in-order-card-actions";
import type {
  DineInOrderCardActionError,
  DineInOrderCardActionRequest,
} from "../../../features/admin/dine-in-order-card-actions";
import { formatDineInTotal, parseDineInCreatedAt } from "../../../features/admin/dine-in-orders-list";
import type { DineInOrderSummary } from "../../../features/admin/dine-in-orders-list";
import type { Language } from "../../../lib/types";
import DineInOrderNote from "./DineInOrderNote";

/** The status colour is the ticket's rail colour. */
const STATUS_TEXT: Record<DineInOrderSummary["status"], string> = {
  pending: "text-admin-attention-ink",
  confirmed: "text-admin-accent",
  preparing: "text-admin-on",
  completed: "text-admin-muted",
  rejected: "text-admin-off",
  cancelled: "text-admin-off",
};

const STATUS_RAIL: Record<DineInOrderSummary["status"], string> = {
  pending: "border-s-admin-attention-ink",
  confirmed: "border-s-admin-accent",
  preparing: "border-s-admin-on",
  completed: "border-s-admin-muted",
  rejected: "border-s-admin-off",
  cancelled: "border-s-admin-off",
};

const CARD_ACTION_PRIMARY =
  "w-full min-h-11 rounded-md px-3 py-2 disabled:opacity-60 bg-admin-ink text-admin-on-ink hover:bg-admin-ink-hover text-sm font-semibold";
const CARD_ACTION_SECONDARY =
  "min-h-11 min-w-0 max-w-full flex-auto rounded-md px-2 disabled:opacity-60 text-sm text-admin-muted hover:bg-admin-paper hover:text-admin-ink";
const DESTRUCTIVE = "min-h-11 max-w-full rounded-md px-3 py-2 bg-admin-error text-white disabled:opacity-50";

type TicketProps = {
  order: DineInOrderSummary;
  language: Language;
  isNew: boolean;
  busyOrderId: string | null;
  checkedAt: number | null;
  actionError: DineInOrderCardActionError | null;
  onOpen(orderId: string): void;
  onAction(orderId: string, action: DineInOrderCardActionRequest): void;
};

export default function DineInOrderTicket({
  order, language, isNew, checkedAt, onOpen, actionError, ...actions
}: TicketProps) {
  const { t } = useAdminCopy();
  const createdAt = parseDineInCreatedAt(order.createdAt);
  const locale = language === "ar" ? "ar-TN" : language === "fr" ? "fr-TN" : "en-TN";
  const number = "#" + order.orderId.slice(0, 8);
  return (
    <li className={`flex min-w-0 flex-col rounded-lg border border-admin-line border-s-[3px] px-3 pb-2 pt-3 text-sm [overflow-wrap:anywhere] sm:px-4 ${STATUS_RAIL[order.status]}`}>
      <Button variant="unstyled" type="button"
        data-ticket-heading={order.orderId}
        className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-1 p-0 text-start text-admin-ink hover:text-admin-accent"
        onClick={() => onOpen(order.orderId)}>
        <span className="flex flex-wrap items-center gap-x-3">
          <span className="sr-only">{t.dineInOrderOpen}</span>
          <bdi className="text-lg font-semibold">{t.dineInTable(order.tableLabel)}</bdi>
          <span className={`font-semibold ${STATUS_TEXT[order.status]}`}>{t.dineInStatus[order.status]}</span>
          {isNew && <span className="bg-admin-attention-bg px-1 text-admin-attention-ink">{t.dineInOrderNew}</span>}
        </span>
        <span className="flex items-center justify-end gap-1 font-semibold tabular-nums">
          {checkedAt && createdAt && <bdi>{formatElapsed(checkedAt - createdAt.getTime(), language)}</bdi>}
          <ChevronRight className="rtl:rotate-180" size={16} aria-hidden />
        </span>
        <span className="col-span-2 flex flex-wrap items-center justify-between gap-x-2 text-[0.8125rem] text-admin-muted">
          <span><bdi dir="ltr">{number}</bdi> {order.customerName && <bdi>{order.customerName}</bdi>}</span>
          {createdAt && <time dateTime={createdAt.toISOString()}>
            {new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(createdAt)}
          </time>}
        </span>
      </Button>

      <ul className="mt-3 grid list-none gap-2 border-t border-admin-line pt-3">
        {order.items.map((item, index) => (
          <li key={index} className="flex flex-wrap items-baseline justify-between gap-x-3">
            <div className="flex min-w-0 flex-[1_1_8rem] gap-2">
              <bdi dir="ltr" className="shrink-0 font-semibold tabular-nums">{t.dineInOrderQuantity(item.quantity)}</bdi>
              <div className="min-w-0">
                <bdi className="text-[0.9375rem] font-medium">{item.productName}</bdi>
                {item.options.length > 0 && <div className="text-sm text-admin-muted">
                  <bdi>{item.options.join(language === "ar" ? "، " : ", ")}</bdi>
                </div>}
              </div>
            </div>
            <span className="ms-auto"><span className="money">{formatDineInTotal(item.lineTotalMillimes, language)}</span></span>
          </li>
        ))}
      </ul>
      <DineInOrderNote note={order.customerNotes} label={t.dineInOrderNotesLabel} />
      <div className="mt-auto flex flex-wrap items-center justify-between gap-1 py-3">
        <span className="text-admin-muted">{t.dineInOrderTotal}</span>
        <strong className="money text-base">{formatDineInTotal(order.totalMillimes, language)}</strong>
      </div>
      {!order.locked && <TicketActions key={`${order.revision}:${order.status}`} order={order} {...actions} />}
      {actionError && actions.busyOrderId !== order.orderId && (
        <p className="bg-admin-error-bg p-2 text-admin-error" role="alert">
          {t.dineInOrderUpdateErrors[actionError]}
        </p>
      )}
    </li>
  );
}

// React detaches this ref before removing controls on revision changes or settlement.
function restoreTicketFocus(controls: HTMLDivElement) {
  return () => {
    if (controls.contains(document.activeElement)) {
      controls.closest("li")?.querySelector<HTMLButtonElement>("[data-ticket-heading]")?.focus();
    }
  };
}

function TicketActions({ order, busyOrderId, onAction }: Pick<TicketProps, "order" | "busyOrderId" | "onAction">) {
  const { t } = useAdminCopy();
  const [confirmingReject, setConfirmingReject] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const reject = useRef<HTMLButtonElement>(null);
  const busy = busyOrderId !== null;
  const updating = busyOrderId === order.orderId;
  const availableActions: ReturnType<typeof getDineInOrderCardActions> = order.session && order.status === "pending"
    ? ["rejected"]
    : getDineInOrderCardActions(order.status);
  const statusActions = availableActions.filter((target): target is "preparing" | "completed" =>
    target === "preparing" || target === "completed");

  function keep() {
    const trigger = confirmingReject ? reject : cancel;
    setConfirmingReject(false);
    setReason(null);
    requestAnimationFrame(() => trigger.current?.focus());
  }

  return (
      <div ref={restoreTicketFocus} className="flex flex-wrap gap-x-1" aria-busy={updating}
        onKeyDown={event => { if (event.key === "Escape" && (confirmingReject || reason !== null)) keep(); }}>
        {confirmingReject ? (
          <div className="w-full space-y-2" role="group" aria-label={t.dineInRejectConfirmPrompt}>
            <p className="font-medium">{t.dineInRejectConfirmPrompt}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="unstyled" autoFocus className={CARD_ACTION_SECONDARY} disabled={busy} onClick={keep}>
                {t.dineInKeepOrder}
              </Button>
              <Button variant="unstyled" className={DESTRUCTIVE} disabled={busy}
                onClick={() => onAction(order.orderId, { session: !!order.session, command: { status: "rejected" } })}>
                {t.dineInRejectConfirmed}
              </Button>
            </div>
          </div>
        ) : reason !== null ? (
          <div className="flex w-full flex-wrap gap-2" role="group" aria-label={t.dineInCancelConfirmPrompt}>
            <label className="grid w-full min-w-0 gap-1">
              {t.cancelReason}
              <input autoFocus className="min-h-11 min-w-0 rounded-md border border-admin-control p-2 text-base"
                required disabled={busy} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} />
            </label>
            <Button variant="unstyled" className={CARD_ACTION_SECONDARY} disabled={busy} onClick={keep}>{t.dineInKeepOrder}</Button>
            <Button variant="unstyled" className={DESTRUCTIVE} disabled={busy || !reason.trim()}
              onClick={() => onAction(order.orderId, { session: true, command: { status: "cancelled", reason: reason.trim() } })}>
              {t.dineInCancelConfirmed}
            </Button>
          </div>
        ) : (
          <>
            {order.session && order.status === "pending" && (
              <Button variant="unstyled" className={CARD_ACTION_PRIMARY} disabled={busy}
                onClick={() => onAction(order.orderId, { session: true, command: { status: "confirmed" } })}>
                {updating ? t.dineInOrderUpdating : t.dineInOrderActions.confirmed}
              </Button>
            )}
            {availableActions.includes("confirm_and_prepare") && (
              <Button variant="unstyled"
                type="button"
                className={CARD_ACTION_PRIMARY}
                disabled={busy}
                onClick={() => onAction(order.orderId, { session: false, command: { confirmAndPrepareRevision: order.revision } })}
              >
                {updating ? t.dineInOrderUpdating : t.dineInOrderConfirmPrepare}
              </Button>
            )}
            {statusActions.map((target) => (
              <Button variant="unstyled"
                type="button"
                className={CARD_ACTION_PRIMARY}
                key={target}
                disabled={busy}
                onClick={() => onAction(order.orderId, { session: !!order.session, command: { status: target } })}
              >
                {updating ? t.dineInOrderUpdating : t.dineInOrderActions[target]}
              </Button>
            ))}
            {availableActions.includes("rejected") && (
              <Button ref={reject} variant="unstyled" className={CARD_ACTION_SECONDARY + " text-admin-error"} disabled={busy}
                onClick={() => setConfirmingReject(true)}>
                {t.dineInOrderActions.rejected}
              </Button>
            )}
            {order.session && !["rejected", "cancelled"].includes(order.status) && (
              <Button ref={cancel} variant="unstyled" className={CARD_ACTION_SECONDARY} disabled={busy}
                onClick={() => setReason("")}>{t.dineInOrderActions.cancelled}</Button>
            )}
          </>
        )}
      </div>
  );
}
