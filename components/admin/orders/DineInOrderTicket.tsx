"use client";

import { Button } from "@/components/ui/button";

import { useState } from "react";
import { Check, ChefHat, ChevronRight, X } from "lucide-react";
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
  "inline-flex items-center justify-center gap-2 rounded-[6px] border border-transparent bg-admin-ink text-admin-on-ink min-h-[44px] px-[14px] py-[9px] text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-ink-hover disabled:bg-admin-disabled-bg disabled:text-admin-disabled-ink focus-visible:outline-offset-[2px]";

const CARD_ACTION_SECONDARY =
  "inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-transparent text-admin-ink min-h-[44px] px-[14px] py-[9px] text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-transparent disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink focus-visible:outline-offset-[2px]";

/**
 * One order on the board. The heading opens the full order; the actions below
 * move the order forward without leaving the list.
 */
export default function DineInOrderTicket({
  order,
  language,
  isNew,
  busyOrderId,
  actionError,
  checkedAt,
  onOpen,
  onAction,
}: {
  order: DineInOrderSummary;
  language: Language;
  isNew: boolean;
  busyOrderId: string | null;
  checkedAt: number | null;
  actionError: DineInOrderCardActionError | null;
  onOpen(orderId: string): void;
  onAction(orderId: string, action: DineInOrderCardActionRequest): void;
}) {
  const { t } = useAdminCopy();
  const [confirmingReject, setConfirmingReject] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const createdAt = parseDineInCreatedAt(order.createdAt);
  const busy = busyOrderId !== null;
  const updating = busyOrderId === order.orderId;
  const availableActions: ReturnType<typeof getDineInOrderCardActions> = order.session && order.status === "pending"
    ? ["rejected"]
    : getDineInOrderCardActions(order.status);
  const statusActions = availableActions.filter((target): target is "preparing" | "completed" =>
    target === "preparing" || target === "completed");
  const locale = language === "ar" ? "ar-TN" : language === "fr" ? "fr-TN" : "en-TN";
  const customer = order.customerName?.trim() || t.dineInGuest;

  return (
    <li
      className={`relative pt-4 pe-0 pb-4.5 ps-4 text-[0.8125rem] cursor-pointer border-b border-admin-line border-s-[3px] ${STATUS_RAIL[order.status]}`}
      onClick={() => onOpen(order.orderId)}
    >
      <Button variant="unstyled"
        type="button"
        className="group grid w-full grid-cols-[minmax(0,1fr)_auto_auto_auto] items-baseline gap-x-4.5 max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-x-2 [overflow-wrap:anywhere] gap-y-1 p-0 border-0 bg-transparent text-admin-ink text-start cursor-pointer focus-visible:outline-offset-2"
        aria-label={t.dineInOrderOpen(t.dineInTable(order.tableLabel), customer)}
        onClick={() => onOpen(order.orderId)}
      >
        <span className="grid gap-0.5 min-w-0 max-sm:col-span-2">
          <span className="text-[1rem] font-semibold text-admin-accent group-hover:underline group-hover:underline-offset-[3px]">
            {t.dineInTable(order.tableLabel)}
          </span>
          <span className="text-admin-muted text-[0.8125rem] wrap-break-word">
            {customer}
            {order.session && checkedAt && createdAt && (
              <span className="ms-2 tabular-nums">
                #{order.orderId.slice(0, 8)} · {Math.max(0, Math.floor((checkedAt - createdAt.getTime()) / 60000))} {t.elapsedMinutes}
              </span>
            )}
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <span className={`text-sm font-semibold ${STATUS_TEXT[order.status]}`}>
            {t.dineInStatus[order.status]}
          </span>
          {isNew && (
            <span className="px-1.5 py-0.5 bg-admin-attention-bg text-admin-attention-ink text-[0.6875rem] font-semibold whitespace-nowrap">
              {t.dineInOrderNew}
            </span>
          )}
        </span>
        <span className="grid justify-items-end gap-0.5 text-end">
          <strong className="text-base money">
            {formatDineInTotal(order.totalMillimes, language)}
          </strong>
          {createdAt && (
            <time className="text-admin-muted text-[0.75rem]" dateTime={createdAt.toISOString()}>
              {new Intl.DateTimeFormat(locale, {
                weekday: "short", day: "numeric", month: "short",
                hour: "2-digit", minute: "2-digit",
              }).format(createdAt)}
            </time>
          )}
        </span>
        <ChevronRight className="max-sm:hidden rtl:rotate-180 self-center text-admin-muted group-hover:text-admin-accent" size={18} aria-hidden="true" />
      </Button>

      <ul className="grid gap-1.5 mt-3.5 mb-0 p-0 list-none">
        {order.items.map((item, index) => (
          <li key={`${order.orderId}-${index}`} className="flex justify-between gap-3.5 p-0 text-[0.8125rem] tabular-nums">
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {t.dineInOrderQuantity(item.quantity)} {item.productName}
              {item.options.length > 0 && <small className="text-admin-muted text-[0.8125rem]"> ({item.options.join(", ")})</small>}
            </span>
            <strong className="flex-none text-sm font-medium money">
              {formatDineInTotal(item.lineTotalMillimes, language)}
            </strong>
          </li>
        ))}
      </ul>

      <DineInOrderNote note={order.customerNotes} label={t.dineInOrderNotesLabel} />

      {!order.locked && <div
        className="flex flex-wrap items-center gap-2 mt-4.5"
        aria-busy={updating}
        onClick={(event) => { event.stopPropagation(); }}
      >
        {order.session && order.status === "pending" && (
          <Button variant="unstyled" type="button" className={CARD_ACTION_PRIMARY} disabled={busy}
            onClick={() => onAction(order.orderId, { session: true, command: { status: "confirmed" } })}>
            {t.dineInOrderActions.confirmed}
          </Button>
        )}
        {order.session && !["rejected", "cancelled"].includes(order.status) && (reason === null ? (
          <Button variant="unstyled" type="button" className={CARD_ACTION_SECONDARY} disabled={busy}
            onClick={() => { setConfirmingReject(false); setReason(""); }}>{t.dineInOrderActions.cancelled}</Button>
        ) : (
          <div className="flex flex-wrap items-center gap-2 w-full" role="group" aria-label={t.dineInCancelConfirmPrompt}>
            <label className="grid gap-1 w-full">
              {t.cancelReason}
              <input className="border rounded-md p-2" required disabled={busy} maxLength={500} value={reason}
                onChange={event => setReason(event.target.value)} />
            </label>
            <Button variant="unstyled" type="button" className={CARD_ACTION_SECONDARY} disabled={busy || !reason.trim()}
              onClick={() => onAction(order.orderId, { session: true, command: { status: "cancelled", reason: reason.trim() } })}>
              {t.dineInCancelConfirmed}
            </Button>
            <Button variant="unstyled" type="button" className={CARD_ACTION_SECONDARY} disabled={busy}
              onClick={() => setReason(null)}>{t.dineInKeepOrder}</Button>
          </div>
        ))}
        {availableActions.includes("confirm_and_prepare") && (
          <Button variant="unstyled"
            type="button"
            className={CARD_ACTION_PRIMARY}
            disabled={busy}
            onClick={() => onAction(order.orderId, { session: false, command: { confirmAndPrepareRevision: order.revision } })}
          >
            <ChefHat size={16} aria-hidden="true" />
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
            {target === "completed" ? <Check size={16} aria-hidden="true" /> : <ChefHat size={16} aria-hidden="true" />}
            {updating ? t.dineInOrderUpdating : t.dineInOrderActions[target]}
          </Button>
        ))}
        {availableActions.includes("rejected") && (confirmingReject ? (
          <div
            className="flex flex-wrap items-center gap-2 w-full p-3 border border-admin-error rounded-[8px] bg-[color-mix(in_srgb,var(--admin-error)_5%,var(--admin-surface))]"
            role="group"
            aria-label={t.dineInRejectConfirmPrompt}
          >
            <span className="flex-[1_0_100%] mb-0.5 text-admin-ink">{t.dineInRejectConfirmPrompt}</span>
            <Button variant="unstyled"
              type="button"
              className="inline-flex items-center justify-center gap-2 min-h-11 px-3.5 py-2.25 border border-admin-error rounded-[6px] bg-admin-error text-white cursor-pointer hover:brightness-[0.92] focus-visible:outline-offset-2"
              disabled={busy}
              onClick={() => onAction(order.orderId, { session: !!order.session, command: { status: "rejected" } })}
            >
              <X size={16} aria-hidden="true" />{t.dineInRejectConfirmed}
            </Button>
            <Button variant="unstyled" type="button" className={CARD_ACTION_SECONDARY} disabled={busy} onClick={() => setConfirmingReject(false)}>
              {t.dineInKeepOrder}
            </Button>
          </div>
        ) : (
          <Button variant="unstyled" type="button" className={CARD_ACTION_SECONDARY} disabled={busy} onClick={() => { setReason(null); setConfirmingReject(true); }}>
            <X size={16} aria-hidden="true" />{t.dineInOrderActions.rejected}
          </Button>
        ))}
      </div>}

      {actionError && !updating && (
        <p
          className="flex flex-wrap items-start justify-between gap-2.5 bg-admin-error-bg rounded-[6px] px-4 py-3 mb-4.5 text-[0.8125rem]"
          role="alert"
        >
          {t.dineInOrderUpdateErrors[actionError]}
        </p>
      )}
    </li>
  );
}
