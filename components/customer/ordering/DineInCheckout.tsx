"use client";

import { orderingAs } from "../../../features/storefront/i18n/workspace";
import { payableExtras } from "../../../features/loyalty/quote";
import { rewards } from "../../../features/storefront/i18n/rewards";
import { CartRewards } from "../club/Wallet";

import { SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";

import { useEffect, useId, useRef, useState } from "react";
import { CircleUserRound, Minus, Check, Plus, ShoppingBag, X } from "lucide-react";
import type { CartItem, Catalog, Language } from "../../../lib/types";
import { formatTndPrice } from "../../../lib/money";
import { pickText } from "../../../lib/text";
import {
  isTerminalDineInSubmissionError,
  reconcileDineInCart,
} from "../../../features/storefront/dine-in-order";
import type { useDineInCheckout } from "../../../features/storefront/useDineInCheckout";
import { copy } from "../../../features/storefront/i18n/copy";
import { trackingLink } from "../../../features/storefront/order-tracking";
import type { VisitDestination } from "../../../features/storefront/dine-in-order";
import SessionBill, { useVisitCommand, VisitNavigation } from "./SessionBill";
import Modal from "../shared/Modal";
import DishPhoto from "../shared/DishPhoto";
import { Input } from "../../ui/input";
import { Textarea } from "../../ui/textarea";

export default function DineInCheckout({
  open,
  destination = "cart",
  finalFocus,
  navigate,
  onClose,
  language,
  catalog,
  cart,
  cartProblem,
  onRecoverCart,
  onQuantityChange,
  onRefreshCatalog,
  checkout,
  tableLabel,
}: {
  open: boolean;
  destination: VisitDestination;
  finalFocus?: () => HTMLElement | null;
  navigate: (view: VisitDestination) => void;
  onClose: () => void;
  language: Language;
  catalog: Catalog;
  cart: CartItem[];
  cartProblem?: "unsaved" | "changed";
  onRecoverCart?: () => void;
  onQuantityChange: (key: string, step: -1 | 0 | 1) => void;
  onRefreshCatalog: () => void;
  checkout: ReturnType<typeof useDineInCheckout>;
  tableLabel?: string;
}) {
  const inFlight = useRef<{ dismissed: boolean } | null>(null);
  const [restarting, setRestarting] = useState(false);
  const [restartFailed, setRestartFailed] = useState(false);

  if (restartFailed && !checkout.paid) setRestartFailed(false);

  function dismiss() {
    if (inFlight.current) inFlight.current.dismissed = true;
    setRestartFailed(false);
    onClose();
  }

  async function restart() {
    if (inFlight.current) return;
    const attempt = { dismissed: false };
    inFlight.current = attempt;
    setRestartFailed(false);
    setRestarting(true);
    try {
      const fresh = await checkout.orderAgain();
      if (attempt.dismissed) return;
      if (fresh) onClose();
      else if (fresh === false) setRestartFailed(true);
    } finally {
      inFlight.current = null;
      setRestarting(false);
    }
  }

  const t = copy[language];
  const totals = reconcileDineInCart(cart, catalog.items);
  const { pending, submitState, pendingStatus } = checkout;
  const sending = submitState.kind === "submitting";
  const heading = useRef<HTMLHeadingElement>(null);
  const command = useVisitCommand(checkout);
  const view = checkout.ownership === "other" && checkout.session && !checkout.privateReceipt && destination === "cart" ? "bill" : destination;
  const previousView = useRef(view);
  useEffect(() => {
    if (open && previousView.current !== view) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.closest("[data-drawer]")?.scrollTo(0, 0);
    }
    previousView.current = view;
  }, [open, view]);
  const previous = useRef(checkout.submitState.kind);
  useEffect(() => {
    // Sending replaces the focused button, and its result replaces the sending view.
    if (
      view === "cart" && previous.current !== checkout.submitState.kind &&
      open &&
      (sending || previous.current === "submitting")
    ) {
      heading.current?.focus();
      heading.current?.closest("[data-modal-inner]")?.scrollIntoView({ block: "start" });
    }
    previous.current = checkout.submitState.kind;
  }, [checkout.submitState.kind, open, sending, view]);
  const ownershipMessage =
    checkout.ownership === "other"
      ? t.dineOtherDevice
      : checkout.ownership === "loading"
        ? t.trackingLoading
        : checkout.ownership === "changed"
          ? t.dineOwnershipChanged
          : checkout.ownership === "unavailable"
            ? t.contextUnavailable
            : "";
  const orderingAvailable =
    !ownershipMessage &&
    checkout.orderingEnabled;
  const errorText =
    checkout.submitState.kind !== "error"
      ? ""
      : {
          "ownership-changed": t.dineOwnershipChanged,
          "intake-disabled": t.orderingUnavailable,
          unavailable: t.dineErrorUnavailable,
          "idempotency-conflict": t.dineErrorIdempotencyConflict,
          "catalog-not-ready": t.dineErrorCatalogNotReady,
          "rate-limit": t.dineErrorRateLimit,
          "table-unavailable": t.dineErrorTableUnavailable,
          invalid: t.dineErrorInvalid,
          network:
            typeof navigator !== "undefined" && !navigator.onLine ? t.offlineOrder : t.dineErrorNetwork,
          server: t.dineErrorServer,
          storage: t.dineErrorStorage,
          "terminal-storage": t.dineErrorTerminalStorage,
          coordination: t.dineErrorCoordination,
          "operation-changed": t.dineErrorOperationChanged,
        }[checkout.submitState.reason];
  const canStart =
    checkout.ownership === "owner" ||
    checkout.ownership === "available" ||
    checkout.ownership === "unowned";
  const terminalError =
    checkout.submitState.kind === "error" && isTerminalDineInSubmissionError(checkout.submitState.reason);

  const closeButton = (
    <Button
      variant="unstyled"
      className="flex size-11 shrink-0 items-center justify-center rounded-full border-0 bg-background hover:bg-surface-strong [transition:transform_var(--dur-quick)_var(--ease-out),background-color_150ms_ease,color_150ms_ease] active:scale-[0.97] active:translate-y-0 motion-reduce:active:scale-none motion-reduce:active:translate-y-0"
      onClick={onClose}
      aria-label={t.close}
    >
      <X size={22} />
    </Button>
  );

  const closedTitle = checkout.recoverable ? t.discountedTitle : t.paidTitle;
  if (checkout.paid)
    return (
      <Modal
        language={language}
        finalFocus={finalFocus}
        open={open}
        onClose={dismiss}
        label={closedTitle}
        closeLabel={t.close}
        drawer
        compact
      >
        <section className="grid gap-5 p-[min(6vw,1.875rem)] text-center">
          <div role="status" className="grid justify-items-center gap-2">
            <Check aria-hidden="true" className="size-7 shrink-0 text-primary" />
            <div>
              <h2 className="text-[1.75rem] leading-tight">{closedTitle}</h2>{" "}
              <p className="mt-2 text-balance leading-normal">{t.paidMessage}</p>
            </div>
          </div>
          {checkout.recoverable && (checkout.receipt && checkout.privateReceipt
            ? <Receipt checkout={checkout} language={language} />
            : pending && pendingStatus === "retryable" && (
              <>
                {errorText && <p role="alert">{errorText}</p>}
                <Button disabled={!checkout.ready || sending || restarting || terminalError}
                  onClick={() => void checkout.submit("retry")}>
                  {sending ? t.dineRetrying : t.dineRetry}
                </Button>
              </>
            ))}
          {restartFailed && <p role="alert">{t.restartFailed}</p>}
          <div className="flex flex-wrap gap-2">
            <Button className="min-h-12! min-w-[min(100%,7rem)] flex-auto rounded-full text-base" onClick={dismiss}>{t.close}</Button>
            <Button
              variant="ghost"
              className="min-h-12! min-w-0 flex-auto rounded-full text-base text-primary aria-disabled:opacity-60"
              focusableWhenDisabled
              disabled={!checkout.ready || restarting || sending}
              aria-label={t.orderAgain}
              aria-busy={restarting}
              onClick={restart}
            >
              {restarting ? <span role="status">{t.restarting}</span> : t.orderAgain}
            </Button>
          </div>
        </section>
      </Modal>
    );

  async function orderSomethingElse() {
    if (await checkout.startNewOrder()) onClose();
  }

  const reason = submitState.kind === "error" ? submitState.reason : null;
  const received = Boolean(checkout.receipt) || pendingStatus === "completed";
  const initializing = pendingStatus === "loading";
  const unknown = pendingStatus === "unknown";
  const canAbandon =
    checkout.ownership === "other" || reason === "ownership-changed" || reason === "idempotency-conflict";
  const canRecover = Boolean(pending && !ownershipMessage);
  const blocked = !orderingAvailable && !canRecover;
  const message = ownershipMessage || t.orderingUnavailable;
  const showAccess =
    !sending && !unknown && !orderingAvailable && (!received || checkout.ownership !== "owner");
  const alert =
    showAccess &&
    (errorText === message || (reason === "ownership-changed" && checkout.ownership === "other"))
      ? ""
      : errorText;
  const title = view !== "cart" ? (view === "orders" ? t.visitOrders : t.visitBill) : received
    ? t.dineReceiptTitle
    : sending
      ? submitState.retry
        ? t.dineRetrying
        : t.dineSubmitting
      : pending
        ? t.dineSaved
        : t.cart;
  const continueButton = canStart && (
    <Button
      variant="outline"
      className="bg-transparent border-input min-h-12 rounded-full"
      onClick={orderSomethingElse}
    >
      {t.orderSomethingElse}
    </Button>
  );
  return (
    <Modal finalFocus={finalFocus} language={language} open={open} onClose={onClose} label={view === "cart" && checkout.ownership !== "other" ? t.cart : title} closeLabel={t.close} drawer>
      <div className="@container [overflow-wrap:anywhere] [&_article_button]:scroll-my-44">
        <header className="z-10 flex items-center justify-between gap-3 border-b border-border bg-background px-4 py-3 @min-[21rem]:px-5 [@media(min-height:42rem)]:sticky top-0">
          <div>
            {tableLabel && (
              <SheetDescription className="text-sm font-medium text-primary">
                {t.tableLabel} <bdi>{tableLabel}</bdi>
              </SheetDescription>
            )}
            <h2 ref={heading} tabIndex={-1} className="text-[1.85rem] leading-tight focus:outline-none">
              {title}
            </h2>
          </div>
          {closeButton}
        </header>
        <VisitNavigation checkout={checkout} language={language} active={view} navigate={navigate}
          quantity={cart.reduce((sum, item) => sum + item.quantity, 0)} />
        {view !== "cart" ? (
          <SessionBill key={view} checkout={checkout} language={language} bill={view === "bill"}
            command={command} hasDraft={!checkout.receipt && cart.length > 0} />
        ) : <>
        {initializing && cart.length > 0 ? (
          <p role="status" className="mx-4 mt-4 bg-primary-tint px-4 py-3 text-[0.95rem]">
            {t.dineCheckingDraft}
          </p>
        ) : showAccess && (
          <div className="mx-4 mt-4 bg-primary-tint px-4 py-3 text-[0.95rem]">
            <p role="status">{checkout.ownership === "other" && checkout.privateReceipt ? t.visitPrivateReceipt : message}</p>
            {              (!received ||
                checkout.ownership === "changed" ||
                (!checkout.session && checkout.ownership !== "loading")) && (
                <Button
                  variant="link"
                  className="min-h-11 px-0 underline"
                  onClick={() => void checkout.refreshContext()}
                >
                  {t.dineRefreshAccess}
                </Button>
              )}
          </div>
        )}
        {cartProblem && !received && !pending && !unknown && !sending && (
          <div className="mx-4 mt-4 border-s-2 border-primary ps-3 text-sm">
            <p role="alert">{cartProblem === "changed" ? t.cartChanged : t.cartUnsaved}</p>
            <Button variant="link" className="min-h-11 px-0 underline" onClick={onRecoverCart}>
              {cartProblem === "changed" ? t.cartRestore : t.cartSave}
            </Button>
          </div>
        )}
        {checkout.receipt ? (
          <>
            <Receipt
              key={checkout.receipt.orderId}
              language={language}
              checkout={checkout}
              onContinue={canStart ? orderSomethingElse : undefined}
            />
          </>
        ) : unknown ? (
          <section className="grid gap-4 p-5">
            <div role="alert">
              <p>{t.dinePendingUnknown}</p>
              {alert && reason !== "server" && <p className="mt-3">{alert}</p>}
            </div>
            <Button className="min-h-12 rounded-full" onClick={() => void checkout.reloadPending()}>
              {t.dineReloadPending}
            </Button>
            <p className="text-sm">{t.dineAbandonWarning}</p>
            <Button
              variant="outline"
              className="bg-transparent border-input min-h-11 rounded-full"
              onClick={() => void checkout.abandonPending()}
            >
              {t.dineAbandonUncertain}
            </Button>
          </section>
        ) : received ? (
          <section className="grid gap-4 p-5">
            <p role="status">{t.dineReceiptAcknowledgedElsewhere}</p>
            {continueButton}
          </section>
        ) : sending || pending ? (
          <section className="grid gap-4 px-5 py-6" aria-busy={sending}>
            {!sending && (
              <>
                {alert ? (
                  <p role="alert" className="font-medium">
                    {alert}
                  </p>
                ) : (
                  !blocked && <p role="status">{t.dineRetryNotice}</p>
                )}
              </>
            )}
            {pending && (
              <div className="grid gap-2 border-b border-border pb-4">
                <p className="flex justify-between gap-3 font-medium">
                  {t.dineFrozen}
                  <bdi>{pending.payload.items.reduce((sum, item) => sum + item.quantity, 0)}</bdi>
                </p>
                {!sending && (
                  <>
                    <p className="text-sm text-muted-foreground">{t.dineCurrentNames}</p>
                    {pending.payload.items.map(({ productId, optionIds, quantity }, index) => {
                      const item = catalog.items.find((i) => i.id === productId);
                      const labels = optionIds.map((id) => item?.options?.find((o) => o.id === id)?.label);
                      return (
                        <div key={index} className="flex gap-2">
                          <bdi>{quantity} ×</bdi>
                          <div>
                            <h3 className="font-sans text-base font-medium">
                              {item ? pickText(item.name, language) : `${t.dineRemoved} ${index + 1}`}
                            </h3>
                            {labels.map((label, i) => (
                              <p className="text-sm" key={i}>
                                {label ? pickText(label, language) : `${t.dineMissingOption} ${i + 1}`}
                              </p>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                    <p className="mt-2 text-sm text-muted-foreground">{t.dinePendingPersonalData}</p>
                  </>
                )}
              </div>
            )}
            {!sending && (
              <>
                {reason === "catalog-not-ready" && (
                  <Button
                    variant="outline"
                    className="bg-transparent border-input min-h-11 rounded-full"
                    onClick={onRefreshCatalog}
                  >
                    {t.dineRefreshMenu}
                  </Button>
                )}
                {reason === "invalid" && (
                  <Button
                    variant="outline"
                    className="bg-transparent border-input min-h-11 rounded-full"
                    onClick={checkout.editRejectedOrder}
                  >
                    {t.dineEditInvalidOrder}
                  </Button>
                )}
                <Button
                  className="min-h-12 rounded-full text-base"
                  disabled={blocked || !checkout.ready || terminalError}
                  onClick={() => void checkout.submit("retry")}
                >
                  {t.dineRetry}
                </Button>
                {canAbandon && (
                  <>
                    <p className="text-sm">{t.dineAbandonWarning}</p>
                    <Button
                      variant="link"
                      className="min-h-11 underline"
                      onClick={() => void checkout.abandonPending()}
                    >
                      {t.dineAbandonConflict}
                    </Button>
                  </>
                )}
              </>
            )}
          </section>
        ) : !cart.length ? (
          <div className="grid justify-items-center gap-4 px-6 py-12 text-center">
            {alert && <p role="alert">{alert}</p>}
            <ShoppingBag size={36} strokeWidth={1.25} />
            <h3 className="text-3xl">{orderingAvailable ? t.empty : t.cartEmpty}</h3>
            {orderingAvailable && <p className="text-muted-foreground">{t.emptyText}</p>}
            <Button className="min-h-12 rounded-full px-6 text-base" onClick={onClose}>
              {t.continue}
            </Button>
          </div>
        ) : (
          <div>
            <div className="px-4 @min-[21rem]:px-5">
              {checkout.wallet && <CartRewards language={language} wallet={checkout.wallet} />}
              <CartLines selected={checkout.wallet?.selected} lines={totals.lines} language={language} onQuantityChange={onQuantityChange} />
              <div
                className="grid grid-cols-1 gap-4 py-5"
                onFocus={(event) => event.target.scrollIntoView({ block: "nearest" })}
              >
                {checkout.wallet?.member ? (
                  <div role="status" className="flex min-w-0 items-center gap-3 rounded-xl bg-primary-tint p-3" data-ordering-member="">
                    <CircleUserRound aria-hidden className="shrink-0 text-primary" />
                    <div className="min-w-0">
                      <span className="block text-sm">{orderingAs[language]}</span>
                      {checkout.wallet?.fullName ? <bdi className="font-semibold [overflow-wrap:anywhere]">{checkout.wallet.fullName}</bdi> : <span className="block h-5 w-32 rounded bg-muted motion-safe:animate-pulse" />}
                    </div>
                  </div>
                ) : <label className="grid grid-cols-1 gap-1.5 text-base">
                  <span>
                    {t.name} {checkout.ownership !== "loading" && <small>({t.optional})</small>}
                  </span>
                  <Input
                    disabled={initializing || checkout.ownership === "loading"}
                    dir={checkout.customerName ? "auto" : undefined}
                    className="min-h-11 scroll-my-44 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-2 disabled:cursor-wait disabled:bg-muted"
                    value={checkout.ownership === "loading" ? "" : checkout.customerName}
                    maxLength={100}
                    onChange={(event) => checkout.setCustomerName(event.target.value)}
                    autoComplete="name"
                  />
                </label>}
                <label className="grid grid-cols-1 gap-1.5 text-base">
                  <span>
                    {t.notes} <small>({t.optional})</small>
                  </span>
                  <Textarea
                    disabled={initializing}
                    dir={checkout.notes ? "auto" : undefined}
                    className="min-h-20 scroll-my-44 w-full min-w-0 resize-y rounded-md border border-input bg-transparent px-3 py-2 disabled:cursor-wait disabled:bg-muted placeholder:text-muted-foreground"
                    value={checkout.notes}
                    maxLength={500}
                    onChange={(event) => checkout.setNotes(event.target.value)}
                    placeholder={t.dineNotesPlaceholder}
                  />
                </label>
              </div>
            </div>
            <footer
              data-cart-footer=""
              className="bottom-0 grid gap-2 border-t border-border bg-background px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] @min-[21rem]:px-5 [@media(min-height:660px)]:@min-[19rem]:sticky"
            >
              {(reason === "catalog-not-ready" || reason === "invalid") && (
                <Button variant="outline" className="min-h-11 rounded-full" onClick={onRefreshCatalog}>
                  {t.dineRefreshMenu}
                </Button>
              )}
              {checkout.wallet?.selected && <div className="flex flex-wrap justify-between gap-1 text-sm">
                {rewards[language].regular} <bdi>{formatTndPrice(checkout.wallet.selected.bill.gross,language)}</bdi>
                <bdi>−{formatTndPrice(checkout.wallet.selected.bill.discount,language)}</bdi>
              </div>}
              {totals.valid && totals.subtotalMillimes !== null ? (
                <p className="flex flex-wrap items-baseline justify-between gap-1 text-lg font-semibold">
                  {checkout.wallet?.selected ? rewards[language].total : t.dineThisOrder}
                  <bdi data-cart-total="" className="money @max-[18rem]:whitespace-normal!">
                    {formatTndPrice(checkout.wallet?.selected?.bill.net ?? totals.subtotalMillimes, language)}
                  </bdi>
                </p>
              ) : (
                <p role="alert" className="text-sm text-destructive">
                  {t.dineCartInvalid}
                </p>
              )}
              {alert ? (
                <p role="alert" className="text-sm text-destructive">
                  {alert}
                </p>
              ) : (
                totals.valid &&
                !blocked && <p className="text-sm text-muted-foreground">{t.dinePendingDisclaimer}</p>
              )}
              <Button
                className="min-h-12 rounded-full text-base"
                disabled={checkout.wallet?.blocked || !!cartProblem || blocked || !checkout.ready || !totals.valid}
                onClick={() => void checkout.submit("place")}
              >
                {t.dinePlaceOrder}
              </Button>
            </footer>
          </div>
        )}
        </>}
      </div>
    </Modal>
  );
}

function Receipt({
  checkout,
  language,
  onContinue,
}: {
  checkout: ReturnType<typeof useDineInCheckout>;
  language: Language;
  onContinue?: () => void;
}) {
  const t = copy[language];
  const [feedback, setFeedback] = useState<"dineCopied" | "dineShared" | "trackingCopyUnavailable" | null>(
    null,
  );
  const receipt = checkout.receipt;
  if (!receipt) return null;
  const { orderId, trackingToken } = receipt;
  const path = `/track/${encodeURIComponent(orderId)}`;
  async function saveLink(share: boolean) {
    setFeedback(null);
    try {
      const url = trackingLink(window.location.origin, path, trackingToken);
      if (share) await navigator.share({ title: t.trackingTitle, url });
      else await navigator.clipboard.writeText(url);
      setFeedback(share ? "dineShared" : "dineCopied");
    } catch (error) {
      if (!share || !(error instanceof DOMException && error.name === "AbortError"))
        setFeedback("trackingCopyUnavailable");
    }
  }
  return (
    <section className="grid gap-4 px-5 py-6 text-base">
      <div className="grid gap-1">
        <p>{receipt.status === "pending" ? t.dineReceiptPending : t.dineTrackingLabel}</p>
        {checkout.ownership !== "other" && <p className="text-sm text-muted-foreground">
          {t.dineOrderIdLabel}{" "}
          <bdi dir="ltr" className="font-mono">
            {orderId.slice(0, 8).toUpperCase()}
          </bdi>
        </p>}
      </div>
      <a
        className="flex min-h-12 items-center justify-center rounded-full bg-primary px-4 py-3 text-center font-medium text-primary-foreground hover:bg-primary-strong"
        href={`${path}#${trackingToken}`}
        target="_blank"
        rel="noreferrer"
      >
        {t.dineOpenTracking}
      </a>
      <div className="grid gap-3 border-y border-border py-5 text-sm">
        <p>{t.dineTrackingSave}</p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="bg-transparent border-input min-h-11 flex-[1_1_9rem] rounded-full"
            onClick={() => void saveLink(false)}
          >
            {t.trackingCopyLink}
          </Button>
          {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
            <Button
              variant="outline"
              className="bg-transparent border-input min-h-11 flex-[1_1_9rem] rounded-full"
              onClick={() => void saveLink(true)}
            >
              {t.trackingShareLink}
            </Button>
          )}
        </div>
        {feedback && <p role="status">{t[feedback]}</p>}
        {checkout.receiptAckError && (
          <p role="alert" className="text-destructive">
            {t.dineReceiptAckFailed}
          </p>
        )}
        {checkout.receiptAcknowledged ? (
          <p role="status">{t.dineReceiptAcknowledged}</p>
        ) : (
          <Button
            variant="link"
            className="min-h-11 underline"
            onClick={() => void checkout.acknowledgeReceipt()}
          >
            {t.dineAcknowledgeReceipt}
          </Button>
        )}
      </div>
      {onContinue && (
        <Button
          variant="outline"
          className="bg-transparent border-input min-h-12 rounded-full text-base"
          onClick={onContinue}
        >
          {t.orderSomethingElse}
        </Button>
      )}
    </section>
  );
}

function CartLines({
  selected,
  lines,
  language,
  onQuantityChange,
}: {
  selected?: ReturnType<typeof useDineInCheckout>["wallet"]["selected"];
  lines: ReturnType<typeof reconcileDineInCart>["lines"];
  language: Language;
  onQuantityChange: (key: string, step: -1 | 0 | 1) => void;
}) {
  const t = copy[language];
  const id = useId();
  return (
    <>
      {lines.map((line, index) => {
        const benefit = selected?.line?.key === line.key
          ? selected?.bill.lines.find(row => row.id === selected.key) : undefined;
        const extras = benefit && line.item ? payableExtras(benefit, line.item.price, line.entry.quantity) : 0;
        const r = rewards[language];
        const issueId = id + "-" + index;
        const label = line.item ? pickText(line.item.name, language) : t.dineRemoved;
        const name =
          !line.item || line.issue === "invalid-options" || line.issue === "unavailable"
            ? `${label} · ${t.dineLine} ${index + 1}`
            : label;
        const description = [name, ...line.options.map((o) => pickText(o.label, language))].join(" · ");
        const issue =
          line.issue === "unavailable"
            ? t.dineItemUnavailable
            : line.issue === "invalid-options"
              ? t.dineOptionsInvalid
              : line.issue === "invalid-quantity"
                ? t.dineQuantityInvalid
                : t.dinePriceInvalid;
        return (
          <article
            key={line.key}
            aria-label={description}
            aria-describedby={line.issue ? issueId : undefined}
            className="grid @min-[18rem]:grid-cols-[22%_minmax(0,1fr)] items-start gap-3 border-b border-border py-4"
          >
            <DishPhoto
              src={line.item?.image ?? null}
              alt={name}
              className="aspect-[4/5] w-full @max-[18rem]:max-w-20 rounded-md object-cover [&>span]:sr-only"
            />
            <div className="grid gap-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <h3 className="font-sans text-base font-semibold leading-snug">
                  <bdi>{name}</bdi>
                </h3>
                {line.lineTotalMillimes !== null && (
                  <strong className="money font-semibold @max-[18rem]:whitespace-normal!">
                    {line.lineTotalMillimes === 0 ? t.included : formatTndPrice(line.lineTotalMillimes, language)}
                  </strong>
                )}
              </div>
              {line.options.map((option, position) => (
                <p
                  key={option.id + ":" + position}
                  className="flex flex-wrap justify-between gap-x-2 text-sm text-muted-foreground"
                >
                  <bdi>{pickText(option.label, language)}</bdi>
                  {line.issue ? null : option.price === 0 ? (
                    t.included
                  ) : (
                    <bdi className="money @max-[18rem]:whitespace-normal!">
                      +{formatTndPrice(option.price, language)}
                    </bdi>
                  )}
                </p>
              ))}
              {benefit && selected && (
                <div data-reward-line="" className="grid gap-1 border-s-2 border-primary/50 ps-2 text-sm motion-safe:animate-in motion-safe:fade-in">
                  <div className="flex flex-wrap justify-between gap-x-1">
                    <span>{r[selected.award.origin]} · {r.unit}</span>
                    <bdi>−{formatTndPrice(benefit.discount, language)}</bdi>
                  </div>
                  {extras > 0 && <div className="flex flex-wrap justify-between gap-x-1 text-muted-foreground">
                    {r.payExtras} <bdi>{formatTndPrice(extras, language)}</bdi>
                  </div>}
                  <strong className="flex flex-wrap justify-between gap-x-1">{r.lineTotal} <bdi>{formatTndPrice(benefit.net, language)}</bdi></strong>
                </div>
              )}
              {line.issue && (
                <p id={issueId} className="text-sm text-destructive">
                  {issue}
                </p>
              )}
              <div className="mt-1 flex flex-wrap items-center justify-between">
                <div className="inline-flex items-center rounded-full border border-border">
                  <Button
                    variant="ghost"
                    className="size-[44px] rounded-full"
                    aria-label={t.dineDecrease + " · " + description}
                    onClick={() => onQuantityChange(line.key, -1)}
                  >
                    <Minus />
                  </Button>
                  <output className="min-w-5 text-center tabular-nums">{line.entry.quantity}</output>
                  <Button
                    variant="ghost"
                    className="size-[44px] rounded-full"
                    aria-label={t.dineIncrease + " · " + description}
                    disabled={line.entry.quantity >= 99}
                    onClick={() => onQuantityChange(line.key, 1)}
                  >
                    <Plus />
                  </Button>
                </div>
                <Button
                  variant="ghost"
                  className="size-[44px] rounded-full hover:text-destructive"
                  aria-label={t.dineRemove + " · " + description}
                  onClick={() => onQuantityChange(line.key, 0)}
                >
                  <X />
                </Button>
              </div>
            </div>
          </article>
        );
      })}
    </>
  );
}
