"use client";

import { Button } from "@/components/ui/button";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { RefreshCw, Volume2, VolumeX } from "lucide-react";
import { cn } from "cn";
import { Sheet } from "../../ui/sheet";
import DineInOrderDetailDrawer from "./DineInOrderDetailDrawer";
import DineInOrderTicket from "./DineInOrderTicket";
import DineInOrdersSummary from "./DineInOrdersSummary";
import { createDineInIdempotencyKey } from "../../../features/storefront/dine-in-order";
import { useAdmin } from "../../../features/admin/AdminProvider";
import { useAdminCopy } from "../../../features/admin/i18n/admin-copy";
import { requestDineInOrderCardAction } from "../../../features/admin/dine-in-order-card-actions";
import type {
  DineInOrderCardActionError,
  DineInOrderCardActionRequest,
} from "../../../features/admin/dine-in-order-card-actions";
import {
  createDineInOrdersController,
  startDineInOrdersAutoRefresh,
} from "../../../features/admin/dine-in-orders-list";
import type { DineInOrdersState } from "../../../features/admin/dine-in-orders-list";
import {
  isNewerPendingOrder,
  parseDineInOrdersDashboardSummary,
} from "../../../features/admin/dine-in-orders-summary";
import type { DineInOrdersDashboardSummary } from "../../../features/admin/dine-in-orders-summary";

const SOUND_STORAGE_KEY = "clickmenu:admin-order-sound";
const SOUND_CHANGE_EVENT = "clickmenu:admin-order-sound-change";

function subscribeToSoundPreference(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(SOUND_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(SOUND_CHANGE_EVENT, callback);
  };
}

function getSoundPreference() {
  try {
    return window.localStorage.getItem(SOUND_STORAGE_KEY) === "on";
  } catch {
    return false;
  }
}

function playNotificationSound(context: AudioContext | null) {
  if (!context) return;
  try {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.12, context.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.2);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.21);
  } catch {
    // Audio is optional and may be blocked by the browser.
  }
}

/**
 * The live board: one list of registered-table orders that keeps itself
 * current, plus the summary figures the kitchen reads first.
 */
export default function DineInOrdersPanel() {
  const { user, loading, operationalReads } = useAdmin();
  const actionInFlight = useRef(false);
  const board = useRef<HTMLOListElement>(null);
  const retry = useRef<{ body: string; key: string } | null>(null);
  const { t, language } = useAdminCopy();
  const [controller] = useState(() => createDineInOrdersController());
  const [state, setState] = useState<DineInOrdersState>(() => controller.getSnapshot());
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [summary, setSummary] = useState<DineInOrdersDashboardSummary | null>(null);
  const [summaryError, setSummaryError] = useState(false);
  const [soundFallback, setSoundFallback] = useState<boolean | null>(null);
  const storedSoundEnabled = useSyncExternalStore(subscribeToSoundPreference, getSoundPreference, () => false);
  const soundEnabled = soundFallback ?? storedSoundEnabled;
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<DineInOrderCardActionError | null>(null);
  const [actionErrorOrderId, setActionErrorOrderId] = useState<string | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const soundEnabledRef = useRef(false);
  const latestPendingOrderRef = useRef<{ orderId: string; createdAt: string } | null | undefined>(undefined);
  const summaryRetryAt = useRef(0);
  const summaryRequest = useRef(0);
  const locale = language === "ar" ? "ar-TN" : language === "fr" ? "fr-TN" : "en-TN";

  const loadSummary = useCallback(async () => {
    if (summaryRetryAt.current > Date.now()) return summaryRetryAt.current - Date.now();
    const requestId = ++summaryRequest.current;
    try {
      const response = await fetch("/api/admin/dine-in/orders/summary", { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!response.ok) {
        if (requestId === summaryRequest.current) setSummaryError(true);
        const delay = Number(response.headers.get("Retry-After")) * 1000 || 5000;
        summaryRetryAt.current = Date.now() + delay;
        return delay;
      }
      const next = parseDineInOrdersDashboardSummary(await response.json());
      if (!next) throw new Error();
      if (requestId !== summaryRequest.current) return 0;

      const previous = latestPendingOrderRef.current;
      const isNew = isNewerPendingOrder(next.latestPendingOrder, previous);
      if (previous !== undefined && isNew && soundEnabledRef.current) {
        try {
          audioContext.current ??= new window.AudioContext();
          const context = audioContext.current;
          void context.resume().then(() => playNotificationSound(context)).catch(() => undefined);
        } catch {
          // Audio is optional and may be blocked by the browser.
        }
      }
      if (previous === undefined || isNew) latestPendingOrderRef.current = next.latestPendingOrder;

      setSummary(next);
      setSummaryError(false);
      return 0;
    } catch {
      if (requestId === summaryRequest.current) setSummaryError(true);
      return 5000;
    }
  }, []);

  const refreshAll = useCallback(async (background = false) => {
    const [, delay] = await Promise.all([
      controller.refresh({ background }),
      loadSummary(),
    ]);
    return Math.max(delay, controller.retryDelay());
  }, [controller, loadSummary]);

  useEffect(() => { soundEnabledRef.current = soundEnabled; }, [soundEnabled]);

  useEffect(() => {
    if (!user || loading) return;
    const requests = summaryRequest;
    let disposed = false;
    let resume: (() => void) | undefined;
    const busy = (state: DineInOrdersState) =>
      state.loading || state.refreshing || state.backgroundRefreshing || state.loadingMore;
    const unsubscribe = controller.subscribe(next => {
      setState(next);
      if (!busy(next)) resume?.();
    });
    void controller.start();
    const summaryTimer = window.setTimeout(() => { void loadSummary(); }, 0);
    const read = async () => {
      // Keep the shared reconciler busy until the older snapshot has settled.
      // It coalesces additional events and owns the single retry timer.
      while (!disposed && busy(controller.getSnapshot())) {
        await new Promise<void>(resolve => { resume = resolve; });
        resume = undefined;
      }
      if (disposed || document.hidden) return 0;
      const retry = Math.max(controller.retryDelay(), summaryRetryAt.current - Date.now());
      if (retry > 0) return retry;
      const delay = await refreshAll(true);
      if (!delay && controller.getSnapshot().backgroundRefreshFailed) throw new Error("Dashboard unavailable");
      return delay;
    };
    operationalReads?.add(read);
    const stopAutoRefresh = operationalReads ? () => operationalReads.delete(read) : startDineInOrdersAutoRefresh(
      async () => { await refreshAll(true); },
      {
        startInterval(callback, milliseconds) {
          const interval = window.setInterval(callback, milliseconds);
          return () => window.clearInterval(interval);
        },
        subscribeVisibility(callback) {
          document.addEventListener("visibilitychange", callback);
          return () => document.removeEventListener("visibilitychange", callback);
        },
        isVisible: () => document.visibilityState === "visible",
      },
    );
    return () => {
      disposed = true;
      resume?.();
      stopAutoRefresh();
      requests.current++;
      void audioContext.current?.close().catch(() => undefined);
      audioContext.current = null;
      window.clearTimeout(summaryTimer);
      unsubscribe();
    };
  }, [controller, loadSummary, refreshAll, user, loading, operationalReads]);

  function toggleSound() {
    const next = !soundEnabled;
    soundEnabledRef.current = next;
    try {
      window.localStorage.setItem(SOUND_STORAGE_KEY, next ? "on" : "off");
      setSoundFallback(null);
      window.dispatchEvent(new Event(SOUND_CHANGE_EVENT));
    } catch {
      setSoundFallback(next);
    }
    if (next) {
      try {
        audioContext.current ??= new window.AudioContext();
        void audioContext.current.resume().catch(() => undefined);
      } catch {
        // Browsers without Web Audio keep the toggle but remain silent.
      }
    } else if (audioContext.current) {
      void audioContext.current.close().catch(() => undefined);
      audioContext.current = null;
    }
  }

  async function runCardAction(orderId: string, action: DineInOrderCardActionRequest) {
    if (actionInFlight.current) return;
    const ticket = state.orders.find(order => order.orderId === orderId);
    if (!ticket || !!ticket.session !== action.session || ticket.locked) return;
    actionInFlight.current = true;
    setBusyOrderId(orderId);
    try {
      await submitAction(ticket, action);
    } finally {
      actionInFlight.current = false;
      setBusyOrderId(null);
      requestAnimationFrame(() => {
        const list = board.current;
        if (!list || document.activeElement !== document.body) return;
        const current = list.querySelector<HTMLButtonElement>(`[data-ticket-heading="${orderId}"]`);
        (current ?? list.querySelector<HTMLButtonElement>("[data-ticket-heading]") ?? list).focus();
      });
    }
  }

  async function submitAction(ticket: DineInOrdersState["orders"][number], action: DineInOrderCardActionRequest) {
    const { orderId } = ticket;
    setActionError(null);
    setActionErrorOrderId(null);
    if (action.session) {
      const body = JSON.stringify({ ticket: orderId, expectedRevision: String(ticket.revision), ...action.command });
      try {
        if (retry.current?.body !== body) retry.current = { body, key: createDineInIdempotencyKey() };
        const result = await fetch("/api/admin/operations", {
          method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": retry.current.key },
          body, signal: AbortSignal.timeout(10000),
        });
        if (result.ok) retry.current = null;
        else {
          setActionErrorOrderId(orderId);
          setActionError(result.status === 409 ? "conflict" : result.status === 401 ? "unauthorized" : "unavailable");
        }
        await refreshAll();
      } catch {
        setActionErrorOrderId(orderId);
        setActionError("network");
      }
      return;
    }
    const result = await requestDineInOrderCardAction(orderId, action.command);
    if (result.error) {
      setActionError(result.error);
      setActionErrorOrderId(orderId);
      if (result.error === "conflict" || result.error === "notFound") await refreshAll();
    } else {
      controller.updateOrderStatus(orderId, result.status, result.revision ?? undefined);
      await refreshAll();
    }
  }

  const busy = state.loading || state.refreshing || state.backgroundRefreshing;
  const checkedAt = state.lastCheckedAt === null ? null : new Intl.DateTimeFormat(locale, {
    hour: "2-digit", minute: "2-digit",
  }).format(state.lastCheckedAt);

  return (
    <>
      <section aria-label={t.dineInOrdersHeading}>
        <div className="flex flex-wrap items-start gap-x-1 mt-1">
          <DineInOrdersSummary summary={summaryError ? null : summary} />
          {!operationalReads && <span className="my-auto text-[0.8125rem] text-admin-muted">
            {checkedAt ? t.dineInChecked(checkedAt) : t.dineInCheckedNever}
          </span>}
          <Button variant="unstyled" type="button"
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md px-2 text-admin-accent hover:bg-admin-paper disabled:opacity-60 [&_svg]:size-5 aria-pressed:bg-admin-quiet-bg"
            aria-pressed={soundEnabled} onClick={toggleSound}
            title={soundEnabled ? t.dineInSoundOn : t.dineInSoundOff}>
            {soundEnabled ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
            <span className="max-sm:sr-only">{soundEnabled ? t.dineInSoundOn : t.dineInSoundOff}</span>
          </Button>
          <Button variant="unstyled" type="button" title={t.dineInOrdersRefresh}
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md px-2 text-admin-accent hover:bg-admin-paper disabled:opacity-60 [&_svg]:size-5"
            onClick={() => void refreshAll()} disabled={busy || state.loadingMore}>
            <RefreshCw aria-hidden />
            <span className="max-sm:sr-only">{state.refreshing ? t.dineInOrdersRefreshing : t.dineInOrdersRefresh}</span>
          </Button>
        </div>
        {!!summary?.billRequests?.length && (
          <p role="status" className="my-2 rounded-md bg-admin-attention-bg px-3 py-2 text-admin-attention-ink [overflow-wrap:anywhere]">
            {t.billRequested} · {summary.billRequests.map(label => t.dineInTable(label)).join(" · ")}
          </p>
        )}
        {summaryError && (
          <p
            className="mt-2 mb-0 py-2.25 px-3 border-s-[3px] border-admin-attention-ink bg-admin-quiet-bg text-admin-muted text-[0.8125rem]"
            role="status"
          >
            {t.dineInSummaryUnavailable}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-x-2 border-y border-admin-line">
          <div className="flex flex-wrap gap-x-3 sm:gap-x-6" role="group" aria-label={t.dineInOrdersViews}>
            {(["in_progress", "finished", "all"] as const).map((tab) => (
              <Button key={tab} variant="unstyled" type="button" aria-pressed={state.view === tab}
                className={cn("min-h-11 min-w-8 rounded-none border-0 border-b-2 px-0 text-sm",
                  state.view === tab ? "border-admin-accent font-semibold text-admin-ink" : "border-transparent text-admin-muted hover:text-admin-ink")}
                onClick={() => {
                  if (state.view !== tab && !busyOrderId) setActionError(null);
                  void controller.setView(tab);
                }}>
                {t.dineInOrdersView[tab]}
              </Button>
            ))}
          </div>
          <select value={state.scope} aria-label={t.dineInScopeLabel}
            className="min-h-11 max-w-full cursor-pointer bg-admin-surface text-sm font-medium text-admin-accent"
            onChange={event => {
              if (!busyOrderId) setActionError(null);
              void controller.setScope(event.target.value === "today" ? "today" : "all");
            }}>
            <option value="all">{t.dineInScopeAllTime}</option>
            <option value="today">{t.dineInScopeToday}</option>
          </select>
        </div>

        {state.backgroundRefreshFailed && !state.error && (
          <p
            className="mt-3 mb-0 py-2.25 px-3 border-s-[3px] border-admin-attention-ink bg-admin-quiet-bg text-admin-muted text-[0.8125rem]"
            role="status"
          >
            {t.dineInRefreshFailed}
          </p>
        )}

        {state.loading && !state.orders.length && (
          <p className="mt-4 mb-0 py-5 px-4 border border-admin-line rounded-[9px] bg-admin-surface text-admin-muted" role="status">
            {t.dineInOrdersLoading}
          </p>
        )}

        {state.error && (
          <div className="flex flex-wrap items-start justify-between gap-2.5 bg-admin-error-bg rounded-[6px] px-4 py-3 mb-4.5 text-[0.8125rem]" role="alert">
            <p className="m-0 text-admin-error">{t.dineInOrdersError}</p>
            <Button variant="unstyled"
              className="flex min-h-11 items-center gap-1.25 p-0 border-0 bg-transparent underline focus-visible:outline-offset-2"
              type="button"
              onClick={() => void refreshAll()}
              disabled={busy}
            >
              {t.dineInOrdersRetry}
            </Button>
          </div>
        )}

        {state.lastCheckedAt !== null && !state.loading && !state.error && !state.backgroundRefreshFailed && state.orders.length === 0 && (
          <div className="mt-4 py-6 px-4.5 border border-dashed border-admin-control rounded-[9px] text-admin-muted text-center" role="status">
            <p className="m-0 mb-2.5">{t.dineInOrdersEmpty}</p>
          </div>
        )}

        {actionError && !busyOrderId && !state.orders.some(order => order.orderId === actionErrorOrderId) && (
          <p role="alert" className="mt-3 bg-admin-error-bg p-3 text-admin-error">{t.dineInOrderUpdateErrors[actionError]}</p>
        )}

        <ol ref={board} tabIndex={-1} aria-label={t.dineInOrdersHeading} className="mt-3 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-3 p-0 sm:gap-4">
          {state.orders.map((order) => (
            <DineInOrderTicket
              key={order.orderId}
              checkedAt={state.lastCheckedAt}
              order={order}
              language={language}
              isNew={state.newOrderIds.includes(order.orderId)}
              busyOrderId={busyOrderId}
              actionError={actionErrorOrderId === order.orderId ? actionError : null}
              onOpen={setSelectedOrderId}
              onAction={runCardAction}
            />
          ))}
        </ol>

        {state.loadMoreError && (
          <div className="flex flex-wrap items-start justify-between gap-2.5 bg-admin-error-bg rounded-[6px] px-4 py-3 mb-4.5 text-[0.8125rem]" role="alert">
            <p className="m-0 text-admin-error">{t.dineInOrdersMoreError}</p>
            <Button variant="unstyled"
              className="flex items-center gap-1.25 p-0 border-0 bg-transparent underline focus-visible:outline-offset-2"
              type="button"
              onClick={() => void controller.loadMore()}
              disabled={state.loadingMore}
            >
              {t.dineInOrdersRetry}
            </Button>
          </div>
        )}

        {state.nextCursor && !state.loadMoreError && (
          <Button variant="unstyled"
            type="button"
            className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-11 mt-4 px-3.5 py-2 text-[0.8125rem] font-medium whitespace-normal [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink focus-visible:outline-offset-2"
            onClick={() => void controller.loadMore()}
            disabled={state.loadingMore || state.refreshing || state.backgroundRefreshing}
          >
            {state.loadingMore ? t.dineInOrdersLoadingMore : t.dineInOrdersLoadMore}
          </Button>
        )}

      </section>
      <Sheet open={selectedOrderId !== null} onOpenChange={(open) => { if (!open) setSelectedOrderId(null); }}>
        {selectedOrderId && (
          <DineInOrderDetailDrawer
            orderId={selectedOrderId}
            readOnly={!state.orders.some(order => order.orderId === selectedOrderId && !order.session)}
            latestListStatus={state.orders.find((order) => order.orderId === selectedOrderId)?.status ?? null}
            onStatusUpdated={(orderId, status) => {
              controller.updateOrderStatus(orderId, status);
              void refreshAll();
            }}
            onReconcile={() => void refreshAll()}
          />
        )}
      </Sheet>
    </>
  );
}
