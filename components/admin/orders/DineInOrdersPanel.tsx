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
    setBusyOrderId(orderId);
    setActionError(null);
    setActionErrorOrderId(null);
    const ticket = state.orders.find(order => order.orderId === orderId);
    if (!ticket || !!ticket.session !== action.session) {
      setBusyOrderId(null);
      return;
    }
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
      } finally { setBusyOrderId(null); }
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
    setBusyOrderId(null);
  }

  const busy = state.loading || state.refreshing || state.backgroundRefreshing;
  const checkedAt = state.lastCheckedAt === null ? null : new Intl.DateTimeFormat(locale, {
    hour: "2-digit", minute: "2-digit",
  }).format(state.lastCheckedAt);

  return (
    <>
      <section aria-label={t.dineInOrdersHeading}>
        <DineInOrdersSummary summary={summary} />
        {!!summary?.billRequests?.length && (
          <p role="status" className="my-3 rounded-md bg-admin-attention-bg p-3 text-admin-attention-ink">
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

        <div className="flex items-center justify-between gap-5 mt-5 mb-0 border-b border-admin-line [@media(max-width:700px)]:items-stretch [@media(max-width:700px)]:flex-col [@media(max-width:700px)]:gap-0">
          <div
            className="flex flex-wrap items-center gap-3.5 [@media(max-width:700px)]:gap-3 [@media(max-width:700px)]:justify-between"
            role="group"
            aria-label={t.dineInOrdersViews}
          >
            {(["in_progress", "finished", "all"] as const).map((tab) => (
              <Button variant="unstyled"
                type="button"
                aria-pressed={state.view === tab}
                className={cn(
                  "min-h-11 px-1 py-2 border-0 border-b-2 border-transparent bg-transparent text-admin-muted focus-visible:outline-offset-2",
                  state.view === tab
                    ? "border-b-admin-accent text-admin-ink font-semibold"
                    : "hover:text-admin-ink",
                )}
                key={tab}
                onClick={() => { void controller.setView(tab); }}
              >
                {t.dineInOrdersView[tab]}
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3.5 [@media(max-width:700px)]:justify-start [@media(max-width:700px)]:gap-2 [@media(max-width:700px)]:pt-2.5 [@media(max-width:700px)]:pb-2">
            <div
              className="inline-flex gap-0.5 p-0.5 border border-admin-line rounded-[7px] bg-admin-quiet-bg"
              role="group"
              aria-label={t.dineInScopeLabel}
            >
              {(["all", "today"] as const).map((scope) => (
                <Button variant="unstyled"
                  type="button"
                  key={scope}
                  aria-pressed={state.scope === scope}
                  className={cn(
                    "min-h-8.5 px-2.75 py-1 border-0 rounded-[5px] bg-transparent text-admin-muted text-[0.75rem] font-medium focus-visible:outline-offset-2",
                    state.scope === scope
                      ? "bg-admin-surface text-admin-ink shadow-[0_1px_2px_rgb(37_43_32/10%)]"
                      : undefined,
                  )}
                  onClick={() => { void controller.setScope(scope); }}
                >
                  {scope === "today" ? t.dineInScopeToday : t.dineInScopeAllTime}
                </Button>
              ))}
            </div>
            <span className="text-admin-muted text-[0.75rem] whitespace-nowrap [@media(max-width:700px)]:w-full">
              {checkedAt ? t.dineInChecked(checkedAt) : t.dineInCheckedNever}
            </span>
            <Button variant="unstyled"
              type="button"
              className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-11 px-3.5 py-2 text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink focus-visible:outline-offset-2"
              aria-pressed={soundEnabled}
              onClick={toggleSound}
            >
              {soundEnabled ? <Volume2 size={16} aria-hidden="true" /> : <VolumeX size={16} aria-hidden="true" />}
              {soundEnabled ? t.dineInSoundOn : t.dineInSoundOff}
            </Button>
            <Button variant="unstyled"
              type="button"
              className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-11 px-3.5 py-2 text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink focus-visible:outline-offset-2"
              onClick={() => void refreshAll()}
              disabled={busy}
            >
              <RefreshCw size={16} aria-hidden="true" />
              {state.refreshing || state.backgroundRefreshing ? t.dineInOrdersRefreshing : t.dineInOrdersRefresh}
            </Button>
          </div>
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
              className="flex items-center gap-1.25 p-0 border-0 bg-transparent underline focus-visible:outline-offset-2"
              type="button"
              onClick={() => void refreshAll()}
              disabled={busy}
            >
              {t.dineInOrdersRetry}
            </Button>
          </div>
        )}

        {!busy && !state.error && state.orders.length === 0 && (
          <div className="mt-4 py-6 px-4.5 border border-dashed border-admin-control rounded-[9px] text-admin-muted text-center" role="status">
            <p className="m-0 mb-2.5">{t.dineInOrdersEmpty}</p>
          </div>
        )}

        <ol className="mt-1 mb-0 p-0 list-none">
          {state.orders.map((order) => (
            <DineInOrderTicket
              key={order.session ? order.orderId + order.revision : order.orderId}
              checkedAt={state.lastCheckedAt}
              order={order}
              language={language}
              isNew={state.newOrderIds.includes(order.orderId)}
              busyOrderId={busyOrderId}
              actionError={actionErrorOrderId === order.orderId ? actionError : null}
              onOpen={setSelectedOrderId}
              onAction={(orderId, action) => { void runCardAction(orderId, action); }}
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
            className="inline-flex items-center justify-center gap-2 rounded-[6px] border border-admin-control bg-admin-surface text-admin-ink min-h-11 mt-4 px-3.5 py-2 text-[0.8125rem] font-medium whitespace-nowrap [transition:background-color_0.15s,color_0.15s] hover:bg-admin-paper disabled:bg-admin-quiet-bg disabled:text-admin-quiet-ink focus-visible:outline-offset-2"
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
