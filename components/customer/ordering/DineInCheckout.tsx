"use client";

import { Button } from "@/components/ui/button";

import { useState } from "react";
import { Minus, Plus, ShoppingBag, X } from "lucide-react";
import type { CartItem, Catalog, Language } from "../../../lib/types";
import { formatTndPrice } from "../../../lib/money";
import { pickText } from "../../../lib/text";
import { isDineInIntakeUnavailable, isTerminalDineInSubmissionError, reconcileDineInCart } from "../../../features/storefront/dine-in-order";
import type { useDineInCheckout } from "../../../features/storefront/useDineInCheckout";
import { copy } from "../../../features/storefront/i18n/copy";
import { loadTrackingCapability, trackingLink } from "../../../features/storefront/order-tracking";
import SessionBill from "./SessionBill";
import Modal from "../shared/Modal";
import DishPhoto from "../shared/DishPhoto";
import { Input } from "../../ui/input";
import { Textarea } from "../../ui/textarea";

export default function DineInCheckout({
  open,
  onClose,
  language,
  catalog,
  cart,
  onQuantityChange,
  onRefreshCatalog,
  checkout,
  intakeEnabled = true,
}: {
  open: boolean;
  onClose: () => void;
  language: Language;
  catalog: Catalog;
  cart: CartItem[];
  onQuantityChange: (key: string, quantity: number) => void;
  onRefreshCatalog: () => void;
  checkout: ReturnType<typeof useDineInCheckout>;
  intakeEnabled?: boolean;
}) {
  const [trackingActionMessage, setTrackingActionMessage] = useState("");
  const t = copy[language];
  const totals = reconcileDineInCart(cart, catalog.items);
  const locked = Boolean(checkout.pending) || checkout.submitState.kind === "submitting";
  const ownershipMessage = checkout.ownership === "other" ? t.dineOtherDevice
    : checkout.ownership === "loading" ? t.trackingLoading
    : checkout.ownership === "changed" ? t.dineOwnershipChanged
    : checkout.ownership === "unavailable" ? t.contextUnavailable : "";
  const orderingAvailable = !ownershipMessage && checkout.ownership !== "loading" && !isDineInIntakeUnavailable(
    checkout.orderingEnabled ?? intakeEnabled,
    !checkout.ownership && checkout.submitState.kind === "error" ? checkout.submitState.reason : undefined,
  );
  const errorText = checkout.submitState.kind !== "error" ? "" : {
    "ownership-changed": t.dineOwnershipChanged,
    "intake-disabled": "",
    unavailable: t.dineErrorUnavailable,
    "idempotency-conflict": t.dineErrorIdempotencyConflict,
    "catalog-not-ready": t.dineErrorCatalogNotReady,
    "rate-limit": t.dineErrorRateLimit,
    "table-unavailable": t.dineErrorTableUnavailable,
    invalid: t.dineErrorInvalid,
    network: typeof navigator !== "undefined" && !navigator.onLine ? t.offlineOrder : t.dineErrorNetwork,
    server: t.dineErrorServer,
    storage: t.dineErrorStorage,
    "terminal-storage": t.dineErrorTerminalStorage,
    coordination: t.dineErrorCoordination,
    "operation-changed": t.dineErrorOperationChanged,
  }[checkout.submitState.reason];
  const canStart = !checkout.ownership || checkout.ownership === "owner" || checkout.ownership === "available" || checkout.ownership === "unowned";
  const terminalError = checkout.submitState.kind === "error" && isTerminalDineInSubmissionError(checkout.submitState.reason);

  async function saveOrShareTrackingLink(orderId: string, token: string, share: boolean) {
    const url = trackingLink(window.location.origin, `/track/${encodeURIComponent(orderId)}`, token);
    try {
      if (share && navigator.share) await navigator.share({ title: t.trackingTitle, url });
      else await navigator.clipboard.writeText(url);
      setTrackingActionMessage(t.trackingLinkCopied);
    } catch {
      setTrackingActionMessage(t.trackingCopyUnavailable);
    }
  }

  function tableOrderHistory() {
    if (checkout.ownership || !checkout.orderHistory.length || typeof window === "undefined") return null;
    try {
      const orders = checkout.orderHistory.flatMap((entry) => {
        const token = loadTrackingCapability(window.localStorage, entry.orderId);
        return token ? [{ ...entry, token }] : [];
      });
      if (!orders.length) return null;
      return (
        <section className="grid gap-2.5 border-t border-border px-6 pt-5 pb-6.5" aria-label={t.yourTableOrders}>
          <h4 className="m-0 text-[0.95rem] font-semibold">{t.yourTableOrders}</h4>
          <ol className="m-0 grid list-none gap-2 p-0">
            {orders.map((entry) => (
              <li key={entry.orderId} className="text-[0.9rem]">
                <a
                  className="underline underline-offset-[3px]"
                  href={`/track/${encodeURIComponent(entry.orderId)}#${entry.token}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t.tableOrderReference} {entry.orderId.slice(0, 8).toUpperCase()}
                </a>
              </li>
            ))}
          </ol>
        </section>
      );
    } catch {
      return null;
    }
  }

  const closeButton = (
    <Button variant="unstyled" className="flex size-11 shrink-0 items-center justify-center rounded-full border-0 bg-background hover:bg-surface-strong [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0" onClick={onClose} aria-label={t.close}><X size={22} /></Button>
  );

  if (checkout.paid) return (
    <Modal language={language} open={open} onClose={onClose} label={t.paidThanks} closeLabel={t.close} drawer>
      <section className="grid gap-5 p-5 sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <div role="status"><h2 className="text-2xl leading-tight">{t.paidThanks}</h2></div>
          {closeButton}
        </div>
        <Button className="min-h-12 rounded-full text-base" disabled={!checkout.ready} onClick={async () => {
          if (await checkout.orderAgain()) onClose();
          else setTrackingActionMessage(t.dineErrorUnavailable);
        }}>{t.orderAgain}</Button>
        {trackingActionMessage && <p role="alert">{trackingActionMessage}</p>}
      </section>
    </Modal>
  );

  async function orderSomethingElse() {
    if (await checkout.startNewOrder()) onClose();
  }

  return (
    <Modal language={language} open={open} onClose={onClose} label={t.cart} closeLabel={t.close} drawer>
      <div className="sticky top-0 z-1 flex items-center justify-between border-b border-border bg-background px-7 py-6 [@media(max-width:760px)]:px-5 [@media(max-width:760px)]:py-4.75">
        <h2 className="flex items-center gap-3.5 text-[2.1875rem] [@media(max-width:760px)]:text-[2rem]">{checkout.receipt ? t.dineReceiptTitle : t.cart}<span className="flex size-6.75 items-center justify-center rounded-full bg-card font-sans text-[0.8125rem]">{totals.itemCount}</span></h2>
        {closeButton}
      </div>
      {!orderingAvailable && (!checkout.receipt || checkout.ownership !== "owner") && <p role="status" className="mx-6 mt-5 bg-primary-tint px-4 py-3 text-[0.95rem]">{ownershipMessage || t.orderingUnavailable}</p>}
      {checkout.ownership && (!checkout.receipt || checkout.ownership === "changed") && !orderingAvailable && (
        <Button className="mx-6 mt-2" type="button" onClick={() => void checkout.refreshContext()}>{t.dineRefreshAccess}</Button>
      )}
      {checkout.receipt ? (
        <section className="grid gap-4 px-6 pt-7 pb-8" role="status">
          <h3>{t.dineReceiptTitle}</h3>
          <p>{t.dineReceiptPending}</p>
          <p>{t.dineOrderIdLabel}: <code>{checkout.receipt.orderId}</code></p>
          <p>{t.dineTrackingLabel}</p>
          <a
            className="inline-flex min-h-12.5 w-full items-center justify-center gap-6 rounded-[30px] border border-transparent bg-primary px-6 py-3.25 text-[0.9375rem] font-medium text-primary-foreground not-disabled:hover:bg-primary-strong [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0 mt-2.5"
            href={`/track/${encodeURIComponent(checkout.receipt.orderId)}#${checkout.receipt.trackingToken}`}
            target="_blank"
            rel="noreferrer"
          >
            {t.dineOpenTracking}
          </a>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="unstyled" className="inline-flex min-h-12.5 flex-[1_1_150px] items-center justify-center gap-6 rounded-[30px] border border-border bg-transparent px-6 py-3.25 text-[0.9375rem] font-medium hover:bg-card [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0" type="button" onClick={() => void saveOrShareTrackingLink(checkout.receipt!.orderId, checkout.receipt!.trackingToken, false)}>{t.trackingCopyLink}</Button>
            <Button variant="unstyled" className="inline-flex min-h-12.5 flex-[1_1_150px] items-center justify-center gap-6 rounded-[30px] border border-border bg-transparent px-6 py-3.25 text-[0.9375rem] font-medium hover:bg-card [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0" type="button" onClick={() => void saveOrShareTrackingLink(checkout.receipt!.orderId, checkout.receipt!.trackingToken, true)}>{t.trackingShareLink}</Button>
          </div>
          {trackingActionMessage && <p role="status">{trackingActionMessage}</p>}
          <p className="text-[0.86rem] leading-normal text-muted-foreground">{t.dineTrackingSave}</p>
          {checkout.receiptAckError && <p role="alert" className="text-[0.9rem] text-destructive">{t.dineReceiptAckFailed}</p>}
          {!checkout.receiptAcknowledged ? (
            <Button variant="unstyled" className="inline-flex min-h-12.5 w-full items-center justify-center gap-6 rounded-[30px] border border-transparent bg-primary px-6 py-3.25 text-[0.9375rem] font-medium text-primary-foreground not-disabled:hover:bg-primary-strong [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0 mt-2.5" type="button" onClick={() => void checkout.acknowledgeReceipt()}>
              {t.dineAcknowledgeReceipt}
            </Button>
          ) : (
            <p role="status">{t.dineReceiptAcknowledged}</p>
          )}
          {canStart && <Button variant="unstyled" className="inline-flex min-h-12.5 w-full items-center justify-center gap-6 rounded-[30px] border border-transparent bg-primary px-6 py-3.25 text-[0.9375rem] font-medium text-primary-foreground not-disabled:hover:bg-primary-strong [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0 mt-2.5" type="button" onClick={() => void orderSomethingElse()}>{t.orderSomethingElse}</Button>}
          {tableOrderHistory()}
        </section>
      ) : checkout.pendingStatus === "unknown" ? (
        <section className="grid gap-4.5 px-6 pt-2 pb-7.5" role="alert">
          <h3>{t.dinePendingUnknown}</h3>
          <p>{t.dineAbandonWarning}</p>
          {errorText && <p>{errorText}</p>}
          <Button variant="unstyled" className="inline-flex min-h-12.5 w-full items-center justify-center gap-6 rounded-[30px] border border-transparent bg-primary px-6 py-3.25 text-[0.9375rem] font-medium text-primary-foreground not-disabled:hover:bg-primary-strong [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0 mt-2.5" type="button" onClick={() => void checkout.reloadPending()}>{t.dineReloadPending}</Button>
          <Button variant="unstyled" className="inline-flex min-h-11 items-center gap-3.75 border-0 bg-transparent px-0 py-1.75 text-[0.9375rem] underline underline-offset-[5px] hover:text-link-hover" type="button" onClick={() => void checkout.abandonPending()}>{t.dineAbandonUncertain}</Button>
        </section>
      ) : checkout.pendingStatus === "completed" ? (
        <section className="grid gap-4 px-6 pt-7 pb-8" role="status">
          <h3>{t.dineReceiptTitle}</h3>
          <p>{t.dineReceiptAcknowledgedElsewhere}</p>
          {!checkout.ownership && checkout.completedOrderId && <p>{t.dineOrderIdLabel}: <code>{checkout.completedOrderId}</code></p>}
          {tableOrderHistory()}
          {canStart && <Button variant="unstyled" className="inline-flex min-h-12.5 w-full items-center justify-center gap-6 rounded-[30px] border border-transparent bg-primary px-6 py-3.25 text-[0.9375rem] font-medium text-primary-foreground not-disabled:hover:bg-primary-strong [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0 mt-2.5" type="button" onClick={() => void orderSomethingElse()}>{t.orderSomethingElse}</Button>}
        </section>
      ) : !cart.length ? (
        <div className="flex flex-col items-center gap-5 px-7.5 py-16.25 text-center">
          <ShoppingBag size={45} strokeWidth={1} />
          <h3 className="font-serif text-[2.1875rem]">{orderingAvailable ? t.empty : t.cartEmpty}</h3>
          {orderingAvailable && <p className="max-w-70 text-[1rem] text-muted-foreground">{t.emptyText}</p>}
          {tableOrderHistory()}
          <Button variant="unstyled" className="inline-flex min-h-12.5 items-center justify-center gap-6 rounded-[30px] border border-transparent bg-primary px-6 py-3.25 text-[0.9375rem] font-medium text-primary-foreground not-disabled:hover:bg-primary-strong [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0 mt-2.5" onClick={onClose}>{t.continue}</Button>
        </div>
      ) : (
        <div className="grid gap-4.5 px-6 pt-2 pb-7.5">
          {checkout.pending && <>
            <p className="mt-0 mb-5 flex items-center gap-2 bg-primary-tint px-4 py-3 text-[1rem]" role="status">{t.dineRetryNotice}</p>
            <p className="text-[0.86rem] leading-normal text-muted-foreground">{t.dinePendingPersonalData}</p>
          </>}
          {totals.lines.map((line) => (
            <article className="flex items-start gap-3.75 border-b border-border py-5.5" key={line.key}>
              <DishPhoto
                src={line.item?.image ?? null}
                alt={line.item ? pickText(line.item.name, language) : line.entry.itemId}
                className="h-22 w-19 shrink-0 rounded-[3px] object-cover"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3.75">
                  <h3 className="text-[1rem] tabular-nums">{line.item ? pickText(line.item.name, language) : line.entry.itemId}</h3>
                  {line.lineTotalMillimes !== null && !checkout.pending &&
                    <strong className="money text-sm font-medium">{formatTndPrice(line.lineTotalMillimes, language)}</strong>}
                </div>
                {line.options.length > 0 && <p className="mt-1.25 text-[0.8125rem] text-muted-foreground">{line.options.map((option) => pickText(option.label, language)).join(", ")}</p>}
                {/* The old `.cart-line-body > p` rule outranked `.dine-line-error`,
                    so this line error rendered muted, not destructive. */}
                {line.issue && <p className="mt-1.25 text-[0.8125rem] text-muted-foreground" role="alert">{line.issue === "unavailable" ? t.dineItemUnavailable : line.issue === "invalid-options" ? t.dineOptionsInvalid : line.issue === "invalid-quantity" ? t.dineQuantityInvalid : t.dinePriceInvalid}</p>}
                {!locked && <div className="mt-2.5 flex items-center justify-between">
                  <div className="inline-flex h-7.75 shrink-0 items-center rounded-[30px] border border-border [@media(max-width:760px)]:h-11">
                    <Button variant="unstyled" className="flex h-7.5 w-7.5 items-center justify-center border-0 bg-transparent [@media(max-width:760px)]:h-10.5 [@media(max-width:760px)]:w-10 [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0" type="button" aria-label={t.dineDecrease} onClick={() => onQuantityChange(line.key, line.entry.quantity - 1)}><Minus size={14} /></Button>
                    <output className="min-w-5.75 text-center text-[0.8125rem]">{line.entry.quantity}</output>
                    <Button variant="unstyled" className="flex h-7.5 w-7.5 items-center justify-center border-0 bg-transparent [@media(max-width:760px)]:h-10.5 [@media(max-width:760px)]:w-10 [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0" type="button" aria-label={t.dineIncrease} disabled={line.entry.quantity >= 99} onClick={() => onQuantityChange(line.key, line.entry.quantity + 1)}><Plus size={14} /></Button>
                  </div>
                  <Button variant="unstyled" className="flex size-7.5 items-center justify-center border-0 bg-transparent text-foreground hover:text-destructive [@media(max-width:760px)]:size-11" type="button" aria-label={t.dineRemove} onClick={() => onQuantityChange(line.key, 0)}><X size={16} /></Button>
                </div>}
              </div>
            </article>
          ))}
          {totals.valid && totals.subtotalMillimes !== null && !checkout.pending && (
            <div className="py-5.5">
              <p className="flex flex-wrap justify-between gap-2 py-1 text-[1rem]"><span>{t.subtotal}</span><span className="money">{formatTndPrice(totals.subtotalMillimes, language)}</span></p>
              <p className="flex flex-wrap justify-between gap-2 pb-1 pt-3.75 text-[1.1875rem] font-medium"><span>{t.total}</span><span className="money">{formatTndPrice(totals.subtotalMillimes, language)}</span></p>
            </div>
          )}
          {!totals.valid && !checkout.pending && <p role="alert" className="text-[0.9rem] text-destructive">{t.dineCartInvalid}</p>}
          {errorText && <p role="alert" className="text-[0.9rem] text-destructive">{errorText}</p>}
          {checkout.pending && (checkout.ownership === "other" || (checkout.submitState.kind === "error" && ["idempotency-conflict", "ownership-changed"].includes(checkout.submitState.reason))) && (
            <>
              <p role="alert" className="text-[0.9rem] text-destructive">{t.dineAbandonWarning}</p>
              <Button variant="unstyled" className="inline-flex min-h-11 items-center gap-3.75 border-0 bg-transparent px-0 py-1.75 text-[0.9375rem] underline underline-offset-[5px] hover:text-link-hover" type="button" onClick={() => void checkout.abandonPending()}>{t.dineAbandonConflict}</Button>
            </>
          )}
          {checkout.pending && checkout.submitState.kind === "error" && checkout.submitState.reason === "catalog-not-ready" && (
            <Button variant="unstyled" className="inline-flex min-h-11 items-center gap-3.75 border-0 bg-transparent px-0 py-1.75 text-[0.9375rem] underline underline-offset-[5px] hover:text-link-hover" type="button" onClick={onRefreshCatalog}>{t.dineRefreshMenu}</Button>
          )}
          {checkout.pending && checkout.submitState.kind === "error" && checkout.submitState.reason === "invalid" && (
            <Button variant="unstyled" className="inline-flex min-h-11 items-center gap-3.75 border-0 bg-transparent px-0 py-1.75 text-[0.9375rem] underline underline-offset-[5px] hover:text-link-hover" type="button" onClick={checkout.editRejectedOrder}>{t.dineEditInvalidOrder}</Button>
          )}
          {!locked && <>
            <label className="mt-5.5 block text-[1rem]">
              <span>{t.name} <small>({t.optional})</small></span>
              <Input className="mt-2 block w-full rounded-[3px] border border-input bg-transparent px-3 py-3 text-[1rem] text-foreground aria-invalid:border-destructive aria-invalid:shadow-[inset_0_0_0_1px_var(--destructive)]" value={checkout.customerName} maxLength={100} onChange={(event) => checkout.setCustomerName(event.target.value)} autoComplete="name" />
            </label>
            <label className="mt-5.5 block text-[1rem]">
              <span>{t.notes} <small>({t.optional})</small></span>
              <Textarea className="mt-2 block min-h-21.25 w-full resize-y rounded-[3px] border border-input bg-transparent px-3 py-3 text-[1rem] text-foreground aria-invalid:border-destructive aria-invalid:shadow-[inset_0_0_0_1px_var(--destructive)]" value={checkout.notes} maxLength={500} onChange={(event) => checkout.setNotes(event.target.value)} placeholder={t.dineNotesPlaceholder} />
            </label>
          </>}
          {!checkout.pending && <p className="text-[0.86rem] leading-normal text-muted-foreground">{t.dinePendingDisclaimer}</p>}
          <Button variant="unstyled"
            className="inline-flex min-h-12.5 w-full items-center justify-center gap-6 rounded-[30px] border border-transparent bg-primary px-6 py-3.25 text-[0.9375rem] font-medium text-primary-foreground not-disabled:hover:bg-primary-strong [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0 mt-2.5"
            disabled={(!orderingAvailable && !(checkout.pending && checkout.ownership && !ownershipMessage)) ||
              !checkout.ready || checkout.submitState.kind === "submitting" || terminalError || (!checkout.pending && !totals.valid)}
            onClick={() => void checkout.submit()}
          >
            {checkout.submitState.kind === "submitting" ? t.dineSubmitting : checkout.pending ? t.dineRetry : t.dinePlaceOrder}
          </Button>
        </div>
      )}
      {checkout.session && <SessionBill checkout={checkout} language={language} />}
    </Modal>
  );
}
